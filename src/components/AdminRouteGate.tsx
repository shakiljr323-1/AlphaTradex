import React, { useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { ArrowLeft, Lock, ShieldAlert } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { AUTH_ACTION_CODE_SETTINGS, sanitizeAuthErrorMessage } from '../lib/firebase';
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
      <div className="relative z-10 min-h-screen flex items-center justify-center p-6">
        <div className="glass-obsidian-gold rounded-2xl px-6 py-4 text-amber-100 font-mono text-sm">
          Initializing Admin Security Gate...
        </div>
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
      <div className="neu-obsidian-panel max-w-md w-full rounded-3xl overflow-hidden">
        <div className="glass-obsidian-bar px-6 py-5 text-white flex items-center justify-between border-b border-amber-400/20">
          <div className="flex items-center gap-3">
            <AlphatradexLogo3D variant="mark" size="md" companyName="Alphatrdx.com" />
            <div>
              <h1 className="font-display font-bold text-base text-gold-gradient">
                Super Admin Sign-In Gate
              </h1>
              <p className="text-[11px] font-mono text-slate-400">Restricted Route · /shakil</p>
            </div>
          </div>
          <div className="neu-obsidian-inset w-9 h-9 rounded-xl flex items-center justify-center">
            <Lock className="w-4 h-4 text-amber-400" />
          </div>
        </div>

        <div className="p-6 space-y-4">
          {authUser && !authUser.emailVerified && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-100 space-y-2.5">
              <div className="flex items-center gap-2 font-semibold text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Email Verification Required</span>
              </div>
              <p className="text-amber-100/85">
                Please verify your email address before accessing administrative controls, or sign
                in with the authorized Google administrator account.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendVerification}
                  className="neu-gold-button px-3 py-1.5 rounded-lg text-xs disabled:opacity-60"
                >
                  Send Verification Email
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRefreshVerification}
                  className="neu-obsidian-button px-3 py-1.5 rounded-lg text-slate-100 font-semibold disabled:opacity-60"
                >
                  Refresh Status
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={signOutUser}
                  className="neu-obsidian-button px-3 py-1.5 rounded-lg text-amber-200 font-semibold"
                >
                  Switch Account
                </button>
              </div>
            </div>
          )}

          {authUser && authUser.emailVerified && !isAdminUser && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-400/30 text-xs text-red-200 space-y-2">
              <div className="flex items-center gap-2 font-semibold text-red-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Unauthorized Account ({authUser.email})</span>
              </div>
              <p className="text-red-200/85">
                This account does not hold Super Admin privileges. Sign in with an authorized
                administrator account to continue.
              </p>
              <button
                type="button"
                onClick={signOutUser}
                className="px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-500 text-white font-semibold transition-colors"
              >
                Switch Account
              </button>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs text-emerald-200">
              {infoMsg}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-400/30 text-xs text-red-200">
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
                    'Google Admin Sign-In is restricted to authorized alphatrdx.com domains. Open alphatrdx.com or authenticate with admin email and password.'
                  );
                } else {
                  setErrorMsg(
                    sanitizeAuthErrorMessage(err, 'Google administrator authentication failed. Please try again.')
                  );
                }
              } finally {
                setBusy(false);
              }
            }}
            className="neu-gold-button w-full py-2.5 px-4 rounded-xl text-sm disabled:opacity-60"
          >
            Sign In with Authorized Google Admin
          </button>

          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-amber-400/15" />
            <span className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              or credentials
            </span>
            <div className="h-px flex-1 bg-amber-400/15" />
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
              className="neu-obsidian-inset w-full px-3.5 py-2.5 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
            />
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin password"
              className="neu-obsidian-inset w-full px-3.5 py-2.5 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
            />
            <button
              type="submit"
              disabled={busy}
              className="neu-obsidian-button w-full py-2.5 px-4 rounded-xl text-amber-100 hover:text-white text-sm font-semibold disabled:opacity-60"
            >
              Authenticate Admin
            </button>
          </form>

          <div className="pt-3 border-t border-amber-400/15 flex justify-center">
            <button
              type="button"
              onClick={() => onExitAdmin(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-amber-200 transition-colors"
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
