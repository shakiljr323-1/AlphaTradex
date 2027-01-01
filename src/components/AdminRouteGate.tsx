import React, { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { useTheme } from '../context/ThemeContext';
import { AUTH_ACTION_CODE_SETTINGS, sanitizeAuthErrorMessage } from '../lib/firebase';
import { SuperAdminPanel } from './SuperAdminPanel';
import { AlphatradexLogo3D } from './AlphatradexLogo3D';

export const AdminRouteGate: React.FC<{ onExitAdmin: (openPublicHome?: boolean) => void }> = ({
  onExitAdmin,
}) => {
  const {
    authUser,
    authReady,
    isAdminUser,
    adminCheckReady,
    authRedirectError,
    signInWithGoogle,
    signInWithEmail,
    signOutUser,
  } = usePlatform();
  const { isWhiteGlass } = useTheme();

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
      await sendEmailVerification(authUser, AUTH_ACTION_CODE_SETTINGS);
      setInfoMsg('Verification email sent. Check your inbox, verify, then click "Refresh Status".');
    } catch (err) {
      setErrorMsg(sanitizeAuthErrorMessage(err, 'Could not send verification email right now.'));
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
      setErrorMsg(sanitizeAuthErrorMessage(err, 'Unable to refresh verification status.'));
    } finally {
      setBusy(false);
    }
  };

  if (!authReady) {
    return (
      <div
        className={`min-h-screen ${isWhiteGlass ? 'bg-[#EEF2F7]' : 'bg-[#050811]'}`}
        aria-busy="true"
      />
    );
  }

  if (authUser && authUser.emailVerified && isAdminUser) {
    return (
      <div className="relative z-10">
        <SuperAdminPanel onExitAdmin={onExitAdmin} />
      </div>
    );
  }

  const isCheckingAdmin = Boolean(authUser && authUser.emailVerified && !isAdminUser && !adminCheckReady);

  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-6">
      <div
        className={`max-w-md w-full rounded-3xl overflow-hidden ${
          isWhiteGlass ? 'wg-neu-card' : 'neu-obsidian-panel'
        }`}
      >
        <div
          className={`px-6 py-5 flex items-center justify-between border-b ${
            isWhiteGlass
              ? 'wg-glass-bar border-slate-200/90 text-slate-900'
              : 'glass-obsidian-bar border-amber-400/20 text-white'
          }`}
        >
          <div className="flex items-center gap-3">
            <AlphatradexLogo3D variant="mark" size="md" companyName="Alphatrdx.com" />
            <div>
              <h1 className="font-display font-bold text-base leading-snug pb-0.5 text-gold-gradient">
                Super Admin Sign-In Gate
              </h1>
              <p
                className={`text-[11px] font-mono ${
                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                Restricted Route · /shakil
              </p>
            </div>
          </div>
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
            }`}
          >
            <Lock className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`} />
          </div>
        </div>

        <div className="p-6 space-y-4">
          {authUser && !authUser.emailVerified && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                isWhiteGlass
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-amber-500/10 border-amber-400/30 text-amber-100'
              }`}
            >
              <div
                className={`flex items-center gap-2 font-semibold ${
                  isWhiteGlass ? 'text-amber-800' : 'text-amber-300'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Email Verification Required</span>
              </div>
              <p className={isWhiteGlass ? 'text-amber-900/90' : 'text-amber-100/85'}>
                Please verify your email address before accessing administrative controls, or sign
                in with the authorized Google administrator account.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendVerification}
                  className="neu-gold-button px-3 py-1.5 rounded-lg text-xs text-slate-950 font-bold disabled:opacity-60 cursor-pointer"
                >
                  Send Verification Email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRefreshVerification}
                  className={`px-3 py-1.5 rounded-lg font-semibold disabled:opacity-60 cursor-pointer ${
                    isWhiteGlass
                      ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                      : 'neu-obsidian-button text-slate-100'
                  }`}
                >
                  Refresh Status
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={signOutUser}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    isWhiteGlass
                      ? 'wg-neu-button text-amber-800 hover:text-slate-900'
                      : 'neu-obsidian-button text-amber-200'
                  }`}
                >
                  Switch Account
                </button>
              </div>
            </div>
          )}

          {isCheckingAdmin && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
                isWhiteGlass
                  ? 'bg-sky-50 border-sky-300 text-sky-900 font-medium'
                  : 'bg-sky-500/10 border-sky-400/30 text-sky-200'
              }`}
            >
              <span>Verifying administrator privileges for {authUser?.email}...</span>
            </div>
          )}

          {authUser && authUser.emailVerified && !isAdminUser && adminCheckReady && (
            <div
              className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                isWhiteGlass
                  ? 'bg-red-50 border-red-300 text-red-900'
                  : 'bg-red-500/10 border-red-400/30 text-red-200'
              }`}
            >
              <div
                className={`flex items-center gap-2 font-semibold ${
                  isWhiteGlass ? 'text-red-700' : 'text-red-300'
                }`}
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Unauthorized Account ({authUser.email})</span>
              </div>
              <p className={isWhiteGlass ? 'text-red-800' : 'text-red-200/85'}>
                This Google account does not hold Super Admin privileges. Sign out and sign in with
                your authorized administrator account to access /shakil.
              </p>
              <button
                type="button"
                onClick={signOutUser}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors cursor-pointer"
              >
                Switch Account
              </button>
            </div>
          )}

          {infoMsg && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                isWhiteGlass
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
              }`}
            >
              {infoMsg}
            </div>
          )}

          {(errorMsg || authRedirectError) && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                isWhiteGlass
                  ? 'bg-red-50 border-red-300 text-red-800'
                  : 'bg-red-500/10 border-red-400/30 text-red-200'
              }`}
            >
              {errorMsg || authRedirectError}
            </div>
          )}

          <button
            type="button"
            disabled={busy || isCheckingAdmin}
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
                    'Google Admin Sign-In is restricted to authorized domains. Add the current hostname in Firebase Authorized Domains or open alphatrdx.com/shakil. [auth/unauthorized-domain]'
                  );
                } else if (
                  code === 'auth/popup-blocked' ||
                  code === 'auth/operation-not-supported-in-this-environment'
                ) {
                  setErrorMsg(
                    `Google sign-in popup was blocked in this browser/preview. Allow popups or open https://alphatrdx.com/shakil in a new Chrome/Safari tab. [${code}]`
                  );
                } else {
                  setErrorMsg(
                    sanitizeAuthErrorMessage(
                      err,
                      'Google administrator authentication failed. Please try again.',
                      true
                    )
                  );
                }
              } finally {
                setBusy(false);
              }
            }}
            className="neu-gold-button w-full py-2.5 px-4 rounded-xl text-sm text-slate-950 font-bold disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Opening Google Sign-In...' : 'Sign In with Authorized Google Admin'}
          </button>

          <div className="flex items-center gap-3">
            <div className={`h-px flex-1 ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-amber-400/15'}`} />
            <span
              className={`text-[11px] font-mono uppercase tracking-wider ${
                isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              or credentials
            </span>
            <div className={`h-px flex-1 ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-amber-400/15'}`} />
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
                    'Email/Password sign-in is currently unavailable. Please use "Sign In with Authorized Google Admin".'
                  );
                } else if (
                  code === 'auth/invalid-credential' ||
                  code === 'auth/user-not-found' ||
                  code === 'auth/wrong-password'
                ) {
                  setErrorMsg(
                    'Invalid administrator email or password. Please verify your credentials or use Google Admin Sign-In.'
                  );
                } else {
                  setErrorMsg(
                    sanitizeAuthErrorMessage(err, 'Administrator sign-in failed. Please try again.')
                  );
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
              className={`w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none ${
                isWhiteGlass
                  ? 'wg-input'
                  : 'neu-obsidian-inset text-white placeholder:text-slate-500 focus:border-amber-400/60'
              }`}
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin password"
              className={`w-full px-3.5 py-2.5 rounded-xl text-sm focus:outline-none ${
                isWhiteGlass
                  ? 'wg-input'
                  : 'neu-obsidian-inset text-white placeholder:text-slate-500 focus:border-amber-400/60'
              }`}
            />
            <button
              type="submit"
              disabled={busy}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-semibold disabled:opacity-60 cursor-pointer ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-900 hover:text-amber-800'
                  : 'neu-obsidian-button text-amber-100 hover:text-white'
              }`}
            >
              Authenticate Admin
            </button>
          </form>

          <div
            className={`pt-3 border-t flex justify-center ${
              isWhiteGlass ? 'border-slate-200' : 'border-amber-400/15'
            }`}
          >
            <button
              type="button"
              onClick={() => onExitAdmin(true)}
              className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isWhiteGlass
                  ? 'text-slate-600 hover:text-amber-700'
                  : 'text-slate-400 hover:text-amber-200'
              }`}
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
