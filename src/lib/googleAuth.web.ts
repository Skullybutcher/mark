import { GoogleAuthProvider, signInWithRedirect, type Auth } from 'firebase/auth';

export function configureGoogleSignIn() {}

export async function googleSignIn(auth: Auth) {
  await signInWithRedirect(auth, new GoogleAuthProvider());
}

export async function googleSignOut() {}
