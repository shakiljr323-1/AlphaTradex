import { getApps, initializeApp } from 'firebase/app';
import {
  ConfirmationResult,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  UserCredential,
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

export const PUBLIC_APP_URL = 'https://alphatrdx.com';
export const CUSTOM_AUTH_DOMAIN = 'auth.alphatrdx.com';
export const AUTH_ACTION_CODE_SETTINGS = {
  url: PUBLIC_APP_URL,
  handleCodeInApp: false,
};

const envAuthDomain = readEnv(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN, '');
const resolvedAuthDomain =
  envAuthDomain && !envAuthDomain.toLowerCase().endsWith('.firebaseapp.com')
    ? envAuthDomain
    : CUSTOM_AUTH_DOMAIN;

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
  authDomain: resolvedAuthDomain,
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

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/popup-closed-by-user':
    'Google sign-in popup was closed before completing. Please try again and select your Google account.',
  'auth/cancelled-popup-request':
    'A sign-in window is already open. Please complete or close it and try again.',
  'auth/popup-blocked':
    'Your browser blocked the Google sign-in popup. Please allow popups for alphatrdx.com and try again.',
  'auth/network-request-failed':
    'Network error while connecting to Google Sign-In. Please check your connection and try again.',
  'auth/internal-error':
    'Google Sign-In hit a temporary connection error. Please click Continue with Google once more.',
  'auth/unauthorized-domain':
    'Google Sign-In is enabled on authorized alphatrdx.com domains. Please open alphatrdx.com or use Email & Password.',
  'auth/account-exists-with-different-credential':
    'An account already exists with this email using a different sign-in method. Please sign in with Email & Password.',
  'auth/user-disabled':
    'This account has been disabled. Please contact alphatrdx@gmail.com for assistance.',
  'auth/operation-not-allowed':
    'This sign-in method is currently unavailable. Please contact alphatrdx@gmail.com.',
  'auth/operation-not-supported-in-this-environment':
    'Google Sign-In is not supported inside this embedded browser view. Please open alphatrdx.com in Chrome or Safari.',
  'auth/too-many-requests':
    'Too many sign-in attempts. Please wait a moment and try again.',
  'auth/invalid-credential':
    'Invalid credentials. Please check your email and password or try Google Sign-In again.',
  'auth/email-already-in-use':
    'An account with this email already exists. Please switch to Sign In instead.',
  'auth/weak-password':
    'Please choose a stronger password with at least 6 characters.',
  'auth/web-storage-unsupported':
    'Browser cookies or storage are blocked (common in private mode or strict tracking protection). Enable cookies/storage for alphatrdx.com and retry.',
  'auth/invalid-api-key':
    'Authentication configuration key is invalid. Please check environment configuration.',
  'auth/admin-restricted-operation':
    'This authentication action is restricted by project policy. Please verify Firebase Auth settings.',
  'auth/argument-error':
    'Invalid authentication request configuration. Please refresh and try again.',
};

export function sanitizeAuthErrorMessage(
  err: unknown,
  fallback: string,
  includeCode = false
): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').trim()
      : '';
  const appendCode = (msg: string) =>
    includeCode && code && !msg.includes(code) ? `${msg} [${code}]` : msg;

  if (code && AUTH_ERROR_MESSAGES[code]) {
    return appendCode(AUTH_ERROR_MESSAGES[code]);
  }

  const raw = (err instanceof Error ? err.message : typeof err === 'string' ? err : '').trim();
  if (!raw) return appendCode(fallback);
  if (raw.startsWith('{') || raw.startsWith('[')) {
    return appendCode(fallback);
  }

  const cleaned = raw
    .replace(/^Firebase:\s*/i, '')
    .replace(/\s*\(auth\/[^)]+\)\.?/gi, '')
    .replace(/\bshining-matrix-wbvhw\b/gi, 'alphatrdx.com')
    .replace(/[a-z0-9-]+\.firebaseapp\.com/gi, CUSTOM_AUTH_DOMAIN)
    .replace(/https?:\/\/[a-z0-9.-]+\.run\.app/gi, PUBLIC_APP_URL)
    .trim();

  if (!cleaned || /^error\.?$/i.test(cleaned) || /project|firebase/i.test(cleaned)) {
    return appendCode(fallback);
  }
  return appendCode(cleaned);
}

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
      experimentalLongPollingOptions: {
        timeoutSeconds: 20,
      },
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

function isRunningInsideIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogleSmart(): Promise<UserCredential | null> {
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';

    // Standalone / mobile browsers where popups are blocked: fall back seamlessly to redirect
    if (
      (code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment') &&
      !isRunningInsideIframe()
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }

    throw err;
  }
}

function getPhoneVerifyAuth() {
  const existing = getApps().find((a) => a.name === 'phone-verify-helper');
  const helperApp = existing || initializeApp(firebaseConfig, 'phone-verify-helper');
  return getAuth(helperApp);
}

export function formatPhoneAuthError(err: unknown): { code: string; message: string } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').trim()
      : '';
  const rawMessage = (err instanceof Error ? err.message : typeof err === 'string' ? err : '').trim();
  const host = typeof window !== 'undefined' ? window.location.hostname : 'alphatrdx.com';

  const withCode = (msg: string) => (code ? `${msg} [${code}]` : msg);

  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        code,
        message: withCode(
          'SMS sending is blocked: enable Phone Sign-In and allow this country/region (+880) under Firebase Console → Authentication → Settings → SMS region policy.'
        ),
      };
    case 'auth/billing-not-enabled':
      return {
        code,
        message: withCode(
          'SMS sending requires the Firebase Blaze (pay-as-you-go) billing plan to be enabled for this project.'
        ),
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: withCode(
          `Current domain "${host}" is not listed under Firebase Console → Authentication → Settings → Authorized domains.`
        ),
      };
    case 'auth/captcha-check-failed':
      return {
        code,
        message: withCode(
          `reCAPTCHA verification failed or timed out on "${host}". Disable ad/script blockers, ensure "${host}" is an Authorized domain, and click Retry SMS.`
        ),
      };
    case 'auth/invalid-app-credential':
    case 'auth/missing-app-credential':
      return {
        code,
        message: withCode(
          `Firebase rejected the reCAPTCHA app credential for "${host}". Confirm Phone Auth, Authorized domains, and auth.alphatrdx.com proxy settings.`
        ),
      };
    case 'auth/invalid-phone-number':
      return {
        code,
        message: withCode(
          'Phone number format was rejected. Use standard E.164 format (e.g. +8801600000000).'
        ),
      };
    case 'auth/quota-exceeded':
      return {
        code,
        message: withCode(
          'Firebase SMS quota exceeded for this project or region. Check Firebase Console → Authentication → Usage or test with a Firebase test phone number.'
        ),
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: withCode(
          'Too many SMS OTP attempts for this phone number or IP. Please wait a few minutes before retrying.'
        ),
      };
    case 'auth/app-not-authorized':
      return {
        code,
        message: withCode(
          'This web app API key is not authorized for Firebase Phone Auth. Check HTTP referrer restrictions in Google Cloud Credentials.'
        ),
      };
    case 'auth/network-request-failed':
      return {
        code,
        message: withCode(
          'Network error reaching Firebase Phone Auth servers. Check your connection and retry.'
        ),
      };
    case 'auth/internal-error':
      return {
        code,
        message: withCode(
          rawMessage ||
            'Firebase Phone Auth returned an internal error. Verify Phone Sign-In, Blaze billing, Authorized domains, and SMS region policy.'
        ),
      };
    default:
      return {
        code: code || 'auth/unknown-error',
        message: withCode(rawMessage || 'Could not send verification SMS.'),
      };
  }
}

export async function sendFirebasePhoneOtp(
  e164PhoneNumber: string,
  recaptchaContainer: HTMLElement
): Promise<{ confirmation: ConfirmationResult; clearRecaptcha: () => void }> {
  const normalizedPhone = e164PhoneNumber.replace(/[\s\-()]/g, '').trim();
  if (!/^\+[1-9]\d{6,14}$/.test(normalizedPhone)) {
    throw Object.assign(
      new Error(`Invalid E.164 phone number "${normalizedPhone}". Expected format like +8801600000000.`),
      { code: 'auth/invalid-phone-number' }
    );
  }

  const phoneAuth = getPhoneVerifyAuth();
  try {
    phoneAuth.useDeviceLanguage();
  } catch {
    // Non-fatal
  }

  // Always mount a brand-new child node so retries never hit "reCAPTCHA has already been rendered".
  recaptchaContainer.innerHTML = '';
  const widgetMount = document.createElement('div');
  recaptchaContainer.appendChild(widgetMount);

  const verifier = new RecaptchaVerifier(phoneAuth, widgetMount, {
    size: 'invisible',
  });
  const clearRecaptcha = () => {
    try {
      verifier.clear();
    } catch {
      // Ignore verifier cleanup error
    }
    try {
      widgetMount.remove();
    } catch {
      // Ignore DOM cleanup error
    }
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const confirmation = await Promise.race([
      signInWithPhoneNumber(phoneAuth, normalizedPhone, verifier),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const timeoutErr = Object.assign(
            new Error('SMS verification timed out after 25s while waiting for reCAPTCHA or Firebase.'),
            { code: 'auth/captcha-check-failed' }
          );
          reject(timeoutErr);
        }, 25000);
      }),
    ]);
    if (timer) clearTimeout(timer);
    return { confirmation, clearRecaptcha };
  } catch (err) {
    if (timer) clearTimeout(timer);
    clearRecaptcha();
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

let pendingOnlineRetry = false;

export async function testConnection(): Promise<void> {
  const isBrowserOfflineOrHidden = () =>
    (typeof navigator !== 'undefined' && navigator.onLine === false) ||
    (typeof document !== 'undefined' && document.visibilityState === 'hidden');

  const scheduleOnlineRetry = () => {
    if (pendingOnlineRetry || typeof window === 'undefined') return;
    pendingOnlineRetry = true;
    window.addEventListener(
      'online',
      () => {
        pendingOnlineRetry = false;
        void testConnection();
      },
      { once: true }
    );
  };

  if (isBrowserOfflineOrHidden()) {
    scheduleOnlineRetry();
    return;
  }

  // Wait for Firebase Auth persistence to hydrate and give the initial Watch stream
  // time to establish before running the startup connectivity probe.
  await waitForInitialAuthHydration(3000);
  await new Promise((resolve) => setTimeout(resolve, 2500));

  if (isBrowserOfflineOrHidden()) {
    scheduleOnlineRetry();
    return;
  }

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (!isFirestoreOfflineError(error)) {
      return;
    }
    // Firestore SDK handles its own exponential backoff reconnect; only re-probe when browser comes back online.
    scheduleOnlineRetry();
  }
}

void testConnection();
