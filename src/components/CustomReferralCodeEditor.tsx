import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Pencil,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import {
  REFERRAL_CODE_MAX_LENGTH,
  REFERRAL_CODE_MIN_LENGTH,
  sanitizeReferralCodeInput,
  validateCustomReferralCode,
} from '../utils/referralCode';

interface CustomReferralCodeEditorProps {
  currentCode: string;
  excludeUid?: string;
  theme?: 'dark' | 'light';
  compact?: boolean;
  onCheckAvailability: (
    code: string,
    excludeUid?: string
  ) => Promise<{ available: boolean; normalized: string; error?: string }>;
  onSaveCode: (newCode: string) => Promise<string>;
  onCancel: () => void;
  onSuccess?: (savedCode: string) => void;
}

export const CustomReferralCodeEditor: React.FC<CustomReferralCodeEditorProps> = ({
  currentCode,
  excludeUid,
  theme = 'dark',
  compact = false,
  onCheckAvailability,
  onSaveCode,
  onCancel,
  onSuccess,
}) => {
  const [draft, setDraft] = useState<string>(sanitizeReferralCodeInput(currentCode));
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'available' | 'taken' | 'invalid' | 'same'>('same');
  const [message, setMessage] = useState<string>('');

  const cleanCurrent = currentCode.trim().toUpperCase();

  useEffect(() => {
    const normalized = sanitizeReferralCodeInput(draft);
    if (!normalized) {
      setStatus('invalid');
      setMessage(`Enter ${REFERRAL_CODE_MIN_LENGTH}–${REFERRAL_CODE_MAX_LENGTH} letters or numbers (A–Z, 0–9).`);
      setChecking(false);
      return;
    }

    const validation = validateCustomReferralCode(normalized);
    if (!validation.valid) {
      setStatus('invalid');
      setMessage(validation.error || 'Invalid referral code format.');
      setChecking(false);
      return;
    }

    if (normalized === cleanCurrent) {
      setStatus('same');
      setMessage('This is your current active referral code.');
      setChecking(false);
      return;
    }

    let cancelled = false;
    setChecking(true);
    setStatus('idle');
    setMessage('Checking availability...');

    const timer = window.setTimeout(async () => {
      try {
        const result = await onCheckAvailability(normalized, excludeUid);
        if (cancelled) return;
        if (result.available) {
          setStatus('available');
          setMessage(`Code "${result.normalized}" is available!`);
        } else {
          setStatus('taken');
          setMessage(result.error || 'This referral code is already taken. Please try another.');
        }
      } catch (err) {
        if (cancelled) return;
        setStatus('taken');
        setMessage(err instanceof Error ? err.message : 'Unable to verify referral code right now.');
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [draft, cleanCurrent, excludeUid, onCheckAvailability]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateCustomReferralCode(draft);
    if (!validation.valid) {
      setStatus('invalid');
      setMessage(validation.error || 'Invalid referral code.');
      return;
    }
    if (validation.normalized === cleanCurrent) {
      onCancel();
      return;
    }
    setSaving(true);
    setMessage('');
    try {
      const check = await onCheckAvailability(validation.normalized, excludeUid);
      if (!check.available) {
        setStatus('taken');
        setMessage(check.error || 'This referral code is already taken. Please try another.');
        setSaving(false);
        return;
      }
      const savedCode = await onSaveCode(validation.normalized);
      onSuccess?.(savedCode);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      setStatus('taken');
      setMessage(errMsg);
    } finally {
      setSaving(false);
    }
  };

  const isDark = theme === 'dark';
  const canSave = !saving && !checking && (status === 'available' || status === 'idle') && draft.length >= REFERRAL_CODE_MIN_LENGTH && draft !== cleanCurrent;

  return (
    <form
      onSubmit={handleSubmit}
      className={`rounded-xl border transition-all ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      } ${
        isDark
          ? 'bg-slate-950/90 border-orange-500/40 shadow-lg shadow-orange-500/5'
          : 'bg-white border-orange-300 shadow-sm'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className={`w-3.5 h-3.5 ${isDark ? 'text-orange-400' : 'text-orange-600'}`} />
          <span
            className={`text-xs font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}
          >
            Customize Referral Code
          </span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className={`p-1 rounded-md transition-colors ${
            isDark
              ? 'text-slate-400 hover:text-white hover:bg-slate-800'
              : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
          }`}
          aria-label="Close referral code editor"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={draft}
            maxLength={REFERRAL_CODE_MAX_LENGTH}
            autoFocus
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="e.g. ALPHA2026"
            onChange={(e) => setDraft(sanitizeReferralCodeInput(e.target.value))}
            className={`w-full px-3 py-2 pr-14 rounded-lg border font-mono text-sm font-bold tracking-wider uppercase focus:outline-none ${
              isDark
                ? 'bg-slate-900 border-slate-700 text-white placeholder-slate-500 focus:border-orange-500'
                : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-orange-500'
            }`}
          />
          <span
            className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {draft.length}/{REFERRAL_CODE_MAX_LENGTH}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="submit"
            disabled={!canSave}
            className="px-3.5 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-colors"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{saving ? 'Saving...' : 'Save Code'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
              isDark
                ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300'
                : 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Live preview & availability status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0">
          {checking ? (
            <>
              <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
              <span className={isDark ? 'text-sky-300' : 'text-sky-700'}>{message}</span>
            </>
          ) : status === 'available' ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className={isDark ? 'text-emerald-300 font-medium' : 'text-emerald-700 font-medium'}>
                {message}
              </span>
            </>
          ) : status === 'taken' || status === 'invalid' ? (
            <>
              <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
              <span className={isDark ? 'text-red-300 font-medium' : 'text-red-600 font-medium'}>
                {message}
              </span>
            </>
          ) : (
            <>
              <Check className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
              <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>{message}</span>
            </>
          )}
        </div>

        <span className={`font-mono text-[10px] shrink-0 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
          4–12 chars · A–Z, 0–9 · Existing team preserved
        </span>
      </div>
    </form>
  );
};

export { Pencil };
