import {
  collection, doc, getDocsFromServer, onSnapshot, writeBatch,
  type DocumentData, type Firestore, type QuerySnapshot,
} from 'firebase/firestore';
import { AppState } from 'react-native';

import { auth, db } from './firebase';
import {
  acknowledgeLibraryWrites, getPendingLibraryWrites, importGuestLibrary,
  reconcileCloudLibrary, subscribeToLibraryWrites, type CloudLibraryItem,
} from './library';

const batchSize = 400;
const isCurrent = (uid: string) => auth?.currentUser?.uid === uid;
const itemId = (item: CloudLibraryItem) => `${item.media_type}_${item.tmdb_id}`;
const isRemoved = (item: CloudLibraryItem) => item.status === 'none' && !item.is_liked;

function parseItem(id: string, data: DocumentData): CloudLibraryItem | null {
  const { media_type, tmdb_id, status, is_liked, title, updated_at } = data;
  if ((media_type !== 'movie' && media_type !== 'tv') || !Number.isSafeInteger(tmdb_id) || tmdb_id <= 0 ||
    id !== `${media_type}_${tmdb_id}` || !Number.isSafeInteger(updated_at) || updated_at <= 0 ||
    updated_at > 8.64e15 || (status !== 'none' && status !== 'watchlist' && status !== 'watched') ||
    typeof title !== 'string' || typeof is_liked !== 'boolean' ||
    (status === 'none' && !is_liked)) return null;

  const path = (value: unknown) => typeof value === 'string' && /^\/[\w.-]+$/.test(value) ? value : null;
  return {
    media_type, tmdb_id, title, updated_at, status, is_liked,
    release_year: typeof data.release_year === 'string' ? data.release_year : null,
    backdrop_path: path(data.backdrop_path),
    poster_path: path(data.poster_path),
    vote_average: typeof data.vote_average === 'number' && Number.isFinite(data.vote_average) ? data.vote_average : null,
  };
}

async function mergeSnapshot(uid: string, snapshot: QuerySnapshot<DocumentData>) {
  const items = snapshot.docs.flatMap((entry) => {
    const item = parseItem(entry.id, entry.data());
    return item ? [item] : [];
  });
  if (!isCurrent(uid)) return false;
  return reconcileCloudLibrary(uid, items);
}

async function pushPending(store: Firestore, uid: string) {
  if (!isCurrent(uid)) return false;
  const pending = await getPendingLibraryWrites(uid);
  if (!pending.length || !isCurrent(uid)) return false;
  const ref = collection(store, 'users', uid, 'library');

  for (let offset = 0; offset < pending.length && isCurrent(uid); offset += batchSize) {
    const entries = pending.slice(offset, offset + batchSize);
    const batch = writeBatch(store);
    for (const item of entries) {
      const target = doc(ref, itemId(item));
      if (isRemoved(item)) batch.delete(target);
      else batch.set(target, item, { merge: true });
    }
    await batch.commit();
    await acknowledgeLibraryWrites(uid, entries);
  }
  return true;
}

export async function syncLibraryOnLogin(uid: string) {
  if (!db || !isCurrent(uid)) return;
  const remote = await getDocsFromServer(collection(db, 'users', uid, 'library'));
  await mergeSnapshot(uid, remote);
  await pushPending(db, uid);
}

/** Keep the cloud subscription, offline uploads and refresh callbacks tied to one login. */
export function startLibrarySync(uid: string, onChange: () => void, onError: (error: unknown) => void, onSynced: () => void) {
  if (!db) return () => {};
  const store: Firestore = db;
  const ref = collection(store, 'users', uid, 'library');
  let disposed = false;
  let revision = 0;
  let queue: Promise<void> = Promise.resolve();
  let refreshQueued = false;
  const active = () => !disposed && isCurrent(uid);

  const schedule = (task: () => Promise<void>) => {
    queue = queue.then(async () => {
      if (active()) await task();
    }).catch((error: unknown) => {
      if (active()) onError(error);
    });
  };

  function refresh() {
    if (refreshQueued || !active()) return;
    refreshQueued = true;
    schedule(async () => {
      refreshQueued = false;
      const snapshot = await getDocsFromServer(ref);
      if (!active()) return;
      const changed = await mergeSnapshot(uid, snapshot);
      if (changed && active()) onChange();
      if (active() && await pushPending(store, uid)) revision++;
      if (active()) onSynced();
    });
  }

  schedule(async () => {
    if (await importGuestLibrary(uid, active) && active()) onChange();
    if (!active()) return;
    try {
      await syncLibraryOnLogin(uid);
      revision++;
    } finally {
      if (active()) onChange();
    }
  });

  const unsubscribeRemote = onSnapshot(ref, { includeMetadataChanges: true }, (snapshot) => {
    if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites || !active()) return;
    const capturedRevision = revision;
    schedule(async () => {
      if (capturedRevision !== revision) { refresh(); return; }
      const changed = await mergeSnapshot(uid, snapshot);
      if (changed && active()) onChange();
      // Reconnection can supply a fresh snapshot after an earlier offline read failed.
      if (active() && await pushPending(store, uid)) revision++;
      if (active()) onSynced();
    });
  }, (error) => { if (active()) onError(error); });
  const unsubscribeWrites = subscribeToLibraryWrites((account) => {
    if (account === uid) refresh();
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') refresh();
  });

  return () => {
    disposed = true;
    unsubscribeRemote();
    unsubscribeWrites();
    appState.remove();
  };
}
