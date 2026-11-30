import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  Shield,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';
import { UserProfile } from '../types/platform';

interface SetupTotpPayload {
  secretFormatted: string;
  otpauthUri: string;
  qrDataUrl: string;
  issuer: string;
  expiresInSeconds: number;
}

interface ProfileSecurity2faTabProps {
  userProfile: UserProfile;
  authEmail: string;
  onSetupTotp2fa: () => Promise<SetupTotpPayload & { ok: boolean }>;
  onEnableTotp2fa: (code: string) => Promise<{
    ok: boolean;
    enabled: boolean;
    enrolledAtMs: number;
    backupCodes: string[];
    backupCodesRemaining: number;
  }>;
  onUpdateTotpPolicies: (params: {
    code: string;
    requireForWithdrawals: boolean;
    requireForSensitiveChanges: boolean;
  }) => Promise<{
    ok: boolean;
    requireForWithdrawals: boolean;
    requireForSensitiveChanges: boolean;
    backupCodesRemaining: number;
  }>;
  onRegenerateTotpBackupCodes: (code: string) => Promise<{
    ok: boolean;
    backupCodes: string[];
    backupCodesRemaining: number;
  }>;
  onDisableTotp2fa: (code: string) => Promise<{ ok: boolean; enabled: boolean }>;
  onOpenSecurityCenter?: () => void;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

function formatEnrolledDate(ms?: number): string {
  if (!ms || !Number.isFinite(ms)) return 'Active';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return 'Active';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const ProfileSecurity2faTab: React.FC<ProfileSecurity2faTabProps> = ({
  userProfile,
  authEmail,
  onSetupTotp2fa,
  onEnableTotp2fa,
  onUpdateTotpPolicies,
  onRegenerateTotpBackupCodes,
  onDisableTotp2fa,
  onOpenSecurityCenter,
  onNotify,
}) => {
  const isEnabled = userProfile.twoFactorEnabled === true;
  const currentRequireWithdrawals = userProfile.twoFactorRequireForWithdrawals !== false;
  const currentRequireSensitive = userProfile.twoFactorRequireForSensitiveChanges !== false;
  const backupRemaining =
    typeof userProfile.twoFactorBackupCodesRemaining === 'number'
      ? userProfile.twoFactorBackupCodesRemaining
      : 0;

  // Enrollment flow state
  const [setupData, setSetupData] = useState<SetupTotpPayload | null>(null);
  const [setupBusy, setSetupBusy] = useState(false);
  const [enrollCode, setEnrollCode] = useState('');
  const [enrollBusy, setEnrollBusy] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // One-time recovery codes reveal modal/card state
  const [freshBackupCodes, setFreshBackupCodes] = useState<string[] | null>(null);
  const [copiedBackupCodes, setCopiedBackupCodes] = useState(false);

  // Policy update state
  const [draftRequireWithdrawals, setDraftRequireWithdrawals] = useState(currentRequireWithdrawals);
  const [draftRequireSensitive, setDraftRequireSensitive] = useState(currentRequireSensitive);
  const [policyCode, setPolicyCode] = useState('');
  const [policyBusy, setPolicyBusy] = useState(false);

  // Regenerate backup codes state
  const [showRegenPanel, setShowRegenPanel] = useState(false);
  const [regenCode, setRegenCode] = useState('');
  const [regenBusy, setRegenBusy] = useState(false);

  // Disable 2FA state
  const [showDisablePanel, setShowDisablePanel] = useState(false);
  const [disableCode, setDisableCode] = useState('');
  const [disableBusy, setDisableBusy] = useState(false);

  useEffect(() => {
    setDraftRequireWithdrawals(currentRequireWithdrawals);
    setDraftRequireSensitive(currentRequireSensitive);
  }, [currentRequireWithdrawals, currentRequireSensitive]);

  const policyChanged =
    draftRequireWithdrawals !== currentRequireWithdrawals ||
    draftRequireSensitive !== currentRequireSensitive;

  const handleStartSetup = async () => {
    setSetupBusy(true);
    try {
      const res = await onSetupTotp2fa();
      setSetupData(res);
      setEnrollCode('');
      setFreshBackupCodes(null);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Unable to start 2FA setup.');
    } finally {
      setSetupBusy(false);
    }
  };

  const handleConfirmEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = enrollCode.replace(/\D/g, '');
    if (clean.length !== 6) {
      onNotify('err', 'Enter the 6-digit code displayed in your authenticator app.');
      return;
    }
    setEnrollBusy(true);
    try {
      const res = await onEnableTotp2fa(clean);
      setSetupData(null);
      setEnrollCode('');
      setFreshBackupCodes(res.backupCodes);
      onNotify(
        'ok',
        'Google Authenticator 2FA activated! Save your 8 single-use recovery backup codes securely.'
      );
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Verification failed. Try the current code.');
    } finally {
      setEnrollBusy(false);
    }
  };

  const handleCopySecret = async () => {
    if (!setupData) return;
    try {
      await navigator.clipboard.writeText(setupData.secretFormatted.replace(/\s+/g, ''));
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      onNotify('err', 'Could not copy setup key to clipboard.');
    }
  };

  const handleCopyBackupCodes = async () => {
    if (!freshBackupCodes || freshBackupCodes.length === 0) return;
    try {
      await navigator.clipboard.writeText(freshBackupCodes.join('\n'));
      setCopiedBackupCodes(true);
      window.setTimeout(() => setCopiedBackupCodes(false), 1800);
    } catch {
      onNotify('err', 'Could not copy backup codes.');
    }
  };

  const handleDownloadBackupCodes = () => {
    if (!freshBackupCodes || freshBackupCodes.length === 0) return;
    const content = [
      'ALPHATRDX.COM — GOOGLE AUTHENTICATOR 2FA RECOVERY CODES',
      `Account: ${authEmail || userProfile.email}`,
      `Generated: ${new Date().toISOString()}`,
      '------------------------------------------------------------',
      'Each code can be used ONCE if you lose access to your authenticator device.',
      'Store this file offline in a secure password manager or vault.',
      '',
      ...freshBackupCodes.map((c, idx) => `${idx + 1}. ${c}`),
      '',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alphatrdx-2fa-recovery-codes-${userProfile.handle || 'account'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = policyCode.trim();
    if (clean.length < 6) {
      onNotify('err', 'Enter your 6-digit Authenticator code to update protection policies.');
      return;
    }
    setPolicyBusy(true);
    try {
      await onUpdateTotpPolicies({
        code: clean,
        requireForWithdrawals: draftRequireWithdrawals,
        requireForSensitiveChanges: draftRequireSensitive,
      });
      setPolicyCode('');
      onNotify('ok', '2FA institutional protection policies updated.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Unable to update policies.');
    } finally {
      setPolicyBusy(false);
    }
  };

  const handleRegenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = regenCode.replace(/\D/g, '');
    if (clean.length !== 6) {
      onNotify('err', 'Enter a live 6-digit Authenticator code to rotate backup codes.');
      return;
    }
    setRegenBusy(true);
    try {
      const res = await onRegenerateTotpBackupCodes(clean);
      setFreshBackupCodes(res.backupCodes);
      setRegenCode('');
      setShowRegenPanel(false);
      onNotify('ok', 'Generated 8 fresh recovery backup codes. Previous codes are now invalid.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Unable to regenerate backup codes.');
    } finally {
      setRegenBusy(false);
    }
  };

  const handleDisableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = disableCode.trim();
    if (clean.length < 6) {
      onNotify('err', 'Enter your current 6-digit Authenticator code or an 8-character backup code.');
      return;
    }
    setDisableBusy(true);
    try {
      await onDisableTotp2fa(clean);
      setDisableCode('');
      setShowDisablePanel(false);
      setFreshBackupCodes(null);
      onNotify('ok', 'Google Authenticator 2FA has been disabled on your account.');
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'Unable to disable 2FA.');
    } finally {
      setDisableBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Main Institutional 2FA Status & Enrollment Surface */}
      <div className="bg-[#0B111E]/85 backdrop-blur-md border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div
          aria-hidden="true"
          className={`h-[2px] w-full ${
            isEnabled
              ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-slate-800'
              : 'bg-gradient-to-r from-amber-500 via-orange-500 to-slate-800'
          }`}
        />

        <div className="p-6 sm:p-7 space-y-6">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className={isEnabled ? 'font-semibold text-emerald-400' : 'font-semibold text-amber-400'}>
                  {isEnabled ? 'Authenticator Active' : 'Not Configured'}
                </span>
                <span aria-hidden="true">·</span>
                <span>RFC 6238 TOTP Standard</span>
                <span aria-hidden="true">·</span>
                <span>Google Authenticator, Authy &amp; 1Password</span>
              </div>
              <h3 className="font-display font-bold text-white text-lg sm:text-xl tracking-tight">
                Two-Factor Authentication (Authenticator App)
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Require a rotating 6-digit verification code from your authenticator device before
                approving capital or profit withdrawals and sensitive account modifications.
              </p>
            </div>

            {!isEnabled && !setupData && (
              <button
                type="button"
                disabled={setupBusy}
                onClick={() => void handleStartSetup()}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                {setupBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Key...</span>
                  </>
                ) : (
                  <>
                    <Smartphone className="w-4 h-4" />
                    <span>Set Up Authenticator</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* One-Time Recovery Backup Codes Display */}
          {freshBackupCodes && freshBackupCodes.length > 0 && (
            <div className="p-5 rounded-xl bg-emerald-950/35 border border-emerald-500/40 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-display font-bold text-emerald-300">
                    <KeyRound className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Save Your Recovery Backup Codes Now</span>
                  </div>
                  <p className="text-xs text-emerald-100/80 leading-relaxed">
                    These 8 single-use codes are shown only once. Store them offline or in a
                    password manager so you never lose access if your phone is replaced.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyBackupCodes()}
                    className="px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-slate-950/70 hover:bg-slate-900 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {copiedBackupCodes ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy All</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadBackupCodes}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .txt</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {freshBackupCodes.map((code) => (
                  <div
                    key={code}
                    className="px-3 py-2 rounded-lg bg-slate-950/85 border border-slate-800 font-mono text-xs sm:text-sm font-bold text-white text-center tracking-wider tabular-nums"
                  >
                    {code}
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setFreshBackupCodes(null)}
                  className="text-xs font-semibold text-emerald-300 hover:text-emerald-200 underline underline-offset-4"
                >
                  I have securely saved my recovery codes
                </button>
              </div>
            </div>
          )}

          {/* Enrollment Wizard (QR Code + Manual Key + 6-Digit Verification) */}
          {!isEnabled && setupData && (
            <div className="pt-5 border-t border-slate-800/80 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Step 1: Scan QR Code */}
              <div className="lg:col-span-5 flex flex-col items-center sm:items-start gap-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-white">
                    1. Scan QR Code in Authenticator App
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Open Google Authenticator, Authy, or 1Password, tap <strong className="text-slate-200">+</strong>, and scan this code.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white shadow-lg inline-block">
                  <img
                    src={setupData.qrDataUrl}
                    alt="Google Authenticator setup QR code"
                    className="w-48 h-48 block"
                  />
                </div>

                <div className="w-full space-y-1.5">
                  <div className="text-[11px] text-slate-400">
                    Can&apos;t scan? Enter this setup key manually (Time-based):
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 font-mono text-xs text-amber-300 tracking-wider break-all">
                      {setupData.secretFormatted}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopySecret()}
                      className="px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      {copiedSecret ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Step 2: Enter Live 6-Digit Code */}
              <form onSubmit={handleConfirmEnable} className="lg:col-span-7 space-y-4 lg:border-l lg:border-slate-800/80 lg:pl-6">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-white">
                    2. Enter the 6-Digit Code to Activate
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Enter the live 6-digit code shown under <strong className="text-slate-200">{setupData.issuer}</strong> to confirm device pairing. Your secret is encrypted on our server using AES-256-GCM.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="totp-enroll-code"
                    className="block text-xs font-semibold text-slate-300"
                  >
                    6-Digit Verification Code
                  </label>
                  <input
                    id="totp-enroll-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={enrollCode}
                    onChange={(e) => setEnrollCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full max-w-xs px-4 py-3 rounded-xl border border-slate-700 bg-slate-950 font-mono text-lg tracking-[0.35em] text-white placeholder:text-slate-600 focus:outline-none focus:border-emerald-500 tabular-nums"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={enrollBusy || enrollCode.length !== 6}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors"
                  >
                    {enrollBusy ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        <span>Verify &amp; Enable 2FA</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={enrollBusy}
                    onClick={() => {
                      setSetupData(null);
                      setEnrollCode('');
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>

                <div className="pt-3 border-t border-slate-800/80 space-y-1.5 text-xs text-slate-400">
                  <div className="font-semibold text-slate-300">Protected Automatically Upon Activation:</div>
                  <div>· All profit, referral commission, and capital withdrawals</div>
                  <div>· Account email address &amp; verified phone number modifications</div>
                  <div>· 2FA policy changes &amp; recovery code regeneration</div>
                </div>
              </form>
            </div>
          )}

          {/* Active 2FA Summary & Protection Policies */}
          {isEnabled && (
            <div className="space-y-6 pt-4 border-t border-slate-800/80">
              {/* Quiet Institutional Telemetry Strip (3 columns, hairline dividers) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-800/80 border-y border-slate-800/80 py-1">
                <div className="py-3 sm:pr-5 space-y-0.5">
                  <div className="text-xs text-slate-400">Protection Status</div>
                  <div className="flex items-center gap-1.5 font-semibold text-sm text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Authenticator Verified</span>
                  </div>
                </div>
                <div className="py-3 sm:px-5 space-y-0.5">
                  <div className="text-xs text-slate-400">Enrolled Since</div>
                  <div className="font-mono font-semibold text-sm text-white">
                    {formatEnrolledDate(userProfile.twoFactorEnrolledAtMs)}
                  </div>
                </div>
                <div className="py-3 sm:pl-5 space-y-0.5">
                  <div className="text-xs text-slate-400">Recovery Backup Codes</div>
                  <div
                    className={`font-mono font-semibold text-sm tabular-nums ${
                      backupRemaining <= 2 ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {backupRemaining} / 8 remaining
                  </div>
                </div>
              </div>

              {/* Institutional Enforcement Policies */}
              <div className="space-y-4">
                <div className="space-y-0.5">
                  <h4 className="font-display font-bold text-white text-sm sm:text-base">
                    Institutional Enforcement Scope
                  </h4>
                  <p className="text-xs text-slate-400">
                    Choose which sensitive operations require your Authenticator 6-digit code.
                  </p>
                </div>

                <div className="divide-y divide-slate-800/80 border-y border-slate-800/80">
                  <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-white">
                        Require Authenticator 2FA for All Withdrawals
                      </div>
                      <div className="text-xs text-slate-400">
                        Enforced on the server before locking funds or queueing any payout request. Prevents downgrade to email-only OTP.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftRequireWithdrawals}
                      onChange={(e) => setDraftRequireWithdrawals(e.target.checked)}
                      className="h-4 w-4 accent-emerald-500 rounded shrink-0"
                    />
                  </label>

                  <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-white">
                        Require Authenticator 2FA for Sensitive Account Changes
                      </div>
                      <div className="text-xs text-slate-400">
                        Protects account email updates, verified phone changes, and security policy edits.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftRequireSensitive}
                      onChange={(e) => setDraftRequireSensitive(e.target.checked)}
                      className="h-4 w-4 accent-emerald-500 rounded shrink-0"
                    />
                  </label>
                </div>

                {policyChanged && (
                  <form
                    onSubmit={handleSavePolicies}
                    className="p-4 rounded-xl bg-slate-900/90 border border-amber-500/40 flex flex-col sm:flex-row sm:items-end gap-3"
                  >
                    <div className="flex-1 space-y-1">
                      <label className="block text-xs font-semibold text-amber-200">
                        Enter Authenticator Code to Confirm Policy Change
                      </label>
                      <input
                        type="text"
                        inputMode="text"
                        maxLength={12}
                        required
                        value={policyCode}
                        onChange={(e) => setPolicyCode(e.target.value.slice(0, 12))}
                        placeholder="6-digit code or backup code"
                        className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-950 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="submit"
                        disabled={policyBusy || policyCode.trim().length < 6}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold"
                      >
                        {policyBusy ? 'Saving...' : 'Confirm & Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftRequireWithdrawals(currentRequireWithdrawals);
                          setDraftRequireSensitive(currentRequireSensitive);
                          setPolicyCode('');
                        }}
                        className="px-3 py-2 rounded-lg border border-slate-700 text-slate-300 text-xs font-semibold hover:bg-slate-800"
                      >
                        Reset
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Management Actions: Rotate Recovery Codes & Disable 2FA */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRegenPanel((v) => !v);
                      setShowDisablePanel(false);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
                    <span>Regenerate Backup Codes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowDisablePanel((v) => !v);
                      setShowRegenPanel(false);
                    }}
                    className="px-3.5 py-2 rounded-xl border border-red-500/35 bg-red-950/30 hover:bg-red-950/55 text-red-300 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ShieldOff className="w-3.5 h-3.5" />
                    <span>Disable 2FA</span>
                  </button>
                </div>

                {onOpenSecurityCenter && (
                  <button
                    type="button"
                    onClick={onOpenSecurityCenter}
                    className="text-xs font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-4 inline-flex items-center gap-1.5"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>Manage Withdrawal Whitelist &amp; Login History</span>
                  </button>
                )}
              </div>

              {/* Inline Regenerate Recovery Codes Panel */}
              {showRegenPanel && (
                <form
                  onSubmit={handleRegenerateCodes}
                  className="p-4 rounded-xl bg-slate-900/90 border border-sky-500/35 flex flex-col sm:flex-row sm:items-end gap-3"
                >
                  <div className="flex-1 space-y-1">
                    <label className="block text-xs font-semibold text-sky-200">
                      Enter Live 6-Digit Authenticator Code to Rotate All 8 Backup Codes
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={regenCode}
                      onChange={(e) => setRegenCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit code from app"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-950 font-mono text-sm text-white tracking-widest placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="submit"
                      disabled={regenBusy || regenCode.length !== 6}
                      className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold"
                    >
                      {regenBusy ? 'Rotating...' : 'Generate New Codes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowRegenPanel(false);
                        setRegenCode('');
                      }}
                      className="px-3 py-2 rounded-lg border border-slate-700 text-slate-300 text-xs font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Inline Disable 2FA Panel */}
              {showDisablePanel && (
                <form
                  onSubmit={handleDisableTotp}
                  className="p-4 rounded-xl bg-red-950/30 border border-red-500/40 space-y-3"
                >
                  <div className="flex items-start gap-2 text-xs text-red-200">
                    <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>
                      Disabling Google Authenticator removes hardware-app protection from your
                      withdrawals and account email/phone changes. Enter your current 6-digit code
                      or a recovery backup code to confirm.
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <input
                      type="text"
                      inputMode="text"
                      maxLength={12}
                      required
                      value={disableCode}
                      onChange={(e) => setDisableCode(e.target.value.slice(0, 12))}
                      placeholder="6-digit Authenticator or backup code"
                      className="flex-1 px-3.5 py-2 rounded-lg border border-red-500/40 bg-slate-950 font-mono text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-400"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="submit"
                        disabled={disableBusy || disableCode.trim().length < 6}
                        className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold"
                      >
                        {disableBusy ? 'Disabling...' : 'Confirm Disable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowDisablePanel(false);
                          setDisableCode('');
                        }}
                        className="px-3 py-2 rounded-lg border border-slate-700 text-slate-300 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Inactive State Guidance */}
          {!isEnabled && !setupData && (
            <div className="pt-4 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
              <div className="space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Withdrawal Protection</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Every payout request is cryptographically bound to the exact amount and wallet
                  address and verified on the server.
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
                  <span>Sensitive Profile Guard</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Blocks unauthorized changes to your login email address, verified phone number, or
                  security settings.
                </p>
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-white flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>Offline Recovery Codes</span>
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Receive 8 hashed, single-use backup codes upon enrollment in case your mobile
                  authenticator device is lost.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
