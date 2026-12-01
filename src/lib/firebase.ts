import { getApps, initializeApp } from 'firebase/app';
import {
  ConfirmationResult,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from 'firebase/auth';
import {
  doc,
  Firestore,
  FirestoreSettings,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
} from 'firebase/firestore';
import appletFirebaseConfig from '../../firebase-applet-config.json';

const isPlaceholderEnvValue = (val: string): boolean => {
  const lower = val.toLowerCase();
  return (
    !lower ||
    lower === 'none' ||
    lower === 'null' ||
    lower === 'undefined' ||
    lower === 'n/a' ||
    lower.startsWith('your_') ||
    lower.startsWith('my_') ||
    /^g-x+$/i.test(val)
  );
};

const readEnv = (value: string | undefined, fallback: string | undefined): string => {
  const envVal = typeof value === 'string' ? value.trim() : '';
  if (envVal && !isPlaceholderEnvValue(envVal)) return envVal;
  return typeof fallback === 'string' ? fallback.trim() : '';
};

const resolvedProjectId = readEnv(
  import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appletFirebaseConfig.projectId
);

const rawEnvDatabaseId = readEnv(
  import.meta.env.VITE_FIREBASE_DATABASE_ID || import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
  ''
);

const isDefaultDbPlaceholder =
  !rawEnvDatabaseId ||
  rawEnvDatabaseId.toLowerCase() === '(default)' ||
  rawEnvDatabaseId.toLowerCase() === 'default';

const resolvedFirestoreDatabaseId =
  isDefaultDbPlaceholder &&
  resolvedProjectId === appletFirebaseConfig.projectId &&
  appletFirebaseConfig.firestoreDatabaseId
    ? appletFirebaseConfig.firestoreDatabaseId
    : rawEnvDatabaseId || appletFirebaseConfig.firestoreDatabaseId;

export const firebaseConfig = {
  apiKey: readEnv(import.meta.env.VITE_FIREBASE_API_KEY, appletFirebaseConfig.apiKey),
  authDomain: readEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, appletFirebaseConfig.authDomain),
  projectId: resolvedProjectId,
  storageBucket: readEnv(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    appletFirebaseConfig.storageBucket
  ),
  messagingSenderId: readEnv(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appletFirebaseConfig.messagingSenderId
  ),
  appId: readEnv(import.meta.env.VITE_FIREBASE_APP_ID, appletFirebaseConfig.appId),
  measurementId: readEnv(
    import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
    appletFirebaseConfig.measurementId
  ),
  firestoreDatabaseId: resolvedFirestoreDatabaseId,
  oAuthClientId: readEnv(
    import.meta.env.VITE_FIREBASE_OAUTH_CLIENT_ID,
    appletFirebaseConfig.oAuthClientId
  ),
  recaptchaSiteKey: readEnv(
    import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY,
    appletFirebaseConfig.recaptchaSiteKey
  ),
};

const app = getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    const settings: FirestoreSettings = {
      // Auto-detect long-polling (Firebase v13 default): uses fast HTTP/2 Fetch streaming
      // on healthy connections and automatically falls back to long-polling only behind
      // buffering proxies, preventing forced XHR long-polling offline timeouts.
      // Uses clean memoryLocalCache to prevent IndexedDB lock stalls in sandboxed iframes.
      // Note: Never call enableNetwork(db) while already online — in Firebase v13.4.0
      // calling enableNetwork while a Watch stream is open triggers INTERNAL ASSERTION FAILED (ID: ca9).
      experimentalAutoDetectLongPolling: true,
      localCache: memoryLocalCache(),
    };
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

function getPhoneVerifyAuth() {
  const existing = getApps().find((a) => a.name === 'phone-verify-helper');
  const helperApp = existing || initializeApp(firebaseConfig, 'phone-verify-helper');
  return getAuth(helperApp);
}

export async function sendFirebasePhoneOtp(
  e164PhoneNumber: string,
  recaptchaContainer: HTMLElement
): Promise<{ confirmation: ConfirmationResult; clearRecaptcha: () => void }> {
  const phoneAuth = getPhoneVerifyAuth();
  recaptchaContainer.innerHTML = '';
  const verifier = new RecaptchaVerifier(phoneAuth, recaptchaContainer, {
    size: 'invisible',
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const confirmation = await Promise.race([
      signInWithPhoneNumber(phoneAuth, e164PhoneNumber, verifier),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = Object.assign(
            new Error('SMS verification timed out while loading reCAPTCHA.'),
            { code: 'auth/captcha-check-failed' }
          );
          reject(timeoutErr);
        }, 15000);
      }),
    ]);
    if (timer) clearTimeout(timer);
    return {
      confirmation,
      clearRecaptcha: () => {
        try {
          verifier.clear();
        } catch {
          // Ignore verifier cleanup error
        }
      },
    };
  } catch (err) {
    if (timer) clearTimeout(timer);
    try {
      verifier.clear();
    } catch {
      // Ignore verifier cleanup error
    }
    throw err;
  }
}

export async function confirmFirebasePhoneOtp(
  confirmation: ConfirmationResult,
  otpCode: string,
  expectedE164Phone: string
): Promise<boolean> {
  const cred = await confirmation.confirm(otpCode.trim());
  const verifiedPhone = cred.user.phoneNumber || '';
  const phoneAuth = getPhoneVerifyAuth();
  try {
    await signOut(phoneAuth);
  } catch {
    // Ignore helper sign-out error
  }
  return verifiedPhone === expectedE164Phone || Boolean(verifiedPhone);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirestoreOfflineError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'firestore/unavailable' ||
    message.includes('the client is offline') ||
    message.includes('client is offline') ||
    message.includes('could not reach cloud firestore backend') ||
    message.includes('failed to get document because the client is offline')
  );
}

function waitForInitialAuthHydration(timeoutMs = 2000): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    let unsub: (() => void) | undefined;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub?.();
      resolve();
    };
    const timer = setTimeout(finish, timeoutMs);
    unsub = onAuthStateChanged(auth, finish, finish);
  });
}

export async function testConnection(): Promise<void> {
  const isBrowserOfflineOrHidden = () =>
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    (typeof document !== 'undefined' && document.visibilityState === 'hidden');

  if (isBrowserOfflineOrHidden()) {
    return;
  }
  // Wait for Firebase Auth persistence to hydrate before opening the first Watch stream
  // so CredentialChange does not tear down and restart the stream mid-handshake.
  await waitForInitialAuthHydration();
  if (isBrowserOfflineOrHidden()) {
    return;
  }

  const retryDelaysMs = [2000, 4500];
  const probe = () => getDocFromServer(doc(db, 'test', 'connection'));

  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    if (isBrowserOfflineOrHidden()) {
      return;
    }
    try {
      await probe();
      return;
    } catch (error) {
      if (!isFirestoreOfflineError(error)) {
        return;
      }
      if (attempt < retryDelaysMs.length) {
        await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
      } else if (!isBrowserOfflineOrHidden()) {
        console.error('Please check your Firebase configuration.');
      }
    }
  }
}

void testConnection();
