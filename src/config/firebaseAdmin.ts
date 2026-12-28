import { initializeApp, getApps, cert, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

export interface DecodedAuthToken {
  uid: string;
  email?: string;
  name?: string;
  admin?: boolean;
  [key: string]: unknown;
}

export interface AuthService {
  verifyIdToken(idToken: string, checkRevoked?: boolean): Promise<DecodedAuthToken>;
  deleteUser(uid: string): Promise<void>;
  getUserByEmail(email: string): Promise<{ uid: string; email?: string }>;
  setCustomUserClaims(uid: string, claims: Record<string, unknown> | null): Promise<void>;
}

export interface FirebaseServices {
  authAdmin: AuthService;
  db: Firestore;
}

let cachedServices: FirebaseServices | null = null;

export function getFirebaseServices(): FirebaseServices {
  if (cachedServices) {
    return cachedServices;
  }

  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');

    if (projectId && clientEmail && privateKey) {
      initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
    } else {
      initializeApp({
        credential: applicationDefault(),
      });
    }
  }

  const rawAuth = getAuth();
  const authAdmin: AuthService = {
    verifyIdToken: async (idToken: string, checkRevoked?: boolean) => {
      const decoded = await rawAuth.verifyIdToken(idToken, checkRevoked);
      return decoded as DecodedAuthToken;
    },
    deleteUser: (uid: string) => rawAuth.deleteUser(uid),
    getUserByEmail: async (email: string) => {
      const user = await rawAuth.getUserByEmail(email);
      return { uid: user.uid, email: user.email };
    },
    setCustomUserClaims: (uid: string, claims: Record<string, unknown> | null) =>
      rawAuth.setCustomUserClaims(uid, claims),
  };

  cachedServices = {
    authAdmin,
    db: getFirestore(),
  };

  return cachedServices;
}
