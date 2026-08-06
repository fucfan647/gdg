import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export interface AuthVerifier {
  verifyIdToken(idToken: string): Promise<{ userId: string }>;
}

export function createFirebaseAuthVerifier(projectId: string): AuthVerifier {
  const firebaseApp = initializeApp({ projectId });
  const firebaseAuth = getAuth(firebaseApp);

  return {
    async verifyIdToken(idToken) {
      const decodedToken = await firebaseAuth.verifyIdToken(idToken);
      return { userId: decodedToken.uid };
    },
  };
}
