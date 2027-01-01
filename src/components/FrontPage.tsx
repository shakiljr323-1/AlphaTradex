import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Award,
  Bot,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Cpu,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck,
  Globe,
  IdCard,
  Layers,
  Lock,
  Newspaper,
  Phone,
  PlayCircle,
  Rocket,
  Shield,
  ShieldCheck,
  Star,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import { usePlatform } from '../context/PlatformContext';
import { useTheme } from '../context/ThemeContext';
import {
  COUNTRY_PHONE_OPTIONS,
  getCountryByCode,
  normalizeRemainingPhoneDigits,
  validateCountryPhoneNumber,
} from '../constants/countries';
import { resolveExchangerNavBadge } from '../constants/exchangerAssets';
import {
  confirmFirebasePhoneOtp,
  formatPhoneAuthError,
  sanitizeAuthErrorMessage,
  sendFirebasePhoneOtp,
} from '../lib/firebase';
import { IdType, NavSection } from '../types/platform';
import { compressImageToDataUrl, isWeekendDate } from '../utils/investmentMath';
import { AlphatradexCoinHub, BannerAdSlot } from './AlphatradexCoinHub';
import { ForexMarketView } from './ForexMarketView';
import { ForexNewsHub } from './ForexNewsHub';
import { HomepageFaqAccordion } from './HomepageFaqAccordion';
import { HowItWorksGuideModule } from './HowItWorksGuideModule';
import { AlphatradexLogo3D } from './AlphatradexLogo3D';
import { TermsAgreementCheckbox, TermsAndConditionsView } from './TermsAndConditionsView';
import { MemeLaunchpadView } from './MemeLaunchpadView';
import { BoosterEngineView } from './BoosterEngineView';
import { BoosterWalkthroughMotion } from './BoosterWalkthroughMotion';
import { PlatformRoadmapView } from './PlatformRoadmapView';
import { CorporateRoadmapSection } from './CorporateRoadmapSection';
import { MultiCurrencyExchangerView } from './MultiCurrencyExchangerView';
import { VirtualCardsEcosystemSection } from './VirtualCardsEcosystemSection';
import { ActiveNodePackagesSection, UpcomingFuturesBoard } from './MidnightLaunchSections';
import { NeumorphicIdentityGate } from './NeumorphicIdentityGate';
import { PuzzleSliderCaptchaModal } from './PuzzleSliderCaptchaModal';
import { ForgotPasswordModal } from './ForgotPasswordModal';

interface FrontPageProps {
  activeSection: NavSection;
  onSelectSection: (s: NavSection) => void;
  authMode: 'signin' | 'signup';
  setAuthMode: (mode: 'signin' | 'signup') => void;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  authGateNotice?: string | null;
  onClearAuthNotice?: () => void;
  onOpenDashboard?: (
    targetNav?: 'dashboard' | 'forex-market' | 'pump-fun' | 'meme-launchpad' | 'booster'
  ) => void;
}

export const FrontPage: React.FC<FrontPageProps> = ({
  activeSection,
  onSelectSection,
  authMode,
  setAuthMode,
  onOpenAuth,
  authGateNotice,
  onClearAuthNotice,
  onOpenDashboard,
}) => {
  const {
    authUser,
    userProfile,
    platformConfig,
    signInWithGoogle,
    signInWithEmail,
    sendPasswordReset,
    signUpWithKyc,
  } = usePlatform();
  const { isWhiteGlass } = useTheme();

  // Dedicated Auth form states (rendered ONLY when activeSection === 'auth')
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [selectedCountryCode, setSelectedCountryCode] = useState('BD');
  const [phoneRemainingDigits, setPhoneRemainingDigits] = useState('');
  const [phoneOtpStep, setPhoneOtpStep] = useState<'idle' | 'sent' | 'verified' | 'failed'>('idle');
  const [phoneOtpCode, setPhoneOtpCode] = useState('');
  const [phoneVerifyBusy, setPhoneVerifyBusy] = useState(false);
  const [phoneStatusMsg, setPhoneStatusMsg] = useState<{
    type: 'ok' | 'err' | 'info';
    text: string;
  } | null>(null);
  const [verifiedPhoneE164, setVerifiedPhoneE164] = useState('');
  const phoneConfirmRef = useRef<ConfirmationResult | null>(null);
  const phoneRecaptchaRef = useRef<HTMLDivElement | null>(null);
  const phoneRecaptchaClearRef = useRef<(() => void) | null>(null);
  const [idType, setIdType] = useState<IdType>('NID');
  const [idNumber, setIdNumber] = useState('');
  const [idPhotoData, setIdPhotoData] = useState('');
  const [portraitPhotoData, setPortraitPhotoData] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [providerNotEnabled, setProviderNotEnabled] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [signupStep, setSignupStep] = useState<1 | 2 | 3>(1);
  const [showInlineGoogleTerms, setShowInlineGoogleTerms] = useState(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [captchaAction, setCaptchaAction] = useState<'signin' | 'signup' | null>(null);
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [vaultFocus, setVaultFocus] = useState<'ai_vaults' | 'forex_copy' | 'coin_mining' | 'custody_mlm'>(() => {
    const saved = localStorage.getItem('vtv_onboarding_focus');
    if (saved === 'forex_copy' || saved === 'coin_mining' || saved === 'custody_mlm') return saved;
    return 'ai_vaults';
  });
  const [preferredNetwork, setPreferredNetwork] = useState<'USDT TRC20' | 'USDT ERC20' | 'Solana SOL'>(() => {
    const saved = localStorage.getItem('vtv_preferred_network');
    if (saved === 'USDT ERC20' || saved === 'Solana SOL') return saved;
    return 'USDT TRC20';
  });

  useEffect(() => {
    localStorage.setItem('vtv_onboarding_focus', vaultFocus);
  }, [vaultFocus]);

  useEffect(() => {
    localStorage.setItem('vtv_preferred_network', preferredNetwork);
  }, [preferredNetwork]);

  useEffect(() => {
    setSignupStep(1);
    setShowInlineGoogleTerms(false);
  }, [authMode]);

  const selectedCountry = useMemo(
    () => getCountryByCode(selectedCountryCode),
    [selectedCountryCode]
  );
  const phoneValidation = useMemo(
    () => validateCountryPhoneNumber(selectedCountry, phoneRemainingDigits),
    [selectedCountry, phoneRemainingDigits]
  );
  const isCurrentPhoneVerified =
    phoneOtpStep === 'verified' &&
    Boolean(verifiedPhoneE164) &&
    verifiedPhoneE164 === phoneValidation.fullNumber;

  // Dedicated Page interactive states
  const [copiedMint, setCopiedMint] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('pro');
  const [simL1Volume, setSimL1Volume] = useState<string>('2500');
  const [simL2Volume, setSimL2Volume] = useState<string>('4000');
  const [simL3Volume, setSimL3Volume] = useState<string>('6500');

  const idFileRef = useRef<HTMLInputElement | null>(null);
  const portraitFileRef = useRef<HTMLInputElement | null>(null);

  // Capture ?ref= from URL automatically
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) {
      setReferralCode(ref.trim().toUpperCase());
      localStorage.setItem('vtv_pending_ref', ref.trim().toUpperCase());
    }
  }, []);

  const isWeekend = isWeekendDate(new Date());

  const selectedPlan = useMemo(
    () =>
      platformConfig.packages.find((p) => p.id === selectedPlanId) ||
      platformConfig.packages[0],
    [platformConfig.packages, selectedPlanId]
  );

  const l1Commission =
    ((Number(simL1Volume) || 0) * platformConfig.mlmRates.level1) / 100;
  const l2Commission =
    ((Number(simL2Volume) || 0) * platformConfig.mlmRates.level2) / 100;
  const l3Commission =
    ((Number(simL3Volume) || 0) * platformConfig.mlmRates.level3) / 100;
  const totalSimCommission = l1Commission + l2Commission + l3Commission;

  const handleCopyMint = () => {
    navigator.clipboard?.writeText(platformConfig.pumpFunToken.mintAddress)?.catch(() => {});
    setCopiedMint(true);
    setTimeout(() => setCopiedMint(false), 1800);
  };

  const handlePhotoUpload = async (
    file: File | undefined,
    setter: (dataUrl: string) => void
  ) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file, 480, 0.65);
      setter(compressed);
    } catch {
      setErrorMsg('Unable to process the selected image. Please choose a valid JPG or PNG.');
    }
  };

  const executeSignIn = async () => {
    setErrorMsg('');
    setProviderNotEnabled(false);
    setSuccessMsg('');
    setSubmitting(true);
    try {
      await signInWithEmail(loginEmail, loginPassword);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderNotEnabled(true);
        setErrorMsg(
          'Email/Password sign-in is currently unavailable. Please use "Continue with Google" below for instant access.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setErrorMsg('Invalid email or password. Please verify your credentials or sign in with Google.');
      } else {
        setErrorMsg((err as Error)?.message || 'Sign in failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setProviderNotEnabled(false);
    setSuccessMsg('');
    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg('Please enter your email and password.');
      return;
    }
    setCaptchaAction('signin');
  };

  const handleSendPhoneOtp = async () => {
    setPhoneStatusMsg(null);
    if (!phoneValidation.valid) {
      setPhoneStatusMsg({
        type: 'err',
        text: phoneValidation.error || 'Enter a valid phone number first.',
      });
      return;
    }
    if (!phoneRecaptchaRef.current) {
      setPhoneStatusMsg({
        type: 'err',
        text: 'Phone verification container is not ready. Please try again.',
      });
      return;
    }

    phoneRecaptchaClearRef.current?.();
    phoneRecaptchaClearRef.current = null;
    setPhoneVerifyBusy(true);
    try {
      const { confirmation, clearRecaptcha } = await sendFirebasePhoneOtp(
        phoneValidation.fullNumber,
        phoneRecaptchaRef.current
      );
      phoneRecaptchaClearRef.current = clearRecaptcha;
      phoneConfirmRef.current = confirmation;
      setPhoneOtpStep('sent');
      setPhoneOtpCode('');
      setPhoneStatusMsg({
        type: 'info',
        text: `6-digit SMS verification code sent to ${phoneValidation.fullNumber}. Enter the code below.`,
      });
    } catch (err: unknown) {
      const formatted = formatPhoneAuthError(err);
      console.error('[Sign Up KYC SMS OTP Error]', {
        code: formatted.code,
        phone: phoneValidation.fullNumber,
        country: selectedCountry.code,
        hostname: typeof window !== 'undefined' ? window.location.hostname : '',
        rawMessage: err instanceof Error ? err.message : String(err),
        error: err,
      });
      phoneConfirmRef.current = null;
      setPhoneOtpStep('failed');
      setPhoneStatusMsg({
        type: 'err',
        text: `SMS failed for ${phoneValidation.fullNumber}: ${formatted.message}`,
      });
    } finally {
      setPhoneVerifyBusy(false);
    }
  };

  const handleConfirmPhoneOtp = async () => {
    if (!phoneConfirmRef.current) return;
    if (phoneOtpCode.trim().length < 4) {
      setPhoneStatusMsg({
        type: 'err',
        text: 'Enter the 6-digit SMS code sent to your phone.',
      });
      return;
    }
    setPhoneVerifyBusy(true);
    setPhoneStatusMsg(null);
    try {
      const ok = await confirmFirebasePhoneOtp(
        phoneConfirmRef.current,
        phoneOtpCode,
        phoneValidation.fullNumber
      );
      if (ok) {
        setVerifiedPhoneE164(phoneValidation.fullNumber);
        setPhoneOtpStep('verified');
        setPhoneStatusMsg({
          type: 'ok',
          text: `Phone number ${phoneValidation.fullNumber} verified successfully.`,
        });
      } else {
        setPhoneStatusMsg({
          type: 'err',
          text: 'Verification mismatch. Please request a fresh OTP code.',
        });
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/invalid-verification-code') {
        setPhoneStatusMsg({
          type: 'err',
          text: 'Invalid OTP code. Check the SMS code and try again.',
        });
      } else if (code === 'auth/code-expired') {
        setPhoneStatusMsg({
          type: 'err',
          text: 'OTP code expired. Click "Resend Code" to receive a new SMS.',
        });
      } else {
        setPhoneStatusMsg({
          type: 'err',
          text: (err as Error)?.message || 'OTP confirmation failed.',
        });
      }
    } finally {
      setPhoneVerifyBusy(false);
    }
  };

  const handleNextSignupStep = () => {
    setErrorMsg('');
    setProviderNotEnabled(false);
    setShowInlineGoogleTerms(false);

    if (signupStep === 1) {
      if (!fullName.trim() || fullName.trim().length < 2) {
        setErrorMsg('Please enter your full legal name as shown on your ID document.');
        return;
      }
      if (!regEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
        setErrorMsg('Please enter a valid email address.');
        return;
      }
      if (regPassword.length < 6) {
        setErrorMsg('Please create a password with at least 6 characters.');
        return;
      }
      setSignupStep(2);
      return;
    }

    if (signupStep === 2) {
      if (!phoneValidation.valid) {
        setErrorMsg(phoneValidation.error || 'Please select your country and enter a valid phone number.');
        return;
      }
      setSignupStep(3);
    }
  };

  const executeSignUp = async () => {
    setSubmitting(true);
    try {
      const result = await signUpWithKyc({
        email: regEmail,
        password: regPassword,
        fullName,
        referralCode,
        idType,
        idNumber,
        idPhotoData,
        portraitPhotoData,
        countryCode: selectedCountry.code,
        countryName: selectedCountry.name,
        phoneDialPrefix: selectedCountry.dialPrefix,
        phoneNumber: phoneValidation.fullNumber,
        phoneVerified: isCurrentPhoneVerified,
      });
      if (result.needsEmailVerification) {
        setSuccessMsg(
          'Registration created! A verification email has been sent to your inbox. Verify your email to activate your Vault.'
        );
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setProviderNotEnabled(true);
        setErrorMsg(
          'Email/Password registration is currently unavailable. Click "Continue with Google" below to enter immediately—your KYC details from this form will be saved automatically.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setSignupStep(1);
        setErrorMsg('This email is already registered. Switch to Sign In or use Continue with Google.');
      } else {
        setErrorMsg((err as Error)?.message || 'Registration failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setProviderNotEnabled(false);
    setSuccessMsg('');

    if (!fullName.trim() || !regEmail.trim() || regPassword.length < 6) {
      setSignupStep(1);
      setErrorMsg('Please complete all required account credentials on Step 1.');
      return;
    }
    if (!phoneValidation.valid) {
      setSignupStep(2);
      setErrorMsg(phoneValidation.error || 'Please enter a valid Country and Phone Number on Step 2.');
      return;
    }
    if (!idNumber.trim()) {
      setErrorMsg('Please enter your Identity Document number.');
      return;
    }
    if (!idPhotoData || !portraitPhotoData) {
      setErrorMsg('Please upload both your Identity Document Photo and Client Portrait Photo for KYC.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg(
        'Please read and agree to the Terms & Conditions and Privacy Policy before registering.'
      );
      return;
    }

    setCaptchaAction('signup');
  };

  const handleGoogleAuth = async () => {
    setErrorMsg('');
    setProviderNotEnabled(false);
    setSuccessMsg('');
    if (authMode === 'signup' && !acceptedTerms) {
      setShowInlineGoogleTerms(true);
      setErrorMsg(
        'Please check the Terms & Conditions agreement below before continuing with Google registration.'
      );
      return;
    }
    setShowInlineGoogleTerms(false);
    setSubmitting(true);
    try {
      const hasPhone = phoneValidation.valid;
      const kycDraft =
        authMode === 'signup' && (fullName.trim() || idNumber.trim() || hasPhone)
          ? {
              fullName,
              referralCode,
              idType,
              idNumber,
              idPhotoData,
              portraitPhotoData,
              countryCode: selectedCountry.code,
              countryName: selectedCountry.name,
              phoneDialPrefix: selectedCountry.dialPrefix,
              ...(hasPhone
                ? {
                    phoneNumber: phoneValidation.fullNumber,
                    phoneVerified: isCurrentPhoneVerified,
                  }
                : {}),
            }
          : undefined;
      await signInWithGoogle(referralCode, kycDraft);
    } catch (err: unknown) {
      setErrorMsg(
        sanitizeAuthErrorMessage(err, 'Google authentication could not be completed. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openPortalOrAuth = (
    targetDash: 'dashboard' | 'forex-market' | 'pump-fun' = 'dashboard',
    preferredAuth: 'signin' | 'signup' = 'signup'
  ) => {
    if (authUser && onOpenDashboard) {
      onOpenDashboard(targetDash);
    } else {
      onOpenAuth(preferredAuth);
    }
  };

  const idLabel =
    idType === 'NID'
      ? 'National ID (NID) Number *'
      : idType === 'Passport'
      ? 'Passport Number *'
      : 'Driving License Number *';

  const idPlaceholder =
    idType === 'NID'
      ? 'Enter 10-17 digit NID number'
      : idType === 'Passport'
      ? 'Enter passport document number'
      : 'Enter driving license number';

  // ============================================================================
  // DEDICATED VIEW: AUTHENTICATION (ONLY rendered when activeSection === 'auth')
  // ============================================================================
  if (activeSection === 'auth') {
    const isSignUpMode = authMode === 'signup';
    const signupStepsMeta: { step: 1 | 2 | 3; label: string; subtitle: string }[] = [
      { step: 1, label: '01. Account', subtitle: 'Name & Credentials' },
      { step: 2, label: '02. Phone', subtitle: 'Country & Verification' },
      { step: 3, label: '03. Identity KYC', subtitle: 'ID & Activation' },
    ];

    const focusMeta: Record<typeof vaultFocus, string> = {
      ai_vaults: 'AI Trading Vaults',
      forex_copy: 'Forex Copy Trade',
      coin_mining: 'ATX Coin Mining',
      custody_mlm: 'Custody & Referrals',
    };

    const regPasswordScore =
      (regPassword.length >= 6 ? 1 : 0) +
      (/[A-Z]/.test(regPassword) && /[a-z]/.test(regPassword) ? 1 : 0) +
      (/\d|[^A-Za-z0-9]/.test(regPassword) ? 1 : 0);

    const neuInputClass = isWhiteGlass
      ? 'w-full px-3.5 py-2.5 rounded-xl wg-input text-sm transition-all'
      : 'w-full px-3.5 py-2.5 rounded-xl neu-obsidian-inset text-sm text-amber-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/55 focus:border-amber-400/55 transition-all';

    return (
      <div className="relative min-h-[calc(100vh-8rem)] font-portal">
        {/* Radial Spotlight Backdrop */}
        <div
          aria-hidden="true"
          className={`fixed inset-0 pointer-events-none z-0 ${
            isWhiteGlass ? 'white-glass-backdrop' : 'obsidian-spotlight-canvas'
          }`}
        />
        <div
          aria-hidden="true"
          className={`fixed top-20 left-1/2 -translate-x-1/2 w-[620px] h-[360px] rounded-full pointer-events-none z-0 blur-3xl ${
            isWhiteGlass ? 'opacity-25' : 'opacity-35'
          }`}
          style={{
            background: isWhiteGlass
              ? 'radial-gradient(circle, rgba(245, 158, 11, 0.2) 0%, rgba(186, 230, 253, 0.16) 48%, transparent 74%)'
              : 'radial-gradient(circle, rgba(245, 158, 11, 0.22) 0%, rgba(251, 191, 36, 0.05) 48%, transparent 74%)',
          }}
        />

        <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-12 lg:pt-8 lg:pb-16 space-y-6">
          {/* Top Navigation Bar Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectSection('home')}
              className={`inline-flex items-center gap-2 text-xs font-semibold px-4 py-2 rounded-full cursor-pointer ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-800 hover:text-amber-700'
                  : 'neu-obsidian-button text-amber-200 hover:text-white'
              }`}
            >
              <ArrowLeft
                className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-amber-600' : 'text-amber-400'}`}
              />
              <span>Back to Home Overview</span>
            </button>
            <span
              className={`text-xs font-mono font-semibold tracking-wide ${
                isWhiteGlass ? 'text-amber-700' : 'text-amber-300/90'
              }`}
            >
              {isSignUpMode
                ? `Step ${signupStep} of 3 · Sovereign KYC Onboarding`
                : `${platformConfig.companyName} · Vault Access`}
            </span>
          </div>

          {/* Main Sculpted 3D Neumorphic Container */}
          <div
            className={`relative overflow-hidden rounded-3xl p-6 sm:p-8 lg:p-10 ${
              isWhiteGlass ? 'wg-neu-card' : 'neu-obsidian-card'
            }`}
          >
            {authUser && onOpenDashboard ? (
              <div className="max-w-xl mx-auto space-y-6 py-2">
                <div
                  className={`flex items-center justify-between gap-3 pb-4 border-b ${
                    isWhiteGlass ? 'border-slate-300/70' : 'border-white/[0.07]'
                  }`}
                >
                  <div className="space-y-1">
                    <div
                      className={`text-[11px] font-semibold uppercase tracking-[0.22em] ${
                        isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                      }`}
                    >
                      AUTHENTICATED SESSION
                    </div>
                    <h1
                      className={`font-bold text-2xl leading-tight tracking-tight ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      Active Vault Session
                    </h1>
                    <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                      Signed in as{' '}
                      <strong className={isWhiteGlass ? 'text-amber-800' : 'text-amber-200'}>
                        {userProfile?.fullName || authUser.email}
                      </strong>
                      {userProfile?.handle ? ` · ${userProfile.handle}` : ''}
                    </p>
                  </div>
                  <AlphatradexLogo3D variant="mark" size="md" companyName={platformConfig.companyName} />
                </div>

                {userProfile && (
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div
                      className={`p-4 rounded-2xl ${
                        isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                      }`}
                    >
                      <div
                        className={`uppercase tracking-wider text-[10px] ${
                          isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        Deposit Wallet
                      </div>
                      <div
                        className={`font-mono font-bold text-xl tabular-nums mt-1 ${
                          isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                        }`}
                      >
                        ${userProfile.usdBalance.toFixed(2)}
                      </div>
                    </div>
                    <div
                      className={`p-4 rounded-2xl ${
                        isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                      }`}
                    >
                      <div
                        className={`uppercase tracking-wider text-[10px] ${
                          isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        Income Wallet
                      </div>
                      <div
                        className={`font-mono font-bold text-xl tabular-nums mt-1 ${
                          isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                        }`}
                      >
                        ${userProfile.profitBalance.toFixed(2)}
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => onOpenDashboard('dashboard')}
                    className={`w-full py-3.5 px-5 rounded-full text-slate-950 text-xs font-bold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 cursor-pointer ${
                      isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                    }`}
                  >
                    <span>Return to Vault Dashboard</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDashboard('forex-market')}
                    className={`w-full py-3.5 px-5 rounded-full text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center justify-center gap-2 cursor-pointer ${
                      isWhiteGlass
                        ? 'wg-neu-button text-slate-800 hover:text-amber-700'
                        : 'neu-obsidian-button text-slate-100 hover:text-amber-300'
                    }`}
                  >
                    <Globe
                      className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-600' : 'text-amber-400'}`}
                    />
                    <span>Open Forex WebTerminal &amp; Copy Trade</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  {/* LEFT COLUMN: Sculpted 3D Neumorphic Padlock & Security Tile */}
                  <div className="lg:col-span-5 space-y-5">
                    <div
                      className={`rounded-3xl p-6 flex flex-col justify-between relative overflow-hidden min-h-[320px] lg:min-h-[430px] select-none ${
                        isWhiteGlass ? 'wg-neu-tile' : 'neu-obsidian-tile'
                      }`}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: isWhiteGlass
                            ? 'radial-gradient(circle at 50% 44%, rgba(251, 191, 36, 0.14) 0%, rgba(245, 158, 11, 0.03) 45%, transparent 72%)'
                            : 'radial-gradient(circle at 50% 44%, rgba(251, 191, 36, 0.13) 0%, rgba(245, 158, 11, 0.03) 45%, transparent 72%)',
                        }}
                      />

                      <div
                        className={`relative z-10 flex items-center justify-between text-[10px] font-mono tracking-[0.18em] uppercase ${
                          isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        <span>{isSignUpMode ? 'KYC CUSTODY' : 'VAULT ACCESS'}</span>
                        <span className={isWhiteGlass ? 'text-amber-700 font-semibold' : 'text-amber-400/90'}>
                          ALPHATRDX.COM
                        </span>
                      </div>

                      {/* Sculpted 3D Metallic-Obsidian & Brushed-Gold Padlock Emblem */}
                      <div className="relative z-10 flex flex-col items-center justify-center my-4">
                        <svg
                          viewBox="0 0 220 220"
                          className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-[0_18px_28px_rgba(0,0,0,0.85)]"
                          role="img"
                          aria-label="ALPHATRDX 3D Security Padlock"
                        >
                          <defs>
                            <linearGradient id="authShackleMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="#FDE68A" />
                              <stop offset="30%" stopColor="#D97706" />
                              <stop offset="55%" stopColor="#475569" />
                              <stop offset="80%" stopColor="#1E2433" />
                              <stop offset="100%" stopColor="#FBBF24" />
                            </linearGradient>
                            <linearGradient id="authLockBody" x1="12%" y1="8%" x2="88%" y2="94%">
                              <stop offset="0%" stopColor="#262C3D" />
                              <stop offset="32%" stopColor="#161A24" />
                              <stop offset="72%" stopColor="#10131C" />
                              <stop offset="100%" stopColor="#090B10" />
                            </linearGradient>
                            <linearGradient id="authGoldRim" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="rgba(253,230,138,0.65)" />
                              <stop offset="45%" stopColor="rgba(245,158,11,0.22)" />
                              <stop offset="100%" stopColor="rgba(255,255,255,0.08)" />
                            </linearGradient>
                            <radialGradient id="authLedHalo" cx="50%" cy="50%" r="50%">
                              <stop offset="0%" stopColor={isSignUpMode ? '#10B981' : '#FBBF24'} stopOpacity="0.9" />
                              <stop offset="48%" stopColor={isSignUpMode ? '#10B981' : '#FBBF24'} stopOpacity="0.32" />
                              <stop offset="100%" stopColor={isSignUpMode ? '#10B981' : '#FBBF24'} stopOpacity="0" />
                            </radialGradient>
                          </defs>
                          <ellipse cx="110" cy="194" rx="56" ry="9" fill="rgba(0,0,0,0.6)" />
                          <path
                            d="M 74 104 L 74 68 C 74 44 146 44 146 68 L 146 104"
                            fill="none"
                            stroke="#05070B"
                            strokeWidth="22"
                            strokeLinecap="round"
                            opacity="0.6"
                            transform="translate(4, 5)"
                          />
                          <path
                            d="M 74 104 L 74 68 C 74 44 146 44 146 68 L 146 104"
                            fill="none"
                            stroke="url(#authShackleMetal)"
                            strokeWidth="19"
                            strokeLinecap="round"
                          />
                          <ellipse cx="74" cy="96" rx="13" ry="5" fill="#080A0F" />
                          <ellipse cx="146" cy="96" rx="13" ry="5" fill="#080A0F" />
                          <rect
                            x="46"
                            y="92"
                            width="128"
                            height="98"
                            rx="24"
                            fill="url(#authLockBody)"
                            stroke="url(#authGoldRim)"
                            strokeWidth="1.6"
                          />
                          <rect
                            x="56"
                            y="102"
                            width="108"
                            height="78"
                            rx="17"
                            fill="none"
                            stroke="rgba(255,255,255,0.06)"
                            strokeWidth="1"
                          />
                          {/* Glowing Top-Right LED */}
                          <circle cx="152" cy="112" r="14" fill="url(#authLedHalo)" />
                          <circle cx="152" cy="112" r="4.5" fill="#090B10" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
                          <circle cx="152" cy="112" r="3.1" fill={isSignUpMode ? '#10B981' : '#FBBF24'} />
                          {/* Keyhole Recess */}
                          <circle cx="110" cy="134" r="21" fill="#0D1017" stroke="rgba(251,191,36,0.22)" strokeWidth="1.4" />
                          <circle cx="110" cy="129" r="8" fill="#05070B" />
                          <path d="M 106 134 L 114 134 L 116 154 C 116 156 114.5 157.5 112.5 157.5 L 107.5 157.5 C 105.5 157.5 104 156 104 154 Z" fill="#05070B" />
                          <circle cx="110" cy="129" r="3.2" fill="#FBBF24" opacity="0.85" />
                        </svg>

                        <div className="text-center space-y-1.5 mt-1">
                          <div
                            className={`text-[11px] font-semibold uppercase tracking-[0.22em] ${
                              isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                            }`}
                          >
                            {isSignUpMode ? 'INSTITUTIONAL ONBOARDING' : 'HARDWARE-GRADE AUTH'}
                          </div>
                          <div
                            className={`text-base font-bold tracking-tight ${
                              isWhiteGlass ? 'text-slate-900' : 'text-white'
                            }`}
                          >
                            {platformConfig.companyName} Custody Gate
                          </div>
                          <p
                            className={`text-xs max-w-[240px] mx-auto leading-relaxed ${
                              isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                            }`}
                          >
                            {isSignUpMode
                              ? 'Verified KYC ledger unlocks AI Trading Vaults, Forex Copy Desk & USDT/SOL withdrawals.'
                              : 'Protected by 256-bit TLS encryption, 2FA verification & isolated custody wallets.'}
                          </p>
                        </div>
                      </div>

                      {/* Bottom Status Footer inside Left Panel */}
                      <div
                        className={`relative z-10 flex items-center justify-between gap-2 pt-3.5 border-t ${
                          isWhiteGlass ? 'border-slate-300/70' : 'border-white/[0.06]'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${
                            isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          SECURE ACCESS
                        </span>
                        <span
                          className={`inline-flex items-center gap-2 text-[11px] font-medium ${
                            isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                          }`}
                        >
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-[0_0_10px_#10B981]" />
                          </span>
                          <span>System Protected</span>
                        </span>
                      </div>
                    </div>

                    {/* Compact Security Highlights below 3D Tile on Desktop */}
                    <div className="hidden lg:grid grid-cols-2 gap-3 text-xs">
                      <div
                        className={`p-3.5 rounded-2xl space-y-1 ${
                          isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                        }`}
                      >
                        <div
                          className={`text-[10px] uppercase tracking-wider font-semibold ${
                            isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                          }`}
                        >
                          Settlement Rails
                        </div>
                        <div
                          className={`font-mono font-semibold ${
                            isWhiteGlass ? 'text-slate-800' : 'text-slate-200'
                          }`}
                        >
                          USDT · SOL
                        </div>
                      </div>
                      <div
                        className={`p-3.5 rounded-2xl space-y-1 ${
                          isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                        }`}
                      >
                        <div
                          className={`text-[10px] uppercase tracking-wider font-semibold ${
                            isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                          }`}
                        >
                          Vault Shield
                        </div>
                        <div
                          className={`font-mono font-semibold ${
                            isWhiteGlass ? 'text-slate-800' : 'text-slate-200'
                          }`}
                        >
                          ISO 27001 · 2FA
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT COLUMN: Obsidian-Gold Neumorphic Sign In / Sign Up Form */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Header + Recessed Pill Mode Switcher */}
                    <div
                      className={`flex flex-wrap items-start justify-between gap-4 pb-5 border-b ${
                        isWhiteGlass ? 'border-slate-300/70' : 'border-white/[0.07]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div
                          className={`text-[11px] font-semibold uppercase tracking-[0.22em] flex items-center gap-1.5 ${
                            isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                          }`}
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>{isSignUpMode ? 'CLIENT REGISTRATION' : 'AUTHENTICATION'}</span>
                        </div>
                        <h1
                          className={`font-bold text-2xl sm:text-[1.75rem] leading-tight tracking-tight ${
                            isWhiteGlass ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {isSignUpMode ? 'Create Verified Vault' : 'Sign In to Terminal'}
                        </h1>
                        <p
                          className={`text-xs leading-relaxed max-w-md ${
                            isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                          }`}
                        >
                          {isSignUpMode
                            ? 'Complete all 3 verification pages to activate deposits, AI packages, and instant payouts.'
                            : 'Access your Deposit Wallet, AI Packages, P2P Ledger, and Forex Desk.'}
                        </p>
                      </div>

                      <div
                        className={`flex items-center p-1 rounded-full shrink-0 ${
                          isWhiteGlass ? 'wg-segment' : 'neu-obsidian-inset'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('signin');
                            setErrorMsg('');
                            setProviderNotEnabled(false);
                            setSuccessMsg('');
                          }}
                          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                            authMode === 'signin'
                              ? 'bg-amber-400/95 text-slate-950 shadow-[0_4px_14px_rgba(245,158,11,0.35)]'
                              : isWhiteGlass
                              ? 'text-slate-600 hover:text-slate-900'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Sign In
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthMode('signup');
                            setErrorMsg('');
                            setProviderNotEnabled(false);
                            setSuccessMsg('');
                          }}
                          className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors whitespace-nowrap cursor-pointer ${
                            authMode === 'signup'
                              ? 'bg-amber-400/95 text-slate-950 shadow-[0_4px_14px_rgba(245,158,11,0.35)]'
                              : isWhiteGlass
                              ? 'text-slate-600 hover:text-slate-900'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Sign Up (KYC)
                        </button>
                      </div>
                    </div>

                    {/* 3-Page Progress Stepper for Sign Up */}
                    {isSignUpMode && (
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-3 gap-2.5">
                          {signupStepsMeta.map(({ step, label, subtitle }) => {
                            const isActive = signupStep === step;
                            const isDone = signupStep > step;
                            const canJumpBack = step < signupStep;
                            return (
                              <button
                                key={step}
                                type="button"
                                disabled={!canJumpBack && !isActive}
                                onClick={() => {
                                  if (canJumpBack) {
                                    setErrorMsg('');
                                    setSignupStep(step);
                                  }
                                }}
                                className={`text-left px-3 py-2.5 rounded-xl border transition-all ${
                                  isActive
                                    ? isWhiteGlass
                                      ? 'bg-amber-50 border-amber-400 text-slate-900 shadow-[0_4px_14px_rgba(245,158,11,0.16)]'
                                      : 'bg-amber-400/15 border-amber-400/60 text-white shadow-[0_0_20px_rgba(251,191,36,0.14)]'
                                    : isDone
                                    ? isWhiteGlass
                                      ? 'wg-neu-button border-emerald-400/70 text-emerald-800 cursor-pointer'
                                      : 'neu-obsidian-button border-emerald-500/35 text-emerald-200 cursor-pointer'
                                    : isWhiteGlass
                                    ? 'wg-neu-inset text-slate-500 cursor-default'
                                    : 'neu-obsidian-inset text-slate-500 cursor-default'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 text-xs font-bold">
                                  <span className="truncate">{label}</span>
                                  {isDone && (
                                    <CheckCircle2
                                      className={`w-3.5 h-3.5 shrink-0 ${
                                        isWhiteGlass ? 'text-emerald-600' : 'text-emerald-400'
                                      }`}
                                    />
                                  )}
                                </div>
                                <div
                                  className={`text-[11px] truncate mt-0.5 ${
                                    isActive
                                      ? isWhiteGlass
                                        ? 'text-amber-700'
                                        : 'text-amber-300'
                                      : isDone
                                      ? isWhiteGlass
                                        ? 'text-emerald-700'
                                        : 'text-emerald-300/80'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {subtitle}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        <div
                          className={`h-1.5 w-full rounded-full overflow-hidden ${
                            isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                          }`}
                        >
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-300 transition-transform duration-300 origin-left"
                            style={{ transform: `scaleX(${signupStep / 3})` }}
                          />
                        </div>
                      </div>
                    )}

                    {isSignUpMode && platformConfig.signupsPaused && (
                      <div
                        className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start gap-2.5 ${
                          isWhiteGlass
                            ? 'bg-rose-50 border-rose-300 text-rose-800'
                            : 'bg-rose-950/45 border-rose-500/40 text-rose-200'
                        }`}
                      >
                        <AlertTriangle
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isWhiteGlass ? 'text-rose-600' : 'text-rose-400'
                          }`}
                        />
                        <span>
                          New client registrations are temporarily paused by administration. Existing members can sign in normally.
                        </span>
                      </div>
                    )}

                    {authGateNotice && (
                      <div
                        className={`p-3.5 rounded-xl border text-xs leading-relaxed flex items-start justify-between gap-3 ${
                          isWhiteGlass
                            ? 'bg-amber-50 border-amber-300 text-amber-900'
                            : 'bg-amber-950/40 border-amber-400/40 text-amber-200'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <Lock
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
                            }`}
                          />
                          <span className="font-medium">{authGateNotice}</span>
                        </div>
                        {onClearAuthNotice && (
                          <button
                            type="button"
                            onClick={onClearAuthNotice}
                            className={`text-[11px] font-semibold shrink-0 cursor-pointer ${
                              isWhiteGlass
                                ? 'text-amber-700 hover:text-amber-950'
                                : 'text-amber-300 hover:text-white'
                            }`}
                          >
                            Dismiss
                          </button>
                        )}
                      </div>
                    )}

                    {errorMsg && (
                      <div
                        className={`p-3.5 rounded-xl border text-xs leading-relaxed space-y-2.5 ${
                          isWhiteGlass
                            ? 'bg-rose-50 border-rose-300 text-rose-800'
                            : 'bg-rose-950/45 border-rose-500/40 text-rose-200'
                        }`}
                      >
                        <div>{errorMsg}</div>
                        {showInlineGoogleTerms && (
                          <TermsAgreementCheckbox
                            id="signup-google-terms-checkbox"
                            variant={isWhiteGlass ? 'light' : 'dark'}
                            checked={acceptedTerms}
                            onChange={(val) => {
                              setAcceptedTerms(val);
                              if (val) setErrorMsg('');
                            }}
                            onOpenTerms={() => onSelectSection('terms')}
                          />
                        )}
                        {(providerNotEnabled || (showInlineGoogleTerms && acceptedTerms)) && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleGoogleAuth}
                            className={`px-4 py-2 rounded-full text-slate-950 font-bold text-xs inline-flex items-center gap-2 cursor-pointer ${
                              isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                            }`}
                          >
                            <span>
                              {authMode === 'signup'
                                ? 'Continue with Google & Submit KYC'
                                : 'Continue with Google Now'}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {successMsg && (
                      <div
                        className={`p-3.5 rounded-xl border text-xs flex items-start gap-2 ${
                          isWhiteGlass
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-emerald-950/45 border-emerald-500/40 text-emerald-200'
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isWhiteGlass ? 'text-emerald-600' : 'text-emerald-400'
                          }`}
                        />
                        <span>{successMsg}</span>
                      </div>
                    )}

                    {/* Instant Google Sign-In (shown on Sign In and Step 1 of Sign Up) */}
                    {(!isSignUpMode || signupStep === 1) && (
                      <div className="space-y-4">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleGoogleAuth}
                          className={`w-full py-3 px-4 rounded-full text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer ${
                            isWhiteGlass
                              ? 'wg-neu-button text-slate-900 hover:text-amber-800'
                              : 'neu-obsidian-button text-slate-100 hover:text-amber-200'
                          }`}
                        >
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="#4285F4"
                              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                            />
                          </svg>
                          <span>
                            {submitting
                              ? 'Connecting to Google...'
                              : isSignUpMode
                              ? 'Continue with Google (Instant Account + KYC)'
                              : 'Continue with Google (Instant Sign In)'}
                          </span>
                        </button>

                        {isSignUpMode && !showInlineGoogleTerms && (
                          <TermsAgreementCheckbox
                            id="signup-step1-google-terms-checkbox"
                            variant={isWhiteGlass ? 'light' : 'dark'}
                            checked={acceptedTerms}
                            onChange={(val) => {
                              setAcceptedTerms(val);
                              if (val) setErrorMsg('');
                            }}
                            onOpenTerms={() => onSelectSection('terms')}
                          />
                        )}

                        <div className="flex items-center gap-3">
                          <div className={`h-px flex-1 ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-white/[0.08]'}`} />
                          <span
                            className={`text-[11px] font-medium uppercase tracking-[0.14em] ${
                              isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                            }`}
                          >
                            {isSignUpMode ? 'or complete 3-step registration' : 'or use Email & Password'}
                          </span>
                          <div className={`h-px flex-1 ${isWhiteGlass ? 'bg-slate-300/80' : 'bg-white/[0.08]'}`} />
                        </div>
                      </div>
                    )}

                    {authMode === 'signin' ? (
                      <form onSubmit={handleSignInSubmit} className="space-y-4">
                        <div>
                          <label
                            className={`block text-xs font-semibold mb-1.5 ${
                              isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                            }`}
                          >
                            Email Address *
                          </label>
                          <input
                            type="email"
                            required
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            placeholder="you@domain.com"
                            className={neuInputClass}
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label
                              className={`block text-xs font-semibold ${
                                isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                              }`}
                            >
                              Password *
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                setErrorMsg('');
                                setSuccessMsg('');
                                setForgotModalOpen(true);
                              }}
                              className={`text-[11px] font-semibold transition-colors cursor-pointer ${
                                isWhiteGlass
                                  ? 'text-amber-700 hover:text-amber-900'
                                  : 'text-amber-400 hover:text-amber-300'
                              }`}
                            >
                              Forgot password?
                            </button>
                          </div>
                          <div className="relative">
                            <input
                              type={showLoginPassword ? 'text' : 'password'}
                              required
                              value={loginPassword}
                              onChange={(e) => setLoginPassword(e.target.value)}
                              placeholder="Enter your password"
                              className={`${neuInputClass} pr-10`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowLoginPassword((prev) => !prev)}
                              aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                              className={`absolute inset-y-0 right-0 px-3 flex items-center transition-colors cursor-pointer ${
                                isWhiteGlass
                                  ? 'text-slate-500 hover:text-amber-700'
                                  : 'text-slate-400 hover:text-amber-300'
                              }`}
                            >
                              {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                        </div>

                        <div
                          className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 text-xs ${
                            isWhiteGlass
                              ? 'wg-neu-inset text-slate-700'
                              : 'neu-obsidian-inset text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <ShieldCheck
                              className={`w-4 h-4 shrink-0 ${
                                isWhiteGlass ? 'text-emerald-600' : 'text-emerald-400'
                              }`}
                            />
                            <span>Direct access to AI Vaults, Forex Desk &amp; Crypto Payouts</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setAuthMode('signup');
                              setErrorMsg('');
                              setSuccessMsg('');
                            }}
                            className={`font-semibold whitespace-nowrap cursor-pointer ${
                              isWhiteGlass
                                ? 'text-amber-700 hover:text-amber-900'
                                : 'text-amber-400 hover:text-amber-300'
                            }`}
                          >
                            New Client?
                          </button>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className={`w-full py-3.5 px-6 rounded-full disabled:opacity-60 text-slate-950 text-xs font-bold uppercase tracking-[0.18em] inline-flex items-center justify-center gap-2 cursor-pointer ${
                            isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                          }`}
                        >
                          <span>{submitting ? 'Authenticating...' : 'Sign In to Vault'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleSignUpSubmit} className="space-y-4">
                        {/* PAGE 1: Account, Credentials & Onboarding Preferences */}
                        {signupStep === 1 && (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between text-xs pb-1">
                              <span
                                className={`font-bold text-sm ${
                                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                Page 1: Personal Profile &amp; Security Credentials
                              </span>
                              <span
                                className={`font-mono font-semibold ${
                                  isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                                }`}
                              >
                                1 / 3
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                              <div>
                                <label
                                  className={`block text-xs font-semibold mb-1.5 ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  Full Legal Name *
                                </label>
                                <input
                                  type="text"
                                  required
                                  value={fullName}
                                  onChange={(e) => setFullName(e.target.value)}
                                  placeholder="As shown on ID document"
                                  className={neuInputClass}
                                />
                              </div>
                              <div>
                                <label
                                  className={`block text-xs font-semibold mb-1.5 ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  Referral Code (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={referralCode}
                                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                                  placeholder="e.g. VTV1234"
                                  className={`${neuInputClass} font-mono`}
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                              <div>
                                <label
                                  className={`block text-xs font-semibold mb-1.5 ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  Email Address *
                                </label>
                                <input
                                  type="email"
                                  required
                                  value={regEmail}
                                  onChange={(e) => setRegEmail(e.target.value)}
                                  placeholder="you@domain.com"
                                  className={neuInputClass}
                                />
                              </div>
                              <div>
                                <label
                                  className={`block text-xs font-semibold mb-1.5 ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  Password (min 6 chars) *
                                </label>
                                <div className="relative">
                                  <input
                                    type={showRegPassword ? 'text' : 'password'}
                                    required
                                    minLength={6}
                                    value={regPassword}
                                    onChange={(e) => setRegPassword(e.target.value)}
                                    placeholder="Create strong password"
                                    className={`${neuInputClass} pr-10`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowRegPassword((prev) => !prev)}
                                    aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                                    className={`absolute inset-y-0 right-0 px-3 flex items-center transition-colors cursor-pointer ${
                                      isWhiteGlass
                                        ? 'text-slate-500 hover:text-amber-700'
                                        : 'text-slate-400 hover:text-amber-300'
                                    }`}
                                  >
                                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                  </button>
                                </div>
                                {regPassword.length > 0 && (
                                  <div className="mt-1.5 flex items-center gap-2">
                                    <div className="flex-1 grid grid-cols-3 gap-1">
                                      {[1, 2, 3].map((lvl) => (
                                        <div
                                          key={lvl}
                                          className={`h-1 rounded-full ${
                                            regPasswordScore >= lvl
                                              ? regPasswordScore === 3
                                                ? 'bg-emerald-500'
                                                : 'bg-amber-400'
                                              : isWhiteGlass
                                              ? 'bg-slate-300'
                                              : 'bg-slate-800'
                                          }`}
                                        />
                                      ))}
                                    </div>
                                    <span
                                      className={`text-[11px] font-medium ${
                                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                                      }`}
                                    >
                                      {regPasswordScore === 3
                                        ? 'Strong'
                                        : regPasswordScore >= 1
                                        ? 'Standard'
                                        : 'Too short'}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Tailored Vault Focus & Preferred Settlement Asset */}
                            <div
                              className={`p-4 rounded-2xl space-y-3 ${
                                isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between mb-2">
                                  <span
                                    className={`text-xs font-semibold ${
                                      isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                    }`}
                                  >
                                    Primary Portfolio Focus
                                  </span>
                                  <span
                                    className={`text-[11px] font-medium ${
                                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400/85'
                                    }`}
                                  >
                                    Tailors your vault onboarding
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                  {[
                                    { id: 'ai_vaults' as const, label: 'AI Vaults', Icon: Bot },
                                    { id: 'forex_copy' as const, label: 'Forex Copy', Icon: TrendingUp },
                                    { id: 'coin_mining' as const, label: 'Coin Mining', Icon: Layers },
                                    { id: 'custody_mlm' as const, label: 'Referrals', Icon: Users },
                                  ].map(({ id, label, Icon }) => {
                                    const selected = vaultFocus === id;
                                    return (
                                      <button
                                        key={id}
                                        type="button"
                                        onClick={() => setVaultFocus(id)}
                                        className={`px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                                          selected
                                            ? isWhiteGlass
                                              ? 'bg-amber-100 border-amber-400 text-amber-900 shadow-sm'
                                              : 'bg-amber-400/15 border-amber-400/65 text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.14)]'
                                            : isWhiteGlass
                                            ? 'bg-white/85 border-slate-300/80 text-slate-700 hover:border-amber-400'
                                            : 'bg-[#12151E] border-white/[0.07] text-slate-300 hover:border-amber-400/35'
                                        }`}
                                      >
                                        <Icon className="w-3.5 h-3.5 shrink-0" />
                                        <span>{label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div
                                className={`pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 ${
                                  isWhiteGlass ? 'border-slate-300/70' : 'border-white/[0.06]'
                                }`}
                              >
                                <span
                                  className={`text-xs font-semibold ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  Preferred Settlement Rail
                                </span>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {(['USDT TRC20', 'USDT ERC20', 'Solana SOL'] as const).map((net) => {
                                    const active = preferredNetwork === net;
                                    return (
                                      <button
                                        key={net}
                                        type="button"
                                        onClick={() => setPreferredNetwork(net)}
                                        className={`px-2.5 py-1 rounded-full border text-[11px] font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                          active
                                            ? 'bg-amber-400/95 border-amber-300 text-slate-950'
                                            : isWhiteGlass
                                            ? 'bg-white/85 border-slate-300/80 text-slate-700 hover:border-amber-400 hover:text-amber-800'
                                            : 'bg-[#12151E] border-white/[0.08] text-slate-400 hover:border-amber-400/40 hover:text-amber-200'
                                        }`}
                                      >
                                        {net}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={handleNextSignupStep}
                              className={`w-full py-3.5 px-6 rounded-full text-slate-950 text-xs font-bold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 cursor-pointer ${
                                isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                              }`}
                            >
                              <span>Continue to Country &amp; Phone Verification</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}

                        {/* PAGE 2: Country Selector & Phone Verification */}
                        {signupStep === 2 && (
                          <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                              <span
                                className={`font-bold text-sm ${
                                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                Page 2: Country Prefix &amp; Mobile Verification
                              </span>
                              <span
                                className={`font-mono text-xs font-semibold ${
                                  isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                                }`}
                              >
                                {fullName} · {regEmail}
                              </span>
                            </div>

                            <div
                              className={`p-4 rounded-2xl space-y-3.5 ${
                                isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                              }`}
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                <div className="sm:col-span-5">
                                  <label
                                    htmlFor="signup-country-select"
                                    className={`block text-xs font-semibold mb-1.5 ${
                                      isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                    }`}
                                  >
                                    Country &amp; Dial Prefix *
                                  </label>
                                  <select
                                    id="signup-country-select"
                                    value={selectedCountryCode}
                                    onChange={(e) => {
                                      phoneRecaptchaClearRef.current?.();
                                      phoneRecaptchaClearRef.current = null;
                                      setSelectedCountryCode(e.target.value);
                                      setPhoneRemainingDigits('');
                                      setPhoneOtpStep('idle');
                                      setPhoneOtpCode('');
                                      setPhoneStatusMsg(null);
                                      setVerifiedPhoneE164('');
                                    }}
                                    className={`w-full px-3 py-2.5 rounded-xl text-sm ${
                                      isWhiteGlass
                                        ? 'wg-input'
                                        : 'bg-[#12151E] border border-amber-400/20 text-amber-50 focus:outline-none focus:ring-2 focus:ring-amber-400/55'
                                    }`}
                                  >
                                    {COUNTRY_PHONE_OPTIONS.map((country) => (
                                      <option
                                        key={country.code}
                                        value={country.code}
                                        className={
                                          isWhiteGlass
                                            ? 'bg-white text-slate-900'
                                            : 'bg-[#0D1017] text-slate-100'
                                        }
                                      >
                                        {country.flag} {country.name} ({country.dialPrefix})
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div className="sm:col-span-7">
                                  <div className="flex items-center justify-between mb-1.5">
                                    <label
                                      htmlFor="signup-phone-input"
                                      className={`text-xs font-semibold flex items-center gap-1 ${
                                        isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                      }`}
                                    >
                                      <Phone
                                        className={`w-3.5 h-3.5 ${
                                          isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
                                        }`}
                                      />
                                      <span>Phone Number *</span>
                                    </label>
                                    {isCurrentPhoneVerified ? (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                          isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                                        }`}
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        SMS Verified
                                      </span>
                                    ) : phoneOtpStep === 'failed' ? (
                                      <span
                                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                          isWhiteGlass ? 'text-rose-700' : 'text-rose-400'
                                        }`}
                                      >
                                        SMS Failed
                                      </span>
                                    ) : (
                                      <span
                                        className={`text-[11px] font-mono ${
                                          isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                                        }`}
                                      >
                                        {selectedCountry.name} ({selectedCountry.dialPrefix}…)
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-stretch gap-2">
                                    <div
                                      className={`flex flex-1 items-stretch rounded-xl border overflow-hidden focus-within:ring-2 ${
                                        isWhiteGlass
                                          ? 'bg-white/90 border-slate-300/90 focus-within:border-amber-500 focus-within:ring-amber-400/25'
                                          : 'bg-[#0B0D12] border-amber-400/20 focus-within:border-amber-400/60 focus-within:ring-amber-400/45'
                                      }`}
                                    >
                                      <span
                                        className={`px-2.5 border-r text-xs sm:text-sm font-mono font-bold flex items-center gap-1 shrink-0 select-none ${
                                          isWhiteGlass
                                            ? 'bg-slate-100 border-slate-300/80 text-amber-800'
                                            : 'bg-[#151924] border-white/[0.08] text-amber-300'
                                        }`}
                                        title={`${selectedCountry.name} prefix`}
                                      >
                                        <span>{selectedCountry.flag}</span>
                                        <span>{selectedCountry.dialPrefix}</span>
                                      </span>
                                      <input
                                        id="signup-phone-input"
                                        type="tel"
                                        inputMode="numeric"
                                        required
                                        value={phoneRemainingDigits}
                                        onChange={(e) => {
                                          const cleaned = normalizeRemainingPhoneDigits(
                                            selectedCountry,
                                            e.target.value
                                          );
                                          setPhoneRemainingDigits(cleaned);
                                          if (
                                            verifiedPhoneE164 &&
                                            `${selectedCountry.dialPrefix}${cleaned}` !== verifiedPhoneE164
                                          ) {
                                            setPhoneOtpStep('idle');
                                            setVerifiedPhoneE164('');
                                          } else if (phoneOtpStep === 'failed') {
                                            setPhoneOtpStep('idle');
                                            setPhoneStatusMsg(null);
                                          }
                                        }}
                                        placeholder={selectedCountry.placeholder}
                                        className={`w-full px-3 py-2 text-sm font-mono bg-transparent focus:outline-none ${
                                          isWhiteGlass
                                            ? 'text-slate-900 placeholder:text-slate-400'
                                            : 'text-amber-50 placeholder:text-slate-500'
                                        }`}
                                      />
                                    </div>

                                    <button
                                      type="button"
                                      disabled={
                                        phoneVerifyBusy ||
                                        !phoneValidation.valid ||
                                        isCurrentPhoneVerified
                                      }
                                      onClick={handleSendPhoneOtp}
                                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                                        isCurrentPhoneVerified
                                          ? 'bg-emerald-600 text-white cursor-default'
                                          : phoneOtpStep === 'failed'
                                          ? 'bg-rose-700 hover:bg-rose-600 text-white'
                                          : isWhiteGlass
                                          ? 'wg-neu-button text-amber-800 hover:text-amber-950 disabled:opacity-45'
                                          : 'neu-obsidian-button text-amber-300 hover:text-amber-200 disabled:opacity-45'
                                      }`}
                                    >
                                      {isCurrentPhoneVerified
                                        ? 'Verified ✓'
                                        : phoneVerifyBusy
                                        ? 'Sending...'
                                        : phoneOtpStep === 'sent'
                                        ? 'Resend OTP'
                                        : phoneOtpStep === 'failed'
                                        ? 'Retry SMS'
                                        : 'Verify Number'}
                                    </button>
                                  </div>

                                  <div
                                    className={`flex items-center justify-between text-[11px] mt-1.5 ${
                                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                                    }`}
                                  >
                                    <span>
                                      Full Number:{' '}
                                      <strong
                                        className={`font-mono ${
                                          isWhiteGlass ? 'text-amber-800' : 'text-amber-200'
                                        }`}
                                      >
                                        {phoneValidation.fullNumber}
                                      </strong>
                                    </span>
                                    <span className="font-mono tabular-nums">
                                      {phoneRemainingDigits.length}/{selectedCountry.maxRemainingDigits} digits
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Inline OTP Code Confirmation Row */}
                              {phoneOtpStep === 'sent' && !isCurrentPhoneVerified && (
                                <div
                                  className={`p-3 rounded-xl border flex flex-wrap items-center gap-2 ${
                                    isWhiteGlass
                                      ? 'bg-white/90 border-amber-300'
                                      : 'bg-[#12151E] border-amber-400/35'
                                  }`}
                                >
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    value={phoneOtpCode}
                                    onChange={(e) => setPhoneOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    placeholder="Enter 6-digit SMS OTP"
                                    aria-label="SMS verification OTP code"
                                    className={`flex-1 min-w-[160px] px-3 py-2 rounded-xl font-mono text-sm ${
                                      isWhiteGlass
                                        ? 'wg-input'
                                        : 'neu-obsidian-inset text-amber-50 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400/55'
                                    }`}
                                  />
                                  <button
                                    type="button"
                                    disabled={phoneVerifyBusy || phoneOtpCode.length < 4}
                                    onClick={handleConfirmPhoneOtp}
                                    className={`px-4 py-2 rounded-full disabled:opacity-50 text-slate-950 text-xs font-bold cursor-pointer ${
                                      isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                                    }`}
                                  >
                                    {phoneVerifyBusy ? 'Confirming...' : 'Confirm OTP'}
                                  </button>
                                </div>
                              )}

                              {phoneStatusMsg && (
                                <div
                                  className={`p-2.5 rounded-xl text-[11px] leading-relaxed border ${
                                    phoneStatusMsg.type === 'ok'
                                      ? isWhiteGlass
                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                        : 'bg-emerald-950/45 border-emerald-500/40 text-emerald-200'
                                      : phoneStatusMsg.type === 'err'
                                      ? isWhiteGlass
                                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                                        : 'bg-amber-950/45 border-amber-500/40 text-amber-200'
                                      : isWhiteGlass
                                      ? 'bg-sky-50 border-sky-300 text-sky-900'
                                      : 'bg-sky-950/45 border-sky-500/40 text-sky-200'
                                  }`}
                                >
                                  <div>{phoneStatusMsg.text}</div>
                                </div>
                              )}

                              <div ref={phoneRecaptchaRef} />

                              <div
                                className={`pt-2.5 border-t flex items-start gap-2 text-[11px] leading-relaxed ${
                                  isWhiteGlass
                                    ? 'border-slate-300/70 text-slate-600'
                                    : 'border-white/[0.06] text-slate-400'
                                }`}
                              >
                                <Lock
                                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                    isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
                                  }`}
                                />
                                <span>
                                  Your verified mobile number locks withdrawal approvals and P2P transfers to your custody profile and is never displayed publicly.
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setErrorMsg('');
                                  setSignupStep(1);
                                }}
                                className={`px-5 py-3.5 rounded-full text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                                  isWhiteGlass
                                    ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                                    : 'neu-obsidian-button text-slate-200 hover:text-amber-300'
                                }`}
                              >
                                <ArrowLeft className="w-4 h-4" />
                                <span>Back</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleNextSignupStep}
                                className={`flex-1 py-3.5 px-5 rounded-full text-slate-950 text-xs font-bold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 cursor-pointer ${
                                  isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                                }`}
                              >
                                <span>Continue to Identity KYC &amp; Terms</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* PAGE 3: Identity Verification Document, Photos, Terms & Final Submit */}
                        {signupStep === 3 && (
                          <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                              <span
                                className={`font-bold text-sm ${
                                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                Page 3: Identity KYC Documents &amp; Activation
                              </span>
                              <span
                                className={`font-mono text-xs font-semibold ${
                                  isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                                }`}
                              >
                                {phoneValidation.fullNumber}
                              </span>
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <label
                                  className={`text-xs font-semibold ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  Identity Verification Document *
                                </label>
                                <span
                                  className={`text-[11px] ${
                                    isWhiteGlass ? 'text-slate-500' : 'text-slate-400'
                                  }`}
                                >
                                  Required for vault activation
                                </span>
                              </div>
                              <div className="grid grid-cols-3 gap-2">
                                {[
                                  { value: 'NID' as IdType, label: 'NID Card', Icon: IdCard },
                                  { value: 'Passport' as IdType, label: 'Passport', Icon: FileCheck },
                                  { value: 'Driving License' as IdType, label: 'Driving License', Icon: CreditCard },
                                ].map(({ value, label, Icon }) => {
                                  const selected = idType === value;
                                  return (
                                    <button
                                      key={value}
                                      type="button"
                                      onClick={() => setIdType(value)}
                                      className={`px-2.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                                        selected
                                          ? isWhiteGlass
                                            ? 'bg-amber-100 border-amber-400 text-amber-900 shadow-sm'
                                            : 'bg-amber-400/15 border-amber-400/65 text-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.14)]'
                                          : isWhiteGlass
                                          ? 'wg-neu-inset text-slate-700 hover:border-amber-400'
                                          : 'neu-obsidian-inset text-slate-300 hover:border-amber-400/35'
                                      }`}
                                    >
                                      <Icon className="w-3.5 h-3.5 shrink-0" />
                                      <span className="truncate">{label}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div>
                              <label
                                className={`block text-xs font-semibold mb-1.5 ${
                                  isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                }`}
                              >
                                {idLabel}
                              </label>
                              <input
                                type="text"
                                required
                                value={idNumber}
                                onChange={(e) => setIdNumber(e.target.value)}
                                placeholder={idPlaceholder}
                                className={`${neuInputClass} font-mono`}
                              />
                            </div>

                            {/* Document Photo & Portrait Photo Upload */}
                            <div className="grid grid-cols-2 gap-3.5">
                              <div
                                className={`rounded-2xl p-3 ${
                                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                                }`}
                              >
                                <div
                                  className={`text-xs font-semibold mb-2 ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  {idType} Photo *
                                </div>
                                <input
                                  ref={idFileRef}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handlePhotoUpload(e.target.files?.[0], setIdPhotoData)}
                                />
                                <button
                                  type="button"
                                  onClick={() => idFileRef.current?.click()}
                                  className={`w-full h-24 rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 text-xs overflow-hidden transition-colors cursor-pointer ${
                                    isWhiteGlass
                                      ? 'border-amber-500/45 hover:border-amber-600 bg-white/80 text-slate-700'
                                      : 'border-amber-400/30 hover:border-amber-400/70 bg-[#12151E]/80 text-slate-300'
                                  }`}
                                >
                                  {idPhotoData ? (
                                    <img
                                      src={idPhotoData}
                                      alt="Uploaded document"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <>
                                      <Upload
                                        className={`w-4 h-4 ${
                                          isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
                                        }`}
                                      />
                                      <span>Upload ID</span>
                                    </>
                                  )}
                                </button>
                              </div>

                              <div
                                className={`rounded-2xl p-3 ${
                                  isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                                }`}
                              >
                                <div
                                  className={`text-xs font-semibold mb-2 ${
                                    isWhiteGlass ? 'text-slate-700' : 'text-slate-300'
                                  }`}
                                >
                                  Client Photo *
                                </div>
                                <input
                                  ref={portraitFileRef}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => handlePhotoUpload(e.target.files?.[0], setPortraitPhotoData)}
                                />
                                <button
                                  type="button"
                                  onClick={() => portraitFileRef.current?.click()}
                                  className={`w-full h-24 rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 text-xs overflow-hidden transition-colors cursor-pointer ${
                                    isWhiteGlass
                                      ? 'border-amber-500/45 hover:border-amber-600 bg-white/80 text-slate-700'
                                      : 'border-amber-400/30 hover:border-amber-400/70 bg-[#12151E]/80 text-slate-300'
                                  }`}
                                >
                                  {portraitPhotoData ? (
                                    <img
                                      src={portraitPhotoData}
                                      alt="Client portrait"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <>
                                      <Upload
                                        className={`w-4 h-4 ${
                                          isWhiteGlass ? 'text-amber-600' : 'text-amber-400'
                                        }`}
                                      />
                                      <span>Portrait Photo</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>

                            {/* Pre-Activation Review Summary */}
                            <div
                              className={`p-3.5 rounded-2xl space-y-2 text-xs ${
                                isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                              }`}
                            >
                              <div
                                className={`flex items-center justify-between font-semibold ${
                                  isWhiteGlass ? 'text-slate-900' : 'text-white'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <ShieldCheck
                                    className={`w-4 h-4 ${
                                      isWhiteGlass ? 'text-emerald-600' : 'text-emerald-400'
                                    }`}
                                  />
                                  <span>Pre-Activation Compliance Summary</span>
                                </span>
                                <span
                                  className={`font-mono text-[11px] ${
                                    isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                                  }`}
                                >
                                  {preferredNetwork}
                                </span>
                              </div>
                              <div
                                className={`grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] pt-1.5 border-t ${
                                  isWhiteGlass
                                    ? 'text-slate-600 border-slate-300/70'
                                    : 'text-slate-400 border-white/[0.06]'
                                }`}
                              >
                                <div>
                                  Applicant:{' '}
                                  <strong className={isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}>
                                    {fullName}
                                  </strong>
                                </div>
                                <div>
                                  Focus:{' '}
                                  <strong className={isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}>
                                    {focusMeta[vaultFocus]}
                                  </strong>
                                </div>
                                <div className="truncate">
                                  Email:{' '}
                                  <strong className={isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}>
                                    {regEmail}
                                  </strong>
                                </div>
                                <div>
                                  Mobile:{' '}
                                  <strong
                                    className={`font-mono ${
                                      isWhiteGlass ? 'text-slate-900' : 'text-slate-100'
                                    }`}
                                  >
                                    {phoneValidation.fullNumber}
                                  </strong>{' '}
                                  <span
                                    className={
                                      isCurrentPhoneVerified
                                        ? isWhiteGlass
                                          ? 'text-emerald-700 font-semibold'
                                          : 'text-emerald-400 font-semibold'
                                        : isWhiteGlass
                                        ? 'text-amber-700 font-semibold'
                                        : 'text-amber-400'
                                    }
                                  >
                                    ({isCurrentPhoneVerified ? 'Verified' : 'KYC Queue'})
                                  </span>
                                </div>
                              </div>
                            </div>

                            <TermsAgreementCheckbox
                              id="signup-terms-checkbox"
                              variant={isWhiteGlass ? 'light' : 'dark'}
                              checked={acceptedTerms}
                              onChange={setAcceptedTerms}
                              onOpenTerms={() => onSelectSection('terms')}
                            />

                            <div className="flex items-center gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setErrorMsg('');
                                  setSignupStep(2);
                                }}
                                className={`px-5 py-3.5 rounded-full text-xs font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-1.5 shrink-0 cursor-pointer ${
                                  isWhiteGlass
                                    ? 'wg-neu-button text-slate-800 hover:text-amber-800'
                                    : 'neu-obsidian-button text-slate-200 hover:text-amber-300'
                                }`}
                              >
                                <ArrowLeft className="w-4 h-4" />
                                <span>Back</span>
                              </button>
                              <button
                                type="submit"
                                disabled={submitting}
                                className={`flex-1 py-3.5 px-5 rounded-full disabled:opacity-60 text-slate-950 text-xs font-bold uppercase tracking-[0.16em] inline-flex items-center justify-center gap-2 cursor-pointer ${
                                  isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                                }`}
                              >
                                <span>{submitting ? 'Submitting KYC...' : 'Complete Sign Up & Submit KYC'}</span>
                                <ArrowRight className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </form>
                    )}
                  </div>
                </div>

                {/* Institutional Verification & Trust Strip (Shared across Sign In & Sign Up) */}
                <div
                  className={`pt-6 border-t space-y-3 ${
                    isWhiteGlass ? 'border-slate-300/70' : 'border-white/[0.07]'
                  }`}
                >
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px]">
                    <div
                      className={`p-3 rounded-2xl ${
                        isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1 ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        <Star className="w-3 h-3 text-emerald-500 fill-emerald-500" />
                        <span>Trustpilot</span>
                      </div>
                      <div
                        className={`font-mono font-bold tabular-nums mt-0.5 ${
                          isWhiteGlass ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        {platformConfig.trustpilotScore.toFixed(1)}/5 · {platformConfig.trustpilotReviews.toLocaleString()}
                      </div>
                    </div>
                    <div
                      className={`p-3 rounded-2xl ${
                        isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1 ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        <ShieldCheck
                          className={`w-3 h-3 ${isWhiteGlass ? 'text-amber-600' : 'text-amber-400'}`}
                        />
                        <span>Norton Audit</span>
                      </div>
                      <div
                        className={`font-mono font-bold tabular-nums mt-0.5 ${
                          isWhiteGlass ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        {platformConfig.nortonScore.toFixed(1)} / 5.0 Verified
                      </div>
                    </div>
                    <div
                      className={`p-3 rounded-2xl ${
                        isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1 ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        <Award
                          className={`w-3 h-3 ${isWhiteGlass ? 'text-amber-600' : 'text-amber-400'}`}
                        />
                        <span>ISO 27001</span>
                      </div>
                      <div
                        className={`font-mono font-bold tabular-nums mt-0.5 ${
                          isWhiteGlass ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        {platformConfig.isoScore.toFixed(1)} / 5.0 Custody
                      </div>
                    </div>
                    <div
                      className={`p-3 rounded-2xl ${
                        isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1 ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        <Check
                          className={`w-3 h-3 ${
                            isWhiteGlass ? 'text-emerald-600' : 'text-emerald-400'
                          }`}
                        />
                        <span>CertiK Guard</span>
                      </div>
                      <div
                        className={`font-mono font-bold tabular-nums mt-0.5 ${
                          isWhiteGlass ? 'text-slate-900' : 'text-slate-100'
                        }`}
                      >
                        {platformConfig.certikScore.toFixed(1)} / 5.0 Smart Vault
                      </div>
                    </div>
                  </div>
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                    }`}
                  >
                    <span>Encrypted KYC Vault · Dedicated Account Ledger</span>
                    <span>Crypto Custody: USDT TRC20 · USDT ERC20 · Solana SOL</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
        <PuzzleSliderCaptchaModal
          isOpen={captchaAction !== null}
          onClose={() => setCaptchaAction(null)}
          onSuccess={() => {
            const action = captchaAction;
            setCaptchaAction(null);
            if (action === 'signin') {
              void executeSignIn();
            } else if (action === 'signup') {
              void executeSignUp();
            }
          }}
          logoUrl={platformConfig.liveOverrides?.brandLogoUrl}
          brandName="ALPHATRDX"
        />
        <ForgotPasswordModal
          isOpen={forgotModalOpen}
          initialEmail={loginEmail}
          onClose={() => setForgotModalOpen(false)}
          onSendResetEmail={sendPasswordReset}
          logoUrl={platformConfig.liveOverrides?.brandLogoUrl}
          brandName="ALPHATRDX"
        />
      </div>
    );
  }

  // ============================================================================
  // DEDICATED FULL-WIDTH PAGES (Zero Sign In / Sign Up forms shown here)
  // ============================================================================
  return (
    <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-10 lg:pt-7 lg:pb-14 space-y-8">
      <BannerAdSlot
        bannerAds={platformConfig.bannerAds}
        placement="all_pages"
        compact
        onCtaAction={(url) => {
          if (url === '#coin-mining-desk') {
            onSelectSection('pump-fun');
          } else if (url.startsWith('#')) {
            document.getElementById(url.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }}
      />

      {/* 1. COMPACT HOME / OVERVIEW HUB (Full details open on each dedicated page) */}
      {activeSection === 'home' && (() => {
        const exchangerBadge = resolveExchangerNavBadge(platformConfig.exchangerConfig);
        const boosterLabel =
          platformConfig.boosterBrandName?.trim() ||
          platformConfig.boosterConfig?.brandName?.trim() ||
          'ATXBooster';

        const hubLinks: {
          id: NavSection;
          tag: string;
          title: string;
          summary: string;
          badge?: string;
          locked?: boolean;
          accent: 'amber' | 'emerald' | 'sky';
          Icon: React.ComponentType<{ className?: string }>;
        }[] = [
          {
            id: 'exchanger',
            tag: 'DIGITAL XCHANGE',
            title: 'Multi-Currency Exchanger',
            summary: 'E-Wallets (Skrill, PayPal, Wise), Crypto, Gift Cards & instant payouts.',
            badge: exchangerBadge.text || undefined,
            accent: 'amber',
            Icon: ArrowLeftRight,
          },
          {
            id: 'meme-launchpad',
            tag: 'BSC · SOLANA',
            title: 'Meme Coin Launchpad',
            summary: 'Audited fair-launch bonding curves, locked liquidity & token creator.',
            accent: 'emerald',
            Icon: Rocket,
          },
          {
            id: 'booster',
            tag: 'BTC + ATX DUAL MINING',
            title: `${boosterLabel} Engine`,
            summary: '3D Institutional ASIC rig with BTC & ATX combined mining, 200-day yield & walkthrough.',
            accent: 'amber',
            Icon: Cpu,
          },
          {
            id: 'ai-trading',
            tag: 'ALGORITHMIC DESK',
            title: 'AI Trading Desk',
            summary: 'Automated Monday–Friday quantitative strategies with weekend preservation.',
            locked: !authUser,
            accent: 'emerald',
            Icon: Bot,
          },
          {
            id: 'forex',
            tag: 'WEBTERMINAL',
            title: 'Forex & Copy Trade',
            summary: 'Live FX terminal, 3 institutional tiers & verified master copy strategies.',
            locked: !authUser,
            accent: 'sky',
            Icon: Globe,
          },
          {
            id: 'pump-fun',
            tag: 'MINING & LIQUIDITY',
            title: `${platformConfig.pumpFunToken.name} ($${platformConfig.pumpFunToken.ticker})`,
            summary: '3D Quantum ASIC mining rig, tap-to-mine & Pump.fun Solana pool.',
            locked: !authUser,
            accent: 'amber',
            Icon: TrendingUp,
          },
          {
            id: 'mentor-referral',
            tag: 'L1–L3 COMMISSIONS',
            title: 'Referrals & Mentor Desk',
            summary: `Instant ${platformConfig.mlmRates.level1}% / ${platformConfig.mlmRates.level2}% / ${platformConfig.mlmRates.level3}% referral payouts & mentor rewards.`,
            accent: 'emerald',
            Icon: Users,
          },
          {
            id: 'forex-news',
            tag: 'LIVE MARKET WIRE',
            title: 'Forex & Crypto News',
            summary: 'Real-time macro headlines, sentiment signals & market trend briefings.',
            accent: 'sky',
            Icon: Newspaper,
          },
        ];

        return (
          <div className="space-y-8">
            {/* Centerpiece: Dark-Obsidian & Gold 3D Neumorphic Security & Identity Verification Gate */}
            <NeumorphicIdentityGate
              companyName={platformConfig.companyName}
              isSignedIn={Boolean(authUser)}
              onSelectSection={onSelectSection}
              onOpenAuth={onOpenAuth}
              onOpenDashboard={onOpenDashboard}
            />

            {/* Compact Hero Card (White 3D Glass / Obsidian-Gold Glass Overlay) */}
            <div
              className={`${
                isWhiteGlass ? 'wg-glass-panel' : 'glass-obsidian-gold'
              } rounded-3xl p-5 sm:p-7 space-y-5`}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-6 space-y-4">
                  <div
                    className={`flex flex-wrap items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-[0.12em] ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  >
                    <span>Hybrid Assets</span>
                    <span aria-hidden="true">·</span>
                    <span>Live Trading &amp; Xchange</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isWeekend
                          ? isWhiteGlass
                            ? 'text-amber-800'
                            : 'text-amber-300'
                          : isWhiteGlass
                          ? 'text-emerald-700'
                          : 'text-emerald-400'
                      }
                    >
                      {isWeekend ? 'Weekend Rest' : 'Mon–Fri Open'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h1
                      data-edit-config="companyName"
                      data-edit-label="Hero Brand Name"
                      className="font-display font-extrabold text-gold-gradient text-3xl sm:text-5xl tracking-tight leading-[1.2] pb-1"
                    >
                      {platformConfig.companyName}
                    </h1>
                    <h2
                      data-edit-config="companyTagline"
                      data-edit-label="Hero Tagline"
                      className={`font-display font-bold text-base sm:text-lg lg:text-xl leading-snug tracking-tight ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {platformConfig.companyTagline}
                    </h2>
                  </div>

                  <p
                    data-edit-config="companyDescription"
                    data-edit-label="Hero Description"
                    className={`text-xs sm:text-sm leading-relaxed max-w-xl line-clamp-2 ${
                      isWhiteGlass ? 'text-slate-600' : 'text-slate-300/90'
                    }`}
                  >
                    {platformConfig.companyDescription}
                  </p>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectSection('plans')}
                      className={`${
                        isWhiteGlass ? 'wg-gold-button' : 'neu-gold-button'
                      } px-4 py-2.5 rounded-xl text-sm inline-flex items-center gap-2`}
                    >
                      <span>View Plans</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectSection('exchanger')}
                      className={`${
                        isWhiteGlass
                          ? 'wg-neu-button text-slate-900 hover:text-amber-800'
                          : 'neu-obsidian-button text-amber-100 hover:text-white'
                      } px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2`}
                    >
                      <ArrowLeftRight
                        className={`w-4 h-4 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
                      />
                      <span>Exchanger</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        authUser && onOpenDashboard
                          ? onOpenDashboard('dashboard')
                          : onOpenAuth('signup')
                      }
                      className={`${
                        isWhiteGlass
                          ? 'wg-neu-button text-slate-800 hover:text-slate-950'
                          : 'neu-obsidian-button text-slate-200 hover:text-amber-200'
                      } px-4 py-2.5 rounded-xl text-sm font-semibold`}
                    >
                      {authUser ? 'Open Vault' : 'Create Account'}
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <AlphatradexLogo3D
                    variant="hero"
                    companyName={platformConfig.companyName}
                    companyGoal={platformConfig.companyGoal}
                    tokenTicker={platformConfig.pumpFunToken.ticker}
                    onSelectFeature={onSelectSection}
                  />
                </div>
              </div>

              {/* Compact 4-Tier Quick Strip (Sculpted 3D Neumorphic Tiles) */}
              <div
                className={`grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t ${
                  isWhiteGlass ? 'border-slate-300/70' : 'border-amber-400/15'
                }`}
              >
                {platformConfig.packages.map((pkg) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(pkg.id);
                      onSelectSection('plans');
                    }}
                    className={`${
                      isWhiteGlass
                        ? 'wg-neu-tile hover:border-amber-500/60'
                        : 'neu-obsidian-tile hover:border-amber-400/55'
                    } p-3 sm:p-3.5 rounded-xl text-left flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 transition-all`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-semibold truncate ${
                          isWhiteGlass ? 'text-amber-800' : 'text-amber-200/85'
                        }`}
                      >
                        {pkg.name}
                      </div>
                      <div
                        className={`font-mono font-bold text-base sm:text-lg tabular-nums ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        ${pkg.capital.toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-mono font-semibold tabular-nums ${
                          isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                        }`}
                      >
                        {pkg.dailyPercent}%/day
                      </div>
                      <div
                        className={`text-[10px] ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        200 days →
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Module 2: Active Hardware/Yield Nodes (100% Visible & Bookable Now with X-Ray Lens) */}
            <ActiveNodePackagesSection
              packages={platformConfig.packages}
              onReserveNode={(pkgId, nodeTitle) => {
                setSelectedPlanId(pkgId);
                try {
                  localStorage.setItem('atx_reserved_node', nodeTitle);
                } catch {
                  // Ignore storage restrictions
                }
                if (authUser && onOpenDashboard) {
                  onOpenDashboard('dashboard');
                } else {
                  onOpenAuth('signup');
                }
              }}
              onViewAllPlans={() => onSelectSection('plans')}
            />

            {/* Module 3: Ecosystem Modules Board */}
            <UpcomingFuturesBoard onSelectSection={onSelectSection} />

            {/* Compact Platform Ecosystem Hub (3D Neumorphic Module Grid) */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <h2
                  className={`font-display font-bold text-base sm:text-lg ${
                    isWhiteGlass ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  Explore Platform Modules
                </h2>
                <span className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
                  Select any desk to view full features &amp; live data
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {hubLinks.map(({ id, tag, title, summary, badge, locked, accent, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectSection(id)}
                    className={`${
                      isWhiteGlass
                        ? 'wg-neu-card hover:border-amber-500/60'
                        : 'neu-obsidian-card hover:border-amber-400/55'
                    } group p-4 rounded-2xl text-left flex flex-col justify-between gap-3 transition-all`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10px] font-mono font-semibold tracking-wider ${
                            accent === 'emerald'
                              ? isWhiteGlass
                                ? 'text-emerald-700'
                                : 'text-emerald-400'
                              : accent === 'sky'
                              ? isWhiteGlass
                                ? 'text-sky-700'
                                : 'text-sky-400'
                              : isWhiteGlass
                              ? 'text-amber-700'
                              : 'text-amber-400'
                          }`}
                        >
                          {tag}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          {badge && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
                                isWhiteGlass
                                  ? 'text-amber-900 bg-amber-100 border-amber-400/80'
                                  : 'text-amber-200 bg-amber-500/20 border-amber-400/50'
                              }`}
                            >
                              {badge}
                            </span>
                          )}
                          {locked && (
                            <Lock
                              className={`w-3.5 h-3.5 ${
                                isWhiteGlass ? 'text-amber-700' : 'text-amber-300/80'
                              }`}
                            />
                          )}
                          <Icon
                            className={`w-4 h-4 transition-colors ${
                              isWhiteGlass
                                ? 'text-slate-600 group-hover:text-amber-700'
                                : 'text-slate-400 group-hover:text-amber-300'
                            }`}
                          />
                        </span>
                      </div>
                      <div
                        className={`font-display font-bold text-sm sm:text-base tracking-tight ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {title}
                      </div>
                      <p
                        className={`text-xs leading-relaxed line-clamp-2 ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {summary}
                      </p>
                    </div>
                    <div
                      className={`flex items-center justify-between text-[11px] font-semibold pt-2 border-t ${
                        isWhiteGlass
                          ? 'text-amber-800 group-hover:text-amber-950 border-slate-300/70'
                          : 'text-amber-300/90 group-hover:text-amber-200 border-amber-400/15'
                      }`}
                    >
                      <span>{locked ? 'Sign Up to Unlock' : 'Open Full Page'}</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </button>
                ))}
              </div>

              {/* Quick Secondary Links: Roadmap & Guide/FAQ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onSelectSection('roadmap')}
                  className={`${
                    isWhiteGlass
                      ? 'wg-glass-panel hover:border-amber-500/55'
                      : 'glass-obsidian-gold hover:border-amber-400/50'
                  } px-4 py-3.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-all`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Compass
                      className={`w-4 h-4 shrink-0 ${
                        isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                      }`}
                    />
                    <span className="min-w-0">
                      <span
                        className={`block text-sm font-display font-bold ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        Canada Institutional Roadmap
                      </span>
                      <span
                        className={`block text-xs truncate ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        Toronto governance, FINTRAC alignment, hydro mining &amp; Proof-of-Reserves
                      </span>
                    </span>
                  </span>
                  <ArrowRight
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-300/80'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => onSelectSection('how-it-works')}
                  className={`${
                    isWhiteGlass
                      ? 'wg-glass-panel hover:border-amber-500/55'
                      : 'glass-obsidian-gold hover:border-amber-400/50'
                  } px-4 py-3.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-all`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <PlayCircle
                      className={`w-4 h-4 shrink-0 ${
                        isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'
                      }`}
                    />
                    <span className="min-w-0">
                      <span
                        className={`block text-sm font-display font-bold ${
                          isWhiteGlass ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        How It Works, Video Guide &amp; FAQ
                      </span>
                      <span
                        className={`block text-xs truncate ${
                          isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        Step-by-step onboarding, motion walkthrough &amp; answers
                      </span>
                    </span>
                  </span>
                  <ArrowRight
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-300/80'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Luxury ALPHATRDX Virtual Cards & Upcoming Ecosystem Showcase */}
            <VirtualCardsEcosystemSection mode="section" onSelectSection={onSelectSection} />

            {/* Canadian-Institutional Corporate Roadmap (Canada-Headquartered Global Operations) */}
            <CorporateRoadmapSection onSelectSection={onSelectSection} />

            {/* Compact Trust Strip (Sculpted 3D Neumorphic Trust Bar) */}
            <div
              className={`${
                isWhiteGlass ? 'wg-neu-card' : 'neu-obsidian-panel'
              } rounded-2xl p-4`}
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div
                  className={`${
                    isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                  } flex items-center gap-2.5 px-3 py-2.5 rounded-xl`}
                >
                  <Star
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass
                        ? 'text-emerald-700 fill-emerald-600'
                        : 'text-emerald-400 fill-emerald-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] truncate ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      Trustpilot
                    </div>
                    <div
                      className={`font-mono font-bold text-sm tabular-nums ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {platformConfig.trustpilotScore.toFixed(1)}/5★
                    </div>
                  </div>
                </div>
                <div
                  className={`${
                    isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                  } flex items-center gap-2.5 px-3 py-2.5 rounded-xl`}
                >
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] truncate ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      Norton Secured
                    </div>
                    <div
                      className={`font-mono font-bold text-sm tabular-nums ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {platformConfig.nortonScore.toFixed(1)}/5 TLS
                    </div>
                  </div>
                </div>
                <div
                  className={`${
                    isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                  } flex items-center gap-2.5 px-3 py-2.5 rounded-xl`}
                >
                  <Award
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-300'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] truncate ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      ISO 27001
                    </div>
                    <div
                      className={`font-mono font-bold text-sm tabular-nums ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {platformConfig.isoScore.toFixed(1)}/5 Audit
                    </div>
                  </div>
                </div>
                <div
                  className={`${
                    isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
                  } flex items-center gap-2.5 px-3 py-2.5 rounded-xl`}
                >
                  <Lock
                    className={`w-4 h-4 shrink-0 ${
                      isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] truncate ${
                        isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      CertiK Web3
                    </div>
                    <div
                      className={`font-mono font-bold text-sm tabular-nums ${
                        isWhiteGlass ? 'text-slate-900' : 'text-white'
                      }`}
                    >
                      {platformConfig.certikScore.toFixed(1)}/5 Vault
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div
              className={`${
                isWhiteGlass ? 'wg-glass-panel border-amber-400/60' : 'glass-obsidian-gold'
              } rounded-2xl px-4 py-3 flex items-start gap-2.5`}
            >
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                }`}
              />
              <p
                data-edit-config="riskDisclosure"
                data-edit-label="Risk Disclosure"
                className={`text-[11px] leading-relaxed ${
                  isWhiteGlass ? 'text-slate-700' : 'text-amber-100/85'
                }`}
              >
                {platformConfig.riskDisclosure}
              </p>
            </div>
          </div>
        );
      })()}

      {/* 1B. DEDICATED HOW IT WORKS & MOTION VIDEO GUIDE PAGE */}
      {activeSection === 'how-it-works' && (
        <div className="space-y-6">
          <HowItWorksGuideModule
            platformConfig={platformConfig}
            mode="page"
            isSignedIn={Boolean(authUser)}
            onSelectSection={onSelectSection}
            onOpenAuth={onOpenAuth}
            onOpenDashboard={onOpenDashboard}
          />

          <HomepageFaqAccordion
            platformConfig={platformConfig}
            isSignedIn={Boolean(authUser)}
            onSelectSection={onSelectSection}
            onOpenAuth={onOpenAuth}
            onOpenDashboard={onOpenDashboard}
          />
        </div>
      )}

      {/* 2. DEDICATED INVESTMENT PLANS PAGE */}
      {activeSection === 'plans' && (
        <div className="space-y-6">
          <div className={`rounded-2xl p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 ${isWhiteGlass ? 'wg-glass-panel border border-white/80' : 'bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}>
            <div className="space-y-1.5">
              <div className={`text-xs font-mono font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                200 PROFIT-DAY CYCLE · MON–FRI EXECUTION
              </div>
              <h1 className={`font-display font-extrabold text-2xl sm:text-3xl tracking-tight ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                Institutional Investment Packages
              </h1>
              <p className={`text-xs sm:text-sm max-w-2xl ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                Every tier earns automated Monday–Friday daily targets with instant profit withdrawals from ${platformConfig.minWithdrawalUsd} and all-plan L1–L3 referral eligibility.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPortalOrAuth('dashboard', 'signup')}
              className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 shrink-0 shadow-md"
            >
              <span>{authUser ? 'Activate Inside Vault' : 'Register to Activate Plan'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {platformConfig.packages.map((pkg) => {
              const isSelected = pkg.id === selectedPlan?.id;
              const dailyUsd = (pkg.capital * pkg.dailyPercent) / 100;
              const total200Usd = dailyUsd * pkg.profitDays;
              return (
                <div
                  key={pkg.id}
                  onClick={() => setSelectedPlanId(pkg.id)}
                  className={`cursor-pointer rounded-2xl p-5 border transition-all flex flex-col justify-between space-y-4 ${
                    isWhiteGlass
                      ? isSelected
                        ? 'wg-neu-card border-amber-500 ring-1 ring-amber-400/50'
                        : 'wg-neu-tile border-white/80 hover:border-amber-400/60'
                      : isSelected
                        ? 'bg-slate-900/95 border-orange-500 shadow-xl'
                        : 'bg-[#0B111E]/78 border-slate-700/70 hover:border-slate-500 shadow-xl'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className={`font-display font-bold text-lg ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>{pkg.name}</span>
                      <span className={`text-[11px] font-mono font-semibold ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                        {pkg.dailyPercent}% / day
                      </span>
                    </div>
                    <div className={`font-mono font-extrabold text-3xl tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                      ${pkg.capital.toLocaleString()}
                    </div>
                    <div className={`text-xs font-mono ${isWhiteGlass ? 'text-amber-800' : 'text-slate-300'}`}>{pkg.aiMode}</div>
                    <p className={`text-xs leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>{pkg.description}</p>
                  </div>

                  <div className={`pt-3 border-t space-y-2 text-xs ${isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800'}`}>
                    <div className="flex items-center justify-between">
                      <span className={isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}>Daily Profit (Mon–Fri)</span>
                      <span className={`font-mono font-bold tabular-nums ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                        +${dailyUsd.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}>{pkg.profitDays}-Day Return</span>
                      <span className={`font-mono font-bold tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                        ${total200Usd.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className={isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}>Capital Withdraw</span>
                      <span className={`font-mono tabular-nums ${isWhiteGlass ? 'text-amber-700 font-medium' : 'text-amber-300'}`}>
                        Anytime ({platformConfig.capitalWithdrawalFeePercent ?? 20}% Fee)
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive 200-Day Projection Panel for Selected Plan */}
          {selectedPlan && (
            <div className={`rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center ${isWhiteGlass ? 'wg-neu-card border border-white/80' : 'bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}>
              <div className="lg:col-span-7 space-y-2">
                <div className={`inline-flex items-center gap-2 text-xs font-mono font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                  <Calculator className="w-4 h-4" />
                  Selected Package Projection · {selectedPlan.name} (${selectedPlan.capital.toLocaleString()})
                </div>
                <h2 className={`font-display font-bold text-xl ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  {selectedPlan.aiMode} — Weekly &amp; Cycle Yield Breakdown
                </h2>
                <p className={`text-xs leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                  Profits credit strictly on active trading weekdays (Monday through Friday). Instant payouts are available as soon as your Income Wallet reaches ${platformConfig.minWithdrawalUsd}.
                </p>
              </div>
              <div className="lg:col-span-5 grid grid-cols-3 gap-3 text-center">
                <div className={`p-3.5 rounded-xl border ${isWhiteGlass ? 'wg-neu-inset border-white/60' : 'bg-slate-900/80 border-slate-800'}`}>
                  <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>Weekly (5d)</div>
                  <div className={`font-mono font-bold text-lg tabular-nums mt-1 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    ${(((selectedPlan.capital * selectedPlan.dailyPercent) / 100) * 5).toFixed(2)}
                  </div>
                </div>
                <div className={`p-3.5 rounded-xl border ${isWhiteGlass ? 'wg-neu-inset border-white/60' : 'bg-slate-900/80 border-slate-800'}`}>
                  <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>Monthly (20d)</div>
                  <div className={`font-mono font-bold text-lg tabular-nums mt-1 ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                    ${(((selectedPlan.capital * selectedPlan.dailyPercent) / 100) * 20).toFixed(0)}
                  </div>
                </div>
                <div className={`p-3.5 rounded-xl border ${isWhiteGlass ? 'wg-neu-inset border-white/60' : 'bg-slate-900/80 border-slate-800'}`}>
                  <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>200 Profit Days</div>
                  <div className={`font-mono font-bold text-lg tabular-nums mt-1 ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                    $
                    {(
                      ((selectedPlan.capital * selectedPlan.dailyPercent) / 100) *
                      selectedPlan.profitDays
                    ).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Defensive Sign-Up Gate for Member-Only Modules */}
      {platformConfig.moduleControls?.requireSignupForTradingModules !== false &&
        !authUser &&
        (activeSection === 'ai-trading' ||
          activeSection === 'forex' ||
          activeSection === 'pump-fun') && (
          <div className="max-w-xl mx-auto rounded-2xl p-8 border border-amber-400/70 bg-gradient-to-br from-[#FFFDF7] via-[#FEF9EA] to-[#FAEDC7] text-slate-900 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="font-display font-bold text-2xl text-slate-900">
              Verified Member Access Required
            </h1>
            <p className="text-sm text-slate-700 leading-relaxed">
              Sign Up (KYC) or Sign In to unlock AI Trading Desk, Forex Market WebTerminal, and {platformConfig.pumpFunToken.name} Coin.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white text-sm font-bold shadow-md transition-colors inline-flex items-center gap-2"
              >
                <span>Complete Sign Up (KYC)</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="px-5 py-2.5 rounded-xl border border-amber-400 bg-white text-slate-900 text-sm font-semibold hover:bg-amber-50 transition-colors"
              >
                Sign In
              </button>
            </div>
          </div>
        )}

      {/* 3. DEDICATED AI TRADING DESK PAGE */}
      {(authUser || platformConfig.moduleControls?.requireSignupForTradingModules === false) &&
        platformConfig.moduleControls?.aiTradingEnabled !== false &&
        activeSection === 'ai-trading' && (
        <div className="space-y-6">
          <div className={`rounded-2xl p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 ${isWhiteGlass ? 'wg-glass-panel border border-white/80' : 'bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}>
            <div className="space-y-1.5">
              <div className={`inline-flex items-center gap-2 text-xs font-mono font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                <Bot className="w-4 h-4" />
                <span>ALGORITHMIC EXECUTION ARCHITECTURE</span>
              </div>
              <h1 className={`font-display font-extrabold text-2xl sm:text-3xl tracking-tight ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                AI Robot Execution Desk (Mon–Fri)
              </h1>
              <p className={`text-xs sm:text-sm max-w-2xl ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                Automated institutional trading engines allocated by plan tier. Weekend sessions (Saturday &amp; Sunday) enter Weekend Rest with zero counter increment.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span
                className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold ${
                  isWeekend
                    ? isWhiteGlass
                      ? 'border-amber-400/70 bg-amber-50 text-amber-800'
                      : 'border-amber-500/50 bg-amber-950/50 text-amber-300'
                    : isWhiteGlass
                      ? 'border-emerald-400/70 bg-emerald-50 text-emerald-800'
                      : 'border-emerald-500/50 bg-emerald-950/50 text-emerald-300'
                }`}
              >
                {isWeekend ? 'Weekend Rest Active' : 'Mon–Fri AI Execution Live'}
              </span>
              <button
                type="button"
                onClick={() => openPortalOrAuth('dashboard', 'signin')}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold transition-colors shadow-md"
              >
                {authUser ? 'Open AI Desk' : 'Launch Vault AI'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {platformConfig.packages.map((pkg) => (
              <div
                key={pkg.id}
                className={`rounded-2xl p-6 space-y-3 ${isWhiteGlass ? 'wg-neu-card border border-white/80' : 'bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}
              >
                <div className="flex items-center justify-between">
                  <h2 className={`font-display font-bold text-lg ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>{pkg.aiMode}</h2>
                  <span className={`font-mono text-xs font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                    {pkg.name} · ${pkg.capital}
                  </span>
                </div>
                <p className={`text-xs sm:text-sm leading-relaxed ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>{pkg.description}</p>
                <div className={`pt-3 border-t flex items-center justify-between text-xs font-mono ${isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800'}`}>
                  <span className={isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}>Daily Target Rate</span>
                  <span className={`font-bold ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                    {pkg.dailyPercent}% (${((pkg.capital * pkg.dailyPercent) / 100).toFixed(2)} / day)
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className={`rounded-2xl p-5 flex items-center gap-3 text-xs sm:text-sm ${isWhiteGlass ? 'wg-neu-tile border border-white/80 text-slate-700' : 'bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/70 text-slate-300 shadow-xl'}`}>
            <Calendar className={`w-5 h-5 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`} />
            <span>
              Execution runs 5 profit days per week (Monday to Friday, ~280 calendar days to reach 200 profit days). Realized returns settle into your Income Wallet automatically.
            </span>
          </div>
        </div>
      )}

      {/* 4. DEDICATED ALPHATRDX.COM PROPRIETARY FOREX WEBTERMINAL & COPY TRADE PAGE */}
      {(authUser || platformConfig.moduleControls?.requireSignupForTradingModules === false) &&
        platformConfig.moduleControls?.forexMarketEnabled !== false &&
        activeSection === 'forex' && (
        <div className="space-y-5">
          <div className={`rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 ${isWhiteGlass ? 'wg-glass-panel border border-white/80' : 'bg-[#0B111E]/85 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}>
            <div className="space-y-1">
              <div className={`inline-flex items-center gap-2 text-xs font-mono font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                <Globe className="w-4 h-4" />
                ALPHATRDX.COM LIVE WEBTERMINAL · 3 ACCOUNT CATEGORIES · COPY TRADE
              </div>
              <h1 className={`font-display font-extrabold text-2xl sm:text-3xl tracking-tight ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                {platformConfig.companyName} Forex WebTerminal &amp; Copy Trading
              </h1>
            </div>
            <button
              type="button"
              onClick={() => openPortalOrAuth('forex-market', 'signin')}
              className="px-4 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors shrink-0 shadow-md"
            >
              <span>{authUser ? 'Trade Inside Vault' : 'Sign In to Trade Live'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <ForexMarketView
            mode="preview"
            onRequireAuth={() => openPortalOrAuth('forex-market', 'signin')}
            onNavigateToDeposit={() => openPortalOrAuth('dashboard', 'signin')}
            onNavigateToPackages={() => onSelectSection('plans')}
          />
        </div>
      )}

      {/* 5. DEDICATED ALPHATRDX.COM COIN + 3D QUANTUM MINING PAGE */}
      {(authUser || platformConfig.moduleControls?.requireSignupForTradingModules === false) &&
        platformConfig.moduleControls?.coinMiningEnabled !== false &&
        activeSection === 'pump-fun' && (
        <div className="space-y-6">
          <AlphatradexCoinHub
            mode="preview"
            onRequireAuth={() => openPortalOrAuth('pump-fun', 'signin')}
            onPrimaryHeroAction={() => openPortalOrAuth('pump-fun', 'signin')}
            primaryHeroLabel={authUser ? 'Open Mining & Allocation Vault' : 'Access Mining Portal'}
          />

          <div className={`rounded-2xl p-6 space-y-4 ${isWhiteGlass ? 'wg-neu-card border border-white/80' : 'bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className={`font-display font-bold text-lg ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  {platformConfig.pumpFunToken.name} (${platformConfig.pumpFunToken.ticker}) · Solana On-Chain Details
                </h2>
                <p className={`text-xs mt-1 max-w-2xl ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                  {platformConfig.pumpFunToken.description}
                </p>
              </div>
              <div className="text-right font-mono">
                <div className={`text-xs ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>Market Cap</div>
                <div className={`text-lg font-bold tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                  ${platformConfig.pumpFunToken.marketCapUsd.toLocaleString()}
                </div>
              </div>
            </div>

            <div className={`flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border ${isWhiteGlass ? 'wg-neu-inset border-white/60' : 'bg-slate-900/80 border-slate-800'}`}>
              <div className="min-w-0">
                <div className={`text-[11px] ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>Verified Solana Mint Address</div>
                <div className={`font-mono text-xs break-all ${isWhiteGlass ? 'text-slate-900' : 'text-slate-100'}`}>
                  {platformConfig.pumpFunToken.mintAddress}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyMint}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${isWhiteGlass ? 'wg-neu-button text-slate-800' : 'bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700'}`}
                >
                  {copiedMint ? <Check className={`w-3.5 h-3.5 ${isWhiteGlass ? 'text-emerald-600' : 'text-emerald-400'}`} /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMint ? 'Copied' : 'Copy Mint'}
                </button>
                <a
                  href={platformConfig.pumpFunToken.pumpFunUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-500 shadow-sm"
                >
                  <span>View on Pump.fun</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. DEDICATED MULTI-LEVEL REFERRAL PROGRAM PAGE (Mentor card shown only to gifted Mentors) */}
      {activeSection === 'mentor-referral' && (
        <div className="space-y-6">
          <div className={`rounded-2xl p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 ${isWhiteGlass ? 'wg-glass-panel border border-white/80' : 'bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}>
            <div className="space-y-1.5">
              <div className={`inline-flex items-center gap-2 text-xs font-mono font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                <Users className="w-4 h-4" />
                <span>ALL-PLAN MULTI-LEVEL COMMISSION STRUCTURE</span>
              </div>
              <h1 className={`font-display font-extrabold text-2xl sm:text-3xl tracking-tight ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                {userProfile?.isMentor
                  ? 'Referral & Mentor Commission Program'
                  : 'Referral Commission Program'}
              </h1>
              <p className={`text-xs sm:text-sm max-w-2xl ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                Every active investment package pays instant Level 1–3 referral commissions directly into your Income Wallet.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPortalOrAuth('dashboard', 'signup')}
              className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 shadow-md"
            >
              <span>{authUser ? 'Copy My Referral Link' : 'Get Your Referral Link'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`grid grid-cols-1 gap-5 ${
              userProfile?.isMentor && platformConfig.mentorConfig?.enabled
                ? 'md:grid-cols-4'
                : 'md:grid-cols-3'
            }`}
          >
            <div className={`p-6 rounded-2xl text-center space-y-2 ${isWhiteGlass ? 'wg-neu-card border border-white/80' : 'bg-[#0B111E]/80 border border-slate-700/70 shadow-xl'}`}>
              <div className={`text-xs font-mono uppercase ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>Level 1 · Direct</div>
              <div className={`font-mono font-extrabold text-4xl tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                {platformConfig.mlmRates.level1}%
              </div>
              <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                Earned immediately on every direct referral package activation.
              </p>
            </div>
            <div className={`p-6 rounded-2xl text-center space-y-2 ${isWhiteGlass ? 'wg-neu-card border border-white/80' : 'bg-[#0B111E]/80 border border-slate-700/70 shadow-xl'}`}>
              <div className={`text-xs font-mono uppercase ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>Level 2 · Network</div>
              <div className={`font-mono font-extrabold text-4xl tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                {platformConfig.mlmRates.level2}%
              </div>
              <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                Earned on second-tier network activations across all investment tiers.
              </p>
            </div>
            <div className={`p-6 rounded-2xl text-center space-y-2 ${isWhiteGlass ? 'wg-neu-card border border-white/80' : 'bg-[#0B111E]/80 border border-slate-700/70 shadow-xl'}`}>
              <div className={`text-xs font-mono uppercase ${isWhiteGlass ? 'text-slate-500' : 'text-slate-400'}`}>Level 3 · Depth</div>
              <div className={`font-mono font-extrabold text-4xl tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>
                {platformConfig.mlmRates.level3}%
              </div>
              <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                Earned across third-level partner activations with instant payout access.
              </p>
            </div>
            {userProfile?.isMentor && platformConfig.mentorConfig?.enabled && (
              <div className={`p-6 rounded-2xl text-center space-y-2 ${isWhiteGlass ? 'wg-neu-card border border-sky-400/70' : 'bg-[#0B111E]/80 border border-sky-500/45 shadow-xl'}`}>
                <div className={`text-xs font-mono uppercase ${isWhiteGlass ? 'text-sky-700' : 'text-sky-400'}`}>Mentor · Override</div>
                <div className={`font-mono font-extrabold text-4xl tabular-nums ${isWhiteGlass ? 'text-sky-700' : 'text-sky-300'}`}>
                  {platformConfig.mentorConfig.mentorCommissionPercent}%
                </div>
                <p className={`text-xs ${isWhiteGlass ? 'text-slate-600' : 'text-slate-300'}`}>
                  Paid to assigned Mentors on partner activations ({platformConfig.mentorConfig.volumeMultiplier}× team rule).
                </p>
              </div>
            )}
          </div>

          {/* Interactive Referral Earnings Simulator */}
          <div className={`rounded-2xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center ${isWhiteGlass ? 'wg-neu-card border border-white/80' : 'bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/70 shadow-xl'}`}>
            <div className="lg:col-span-7 space-y-4">
              <div className={`flex items-center gap-2 text-xs font-mono font-semibold ${isWhiteGlass ? 'text-amber-700' : 'text-orange-400'}`}>
                <Calculator className="w-4 h-4" />
                <span>INTERACTIVE TEAM COMMISSION SIMULATOR</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={`block text-xs mb-1 ${isWhiteGlass ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>L1 Volume ($)</label>
                  <input
                    type="number"
                    min={0}
                    value={simL1Volume}
                    onChange={(e) => setSimL1Volume(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg font-mono text-sm tabular-nums ${isWhiteGlass ? 'wg-input text-slate-900' : 'border border-slate-700 bg-slate-900/90 text-white'}`}
                  />
                </div>
                <div>
                  <label className={`block text-xs mb-1 ${isWhiteGlass ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>L2 Volume ($)</label>
                  <input
                    type="number"
                    min={0}
                    value={simL2Volume}
                    onChange={(e) => setSimL2Volume(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg font-mono text-sm tabular-nums ${isWhiteGlass ? 'wg-input text-slate-900' : 'border border-slate-700 bg-slate-900/90 text-white'}`}
                  />
                </div>
                <div>
                  <label className={`block text-xs mb-1 ${isWhiteGlass ? 'text-slate-600 font-medium' : 'text-slate-400'}`}>L3 Volume ($)</label>
                  <input
                    type="number"
                    min={0}
                    value={simL3Volume}
                    onChange={(e) => setSimL3Volume(e.target.value)}
                    className={`w-full px-3 py-2 rounded-lg font-mono text-sm tabular-nums ${isWhiteGlass ? 'wg-input text-slate-900' : 'border border-slate-700 bg-slate-900/90 text-white'}`}
                  />
                </div>
              </div>
            </div>

            <div className={`lg:col-span-5 p-5 rounded-xl border space-y-2 text-xs ${isWhiteGlass ? 'wg-neu-inset border-white/60' : 'bg-slate-900/80 border-slate-800'}`}>
              <div className="flex items-center justify-between">
                <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>L1 Payout ({platformConfig.mlmRates.level1}%)</span>
                <span className={`font-mono font-semibold tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>${l1Commission.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>L2 Payout ({platformConfig.mlmRates.level2}%)</span>
                <span className={`font-mono font-semibold tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>${l2Commission.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className={isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}>L3 Payout ({platformConfig.mlmRates.level3}%)</span>
                <span className={`font-mono font-semibold tabular-nums ${isWhiteGlass ? 'text-slate-900' : 'text-white'}`}>${l3Commission.toFixed(2)}</span>
              </div>
              <div className={`pt-2 border-t flex items-center justify-between text-sm ${isWhiteGlass ? 'border-slate-300/70' : 'border-slate-800'}`}>
                <span className={`font-semibold ${isWhiteGlass ? 'text-slate-800' : 'text-slate-200'}`}>Total Instant Bonus</span>
                <span className={`font-mono font-extrabold tabular-nums ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}>
                  ${totalSimCommission.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7. DEDICATED FOREX & CRYPTO NEWS HUB (Myfxbook-Style Auto-Publishing Desk) */}
      {activeSection === 'forex-news' && <ForexNewsHub />}

      {/* 7A. DEDICATED MULTI-CURRENCY & E-WALLET EXCHANGER PREVIEW PAGE */}
      {activeSection === 'exchanger' && <MultiCurrencyExchangerView />}

      {/* 7A-2. DEDICATED ALPHATRDX VIRTUAL CARDS & UPCOMING ECOSYSTEM PAGE */}
      {activeSection === 'virtual-cards' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectSection('home')}
              className={`inline-flex items-center gap-2 text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors border ${
                isWhiteGlass
                  ? 'wg-neu-button text-slate-800 hover:text-amber-700 border-white/80'
                  : 'text-amber-200 hover:text-white bg-[#0B111E]/85 border-slate-700/90 hover:border-amber-400/70'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Home Overview
            </button>
            <span className={`text-xs font-mono ${isWhiteGlass ? 'text-amber-700 font-medium' : 'text-amber-300/90'}`}>
              ALPHATRDX Private Issuance · Virtual Cards
            </span>
          </div>
          <VirtualCardsEcosystemSection mode="page" onSelectSection={onSelectSection} />
        </div>
      )}

      {/* 7B. DEDICATED MEME LAUNCHPAD PAGE */}
      {activeSection === 'meme-launchpad' && (
        <MemeLaunchpadView onRequireAuth={() => onOpenAuth('signin')} />
      )}

      {/* 7C. DEDICATED BOOSTER ENGINE & WALKTHROUGH PAGE */}
      {activeSection === 'booster' && (
        <div className="space-y-6">
          <BoosterEngineView
            onRequireAuth={() => onOpenAuth('signin')}
            onAccessMiningPortal={() =>
              authUser && onOpenDashboard
                ? onOpenDashboard('pump-fun')
                : onSelectSection('pump-fun')
            }
          />
          <BoosterWalkthroughMotion
            onActionCta={() =>
              authUser && onOpenDashboard ? onOpenDashboard('booster') : onOpenAuth('signup')
            }
          />
        </div>
      )}

      {/* 7D. DEDICATED PLATFORM ROADMAP PAGE */}
      {activeSection === 'roadmap' && <PlatformRoadmapView />}

      {/* 8. DEDICATED TERMS & CONDITIONS PAGE */}
      {activeSection === 'terms' && (
        <TermsAndConditionsView
          onBack={() => onSelectSection('home')}
          backLabel={authUser && onOpenDashboard ? 'Back to Home Overview' : 'Back to Home Overview'}
        />
      )}
    </main>
  );
};
