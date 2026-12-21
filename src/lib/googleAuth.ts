import { GoogleSignin, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import { GoogleAuthProvider, signInWithCredential, type Auth } from 'firebase/auth';
import { Platform } from 'react-native';

let configured = false;

export function configureGoogleSignIn() {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!configured && webClientId) {
    GoogleSignin.configure({ webClientId });
    configured = true;
  }
}

export async function googleSignIn(auth: Auth) {
  if (!process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID) throw new Error('Google Sign-In is not configured for this build.');
  configureGoogleSignIn();

  try {
    if (Platform.OS === 'android') await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const result = await GoogleSignin.signIn();
    if (!isSuccessResponse(result)) return;
    const idToken = result.data.idToken;
    if (!idToken) throw new Error('Google did not return an ID token.');
    await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  } catch (error) {
    if ((error as { code?: string }).code !== statusCodes.SIGN_IN_CANCELLED) throw error;
  }
}

export async function googleSignOut() {
  await GoogleSignin.signOut();
}
