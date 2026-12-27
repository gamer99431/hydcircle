import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

function getFirebaseConfig() {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ?? '';
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ?? '';
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ?? '';
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ?? '';

  return { apiKey, authDomain, projectId, appId };
}

export function isFirebasePhoneConfigured(): boolean {
  const { apiKey, authDomain, projectId, appId } = getFirebaseConfig();
  return Boolean(apiKey && authDomain && projectId && appId);
}

export function getFirebaseClientApp(): FirebaseApp | null {
  if (!isFirebasePhoneConfigured()) return null;
  const config = getFirebaseConfig();
  return getApps().length > 0 ? getApp() : initializeApp(config);
}

export function getFirebaseAuth(): Auth | null {
  const app = getFirebaseClientApp();
  if (!app) return null;
  return getAuth(app);
}
