import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

export interface AuthenticatedUser {
  userId: string;
  isContentReviewer: boolean;
}

export interface AuthVerifier {
  verifyIdToken(idToken: string): Promise<AuthenticatedUser>;
}

export function createFirebaseAuthVerifier(projectId: string): AuthVerifier {
  const firebaseApp = initializeApp({ projectId });
  const firebaseAuth = getAuth(firebaseApp);

  return {
    async verifyIdToken(idToken) {
      const decodedToken = await firebaseAuth.verifyIdToken(idToken);
      return {
        userId: decodedToken.uid,
        isContentReviewer: decodedToken.content_reviewer === true,
      };
    },
  };
}
