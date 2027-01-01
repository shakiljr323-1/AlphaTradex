import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { PuzzleSliderCaptchaModal } from './PuzzleSliderCaptchaModal';
import { useTheme } from '../context/ThemeContext';

export interface ForgotPasswordModalProps {
  isOpen: boolean;
  initialEmail?: string;
  onClose: () => void;
  onSendResetEmail: (email: string) => Promise<void>;
  logoUrl?: string;
  brandName?: string;
}

type ResetStep = 'input' | 'sending' | 'sent' | 'error';

const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[a-zA-Z]{2,24}$/;
const RESEND_COOLDOWN_SEC = 60;

const COMMON_DOMAIN_TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gnail.com': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outllok.com': 'outlook.com',
  'hotmial.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'iclod.com': 'icloud.com',
  'icloud.con': 'icloud.com',
};

function getSuggestedEmail(rawEmail: string): string | null {
  const clean = rawEmail.trim().toLowerCase();
  const atIndex = clean.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === clean.length - 1) return null;
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const fix = COMMON_DOMAIN_TYPOS[domain];
  return fix ? `${local}@${fix}` : null;
}

function maskEmailDisplay(rawEmail: string): string {
  const clean = rawEmail.trim().toLowerCase();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 1) return clean;
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  const visiblePrefix = local.slice(0, Math.min(2, local.length));
  const maskedLen = Math.max(2, Math.min(6, local.length - visiblePrefix.length));
  return `${visiblePrefix}${'*'.repeat(maskedLen)}@${domain}`;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  initialEmail = '',
  onClose,
  onSendResetEmail,
  logoUrl,
  brandName = 'ALPHATRDX',
}) => {
  const { isWhiteGlass } = useTheme();
  const [email, setEmail] = useState(initialEmail);
  const [touched, setTouched] = useState(false);
  const [step, setStep] = useState<ResetStep>('input');
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [cooldownSec, setCooldownSec] = useState(0);
  const [captchaOpen, setCaptchaOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);
  const onSendRef = useRef(onSendResetEmail);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onSendRef.current = onSendResetEmail;
  }, [onSendResetEmail]);

  // Reset form cleanly when modal opens
  useEffect(() => {
    if (!isOpen) {
      setCaptchaOpen(false);
      return;
    }
    setEmail((initialEmail || '').trim());
    setTouched(false);
    setStep('input');
    setErrorMsg('');
    setSubmittedEmail('');
    setCaptchaOpen(false);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, initialEmail]);

  // Close on Escape only when slider captcha overlay is not open
  useEffect(() => {
    if (!isOpen || captchaOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step !== 'sending') {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, captchaOpen, step]);

  // Live cooldown countdown timer
  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSec]);

  const cleanEmail = email.trim().toLowerCase();
  const isEmailValid = useMemo(
    () =>
      cleanEmail.length >= 5 &&
      cleanEmail.length <= 254 &&
      !/[\r\n]/.test(cleanEmail) &&
      EMAIL_PATTERN.test(cleanEmail),
    [cleanEmail]
  );

  const typoSuggestion = useMemo(() => getSuggestedEmail(email), [email]);

  const dispatchResetEmail = useCallback(async (targetEmail: string) => {
    setStep('sending');
    setErrorMsg('');
    setSubmittedEmail(targetEmail);

    try {
      await onSendRef.current(targetEmail);
      setStep('sent');
      setCooldownSec(RESEND_COOLDOWN_SEC);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';

      // Anti-enumeration safeguard: treat unknown email identically to success
      if (code === 'auth/user-not-found') {
        setStep('sent');
        setCooldownSec(RESEND_COOLDOWN_SEC);
        return;
      }

      if (code === 'auth/too-many-requests') {
        setErrorMsg(
          'Too many password reset requests were made recently. Please wait a few minutes before trying again.'
        );
        setCooldownSec(RESEND_COOLDOWN_SEC);
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('Please enter a valid email address format (for example, name@domain.com).');
      } else if (code === 'auth/network-request-failed') {
        setErrorMsg(
          'Unable to reach the authentication server. Check your internet connection and try again.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'Password reset is currently unavailable for this project. Please sign in with Google or contact support.'
        );
      } else {
        setErrorMsg(
          'We could not process your password reset request right now. Please try again shortly.'
        );
      }
      setStep('error');
    }
  }, []);

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setErrorMsg('');

    if (!isEmailValid) {
      setErrorMsg('Enter a valid registered email address to receive your reset link.');
      return;
    }

    if (cooldownSec > 0) {
      setErrorMsg(`Please wait ${cooldownSec}s before requesting another reset link.`);
      return;
    }

    setCaptchaOpen(true);
  };

  const handleResendClick = () => {
    if (cooldownSec > 0 || !submittedEmail) return;
    setCaptchaOpen(true);
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="atx-forgot-password-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && step !== 'sending' && !captchaOpen) {
            onCloseRef.current();
          }
        }}
        className={`fixed inset-0 z-[110] flex items-center justify-center p-4 backdrop-blur-md ${
          isWhiteGlass ? 'bg-slate-900/35' : 'bg-black/75'
        }`}
      >
        <div
          className={`relative w-full max-w-[440px] rounded-2xl overflow-hidden ${
            isWhiteGlass
              ? 'wg-neu-card border border-white/95 shadow-[0_28px_70px_rgba(71,85,105,0.28)]'
              : 'bg-[#141416]/95 border border-amber-400/25 shadow-[0_28px_80px_rgba(0,0,0,0.86),-6px_-6px_20px_rgba(255,255,255,0.03),inset_0_1px_0_rgba(254,243,199,0.12)]'
          }`}
        >
          {/* Sleek Gold Top Accent Border */}
          <div
            className="h-[3px] w-full"
            style={{
              background:
                step === 'sent'
                  ? 'linear-gradient(90deg, transparent 0%, #10B981 30%, #6EE7B7 50%, #10B981 70%, transparent 100%)'
                  : step === 'error'
                  ? 'linear-gradient(90deg, transparent 0%, #F43F5E 30%, #FDA4AF 50%, #F43F5E 70%, transparent 100%)'
                  : 'linear-gradient(90deg, transparent 0%, #D4AF37 22%, #F5B041 50%, #FDE68A 62%, #D4AF37 82%, transparent 100%)',
            }}
            aria-hidden="true"
          />

          <div className="p-6 space-y-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                  } ${
                    step === 'sent'
                      ? isWhiteGlass
                        ? 'text-emerald-700'
                        : 'text-emerald-400'
                      : isWhiteGlass
                      ? 'text-amber-700'
                      : 'text-amber-300'
                  }`}
                >
                  {step === 'sent' ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <KeyRound className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2
                    id="atx-forgot-password-title"
                    className={`font-display font-bold text-lg tracking-tight ${
                      isWhiteGlass ? 'text-slate-900' : 'text-white'
                    }`}
                  >
                    {step === 'sent' ? 'Check Your Email' : 'Reset Your Password'}
                  </h2>
                  <p
                    className={`text-xs mt-0.5 ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    {brandName} Account Recovery
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={step === 'sending'}
                onClick={() => onCloseRef.current()}
                aria-label="Close password reset modal"
                className={`w-9 h-9 rounded-lg flex items-center justify-center disabled:opacity-45 cursor-pointer shrink-0 ${
                  isWhiteGlass
                    ? 'wg-neu-button text-slate-600 hover:text-amber-700'
                    : 'neu-obsidian-button text-slate-400 hover:text-amber-300'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {step === 'sent' ? (
              /* Confirmation State (Anti-Enumeration Neutral Messaging) */
              <div className="space-y-4">
                <div
                  role="status"
                  aria-live="polite"
                  className={`p-4 rounded-xl border space-y-2 ${
                    isWhiteGlass
                      ? 'bg-emerald-50 border-emerald-300'
                      : 'bg-emerald-950/40 border-emerald-400/35'
                  }`}
                >
                  <p
                    className={`text-sm font-semibold ${
                      isWhiteGlass ? 'text-emerald-800' : 'text-emerald-200'
                    }`}
                  >
                    Reset link request received
                  </p>
                  <p
                    className={`text-xs leading-relaxed ${
                      isWhiteGlass ? 'text-slate-700' : 'text-slate-200/90'
                    }`}
                  >
                    If an account is registered with{' '}
                    <span
                      className={`font-mono font-semibold ${
                        isWhiteGlass ? 'text-emerald-800' : 'text-emerald-300'
                      }`}
                    >
                      {maskEmailDisplay(submittedEmail)}
                    </span>
                    , a secure Firebase password reset link has been sent.
                  </p>
                </div>

                <div
                  className={`rounded-xl p-4 space-y-2.5 text-xs ${
                    isWhiteGlass
                      ? 'wg-neu-inset text-slate-700'
                      : 'neu-obsidian-inset text-slate-300'
                  }`}
                >
                  <div
                    className={`font-semibold ${
                      isWhiteGlass ? 'text-amber-800' : 'text-amber-200'
                    }`}
                  >
                    Next steps
                  </div>
                  <div className="flex items-start gap-2">
                    <span
                      className={`font-mono shrink-0 ${
                        isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                      }`}
                    >
                      01.
                    </span>
                    <span>Open your inbox and look for the message from Firebase Auth.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span
                      className={`font-mono shrink-0 ${
                        isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                      }`}
                    >
                      02.
                    </span>
                    <span>Check your Spam or Promotions folder if it does not arrive within 2 minutes.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span
                      className={`font-mono shrink-0 ${
                        isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                      }`}
                    >
                      03.
                    </span>
                    <span>Use the link to verify your email and choose a strong new password.</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleResendClick}
                    disabled={cooldownSec > 0}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold disabled:cursor-not-allowed cursor-pointer ${
                      isWhiteGlass
                        ? 'text-amber-700 hover:text-amber-800 disabled:text-slate-400'
                        : 'text-amber-300 hover:text-amber-200 disabled:text-slate-400'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span className="tabular-nums">
                      {cooldownSec > 0 ? `Resend link in ${cooldownSec}s` : 'Resend reset link'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setStep('input');
                      setErrorMsg('');
                    }}
                    className={`text-xs font-medium cursor-pointer ${
                      isWhiteGlass
                        ? 'text-slate-600 hover:text-slate-900'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Use another email
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onCloseRef.current()}
                  className="w-full py-3.5 px-6 rounded-full neu-gold-button text-slate-950 text-xs font-bold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            ) : (
              /* Input / Sending / Error Form */
              <form onSubmit={handleRequestSubmit} className="space-y-4" noValidate>
                <p
                  className={`text-xs sm:text-sm leading-relaxed ${
                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                  }`}
                >
                  Enter the email address linked to your {brandName} account. After a quick puzzle check, we will send a verified reset link directly to your inbox.
                </p>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="atx-reset-email-input"
                      className={`text-xs font-semibold ${
                        isWhiteGlass ? 'text-slate-800' : 'text-slate-300'
                      }`}
                    >
                      Registered Email Address
                    </label>
                    {email.trim().length > 0 && (
                      <span
                        className={`text-[11px] font-medium inline-flex items-center gap-1 ${
                          isEmailValid
                            ? isWhiteGlass
                              ? 'text-emerald-700'
                              : 'text-emerald-400'
                            : isWhiteGlass
                            ? 'text-amber-700'
                            : 'text-amber-400'
                        }`}
                      >
                        {isEmailValid ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Valid format</span>
                          </>
                        ) : (
                          <span>Check email format</span>
                        )}
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <Mail
                      className={`pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 ${
                        isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                      }`}
                    />
                    <input
                      ref={inputRef}
                      id="atx-reset-email-input"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      maxLength={254}
                      disabled={step === 'sending'}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (step === 'error') {
                          setStep('input');
                          setErrorMsg('');
                        }
                      }}
                      onBlur={() => setTouched(true)}
                      placeholder="you@domain.com"
                      aria-invalid={touched && !isEmailValid}
                      className={`w-full pl-10 pr-4 py-3 rounded-xl text-sm focus:outline-none focus:ring-2 transition-all ${
                        isWhiteGlass
                          ? 'wg-input'
                          : 'neu-obsidian-inset text-amber-50 placeholder:text-slate-500'
                      } ${
                        touched && !isEmailValid
                          ? 'border-rose-500/70 focus:ring-rose-500/40'
                          : isEmailValid
                          ? 'border-emerald-500/60 focus:ring-emerald-400/35'
                          : 'focus:ring-amber-400/50 focus:border-amber-400/65'
                      }`}
                    />
                  </div>

                  {/* Typo Detection Suggestion */}
                  {typoSuggestion && typoSuggestion !== cleanEmail && (
                    <div
                      className={`flex items-center justify-between gap-2 text-[11px] rounded-lg px-3 py-1.5 border ${
                        isWhiteGlass
                          ? 'text-amber-900 bg-amber-50 border-amber-300'
                          : 'text-amber-300 bg-amber-950/35 border-amber-400/25'
                      }`}
                    >
                      <span>
                        Did you mean <strong className="font-mono">{typoSuggestion}</strong>?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEmail(typoSuggestion);
                          setTouched(true);
                        }}
                        className={`font-semibold underline underline-offset-2 cursor-pointer shrink-0 ${
                          isWhiteGlass ? 'hover:text-amber-950' : 'hover:text-amber-200'
                        }`}
                      >
                        Fix
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Inline Error Feedback */}
                {(errorMsg || (touched && !isEmailValid && email.trim().length > 0)) && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    className={`flex items-start gap-2 p-3 rounded-xl border text-xs leading-relaxed ${
                      isWhiteGlass
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : 'bg-rose-950/45 border-rose-500/45 text-rose-200'
                    }`}
                  >
                    <AlertCircle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isWhiteGlass ? 'text-rose-600' : 'text-rose-400'
                      }`}
                    />
                    <span>
                      {errorMsg || 'Please enter a valid email address (for example, name@domain.com).'}
                    </span>
                  </div>
                )}

                {/* Security Assurance Note */}
                <div
                  className={`flex items-start gap-2 text-[11px] leading-relaxed pt-1 ${
                    isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                  }`}
                >
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  />
                  <span>
                    For your privacy, we never disclose whether an email is registered. Reset links expire automatically after use.
                  </span>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={step === 'sending'}
                    onClick={() => onCloseRef.current()}
                    className={`px-5 py-3.5 rounded-full text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      isWhiteGlass
                        ? 'wg-neu-button text-slate-700 hover:text-amber-800'
                        : 'neu-obsidian-button text-slate-200 hover:text-amber-300'
                    }`}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={step === 'sending' || cooldownSec > 0}
                    className="flex-1 py-3.5 px-5 rounded-full neu-gold-button disabled:opacity-60 text-slate-950 text-xs font-bold uppercase tracking-[0.14em] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {step === 'sending' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Sending Link...</span>
                      </>
                    ) : cooldownSec > 0 ? (
                      <span className="tabular-nums">Wait {cooldownSec}s</span>
                    ) : (
                      <>
                        <span>Verify &amp; Send Link</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Human Verification Gate Before Dispatching Reset Email */}
      <PuzzleSliderCaptchaModal
        isOpen={captchaOpen}
        onClose={() => setCaptchaOpen(false)}
        onSuccess={() => {
          setCaptchaOpen(false);
          const target = submittedEmail && step === 'sent' ? submittedEmail : cleanEmail;
          void dispatchResetEmail(target);
        }}
        logoUrl={logoUrl}
        brandName={brandName}
        title="Verify before sending reset link"
      />
    </>
  );
};
