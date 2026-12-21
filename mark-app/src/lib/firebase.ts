import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FirebaseAuth from 'firebase/auth';
import type { Auth, Persistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

import { firebaseApp } from './firebaseApp';

// Metro resolves the React Native Auth export; the public declaration is shared with web.
const { getAuth, initializeAuth, getReactNativePersistence } = FirebaseAuth as typeof FirebaseAuth & {
  getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
};

function initializeNativeAuth(): Auth | null {
  if (!firebaseApp) return null;

  try {
    return initializeAuth(firebaseApp, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch (error) {
    if ((error as { code?: string }).code !== 'auth/already-initialized') throw error;
    return getAuth(firebaseApp);
  }
}

export const auth = initializeNativeAuth();
export const db = firebaseApp ? getFirestore(firebaseApp) : null;
