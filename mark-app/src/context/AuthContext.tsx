import { useQueryClient } from '@tanstack/react-query';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';

import { auth } from '@/lib/firebase';
import { configureGoogleSignIn, googleSignIn, googleSignOut } from '@/lib/googleAuth';
import { startLibrarySync } from '@/lib/sync';

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  syncError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const libraryFamilies = new Set(['library', 'home', 'search', 'mediaDetail']);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!auth);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const uid = user?.uid;

  useEffect(() => {
    configureGoogleSignIn();
    if (!auth) return;
    return onAuthStateChanged(auth, (account) => {
      setUser(account);
      setLoading(false);
      setSyncError(null);
    }, () => {
      setLoading(false);
      setError('Could not restore your Google sign-in.');
    });
  }, []);

  useEffect(() => {
    if (!uid) return;
    return startLibrarySync(uid, () => {
      setSyncError(null);
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => libraryFamilies.has(String(queryKey[0])) && queryKey.at(-1) === uid,
      });
    }, (error) => {
      const code = (error as { code?: string }).code;
      setSyncError(code === 'permission-denied'
        ? 'Cloud sync was denied. Your library is saved on this device.'
        : 'Cloud sync is temporarily unavailable. Your changes are saved on this device.');
    }, () => setSyncError(null));
  }, [queryClient, uid]);

  async function signInWithGoogle() {
    if (busy) return;
    setError(null);
    if (!auth) {
      setError('Google Sign-In is not configured for this build.');
      return;
    }
    setBusy(true);
    try {
      await googleSignIn(auth);
    } catch (error) {
      setError(error instanceof Error && error.message === 'Google Sign-In is not configured for this build.'
        ? error.message : 'Could not sign in with Google. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!auth || busy) return;
    setBusy(true);
    setError(null);
    try {
      await googleSignOut().catch(() => {});
      await firebaseSignOut(auth);
    } catch {
      setError('Could not sign out. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <AuthContext.Provider value={{ user, loading, busy, error, syncError, signInWithGoogle, signOut }}>
    {children}
  </AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
