import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

export function getFirebaseClientConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || '',
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || '',
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || '',
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || '',
  };
}

/**
 * Returns true only when all required Firebase Web SDK env variables are configured.
 * Allows HydCircle to build and render cleanly even before Firebase credentials are set.
 */
export function isFirebasePhoneConfigured(): boolean {
  const cfg = getFirebaseClientConfig();
  return Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
}

/**
 * Lazily initializes and returns the singleton Firebase client app, or null if unconfigured.
 */
export function getFirebaseClientApp(): FirebaseApp | null {
  if (!isFirebasePhoneConfigured()) return null;
  if (getApps().length > 0) return getApp();
  return initializeApp(getFirebaseClientConfig());
}

/**
 * Returns the browser Firebase Auth instance, or null when unconfigured or running on the server.
 */
export function getFirebaseAuth(): Auth | null {
  if (typeof window === 'undefined') return null;
  const app = getFirebaseClientApp();
  if (!app) return null;
  return getAuth(app);
}
