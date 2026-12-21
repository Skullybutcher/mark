import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

import { firebaseApp } from './firebaseApp';

export const auth = firebaseApp ? getAuth(firebaseApp) : null;
export const db = firebaseApp ? getFirestore(firebaseApp) : null;
