import React, { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { SuperAdminPanel } from './SuperAdminPanel';
import { AlphatradexLogo3D } from './AlphatradexLogo3D';

export const AdminRouteGate: React.FC<{ onExitAdmin: (openPublicHome?: boolean) => void }> = ({
  onExitAdmin,
}) => {
  const { authUser, authReady, isAdminUser, signInWithGoogle, signInWithEmail, signOutUser } =
    usePlatform();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSendVerification = async () => {
    if (!authUser) return;
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await sendEmailVerification(authUser);
      setInfoMsg('Verification email sent. Check your inbox, verify, then click "Refresh Status".');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Could not send verification email right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!authUser) return;
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await authUser.reload();
      await authUser.getIdToken(true);
      if (!authUser.emailVerified) {
        setInfoMsg('Email is still unverified. Click the link in your inbox, then try again.');
      } else {
        window.location.reload();
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'Unable to refresh verification status.');
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div className="relative z-10 min-h-screen flex items-center justify-center text-slate-300 font-mono text-sm">
        Initializing Admin Security Gate...
      </div>
    );
  }

  if (authUser && authUser.emailVerified && isAdminUser) {
    return (
      <div className="relative z-10">
        <SuperAdminPanel onExitAdmin={onExitAdmin} />
      </div>
    );
  }

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-900 px-6 py-5 text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-3">
            <AlphatradexLogo3D variant="mark" size="md" companyName="Alphatrdx.com" />
            <div>
              <h1 className="font-display font-bold text-base">Super Admin Sign-In Gate</h1>
              <p className="text-[11px] font-mono text-slate-400">Restricted Route · /shakil</p>
            </div>
          </div>
          <Lock className="w-5 h-5 text-orange-500" />
        </div>

        <div className="p-6 space-y-4">
          {authUser && !authUser.emailVerified && (
            <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2.5">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Email Verification Required</span>
              </div>
              <p>
                Please verify your email address before accessing administrative controls, or sign
                in with the authorized Google administrator account.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendVerification}
                  className="px-3 py-1.5 rounded bg-amber-700 hover:bg-amber-800 text-white font-semibold disabled:opacity-60"
                >
                  Send Verification Email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRefreshVerification}
                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-900 text-white font-semibold disabled:opacity-60"
                >
                  Refresh Status
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={signOutUser}
                  className="px-3 py-1.5 rounded border border-amber-300 bg-white text-amber-900 font-semibold hover:bg-amber-100"
                >
                  Switch Account
                </button>
              </div>
            </div>
          )}

          {authUser && authUser.emailVerified && !isAdminUser && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Unauthorized Account ({authUser.email})</span>
              </div>
              <p>
                This account does not hold Super Admin privileges. Sign in with an authorized
                administrator account to continue.
              </p>
              <button
                type="button"
                onClick={signOutUser}
                className="px-3 py-1.5 rounded bg-red-700 text-white font-semibold"
              >
                Switch Account
              </button>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {infoMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setErrorMsg('');
              setInfoMsg('');
              setBusy(true);
              try {
                await signInWithGoogle();
              } catch (err) {
                const code = (err as { code?: string })?.code || '';
                if (code === 'auth/unauthorized-domain') {
                  setErrorMsg(
                    `Domain "${window.location.hostname}" is not authorized in Firebase Auth. Add "${window.location.hostname}" in Firebase Console → Authentication → Settings → Authorized domains (project: shining-matrix-wbvhw), then retry.`
                  );
                } else {
                  setErrorMsg((err as Error).message);
                }
              } finally {
                setBusy(false);
              }
            }}
            className="w-full py-2.5 px-4 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold transition-colors"
          >
            Sign In with Authorized Google Admin
          </button>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] text-slate-400 uppercase">or credentials</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setErrorMsg('');
              setInfoMsg('');
              setBusy(true);
              try {
                await signInWithEmail(email, password);
              } catch (err) {
                const code = (err as { code?: string })?.code || '';
                if (code === 'auth/operation-not-allowed') {
                  setErrorMsg(
                    'Email/Password sign-in is not enabled in Firebase Authentication yet. Enable it in Firebase Console or use "Sign In with Authorized Google Admin".'
                  );
                } else if (
                  code === 'auth/invalid-credential' ||
                  code === 'auth/user-not-found' ||
                  code === 'auth/wrong-password'
                ) {
                  setErrorMsg(
                    'Invalid email or password. Make sure the admin account is created in Firebase Authentication with this password, or use Google Sign-In.'
                  );
                } else {
                  setErrorMsg((err as Error).message);
                }
              } finally {
                setBusy(false);
              }
            }}
            className="space-y-3"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Admin email"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin password"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0B111E] hover:bg-slate-800 text-white text-sm font-semibold"
            >
              Authenticate Admin
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 flex justify-center">
            <button
              type="button"
              onClick={() => onExitAdmin(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to Alphatrdx.com
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
