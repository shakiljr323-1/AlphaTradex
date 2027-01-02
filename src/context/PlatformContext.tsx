import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateEmail,
  User,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  buildDefaultPaymentMethods,
  DEFAULT_BOOSTER_CONFIG,
  DEFAULT_EXCHANGER_CONFIG,
  DEFAULT_GLOBAL_KYC_SETTINGS,
  DEFAULT_LAUNCH_COUNTDOWN_CONFIG,
  DEFAULT_MEME_LAUNCHPAD_CONFIG,
  DEFAULT_PLATFORM_CONFIG,
  DEFAULT_ROADMAP_CONFIG,
  DEFAULT_SUPPORT_AUTO_RESPONDER,
  DEFAULT_WEB3_PAYMENT_CONFIG,
  SUPER_ADMIN_EMAIL,
} from '../constants/defaults';
import {
  auth,
  AUTH_ACTION_CODE_SETTINGS,
  db,
  googleProvider,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
  sanitizeAuthErrorMessage,
  signInWithGoogleSmart,
} from '../lib/firebase';
import { clearGoogleChatToken } from '../lib/googleChat';
import { isSuperAdminRouteUrl } from '../utils/adminRoute';
import {
  getEffectiveReferralCode,
  getScopedCommissionsForUser,
  getScopedDownlineForUser,
  REFERRAL_CODE_REGEX,
  REFERRAL_CODE_TAKEN_ERROR,
  validateCustomReferralCode,
} from '../utils/referralCode';
import {
  AdminActionLog,
  AdminModuleControls,
  AutoCompoundConfig,
  BannerAdConfig,
  BoosterConfig,
  BoosterNode,
  BoosterTierConfig,
  CoinMiningPlan,
  CoinMiningStake,
  CoinTapAccount,
  CopyTraderProfile,
  CopyTradeSubscription,
  CryptoDeposit,
  CryptoNetwork,
  ForexAccountTierConfig,
  ForexAccountTierId,
  ForexPlatformConfig,
  ForexTrade,
  GlobalKycSettings,
  GuideLanguage,
  GuideLocalizedText,
  HowItWorksConfig,
  HowItWorksStepConfig,
  IdType,
  Investment,
  InvestmentPackage,
  KycApiVerificationStatus,
  KycProviderId,
  LeaderboardCategory,
  LeaderboardConfig,
  LeaderboardEntry,
  LeaderboardEntrySource,
  LeaderboardTimeframe,
  LiveContentOverrides,
  LiveEditableConfigField,
  LoginActivityRecord,
  MarketingCardCategory,
  MarketingCardStats,
  MarketingCardsConfig,
  MarketingCardTemplateConfig,
  MarketingCardThemeId,
  ProfitRateChangeEntry,
  MemeCoinInvestment,
  MemeLaunchpadChain,
  MemeLaunchpadConfig,
  MemeLaunchpadStatus,
  MemeLaunchpadToken,
  MemeLaunchpadTrade,
  MlmCommission,
  MotionAccentColor,
  MotionSceneBeat,
  MotionVideoCardConfig,
  MotionVisualPreset,
  P2PTransfer,
  PackageFundingSource,
  PaymentMethodConfig,
  PlatformConfig,
  PlatformConfigSectionId,
  PriceAlert,
  PriceAlertCondition,
  PriceAlertStatus,
  PriceAlertSymbol,
  PromoCode,
  PromoCodeType,
  PromoRedemption,
  ReferralLinkRecord,
  ReferralStats,
  RoadmapConfig,
  RoadmapPhase,
  RoadmapPhaseStatus,
  SupportAutoResponderConfig,
  SupportChatMessage,
  SupportChatThread,
  SupportLinksConfig,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  TicketConfirmationReceipt,
  UserMissionProfile,
  UserNotification,
  UserPaymentMethod,
  UserProfile,
  WalletTransfer,
  Web3ChainKey,
  Web3PaymentConfig,
  WhitelistedWallet,
  Withdrawal,
} from '../types/platform';
import {
  boosterNodeToInvestment,
  computeCapitalWithdrawalBreakdown,
  computeCoinStakeMetrics,
  computeInvestmentMetrics,
  DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT,
  evaluateProfitClaimEligibility,
  formatTimestamp,
  generateHandleFromUid,
  getWeeklyFridayWindow,
  isMentorVolumeUnlockedForProfile,
  MENTOR_MIN_WITHDRAWAL_USD,
  MIN_CAPITAL_WITHDRAWAL_DAYS,
  resolveMinClaimDays,
  sha256Hex,
} from '../utils/investmentMath';
import {
  buildKycStatusEmail,
  loadResendConfigFromFirestore,
  sendViaSendEmailEndpoint,
} from '../utils/resendEmailClient';

interface KycDraft {
  fullName: string;
  referralCode: string;
  idType: IdType | '';
  idNumber: string;
  idPhotoData: string;
  portraitPhotoData: string;
  countryCode?: string;
  countryName?: string;
  phoneDialPrefix?: string;
  phoneNumber?: string;
  phoneVerified?: boolean;
}

export const ULTRA_PRO_ACTIVATION_USD = 1000;

interface PlatformContextValue {
  authUser: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  profileLoading: boolean;
  provisioningError: string | null;
  authRedirectError: string | null;
  retryProfileSync: () => Promise<void>;
  isAdminUser: boolean;
  adminCheckReady: boolean;
  platformConfig: PlatformConfig;
  investments: Investment[];
  deposits: CryptoDeposit[];
  withdrawals: Withdrawal[];
  p2pTransfers: P2PTransfer[];
  walletTransfers: WalletTransfer[];
  mlmCommissions: MlmCommission[];
  memeCoinInvestments: MemeCoinInvestment[];
  coinMiningStakes: CoinMiningStake[];
  coinTapAccount: CoinTapAccount | null;
  downlineReferrals: ReferralLinkRecord[];
  referralLinkClicks: number;
  savedPaymentMethods: UserPaymentMethod[];
  forexTrades: ForexTrade[];
  copyTradeSubscriptions: CopyTradeSubscription[];
  supportChatThread: SupportChatThread | null;
  supportChatMessages: SupportChatMessage[];
  supportTickets: SupportTicket[];
  userNotifications: UserNotification[];
  whitelistedWallets: WhitelistedWallet[];
  loginActivities: LoginActivityRecord[];
  missionProfile: UserMissionProfile | null;
  priceAlerts: PriceAlert[];
  promoRedemptions: PromoRedemption[];
  launchpadTokens: MemeLaunchpadToken[];
  launchpadTrades: MemeLaunchpadTrade[];
  boosterNodes: BoosterNode[];
  // Auth & KYC
  signInWithGoogle: (
    referralCode?: string,
    kycDraft?: Partial<KycDraft>
  ) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signUpWithKyc: (params: {
    email: string;
    password: string;
    fullName: string;
    referralCode: string;
    idType: IdType;
    idNumber: string;
    idPhotoData: string;
    portraitPhotoData: string;
    countryCode: string;
    countryName: string;
    phoneDialPrefix: string;
    phoneNumber: string;
    phoneVerified: boolean;
  }) => Promise<{ needsEmailVerification: boolean }>;
  submitKycUpdate: (params: {
    fullName: string;
    idType: IdType;
    idNumber: string;
    idPhotoData: string;
    idBackPhotoData?: string;
    portraitPhotoData: string;
    kycCountryCode?: string;
    kycCountryName?: string;
    kycDateOfBirth?: string;
    kycNationality?: string;
    kycIssueDate?: string;
    kycExpiryDate?: string;
    kycAddress?: string;
    kycVerificationMethod?: string;
    kycApiVerificationStatus?: KycApiVerificationStatus;
    kycOcrConfidence?: number;
    kycLivenessPassed?: boolean;
  }) => Promise<void>;
  updateProfileAvatar: (avatarData: string, fullName?: string) => Promise<void>;
  updateUserPhone: (params: {
    countryCode: string;
    countryName: string;
    phoneDialPrefix: string;
    phoneNumber: string;
    phoneVerified: boolean;
  }) => Promise<void>;
  updateAccountEmail: (
    newEmail: string,
    currentPassword?: string
  ) => Promise<{ status: 'updated' | 'verification_sent'; email: string }>;
  checkReferralCodeAvailability: (
    rawCode: string,
    excludeUid?: string
  ) => Promise<{ available: boolean; normalized: string; error?: string }>;
  updateUserReferralCode: (rawCode: string) => Promise<string>;
  adminUpdateUserReferralCode: (targetUid: string, rawCode: string) => Promise<string>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthVerification: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  // User Financial Operations
  submitCryptoDeposit: (params: {
    network: CryptoNetwork;
    amountUsd: number;
    txId: string;
  }) => Promise<void>;
  verifyWeb3AutoDeposit: (params: {
    network: Web3ChainKey;
    txHash: string;
  }) => Promise<{
    status: 'pending_mining' | 'confirming' | 'credited';
    confirmations: number;
    requiredConfirmations: number;
    verifiedAmountUsd?: number;
    newDepositBalance?: number;
    depositId?: string;
    blockNumber?: number;
    fromAddress?: string;
    toAddress?: string;
    tokenContract?: string;
    txHash: string;
    network: Web3ChainKey;
    explorerUrl?: string;
    message: string;
  }>;
  requestWithdrawalOtp: (params: {
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => Promise<{
    ok: boolean;
    emailMasked: string;
    expiresInSeconds: number;
    deliveryMode: string;
    previewCode?: string;
    message: string;
  }>;
  verifyWithdrawalOtp: (params: {
    code: string;
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => Promise<{
    ok: boolean;
    verified: boolean;
    otpVerificationToken: string;
    expiresAtIso: string;
  }>;
  setupTotp2fa: () => Promise<{
    ok: boolean;
    secretFormatted: string;
    otpauthUri: string;
    qrDataUrl: string;
    issuer: string;
    expiresInSeconds: number;
  }>;
  enableTotp2fa: (code: string) => Promise<{
    ok: boolean;
    enabled: boolean;
    enrolledAtMs: number;
    backupCodes: string[];
    backupCodesRemaining: number;
  }>;
  verifyWithdrawalTotp: (params: {
    code: string;
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => Promise<{
    ok: boolean;
    verified: boolean;
    method: 'totp';
    usedBackupCode: boolean;
    backupCodesRemaining: number;
    otpVerificationToken: string;
    expiresAtIso: string;
  }>;
  verifyTotpAction: (
    code: string,
    action: string
  ) => Promise<{
    ok: boolean;
    verified: boolean;
    usedBackupCode: boolean;
    backupCodesRemaining: number;
  }>;
  updateTotpPolicies: (params: {
    code: string;
    requireForWithdrawals: boolean;
    requireForSensitiveChanges: boolean;
  }) => Promise<{
    ok: boolean;
    requireForWithdrawals: boolean;
    requireForSensitiveChanges: boolean;
    backupCodesRemaining: number;
  }>;
  regenerateTotpBackupCodes: (code: string) => Promise<{
    ok: boolean;
    backupCodes: string[];
    backupCodesRemaining: number;
  }>;
  disableTotp2fa: (code: string) => Promise<{ ok: boolean; enabled: boolean }>;
  activatePackage: (pkg: InvestmentPackage, fundingSource?: PackageFundingSource) => Promise<void>;
  transferIncomeToDepositWallet: (amountUsd: number) => Promise<void>;
  activateUltraProAccount: () => Promise<void>;
  transferDepositToTradingWallet: (amountUsd: number) => Promise<void>;
  transferTradingWalletOut: (amountUsd: number, destination: 'deposit' | 'income') => Promise<void>;
  claimInvestmentProfit: (investment: Investment) => Promise<number>;
  withdrawInstantProfit: (params: {
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
    source: 'package_profit' | 'mlm_commission' | 'mentor_profit';
    settlementMode?: 'pending' | 'completed';
    otpVerificationToken?: string;
    promoCode?: string;
  }) => Promise<{
    withdrawalId: string;
    status: string;
    amountUsd: number;
    feePercent: number;
    feeUsd: number;
    feeDiscountUsd: number;
    promoCode: string;
    netPayoutUsd: number;
    isMentorFee: boolean;
  }>;
  requestManualCapitalWithdrawal: (params: {
    investment: Investment;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => Promise<{ feeUsd: number; netPayoutUsd: number; feePercent: number }>;
  requestBoosterCapitalWithdrawal: (params: {
    node: BoosterNode;
    packageNumber?: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => Promise<{ feeUsd: number; netPayoutUsd: number; feePercent: number }>;
  sendP2PTransfer: (params: {
    recipientQuery: string;
    amountUsd: number;
    note: string;
  }) => Promise<void>;
  investPumpFunMemeCoin: (params: {
    amountUsd: number;
    paymentMethod: 'USD_VAULT' | 'SOL_WALLET';
    txSignature?: string;
  }) => Promise<void>;
  // Paid Coin Mining & Free Tap-to-Mine Operations
  startCoinMiningStake: (plan: CoinMiningPlan, amountUsd: number) => Promise<void>;
  claimCoinMiningInterest: (stake: CoinMiningStake) => Promise<{ claimedUsd: number; claimedCoins: number }>;
  syncTapMiningProgress: (params: {
    addedCoins: number;
    energy: number;
    dayKey: string;
  }) => Promise<void>;
  claimTapMiningRewards: (pendingLocalCoins?: number) => Promise<{ claimedCoins: number; creditedUsd: number }>;
  // User Saved Payment Methods
  addUserPaymentMethod: (params: {
    label: string;
    methodId: string;
    methodName: string;
    accountAddress: string;
    accountHolder: string;
    isDefault?: boolean;
  }) => Promise<void>;
  setDefaultUserPaymentMethod: (methodDocId: string) => Promise<void>;
  deleteUserPaymentMethod: (methodDocId: string) => Promise<void>;
  // Forex WebTerminal & Copy Trade
  openForexTrade: (params: {
    symbol: string;
    direction: 'BUY' | 'SELL';
    tier: ForexAccountTierConfig;
    lots: number;
    leverage: number;
    entryPrice: number;
    slPrice: number;
    tpPrice: number;
    marginUsd: number;
    commissionUsd: number;
  }) => Promise<void>;
  closeForexTrade: (
    trade: ForexTrade,
    closePrice: number,
    realizedPnlUsd: number
  ) => Promise<void>;
  startCopyTrade: (params: {
    trader: CopyTraderProfile;
    accountTierId: ForexAccountTierId;
    allocatedUsd: number;
    riskMultiplier: number;
    stopLossPercent: number;
  }) => Promise<void>;
  claimCopyTradeProfit: (sub: CopyTradeSubscription) => Promise<number>;
  stopCopyTrade: (
    sub: CopyTradeSubscription
  ) => Promise<{ returnedCapitalUsd: number; claimedProfitUsd: number }>;
  // Super Admin Actions
  globalEditMode: boolean;
  setGlobalEditMode: (enabled: boolean) => void;
  saveLiveOverride: (params: {
    kind: 'text' | 'image' | 'branding';
    key: string;
    value: string;
    configField?: LiveEditableConfigField;
    brandingPatch?: {
      companyName?: string;
      companyTagline?: string;
      brandLogoUrl?: string;
    };
  }) => Promise<void>;
  resetLiveOverride: (kind: 'text' | 'image' | 'branding', key: string) => Promise<void>;
  resetAllLiveOverrides: () => Promise<void>;
  updatePlatformConfig: (next: PlatformConfig) => Promise<void>;
  updatePlatformConfigSection: (
    sectionId: PlatformConfigSectionId | string,
    payload: Record<string, unknown>
  ) => Promise<void>;
  approveCryptoDeposit: (deposit: CryptoDeposit, adminNote?: string) => Promise<void>;
  rejectCryptoDeposit: (deposit: CryptoDeposit, adminNote: string) => Promise<void>;
  approveKyc: (targetUid: string, note?: string) => Promise<{ emailSent?: boolean; emailError?: string } | void>;
  rejectKyc: (targetUid: string, reason?: string) => Promise<{ emailSent?: boolean; emailError?: string } | void>;
  requestKycResubmission: (targetUid: string, reason: string) => Promise<{ emailSent?: boolean; emailError?: string } | void>;
  setUserKycStatus: (
    targetUid: string,
    status: UserProfile['kycStatus'],
    reason?: string
  ) => Promise<void>;
  verifyUserPhone: (targetUid: string, verified: boolean) => Promise<void>;
  bulkApproveKyc: (targetUids: string[]) => Promise<number>;
  bulkVerifyPhones: (targetUids: string[]) => Promise<number>;
  approveCapitalWithdrawal: (
    withdrawal: Withdrawal,
    adminNote?: string,
    payoutTxHash?: string
  ) => Promise<void>;
  rejectCapitalWithdrawal: (withdrawal: Withdrawal, adminNote: string) => Promise<void>;
  updateWithdrawalNote: (
    withdrawalId: string,
    adminNote: string,
    payoutTxHash?: string
  ) => Promise<void>;
  giftMentorAccount: (params: {
    targetUid: string;
    giftedCapital: number;
    dailyPercent: number;
    aiMode: string;
  }) => Promise<void>;
  revokeMentorAccess: (targetUid: string) => Promise<void>;
  giftUserDepositWallet: (params: {
    targetUid: string;
    amountUsd: number;
    note?: string;
  }) => Promise<void>;
  adminSetUltraProStatus: (targetUid: string, active: boolean) => Promise<void>;
  adjustUserBalance: (params: {
    targetUid: string;
    wallet: 'usdBalance' | 'profitBalance' | 'tradingBalance';
    mode: 'credit' | 'debit';
    amountUsd: number;
    reason: string;
  }) => Promise<void>;
  setUserSuspension: (targetUid: string, suspended: boolean, reason: string) => Promise<void>;
  // Live Support Chat & Complaint Tickets
  sendClientSupportMessage: (text: string, topicTag?: string) => Promise<void>;
  markClientChatRead: () => Promise<void>;
  createSupportTicket: (params: {
    category: SupportTicketCategory;
    priority: SupportTicketPriority;
    subject: string;
    description: string;
    referenceId?: string;
  }) => Promise<TicketConfirmationReceipt>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  sendAdminSupportReply: (
    targetUser: { uid: string; fullName: string; email: string; handle: string },
    text: string
  ) => Promise<void>;
  markAdminChatRead: (targetUid: string) => Promise<void>;
  setSupportChatStatus: (targetUid: string, status: 'open' | 'resolved') => Promise<void>;
  updateSupportTicket: (
    ticketId: string,
    params: { status: SupportTicketStatus; adminReply: string }
  ) => Promise<void>;
  // Marketing Photo Card Studio stats & telemetry
  marketingCardStats: MarketingCardStats;
  trackMarketingCardEvent: (event: 'generated' | 'shared') => Promise<void>;
  // Security Whitelist & Engagement Missions
  toggleWhitelistStrictMode: (enabled: boolean) => Promise<void>;
  toggleWhitelist24hLock: (enabled: boolean) => Promise<void>;
  addWhitelistedWallet: (params: {
    label: string;
    network: 'BEP20' | 'POLYGON' | 'TRC20' | 'ERC20';
    address: string;
    verifiedViaOtp: boolean;
  }) => Promise<void>;
  removeWhitelistedWallet: (walletId: string) => Promise<void>;
  claimDailyCheckIn: () => Promise<{ streak: number; xpEarned: number }>;
  claimMissionReward: (missionId: string, xpReward: number, badgeName: string) => Promise<void>;
  // Auto-Reinvest, Live Price Alerts & Promo Vouchers
  saveAutoCompoundConfig: (cfg: AutoCompoundConfig) => Promise<void>;
  executeAutoCompoundNow: () => Promise<{
    claimedUsd: number;
    amountCompoundedUsd: number;
    actionSummary: string;
  }>;
  createPriceAlert: (params: {
    symbol: PriceAlertSymbol;
    condition: PriceAlertCondition;
    targetPrice: number;
    notifyEmail: boolean;
    notifyInApp: boolean;
    note?: string;
  }) => Promise<void>;
  updatePriceAlert: (
    alertId: string,
    patch: Partial<
      Pick<
        PriceAlert,
        | 'condition'
        | 'targetPrice'
        | 'notifyEmail'
        | 'notifyInApp'
        | 'status'
        | 'triggeredPrice'
        | 'triggeredAtMs'
        | 'emailSent'
        | 'note'
      >
    >
  ) => Promise<void>;
  deletePriceAlert: (alertId: string) => Promise<void>;
  validatePromoCode: (params: {
    code: string;
    context: 'withdrawal' | 'bonus';
    amountUsd?: number;
    source?: 'package_profit' | 'mlm_commission' | 'mentor_profit';
  }) => Promise<{
    code: string;
    title: string;
    description: string;
    type: PromoCodeType;
    discountPercent: number;
    bonusUsd: number;
    minAmountUsd: number;
    feeSavedUsd: number;
    discountedFeeUsd: number;
  }>;
  redeemBonusPromoCode: (code: string) => Promise<{
    code: string;
    bonusUsd: number;
    creditedWallet: string;
    message: string;
  }>;
  createPromoCode: (params: {
    code: string;
    title: string;
    description: string;
    type: PromoCodeType;
    discountPercent: number;
    bonusUsd: number;
    minAmountUsd: number;
    maxTotalUses: number;
    maxUsesPerUser: number;
    expiresAtMs: number;
    active: boolean;
  }) => Promise<void>;
  updatePromoCode: (
    codeId: string,
    patch: Partial<
      Pick<
        PromoCode,
        | 'title'
        | 'description'
        | 'type'
        | 'discountPercent'
        | 'bonusUsd'
        | 'minAmountUsd'
        | 'maxTotalUses'
        | 'maxUsesPerUser'
        | 'expiresAtMs'
        | 'active'
      >
    >
  ) => Promise<void>;
  deletePromoCode: (codeId: string) => Promise<void>;
  // Meme Launchpad & Booster Engine
  launchMemeToken: (params: {
    name: string;
    ticker: string;
    chain: MemeLaunchpadChain;
    description: string;
    logoUrl: string;
    accentColor: string;
    telegramUrl: string;
    twitterUrl: string;
    websiteUrl: string;
    creatorAddress: string;
    initialBuyUsd: number;
    lockDays: number;
  }) => Promise<MemeLaunchpadToken>;
  tradeMemeLaunchpadToken: (params: {
    token: MemeLaunchpadToken;
    side: 'buy' | 'sell';
    amountUsd: number;
  }) => Promise<{ tokenQuantity: number; feeUsd: number; newProgress: number }>;
  adminUpdateLaunchpadToken: (
    tokenId: string,
    patch: Partial<
      Pick<
        MemeLaunchpadToken,
        | 'status'
        | 'featured'
        | 'liquidityLocked'
        | 'antiRugAudit'
        | 'lockDays'
        | 'dexListingStatus'
        | 'contractAddress'
        | 'dexName'
        | 'dexPairUrl'
      >
    >
  ) => Promise<void>;
  adminDeleteLaunchpadToken: (tokenId: string) => Promise<void>;
  activateBoosterNode: (
    tier: BoosterTierConfig,
    fundingSource?: PackageFundingSource,
    turboMode?: boolean
  ) => Promise<void>;
  claimBoosterProfit: (node: BoosterNode) => Promise<number>;
  toggleBoosterNodeTurbo: (nodeId: string, turboMode: boolean) => Promise<void>;
  adminUpdateRunningInvestmentRates: (params: {
    targetIds: string[];
    newDailyPercent: number;
    scopeLabel?: string;
  }) => Promise<{ updatedCount: number; skippedCount: number }>;
  adminUpdateRunningBoosterRates: (params: {
    targetIds: string[];
    newDailyPercent: number;
    scopeLabel?: string;
  }) => Promise<{ updatedCount: number; skippedCount: number }>;
  adminUpdateRunningCoinStakeRates: (params: {
    targetIds: string[];
    newDailyPercent: number;
    scopeLabel?: string;
  }) => Promise<{ updatedCount: number; skippedCount: number }>;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function sanitizeRuleId(raw: string, fallback = 'CUSTOM'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  return cleaned || fallback;
}

function createdAtSeconds(val: unknown): number {
  return (val as { seconds?: number } | undefined)?.seconds || 0;
}

export function getTodayDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export const PlatformProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [provisioningError, setProvisioningError] = useState<string | null>(null);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const [authSyncTick, setAuthSyncTick] = useState(0);
  const provisioningInFlightRef = useRef<Map<string, Promise<void>>>(new Map());
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [adminCheckReady, setAdminCheckReady] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_PLATFORM_CONFIG);
  const [marketingCardStats, setMarketingCardStats] = useState<MarketingCardStats>({
    totalGenerated: 0,
    totalShared: 0,
  });

  const [investments, setInvestments] = useState<Investment[]>([]);
  const [deposits, setDeposits] = useState<CryptoDeposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [p2pTransfers, setP2pTransfers] = useState<P2PTransfer[]>([]);
  const [walletTransfers, setWalletTransfers] = useState<WalletTransfer[]>([]);
  const [mlmCommissions, setMlmCommissions] = useState<MlmCommission[]>([]);
  const [memeCoinInvestments, setMemeCoinInvestments] = useState<MemeCoinInvestment[]>([]);
  const [coinMiningStakes, setCoinMiningStakes] = useState<CoinMiningStake[]>([]);
  const [coinTapAccount, setCoinTapAccount] = useState<CoinTapAccount | null>(null);
  const [downlineReferrals, setDownlineReferrals] = useState<ReferralLinkRecord[]>([]);
  const [referralLinkClicks, setReferralLinkClicks] = useState<number>(0);
  const [savedPaymentMethods, setSavedPaymentMethods] = useState<UserPaymentMethod[]>([]);
  const [forexTrades, setForexTrades] = useState<ForexTrade[]>([]);
  const [copyTradeSubscriptions, setCopyTradeSubscriptions] = useState<CopyTradeSubscription[]>([]);
  const [supportChatThread, setSupportChatThread] = useState<SupportChatThread | null>(null);
  const [supportChatMessages, setSupportChatMessages] = useState<SupportChatMessage[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [userNotifications, setUserNotifications] = useState<UserNotification[]>([]);
  const [whitelistedWallets, setWhitelistedWallets] = useState<WhitelistedWallet[]>([]);
  const [loginActivities, setLoginActivities] = useState<LoginActivityRecord[]>([]);
  const [loginActivitiesLoaded, setLoginActivitiesLoaded] = useState(false);
  const [missionProfile, setMissionProfile] = useState<UserMissionProfile | null>(null);
  const [priceAlerts, setPriceAlerts] = useState<PriceAlert[]>([]);
  const [promoRedemptions, setPromoRedemptions] = useState<PromoRedemption[]>([]);
  const [launchpadTokens, setLaunchpadTokens] = useState<MemeLaunchpadToken[]>([]);
  const [launchpadTrades, setLaunchpadTrades] = useState<MemeLaunchpadTrade[]>([]);
  const [boosterNodes, setBoosterNodes] = useState<BoosterNode[]>([]);

  const dispatchNotificationEvent = useCallback(
    async (
      payload: {
        eventType:
          | 'welcome'
          | 'deposit_submitted'
          | 'deposit_confirmed'
          | 'withdrawal_requested'
          | 'withdrawal_approved'
          | 'withdrawal_rejected'
          | 'kyc_submitted'
          | 'kyc_approved'
          | 'kyc_rejected'
          | 'login_new_device';
        userEmail?: string;
        userName?: string;
        amountUsd?: number;
        network?: string;
        txHash?: string;
        destinationAddress?: string;
        reason?: string;
        deviceSummary?: string;
        sourceLabel?: string;
      },
      explicitUser?: User | null
    ) => {
      try {
        const caller = explicitUser || auth.currentUser;
        if (!caller) return;
        const token = await caller.getIdToken();
        await fetch('/api/notifications/dispatch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
      } catch {
        // Non-blocking notification trigger
      }
    },
    []
  );

  const [onSuperAdminRoute, setOnSuperAdminRoute] = useState<boolean>(isSuperAdminRouteUrl);

  useEffect(() => {
    const syncAdminPath = () => {
      setOnSuperAdminRoute(isSuperAdminRouteUrl());
    };
    window.addEventListener('popstate', syncAdminPath);
    window.addEventListener('hashchange', syncAdminPath);
    return () => {
      window.removeEventListener('popstate', syncAdminPath);
      window.removeEventListener('hashchange', syncAdminPath);
    };
  }, []);

  const isAdminUser = Boolean(
    authUser &&
      authUser.emailVerified &&
      ((authUser.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase() || isAdminDoc)
  );

  const [globalEditModeRaw, setGlobalEditModeRaw] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return sessionStorage.getItem('atx_global_edit_mode') === '1';
  });

  const globalEditMode = isAdminUser && globalEditModeRaw;

  const setGlobalEditMode = useCallback(
    (enabled: boolean) => {
      if (!isAdminUser) {
        setGlobalEditModeRaw(false);
        if (typeof window !== 'undefined') sessionStorage.removeItem('atx_global_edit_mode');
        return;
      }
      const nextVal = Boolean(enabled);
      setGlobalEditModeRaw(nextVal);
      if (typeof window !== 'undefined') {
        if (nextVal) sessionStorage.setItem('atx_global_edit_mode', '1');
        else sessionStorage.removeItem('atx_global_edit_mode');
      }
    },
    [isAdminUser]
  );

  useEffect(() => {
    if (authReady && !isAdminUser && globalEditModeRaw) {
      setGlobalEditModeRaw(false);
      if (typeof window !== 'undefined') sessionStorage.removeItem('atx_global_edit_mode');
    }
  }, [authReady, isAdminUser, globalEditModeRaw]);

  // Stable gate: wait for Firebase Auth hydration (`authReady`) before opening the
  // initial Firestore Watch stream so CredentialChange never tears down and restarts
  // the stream mid-handshake. Once ready, public routes stay subscribed continuously.
  // Security rule: on /shakil, never fetch platform_config data until Firebase Auth confirms the authorized admin.
  const allowPublicConfigSync =
    authReady && (!onSuperAdminRoute || (Boolean(authUser?.emailVerified) && isAdminUser));

  // Subscribe to modular platform_config/* sections (with legacy config/platform fallback).
  useEffect(() => {
    if (!allowPublicConfigSync) {
      return;
    }
    let legacyData: Partial<PlatformConfig> = {};
    let modularSections: Record<string, Record<string, unknown>> = {};

    const applyMergedConfig = () => {
      const mergedModular: Record<string, unknown> = {};
      Object.values(modularSections).forEach((sec) => {
        Object.entries(sec).forEach(([k, v]) => {
          if (k !== 'section' && k !== 'updatedAt') {
            mergedModular[k] = v;
          }
        });
      });

      const hasAnyData =
        Object.keys(legacyData).length > 0 || Object.keys(mergedModular).length > 0;
      if (!hasAnyData) return;

      const normalizeLegacyString = (val: unknown): unknown => {
        if (typeof val === 'string') {
          let next = val;
          if (/shakiljr323@gmail\.com/i.test(next)) {
            next = next.replace(/shakiljr323@gmail\.com/gi, 'alphatrdx@gmail.com');
          }
          if (
            next.trim() ===
            'Institutional Multi-Asset Crypto Vault, AI Quantitative Execution & Solana Launchpad'
          ) {
            return DEFAULT_PLATFORM_CONFIG.companyTagline;
          }
          if (/^alphatradex$/i.test(next.trim())) {
            return 'Alphatrdx.com';
          }
          if (/alphatradex/i.test(next)) {
            next = next
              .replace(/https?:\/\/alphatradex\.pro/gi, 'https://alphatrdx.com')
              .replace(/support@alphatradex\.pro/gi, 'alphatrdx@gmail.com')
              .replace(/alphatradex\.pro/gi, 'Alphatrdx.com')
              .replace(/alphatradexpro/gi, 'alphatrdx')
              .replace(/ALPHATRADEX/g, 'ALPHATRDX')
              .replace(/AlphaTradex|Alphatradex|alphatradex/gi, 'Alphatrdx.com');
          }
          return next;
        }
        if (Array.isArray(val)) {
          return val.map(normalizeLegacyString);
        }
        if (val && typeof val === 'object') {
          const proto = Object.getPrototypeOf(val);
          if (proto === Object.prototype || proto === null) {
            const nextObj: Record<string, unknown> = {};
            Object.entries(val as Record<string, unknown>).forEach(([k, v]) => {
              nextObj[k] = normalizeLegacyString(v);
            });
            return nextObj;
          }
        }
        return val;
      };

      const data = normalizeLegacyString({
        ...legacyData,
        ...mergedModular,
      }) as Partial<PlatformConfig>;

      const mergedWallets = {
        ...DEFAULT_PLATFORM_CONFIG.depositWallets,
        ...(data.depositWallets || {}),
      };
      const resolvedMethods =
        Array.isArray(data.paymentMethods) && data.paymentMethods.length > 0
          ? data.paymentMethods.map((m) => ({
              ...m,
              withdrawAddress: m.withdrawAddress ?? m.receivingAccount,
            }))
          : buildDefaultPaymentMethods(mergedWallets);

      setPlatformConfig({
        ...DEFAULT_PLATFORM_CONFIG,
        ...data,
        capitalWithdrawalFeePercent:
          typeof data.capitalWithdrawalFeePercent === 'number' &&
          Number.isFinite(data.capitalWithdrawalFeePercent)
            ? Math.max(0, Math.min(50, Number(data.capitalWithdrawalFeePercent)))
            : DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT,
        withdrawalsPaused: Boolean(data.withdrawalsPaused),
        signupsPaused: Boolean(data.signupsPaused),
        p2pPaused: Boolean(data.p2pPaused),
        moduleControls: {
          ...DEFAULT_PLATFORM_CONFIG.moduleControls!,
          ...(data.moduleControls || {}),
        },
        launchCountdownConfig: {
          ...DEFAULT_LAUNCH_COUNTDOWN_CONFIG,
          ...(data.launchCountdownConfig || {}),
        },
        supportLinks: {
          ...DEFAULT_PLATFORM_CONFIG.supportLinks!,
          ...(data.supportLinks || {}),
        },
        supportAutoResponder: {
          ...DEFAULT_SUPPORT_AUTO_RESPONDER,
          ...(data.supportAutoResponder || {}),
        },
        kycSettings: {
          ...DEFAULT_GLOBAL_KYC_SETTINGS,
          ...(data.kycSettings || {}),
          disabledCountryCodes: Array.isArray(data.kycSettings?.disabledCountryCodes)
            ? data.kycSettings.disabledCountryCodes
            : DEFAULT_GLOBAL_KYC_SETTINGS.disabledCountryCodes,
        },
        marketingCardsConfig: {
          ...DEFAULT_PLATFORM_CONFIG.marketingCardsConfig!,
          ...(data.marketingCardsConfig || {}),
          templates:
            Array.isArray(data.marketingCardsConfig?.templates) &&
            data.marketingCardsConfig.templates.length > 0
              ? data.marketingCardsConfig.templates
              : DEFAULT_PLATFORM_CONFIG.marketingCardsConfig!.templates,
        },
        howItWorksConfig: {
          ...DEFAULT_PLATFORM_CONFIG.howItWorksConfig!,
          ...(data.howItWorksConfig || {}),
          steps:
            Array.isArray(data.howItWorksConfig?.steps) &&
            data.howItWorksConfig.steps.length > 0
              ? data.howItWorksConfig.steps
              : DEFAULT_PLATFORM_CONFIG.howItWorksConfig!.steps,
          videos:
            Array.isArray(data.howItWorksConfig?.videos) &&
            data.howItWorksConfig.videos.length > 0
              ? data.howItWorksConfig.videos
              : DEFAULT_PLATFORM_CONFIG.howItWorksConfig!.videos,
        },
        leaderboardConfig: {
          ...DEFAULT_PLATFORM_CONFIG.leaderboardConfig!,
          ...(data.leaderboardConfig || {}),
          entries: Array.isArray(data.leaderboardConfig?.entries)
            ? data.leaderboardConfig.entries
            : DEFAULT_PLATFORM_CONFIG.leaderboardConfig!.entries,
        },
        depositsPaused: Boolean(data.depositsPaused),
        web3PaymentConfig: {
          ...DEFAULT_WEB3_PAYMENT_CONFIG,
          ...(data.web3PaymentConfig || {}),
        },
        mlmRates: { ...DEFAULT_PLATFORM_CONFIG.mlmRates, ...(data.mlmRates || {}) },
        mentorConfig: { ...DEFAULT_PLATFORM_CONFIG.mentorConfig, ...(data.mentorConfig || {}) },
        depositWallets: mergedWallets,
        paymentMethods: resolvedMethods,
        pumpFunToken: { ...DEFAULT_PLATFORM_CONFIG.pumpFunToken, ...(data.pumpFunToken || {}) },
        dashboardAnnouncement: {
          ...DEFAULT_PLATFORM_CONFIG.dashboardAnnouncement,
          ...(data.dashboardAnnouncement || {}),
        },
        bannerAds: Array.isArray(data.bannerAds)
          ? data.bannerAds
          : DEFAULT_PLATFORM_CONFIG.bannerAds,
        coinMiningSettings: {
          ...DEFAULT_PLATFORM_CONFIG.coinMiningSettings,
          ...(data.coinMiningSettings || {}),
        },
        coinMiningPlans: Array.isArray(data.coinMiningPlans)
          ? data.coinMiningPlans
          : DEFAULT_PLATFORM_CONFIG.coinMiningPlans,
        forexConfig: {
          tradingEnabled:
            data.forexConfig?.tradingEnabled ??
            DEFAULT_PLATFORM_CONFIG.forexConfig!.tradingEnabled,
          copyTradingEnabled:
            data.forexConfig?.copyTradingEnabled ??
            DEFAULT_PLATFORM_CONFIG.forexConfig!.copyTradingEnabled,
          accountTiers:
            Array.isArray(data.forexConfig?.accountTiers) &&
            data.forexConfig.accountTiers.length > 0
              ? data.forexConfig.accountTiers
              : DEFAULT_PLATFORM_CONFIG.forexConfig!.accountTiers,
          copyTraders: Array.isArray(data.forexConfig?.copyTraders)
            ? data.forexConfig.copyTraders
            : DEFAULT_PLATFORM_CONFIG.forexConfig!.copyTraders,
        },
        packages:
          Array.isArray(data.packages) && data.packages.length > 0
            ? data.packages
            : DEFAULT_PLATFORM_CONFIG.packages,
        memeLaunchpadConfig: {
          ...DEFAULT_MEME_LAUNCHPAD_CONFIG,
          ...(data.memeLaunchpadConfig || {}),
          customContracts: Array.isArray(data.memeLaunchpadConfig?.customContracts)
            ? data.memeLaunchpadConfig.customContracts
            : [],
        },
        boosterBrandName:
          String(
            data.boosterBrandName ||
              data.boosterConfig?.brandName ||
              DEFAULT_BOOSTER_CONFIG.brandName
          ).trim() || DEFAULT_BOOSTER_CONFIG.brandName,
        boosterConfig: {
          ...DEFAULT_BOOSTER_CONFIG,
          ...(data.boosterConfig || {}),
          brandName:
            String(
              data.boosterBrandName ||
                data.boosterConfig?.brandName ||
                DEFAULT_BOOSTER_CONFIG.brandName
            ).trim() || DEFAULT_BOOSTER_CONFIG.brandName,
          tiers:
            Array.isArray(data.boosterConfig?.tiers) && data.boosterConfig.tiers.length > 0
              ? data.boosterConfig.tiers
              : DEFAULT_BOOSTER_CONFIG.tiers,
        },
        roadmapConfig: (() => {
          const incoming = data.roadmapConfig;
          const incomingPhases = Array.isArray(incoming?.phases) ? incoming.phases : [];
          const incomingTitle = String(incoming?.title || '').trim();
          const firstPhaseTitle = String(incomingPhases[0]?.title || '').trim();
          const isLegacyRoadmapDefault =
            !incoming ||
            incomingPhases.length === 0 ||
            ((incomingTitle === '' ||
              incomingTitle === 'Alphatrdx.com Platform Roadmap' ||
              incomingTitle === 'AlphaTradex Platform Roadmap') &&
              (firstPhaseTitle === '' ||
                firstPhaseTitle.startsWith('Core Web3 Architecture')));

          if (isLegacyRoadmapDefault) {
            return {
              ...DEFAULT_ROADMAP_CONFIG,
              enabled: incoming?.enabled ?? DEFAULT_ROADMAP_CONFIG.enabled,
            };
          }

          return {
            ...DEFAULT_ROADMAP_CONFIG,
            ...incoming,
            phases: incomingPhases,
          };
        })(),
        exchangerConfig: {
          ...DEFAULT_EXCHANGER_CONFIG,
          ...(data.exchangerConfig || {}),
          assets: {
            ...DEFAULT_EXCHANGER_CONFIG.assets,
            ...(data.exchangerConfig?.assets || {}),
          },
        },
        liveOverrides: (() => {
          const rawLo = (
            modularSections['live_overrides']?.liveOverrides ??
            data.liveOverrides
          ) as Partial<LiveContentOverrides> | undefined;
          const rawText = rawLo?.text && typeof rawLo.text === 'object' ? rawLo.text : {};
          const rawImages = rawLo?.images && typeof rawLo.images === 'object' ? rawLo.images : {};
          const cleanText: Record<string, string> = {};
          Object.entries(rawText).forEach(([k, v]) => {
            if (typeof v === 'string') cleanText[k] = v;
          });
          const cleanImages: Record<string, string> = {};
          Object.entries(rawImages).forEach(([k, v]) => {
            if (typeof v === 'string') cleanImages[k] = v;
          });
          return {
            text: cleanText,
            images: cleanImages,
            brandLogoUrl: typeof rawLo?.brandLogoUrl === 'string' ? rawLo.brandLogoUrl : '',
            brandSubtitle: typeof rawLo?.brandSubtitle === 'string' ? rawLo.brandSubtitle : '',
            updatedAtIso: typeof rawLo?.updatedAtIso === 'string' ? rawLo.updatedAtIso : '',
          };
        })(),
      });
    };

    let configCancelled = false;
    const unsubModular = onSnapshot(
      collection(db, 'platform_config'),
      (snap) => {
        const nextMap: Record<string, Record<string, unknown>> = {};
        snap.docs.forEach((d) => {
          nextMap[d.id] = d.data() as Record<string, unknown>;
        });
        modularSections = nextMap;
        applyMergedConfig();
      },
      (error) => {
        console.warn('Modular platform_config snapshot fallback:', error.message);
      }
    );

    // One-shot legacy config/platform read instead of an extra persistent Watch target
    void getDoc(doc(db, 'config', 'platform'))
      .then((snap) => {
        if (configCancelled) return;
        legacyData = snap.exists() ? (snap.data() as Partial<PlatformConfig>) : {};
        applyMergedConfig();
      })
      .catch((error: unknown) => {
        console.warn(
          'Legacy config read fallback:',
          error instanceof Error ? error.message : String(error)
        );
      });

    return () => {
      configCancelled = true;
      unsubModular();
    };
  }, [allowPublicConfigSync]);

  // Subscribe to public Meme Launchpad tokens (live, upcoming, graduated — excludes delisted)
  useEffect(() => {
    if (!allowPublicConfigSync) {
      return;
    }
    const q = query(
      collection(db, 'memeLaunchpadTokens'),
      where('status', 'in', ['live', 'upcoming', 'graduated'])
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<MemeLaunchpadToken, 'id'>),
        }));
        list.sort((a, b) => {
          if (a.featured !== b.featured) return a.featured ? -1 : 1;
          return createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt);
        });
        setLaunchpadTokens(list);
      },
      (err) => {
        console.warn('Launchpad tokens snapshot fallback:', err.message);
      }
    );
    return () => unsub();
  }, [allowPublicConfigSync]);

  // Subscribe to Marketing Photo Card Studio aggregate analytics (generated/shared counts)
  const signedInUid = authUser?.uid || null;
  useEffect(() => {
    if (!signedInUid) {
      setMarketingCardStats({ totalGenerated: 0, totalShared: 0 });
      return;
    }
    const statsRef = doc(db, 'marketingCardStats', 'global');
    const unsub = onSnapshot(
      statsRef,
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Partial<MarketingCardStats>;
          setMarketingCardStats({
            totalGenerated: Math.max(0, Number(d.totalGenerated) || 0),
            totalShared: Math.max(0, Number(d.totalShared) || 0),
            updatedAt: d.updatedAt,
          });
        } else {
          setMarketingCardStats({ totalGenerated: 0, totalShared: 0 });
        }
      },
      (err) => {
        console.warn('Marketing card stats snapshot unavailable:', err.message);
      }
    );
    return () => unsub();
  }, [signedInUid]);

  const trackMarketingCardEvent = useCallback(
    async (event: 'generated' | 'shared') => {
      if (!authUser) return;
      const statsRef = doc(db, 'marketingCardStats', 'global');
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(statsRef);
          if (!snap.exists()) {
            tx.set(statsRef, {
              totalGenerated: event === 'generated' ? 1 : 0,
              totalShared: event === 'shared' ? 1 : 0,
              updatedAt: serverTimestamp(),
            });
          } else {
            const cur = snap.data() as Partial<MarketingCardStats>;
            const curGen = Math.max(0, Math.floor(Number(cur.totalGenerated) || 0));
            const curShare = Math.max(0, Math.floor(Number(cur.totalShared) || 0));
            tx.update(statsRef, {
              totalGenerated: event === 'generated' ? curGen + 1 : curGen,
              totalShared: event === 'shared' ? curShare + 1 : curShare,
              updatedAt: serverTimestamp(),
            });
          }
        });
      } catch (err) {
        console.warn('Marketing card telemetry update skipped:', err instanceof Error ? err.message : String(err));
      }
    },
    [authUser]
  );

  // Track referral link visits (?ref=HANDLE) once per browser session
  useEffect(() => {
    let rawRef = '';
    try {
      rawRef = new URLSearchParams(window.location.search).get('ref') || '';
    } catch {
      return;
    }
    const cleanHandle = rawRef
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 32);
    if (!cleanHandle) return;

    try {
      localStorage.setItem('vtv_pending_ref', cleanHandle);
    } catch {
      // Ignore storage access errors in restricted contexts
    }

    const sessionKey = `vtv_ref_clicked_${cleanHandle}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // Proceed even if sessionStorage is unavailable
    }

    const statRef = doc(db, 'referralStats', cleanHandle);
    runTransaction(db, async (tx) => {
      const snap = await tx.get(statRef);
      if (!snap.exists()) {
        tx.set(statRef, {
          handle: cleanHandle,
          clicks: 1,
          lastClickedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const currentClicks = Number((snap.data() as ReferralStats).clicks || 0);
        tx.update(statRef, {
          handle: cleanHandle,
          clicks: currentClicks + 1,
          lastClickedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }).catch((err) => {
      console.warn('Referral click tracking skipped:', err instanceof Error ? err.message : String(err));
    });
  }, []);

  const ensureUserProvisioned = useCallback(async (user: User, draft?: KycDraft | null) => {
    if (!user.emailVerified) return;

    const existingTask = provisioningInFlightRef.current.get(user.uid);
    if (existingTask) {
      return existingTask;
    }

    const task = (async () => {
      setProvisioningError(null);
      const userRef = doc(db, 'users', user.uid);
      let snap;
      const offlineRetryDelaysMs = [1200, 2500, 4500];
      for (let attempt = 0; attempt <= offlineRetryDelaysMs.length; attempt += 1) {
        try {
          snap = await getDoc(userRef);
          break;
        } catch (err) {
          if (isFirestoreOfflineError(err)) {
            if (attempt < offlineRetryDelaysMs.length) {
              await new Promise((resolve) => setTimeout(resolve, offlineRetryDelaysMs[attempt]));
              continue;
            }
            setProvisioningError(
              'Unable to reach the vault ledger right now because your connection is temporarily offline. Reconnecting automatically once online.'
            );
            return;
          }
          // Non-offline error (e.g. token may have just been verified) — force refresh once and retry
          try {
            await user.getIdToken(true);
            snap = await getDoc(userRef);
            break;
          } catch (retryErr) {
            if (isFirestoreOfflineError(retryErr)) {
              setProvisioningError(
                'Unable to reach the vault ledger right now because your connection is temporarily offline. Reconnecting automatically once online.'
              );
              return;
            }
            const msg = retryErr instanceof Error ? retryErr.message : String(retryErr);
            setProvisioningError(msg);
            handleFirestoreError(retryErr, OperationType.GET, `users/${user.uid}`);
          }
        }
      }

      if (!snap || snap.exists()) return;

      let handle = generateHandleFromUid(user.uid);
      let shouldCreateHandleDoc = true;
      try {
        const existingHandleSnap = await getDoc(doc(db, 'handles', handle));
        if (existingHandleSnap.exists()) {
          const existingUid = (existingHandleSnap.data() as { uid?: string }).uid;
          if (existingUid === user.uid) {
            shouldCreateHandleDoc = false;
          } else {
            const suffix = user.uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4) || '99';
            handle = `${handle}_${suffix}`.slice(0, 32);
          }
        }
      } catch {
        // Proceed with default generated handle
      }

      const fullName = (
        draft?.fullName?.trim() ||
        user.displayName?.trim() ||
        (user.email ? user.email.split('@')[0] : 'Vault Client')
      ).slice(0, 120);
      const email = (user.email || '').trim().toLowerCase().slice(0, 254);

      let referredByUid = '';
      let referredByHandle = '';
      let uplineChain: string[] = [];

      const refCode = (
        draft?.referralCode ||
        localStorage.getItem('vtv_pending_ref') ||
        ''
      )
        .trim()
        .toUpperCase();
      if (refCode && refCode !== handle) {
        try {
          const refHandleSnap = await getDoc(doc(db, 'handles', refCode));
          if (refHandleSnap.exists()) {
            const refData = refHandleSnap.data() as {
              uid: string;
              handle: string;
              uplineUids?: string[];
            };
            if (refData.uid && refData.uid !== user.uid) {
              referredByUid = refData.uid.slice(0, 128);
              referredByHandle = (refData.handle || refCode).slice(0, 32);
              const seenUpline = new Set<string>();
              uplineChain = [
                refData.uid,
                ...(Array.isArray(refData.uplineUids) ? refData.uplineUids : []),
              ]
                .filter((u): u is string => {
                  if (typeof u !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(u)) return false;
                  if (u === user.uid || seenUpline.has(u)) return false;
                  seenUpline.add(u);
                  return true;
                })
                .slice(0, 3);
            }
          }
        } catch {
          // Invalid or unreadable ref code ignored cleanly
        }
      }

      const cleanIdNumber = (draft?.idNumber || '').trim().slice(0, 64);
      const cleanIdPhoto =
        draft?.idPhotoData && draft.idPhotoData.length <= 300000 ? draft.idPhotoData : '';
      const cleanPortrait =
        draft?.portraitPhotoData && draft.portraitPhotoData.length <= 300000
          ? draft.portraitPhotoData
          : '';
      const hasKycFields = Boolean(draft?.idType && cleanIdNumber);
      const batch = writeBatch(db);

      const cleanCountryCode = (draft?.countryCode || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      const cleanCountryName = (draft?.countryName || '').trim().slice(0, 80);
      const cleanDialPrefix =
        draft?.phoneDialPrefix && /^\+[0-9]{1,8}$/.test(draft.phoneDialPrefix.trim())
          ? draft.phoneDialPrefix.trim()
          : '';
      const cleanPhoneNumber =
        draft?.phoneNumber && /^\+[0-9]{6,18}$/.test(draft.phoneNumber.trim())
          ? draft.phoneNumber.trim()
          : '';
      const cleanPhoneVerified = Boolean(draft?.phoneVerified && cleanPhoneNumber);

      const newClientRecord = {
        uid: user.uid,
        email,
        fullName,
        handle,
        ...(REFERRAL_CODE_REGEX.test(handle.toUpperCase())
          ? { referralCode: handle.toUpperCase() }
          : {}),
        role: 'user' as const,
        referredByUid,
        referredByHandle,
        uplineChain,
        kycStatus: (hasKycFields ? 'pending' : 'unsubmitted') as UserProfile['kycStatus'],
        idType: (draft?.idType || '') as UserProfile['idType'],
        idNumber: cleanIdNumber,
        idPhotoData: cleanIdPhoto,
        portraitPhotoData: cleanPortrait,
        ...(cleanCountryCode ? { countryCode: cleanCountryCode } : {}),
        ...(cleanCountryName ? { countryName: cleanCountryName } : {}),
        ...(cleanDialPrefix ? { phoneDialPrefix: cleanDialPrefix } : {}),
        ...(cleanPhoneNumber ? { phoneNumber: cleanPhoneNumber } : {}),
        ...(cleanPhoneNumber ? { phoneVerified: cleanPhoneVerified } : {}),
        usdBalance: 0,
        profitBalance: 0,
        totalInvested: 0,
        totalWithdrawn: 0,
        isMentor: false,
        mentorGiftedCapital: 0,
        mentorRequiredVolume: 0,
        mentorBroughtVolume: 0,
      };

      batch.set(userRef, {
        ...newClientRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (shouldCreateHandleDoc) {
        batch.set(doc(db, 'handles', handle), {
          uid: user.uid,
          handle,
          displayName: fullName,
          uplineUids: uplineChain,
          createdAt: serverTimestamp(),
        });
      }

      if (email) {
        try {
          const emailHash = await sha256Hex(email);
          const existingEmailSnap = await getDoc(doc(db, 'emailHashes', emailHash));
          if (!existingEmailSnap.exists()) {
            batch.set(doc(db, 'emailHashes', emailHash), {
              uid: user.uid,
              handle,
              displayName: fullName,
              createdAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal if WebCrypto unavailable or hash doc already present
        }
      }

      uplineChain.forEach((uplineUid, idx) => {
        const level = idx + 1;
        const refDocId = `${user.uid}_L${level}`;
        batch.set(doc(db, 'referrals', refDocId), {
          referrerUid: uplineUid,
          refereeUid: user.uid,
          refereeHandle: handle,
          refereeName: fullName,
          level,
          totalInvestedUsd: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      try {
        await batch.commit();
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          await new Promise((resolve) => setTimeout(resolve, 2000));
          try {
            await batch.commit();
          } catch (offlineRetryErr) {
            if (isFirestoreOfflineError(offlineRetryErr)) {
              setProvisioningError(
                'Your connection went offline while setting up your vault profile. Reconnecting automatically once online.'
              );
              return;
            }
            const msg = offlineRetryErr instanceof Error ? offlineRetryErr.message : String(offlineRetryErr);
            setProvisioningError(msg);
            handleFirestoreError(offlineRetryErr, OperationType.WRITE, `users/${user.uid}`);
          }
        } else {
          // Retry once with refreshed auth token in case email_verified claim just updated
          try {
            await user.getIdToken(true);
            await batch.commit();
          } catch (retryErr) {
            if (isFirestoreOfflineError(retryErr)) {
              setProvisioningError(
                'Your connection went offline while setting up your vault profile. Reconnecting automatically once online.'
              );
              return;
            }
            const msg = retryErr instanceof Error ? retryErr.message : String(retryErr);
            setProvisioningError(msg);
            handleFirestoreError(retryErr, OperationType.WRITE, `users/${user.uid}`);
          }
        }
      }

      try {
        localStorage.removeItem(`vtv_kyc_draft_${user.uid}`);
        localStorage.removeItem('vtv_pending_kyc_draft');
        localStorage.removeItem('vtv_pending_ref');
      } catch {
        // Ignore storage errors
      }
      if (email) {
        void dispatchNotificationEvent(
          {
            eventType: 'welcome',
            userEmail: email,
            userName: fullName,
          },
          user
        );
      }
      setAuthSyncTick((t) => t + 1);
    })();

    provisioningInFlightRef.current.set(user.uid, task);
    try {
      await task;
    } finally {
      provisioningInFlightRef.current.delete(user.uid);
    }
  }, []);

  // Resolve any pending mobile/popup-blocked Google redirect sign-in on startup
  useEffect(() => {
    let active = true;
    void getRedirectResult(auth)
      .then(async (result) => {
        if (!active || !result?.user) return;
        setAuthRedirectError(null);
        let draft: KycDraft | null = null;
        try {
          const rawDraft =
            localStorage.getItem(`vtv_kyc_draft_${result.user.uid}`) ||
            localStorage.getItem('vtv_pending_kyc_draft');
          if (rawDraft) {
            draft = JSON.parse(rawDraft) as KycDraft;
          }
        } catch {
          draft = null;
        }
        try {
          await ensureUserProvisioned(result.user, draft);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (active) setProvisioningError(msg);
        }
      })
      .catch((err) => {
        if (!active) return;
        const code = (err as { code?: string })?.code || '';
        // Ignore benign missing/cancelled redirect state
        if (code === 'auth/no-auth-event' || code === 'auth/null-user') return;
        setAuthRedirectError(
          sanitizeAuthErrorMessage(
            err,
            'Google redirect sign-in could not complete. Please allow popups or try again.',
            true
          )
        );
      });
    return () => {
      active = false;
    };
  }, [ensureUserProvisioned]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      setProvisioningError(null);
      if (!user) {
        setUserProfile(null);
        setIsAdminDoc(false);
        setAdminCheckReady(true);
        setInvestments([]);
        setDeposits([]);
        setWithdrawals([]);
        setP2pTransfers([]);
        setWalletTransfers([]);
        setMlmCommissions([]);
        setMemeCoinInvestments([]);
        setCoinMiningStakes([]);
        setCoinTapAccount(null);
        setDownlineReferrals([]);
        setReferralLinkClicks(0);
        setSavedPaymentMethods([]);
        setForexTrades([]);
        setCopyTradeSubscriptions([]);
        setSupportChatThread(null);
        setSupportChatMessages([]);
        setSupportTickets([]);
        setUserNotifications([]);
        setWhitelistedWallets([]);
        setLoginActivities([]);
        setLoginActivitiesLoaded(false);
        setMissionProfile(null);
        setPriceAlerts([]);
        setPromoRedemptions([]);
        setBoosterNodes([]);
        return;
      }

      setAuthRedirectError(null);
      if (user.emailVerified) {
        const isPrimarySuperAdmin =
          (user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase();
        if (isPrimarySuperAdmin) {
          setAdminCheckReady(true);
        } else {
          setAdminCheckReady(false);
        }

        // Check /admins/{uid} immediately without blocking behind profile provisioning
        const adminCheckPromise = (async () => {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', user.uid));
            setIsAdminDoc(adminSnap.exists());
          } catch {
            setIsAdminDoc(false);
          } finally {
            setAdminCheckReady(true);
          }
        })();

        const rawDraft =
          localStorage.getItem(`vtv_kyc_draft_${user.uid}`) ||
          localStorage.getItem('vtv_pending_kyc_draft');
        let draft: KycDraft | null = null;
        if (rawDraft) {
          try {
            draft = JSON.parse(rawDraft) as KycDraft;
          } catch {
            draft = null;
          }
        }
        try {
          await ensureUserProvisioned(user, draft);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setProvisioningError(msg);
        }
        await adminCheckPromise;
      } else {
        setIsAdminDoc(false);
        setAdminCheckReady(true);
      }
    });
    return () => unsub();
  }, [ensureUserProvisioned]);

  // Attach user-scoped Firestore listeners when authenticated & verified
  const verifiedAuthUid = authUser?.emailVerified ? authUser.uid : null;
  useEffect(() => {
    if (!verifiedAuthUid) {
      setUserProfile(null);
      setDownlineReferrals([]);
      setMlmCommissions([]);
      setReferralLinkClicks(0);
      setProfileLoading(false);
      return;
    }

    setDownlineReferrals([]);
    setMlmCommissions([]);
    setReferralLinkClicks(0);
    setProfileLoading(true);
    const uid = verifiedAuthUid;

    let secondaryCancelled = false;
    let secondaryStarted = false;
    const secondaryUnsubs: Array<() => void> = [];
    let waveTwoTimer: ReturnType<typeof setTimeout> | undefined;
    let triggerSecondaryListeners: () => void = () => {};

    const unsubUser = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
          setProvisioningError(null);
        } else {
          setUserProfile(null);
        }
        setProfileLoading(false);
        triggerSecondaryListeners();
      },
      (err) => {
        setProfileLoading(false);
        if (isFirestoreOfflineError(err)) {
          setProvisioningError(
            'Vault ledger connection is temporarily offline. Reconnecting automatically once your network is restored.'
          );
          return;
        }
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    const unsubInv = onSnapshot(
      query(collection(db, 'investments'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Investment, 'id'>) }));
        list.sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));
        setInvestments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'investments')
    );

    const unsubBoosterNodes = onSnapshot(
      query(collection(db, 'boosterNodes'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<BoosterNode, 'id'>),
        }));
        list.sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));
        setBoosterNodes(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'boosterNodes')
    );

    const unsubDep = onSnapshot(
      query(collection(db, 'cryptoDeposits'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CryptoDeposit, 'id'>) }));
        list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
        setDeposits(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cryptoDeposits')
    );

    const unsubWith = onSnapshot(
      query(collection(db, 'withdrawals'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }));
        list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
        setWithdrawals(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawals')
    );

    let sentList: P2PTransfer[] = [];
    let recvList: P2PTransfer[] = [];
    const mergeP2P = () => {
      const merged = [...sentList, ...recvList];
      merged.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
      setP2pTransfers(merged);
    };

    // Wait until the initial Watch stream handshake delivers users/{uid} (with a safe fallback timer)
    // before registering secondary listeners so the initial long-polling channel never saturates.
    triggerSecondaryListeners = () => {
      if (secondaryCancelled || secondaryStarted) return;
      secondaryStarted = true;
      clearTimeout(secondaryFallbackTimer);
      secondaryUnsubs.push(
        onSnapshot(
          query(collection(db, 'p2pTransfers'), where('senderUid', '==', uid)),
          (snap) => {
            sentList = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2PTransfer, 'id'>) }));
            mergeP2P();
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'p2pTransfers')
        )
      );

    const unsubP2PRecv = onSnapshot(
      query(collection(db, 'p2pTransfers'), where('receiverUid', '==', uid)),
      (snap) => {
        recvList = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<P2PTransfer, 'id'>) }));
        mergeP2P();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'p2pTransfers')
    );

    const unsubWalletTransfers = onSnapshot(
      query(collection(db, 'walletTransfers'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransfer, 'id'>) }));
        list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
        setWalletTransfers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'walletTransfers')
    );

    const unsubMlm = onSnapshot(
      query(collection(db, 'mlmCommissions'), where('beneficiaryUid', '==', uid)),
      (snap) => {
        const raw = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MlmCommission, 'id'>) }));
        const list = getScopedCommissionsForUser(raw, uid);
        list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
        setMlmCommissions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'mlmCommissions')
    );

    const unsubMeme = onSnapshot(
      query(collection(db, 'memeCoinInvestments'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MemeCoinInvestment, 'id'>) }));
        list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
        setMemeCoinInvestments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'memeCoinInvestments')
    );

    const unsubCoinStakes = onSnapshot(
      query(collection(db, 'coinMiningStakes'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CoinMiningStake, 'id'>) }));
        list.sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));
        setCoinMiningStakes(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'coinMiningStakes')
    );

    const unsubCoinTap = onSnapshot(
      doc(db, 'coinTapAccounts', uid),
      (snap) => {
        if (snap.exists()) {
          setCoinTapAccount(snap.data() as CoinTapAccount);
        } else {
          setCoinTapAccount(null);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `coinTapAccounts/${uid}`)
    );

    const unsubRefs = onSnapshot(
      query(collection(db, 'referrals'), where('referrerUid', '==', uid)),
      (snap) => {
        const raw = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReferralLinkRecord, 'id'>) }));
        setDownlineReferrals(getScopedDownlineForUser(raw, uid));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'referrals')
    );

    const unsubPaymentMethods = onSnapshot(
      query(collection(db, 'users', uid, 'paymentMethods'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserPaymentMethod, 'id'>) }));
        list.sort((a, b) => {
          if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
          return createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt);
        });
        setSavedPaymentMethods(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/paymentMethods`)
    );

    const unsubForexTrades = onSnapshot(
      query(collection(db, 'forexTrades'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ForexTrade, 'id'>) }));
        list.sort((a, b) => (b.openedAtMs || 0) - (a.openedAtMs || 0));
        setForexTrades(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'forexTrades')
    );

    const unsubCopySubs = onSnapshot(
      query(collection(db, 'copyTradeSubscriptions'), where('uid', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CopyTradeSubscription, 'id'>),
        }));
        list.sort((a, b) => (b.startedAtMs || 0) - (a.startedAtMs || 0));
        setCopyTradeSubscriptions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'copyTradeSubscriptions')
    );

    secondaryUnsubs.push(
      unsubP2PRecv,
      unsubWalletTransfers,
      unsubMlm,
      unsubMeme,
      unsubCoinStakes,
      unsubCoinTap,
      unsubRefs,
      unsubPaymentMethods,
      unsubForexTrades,
      unsubCopySubs
    );

    // Wave 2: support, security logs, missions, alerts & launchpad listeners (+300ms)
    waveTwoTimer = setTimeout(() => {
      if (secondaryCancelled) return;

      const unsubSupportThread = onSnapshot(
        doc(db, 'supportChats', uid),
        (snap) => {
          if (snap.exists()) {
            setSupportChatThread(snap.data() as SupportChatThread);
          } else {
            setSupportChatThread(null);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `supportChats/${uid}`)
      );

      const unsubSupportMessages = onSnapshot(
        query(collection(db, 'supportChats', uid, 'messages'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportChatMessage, 'id'>),
          }));
          list.sort((a, b) => createdAtSeconds(a.createdAt) - createdAtSeconds(b.createdAt));
          setSupportChatMessages(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `supportChats/${uid}/messages`)
      );

      const unsubSupportTickets = onSnapshot(
        query(collection(db, 'supportTickets'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          }));
          list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
          setSupportTickets(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'supportTickets')
      );

      const unsubNotifications = onSnapshot(
        query(collection(db, 'users', uid, 'notifications'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UserNotification, 'id'>),
          }));
          list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
          setUserNotifications(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/notifications`)
      );

      const unsubWhitelisted = onSnapshot(
        query(collection(db, 'users', uid, 'whitelistedWallets'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WhitelistedWallet, 'id'>),
          }));
          list.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
          setWhitelistedWallets(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/whitelistedWallets`)
      );

      const unsubLogins = onSnapshot(
        query(collection(db, 'users', uid, 'loginActivities'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LoginActivityRecord, 'id'>),
          }));
          list.sort((a, b) => (b.loginAtMs || 0) - (a.loginAtMs || 0));
          setLoginActivities(list);
          setLoginActivitiesLoaded(true);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/loginActivities`)
      );

      const unsubMissions = onSnapshot(
        doc(db, 'userMissions', uid),
        (snap) => {
          if (snap.exists()) {
            setMissionProfile(snap.data() as UserMissionProfile);
          } else {
            setMissionProfile(null);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `userMissions/${uid}`)
      );

      const unsubPriceAlerts = onSnapshot(
        query(collection(db, 'users', uid, 'priceAlerts'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PriceAlert, 'id'>),
          }));
          list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
          setPriceAlerts(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/priceAlerts`)
      );

      const unsubPromoRedemptions = onSnapshot(
        query(collection(db, 'promoRedemptions'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PromoRedemption, 'id'>),
          }));
          list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
          setPromoRedemptions(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'promoRedemptions')
      );

      const unsubLaunchpadTrades = onSnapshot(
        query(collection(db, 'memeLaunchpadTrades'), where('uid', '==', uid)),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<MemeLaunchpadTrade, 'id'>),
          }));
          list.sort((a, b) => createdAtSeconds(b.createdAt) - createdAtSeconds(a.createdAt));
          setLaunchpadTrades(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'memeLaunchpadTrades')
      );

      secondaryUnsubs.push(
        unsubSupportThread,
        unsubSupportMessages,
        unsubSupportTickets,
        unsubNotifications,
        unsubWhitelisted,
        unsubLogins,
        unsubMissions,
        unsubPriceAlerts,
        unsubPromoRedemptions,
        unsubLaunchpadTrades
      );
    }, 300);
    };

    const secondaryFallbackTimer = setTimeout(triggerSecondaryListeners, 3500);

    return () => {
      secondaryCancelled = true;
      clearTimeout(secondaryFallbackTimer);
      if (waveTwoTimer) clearTimeout(waveTwoTimer);
      unsubUser();
      unsubInv();
      unsubBoosterNodes();
      unsubDep();
      unsubWith();
      secondaryUnsubs.forEach((unsub) => unsub());
    };
  }, [verifiedAuthUid, authSyncTick]);

  // Automatically recover user provisioning & listeners when browser returns online
  useEffect(() => {
    if (typeof window === 'undefined' || !authUser || !authUser.emailVerified) return;
    if (userProfile && !provisioningError) return;

    const handleOnline = () => {
      const current = auth.currentUser;
      if (!current || !current.emailVerified) return;
      setProvisioningError(null);
      let draft: KycDraft | null = null;
      try {
        const rawDraft =
          localStorage.getItem(`vtv_kyc_draft_${current.uid}`) ||
          localStorage.getItem('vtv_pending_kyc_draft');
        if (rawDraft) draft = JSON.parse(rawDraft) as KycDraft;
      } catch {
        draft = null;
      }
      void ensureUserProvisioned(current, draft)
        .then(() => {
          setAuthSyncTick((t) => t + 1);
        })
        .catch((err) => {
          if (!isFirestoreOfflineError(err)) {
            setProvisioningError(err instanceof Error ? err.message : String(err));
          }
        });
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [authUser, userProfile, provisioningError, ensureUserProvisioned]);

  // Record login & device fingerprint once per browser session and alert on unrecognized devices
  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !userProfile || !loginActivitiesLoaded) return;
    const sessionKey = `atx_login_logged_${authUser.uid}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // Continue if sessionStorage is restricted
    }

    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const browser = /Edg\//i.test(ua)
      ? 'Microsoft Edge'
      : /OPR\//i.test(ua)
      ? 'Opera'
      : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
      ? 'Firefox'
      : /Safari\//i.test(ua)
      ? 'Safari'
      : 'Web Browser';
    const os = /Windows/i.test(ua)
      ? 'Windows'
      : /Mac OS X|Macintosh/i.test(ua)
      ? 'macOS'
      : /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Linux/i.test(ua)
      ? 'Linux'
      : 'Unknown OS';
    const deviceType: 'Desktop' | 'Mobile' | 'Tablet' = /iPad|Tablet/i.test(ua)
      ? 'Tablet'
      : /Mobi|Android|iPhone/i.test(ua)
      ? 'Mobile'
      : 'Desktop';
    const timezone =
      (typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().timeZone) || 'UTC';
    const locale = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
    const deviceSignature = `${browser}|${os}|${deviceType}|${timezone}`.slice(0, 120);

    const hadPreviousLogins = loginActivities.length > 0;
    const isNewDevice = !loginActivities.some((l) => l.deviceSignature === deviceSignature);
    const actId = makeId('lgn');

    void setDoc(doc(db, 'users', authUser.uid, 'loginActivities', actId), {
      uid: authUser.uid,
      deviceSignature,
      browser,
      os,
      deviceType,
      timezone: timezone.slice(0, 80),
      locale: locale.slice(0, 32),
      isNewDevice,
      loginAtMs: Date.now(),
      createdAt: serverTimestamp(),
    })
      .then(() => {
        if (isNewDevice && hadPreviousLogins && userProfile.email) {
          void dispatchNotificationEvent({
            eventType: 'login_new_device',
            userEmail: userProfile.email,
            userName: userProfile.fullName,
            deviceSummary: `${browser} on ${os} (${deviceType}) · ${timezone}`,
          });
        }
      })
      .catch(() => {
        // Non-blocking activity logging
      });
  }, [authUser, userProfile, loginActivitiesLoaded, loginActivities, dispatchNotificationEvent]);

  // Subscribe to live referral link click stats for the user's active custom referral code (and legacy handle)
  useEffect(() => {
    const primaryHandle = userProfile?.handle;
    const effectiveCode = getEffectiveReferralCode(userProfile);
    if (!primaryHandle || !authUser?.emailVerified) {
      setReferralLinkClicks(0);
      return;
    }
    const cleanPrimary = sanitizeRuleId(primaryHandle.toUpperCase(), '').slice(0, 32);
    const cleanCustom = sanitizeRuleId(effectiveCode, '').slice(0, 32);
    const trackedKeys = Array.from(new Set([cleanPrimary, cleanCustom].filter(Boolean)));
    if (trackedKeys.length === 0) {
      setReferralLinkClicks(0);
      return;
    }

    const clickTotals = new Map<string, number>();
    const recompute = () => {
      let sum = 0;
      clickTotals.forEach((v) => {
        sum += v;
      });
      setReferralLinkClicks(sum);
    };

    const unsubs = trackedKeys.map((key) =>
      onSnapshot(
        doc(db, 'referralStats', key),
        (snap) => {
          clickTotals.set(
            key,
            snap.exists() ? Number((snap.data() as ReferralStats).clicks || 0) : 0
          );
          recompute();
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, `referralStats/${key}`);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authUser?.emailVerified, userProfile?.handle, userProfile?.referralCode]);

  const signInWithGoogle = async (
    referralCode?: string,
    kycDraft?: Partial<KycDraft>
  ) => {
    const ref = (kycDraft?.referralCode || referralCode || '').trim().toUpperCase();
    if (ref) {
      try {
        localStorage.setItem('vtv_pending_ref', ref);
      } catch {
        // Ignore storage error
      }
    }
    const hasDraft = Boolean(
      kycDraft &&
        (kycDraft.fullName?.trim() ||
          (kycDraft.idType && kycDraft.idNumber?.trim()) ||
          kycDraft.phoneNumber?.trim())
    );
    const normalizedDraft: KycDraft | null = hasDraft
      ? {
          fullName: (kycDraft?.fullName || '').trim(),
          referralCode: ref,
          idType: kycDraft?.idType || '',
          idNumber: (kycDraft?.idNumber || '').trim(),
          idPhotoData: kycDraft?.idPhotoData || '',
          portraitPhotoData: kycDraft?.portraitPhotoData || '',
          countryCode: kycDraft?.countryCode || '',
          countryName: kycDraft?.countryName || '',
          phoneDialPrefix: kycDraft?.phoneDialPrefix || '',
          phoneNumber: kycDraft?.phoneNumber || '',
          phoneVerified: Boolean(kycDraft?.phoneVerified),
        }
      : null;

    if (normalizedDraft) {
      try {
        localStorage.setItem('vtv_pending_kyc_draft', JSON.stringify(normalizedDraft));
      } catch {
        // Ignore storage error
      }
    }

    setAuthRedirectError(null);
    const res = await signInWithGoogleSmart();
    if (!res) {
      // Redirect flow initiated on mobile/popup-blocked browser
      return;
    }
    if (normalizedDraft) {
      try {
        localStorage.setItem(`vtv_kyc_draft_${res.user.uid}`, JSON.stringify(normalizedDraft));
      } catch {
        // Ignore storage error
      }
    }
    if (isSuperAdminRouteUrl()) {
      // Never let non-fatal profile provisioning issues masquerade as a failed /shakil Google login
      try {
        const adminSnap = await getDoc(doc(db, 'admins', res.user.uid));
        setIsAdminDoc(adminSnap.exists());
      } catch {
        // Primary SUPER_ADMIN_EMAIL check still applies independently
      } finally {
        setAdminCheckReady(true);
      }
      try {
        await ensureUserProvisioned(res.user, normalizedDraft);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setProvisioningError(msg);
      }
      return;
    }
    await ensureUserProvisioned(res.user, normalizedDraft);
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const sendPasswordReset = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || cleanEmail.length > 254 || /[\r\n]/.test(cleanEmail)) {
      const err = new Error('Please enter a valid email address.') as Error & { code?: string };
      err.code = 'auth/invalid-email';
      throw err;
    }

    const continueUrl =
      typeof window !== 'undefined' &&
      (window.location.origin.startsWith('https://') ||
        window.location.origin.startsWith('http://localhost'))
        ? window.location.origin
        : '';

    try {
      if (continueUrl) {
        await sendPasswordResetEmail(auth, cleanEmail, {
          url: continueUrl,
          handleCodeInApp: false,
        });
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      // Gracefully fall back if preview/custom domain is not yet allowlisted as a continue URI
      if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
        await sendPasswordResetEmail(auth, cleanEmail);
        return;
      }
      throw err;
    }
  };

  const signUpWithKyc = async (params: {
    email: string;
    password: string;
    fullName: string;
    referralCode: string;
    idType: IdType;
    idNumber: string;
    idPhotoData: string;
    portraitPhotoData: string;
    countryCode: string;
    countryName: string;
    phoneDialPrefix: string;
    phoneNumber: string;
    phoneVerified: boolean;
  }) => {
    if (platformConfig.signupsPaused) {
      throw new Error('New client registrations are temporarily paused by administration. Please try again shortly.');
    }
    const cred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
    const draft: KycDraft = {
      fullName: params.fullName.trim(),
      referralCode: params.referralCode.trim().toUpperCase(),
      idType: params.idType,
      idNumber: params.idNumber.trim(),
      idPhotoData: params.idPhotoData,
      portraitPhotoData: params.portraitPhotoData,
      countryCode: params.countryCode.trim().toUpperCase(),
      countryName: params.countryName.trim(),
      phoneDialPrefix: params.phoneDialPrefix.trim(),
      phoneNumber: params.phoneNumber.trim(),
      phoneVerified: Boolean(params.phoneVerified),
    };
    try {
      localStorage.setItem(`vtv_kyc_draft_${cred.user.uid}`, JSON.stringify(draft));
      localStorage.setItem('vtv_pending_kyc_draft', JSON.stringify(draft));
    } catch {
      // Ignore storage error
    }
    if (!cred.user.emailVerified) {
      await sendEmailVerification(cred.user, AUTH_ACTION_CODE_SETTINGS);
      return { needsEmailVerification: true };
    }
    await ensureUserProvisioned(cred.user, draft);
    return { needsEmailVerification: false };
  };

  const submitKycUpdate = async (params: {
    fullName: string;
    idType: IdType;
    idNumber: string;
    idPhotoData: string;
    idBackPhotoData?: string;
    portraitPhotoData: string;
    kycCountryCode?: string;
    kycCountryName?: string;
    kycDateOfBirth?: string;
    kycNationality?: string;
    kycIssueDate?: string;
    kycExpiryDate?: string;
    kycAddress?: string;
    kycVerificationMethod?: string;
    kycApiVerificationStatus?: KycApiVerificationStatus;
    kycOcrConfidence?: number;
    kycLivenessPassed?: boolean;
  }) => {
    if (!authUser) throw new Error('Authentication required.');
    const kycPolicy = platformConfig.kycSettings || DEFAULT_GLOBAL_KYC_SETTINGS;
    const cleanCountryCode = String(params.kycCountryCode || '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 4);
    if (
      cleanCountryCode &&
      (kycPolicy.disabledCountryCodes || []).includes(cleanCountryCode)
    ) {
      throw new Error(
        `KYC verification is currently restricted for ${params.kycCountryName || cleanCountryCode}. Contact compliance support for assistance.`
      );
    }
    const cleanName = params.fullName.trim().slice(0, 120);
    const cleanIdNumber = params.idNumber.trim().slice(0, 64);
    if (!cleanName || !cleanIdNumber) {
      throw new Error('Full legal name and document number are required.');
    }
    if (!params.idPhotoData) {
      throw new Error('Front side of your government ID document is required.');
    }
    if (kycPolicy.requireLiveSelfie && !params.portraitPhotoData) {
      throw new Error('A live selfie / portrait check photo is required.');
    }

    const safeApiStatus: KycApiVerificationStatus =
      params.kycApiVerificationStatus === 'ocr_preview_only' ||
      params.kycApiVerificationStatus === 'manual_review'
        ? params.kycApiVerificationStatus
        : 'manual_review';

    const rawConfidence = Number(params.kycOcrConfidence ?? 0);
    const safeConfidence = Number.isFinite(rawConfidence)
      ? Math.min(100, Math.max(0, Math.round(rawConfidence)))
      : 0;

    try {
      await updateDoc(doc(db, 'users', authUser.uid), {
        fullName: cleanName,
        idType: params.idType,
        idNumber: cleanIdNumber,
        idPhotoData: params.idPhotoData.slice(0, 300000),
        idBackPhotoData: (params.idBackPhotoData || '').slice(0, 300000),
        portraitPhotoData: (params.portraitPhotoData || '').slice(0, 300000),
        kycCountryCode: cleanCountryCode,
        kycCountryName: String(params.kycCountryName || '').trim().slice(0, 80),
        kycDateOfBirth: String(params.kycDateOfBirth || '').trim().slice(0, 32),
        kycNationality: String(params.kycNationality || '').trim().slice(0, 80),
        kycIssueDate: String(params.kycIssueDate || '').trim().slice(0, 32),
        kycExpiryDate: String(params.kycExpiryDate || '').trim().slice(0, 32),
        kycAddress: String(params.kycAddress || '').trim().slice(0, 260),
        kycRejectionReason: '',
        kycResubmissionRequested: false,
        kycVerificationMethod: String(
          params.kycVerificationMethod || 'Free AI Vision OCR Preview + Manual Compliance Review'
        )
          .trim()
          .slice(0, 80),
        kycApiVerificationStatus: safeApiStatus,
        kycOcrConfidence: safeConfidence,
        kycLivenessPassed: Boolean(params.kycLivenessPassed),
        kycSubmittedAtMs: Date.now(),
        kycStatus: 'pending',
        updatedAt: serverTimestamp(),
      });
      void dispatchNotificationEvent({
        eventType: 'kyc_submitted',
        userEmail: userProfile?.email || authUser.email || '',
        userName: cleanName,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const updateProfileAvatar = async (avatarData: string, fullName?: string) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (avatarData && avatarData.length > 300000) {
      throw new Error('Avatar image is too large. Please choose a smaller image.');
    }
    const payload: Record<string, unknown> = {
      avatarData: avatarData || '',
      updatedAt: serverTimestamp(),
    };
    if (fullName !== undefined) {
      const cleanName = fullName.trim().slice(0, 120);
      if (!cleanName) throw new Error('Full name cannot be empty.');
      payload.fullName = cleanName;
    }
    try {
      await updateDoc(doc(db, 'users', authUser.uid), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const updateUserPhone = async (params: {
    countryCode: string;
    countryName: string;
    phoneDialPrefix: string;
    phoneNumber: string;
    phoneVerified: boolean;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const cleanCountryCode = params.countryCode.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    const cleanCountryName = params.countryName.trim().slice(0, 80);
    const cleanPrefix = params.phoneDialPrefix.trim();
    const cleanPhone = params.phoneNumber.trim();
    if (!/^\+[0-9]{1,8}$/.test(cleanPrefix)) {
      throw new Error('Invalid country phone prefix.');
    }
    if (!/^\+[0-9]{6,18}$/.test(cleanPhone)) {
      throw new Error('Invalid E.164 phone number format.');
    }
    try {
      await updateDoc(doc(db, 'users', authUser.uid), {
        countryCode: cleanCountryCode,
        countryName: cleanCountryName,
        phoneDialPrefix: cleanPrefix,
        phoneNumber: cleanPhone,
        phoneVerified: Boolean(params.phoneVerified),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const checkReferralCodeAvailability = useCallback(
    async (
      rawCode: string,
      excludeUid?: string
    ): Promise<{ available: boolean; normalized: string; error?: string }> => {
      const validation = validateCustomReferralCode(rawCode);
      if (!validation.valid) {
        return {
          available: false,
          normalized: validation.normalized,
          error: validation.error,
        };
      }
      const normalized = validation.normalized;
      const targetExcludeUid = excludeUid || authUser?.uid || '';

      try {
        const handleSnap = await getDoc(doc(db, 'handles', normalized));
        if (handleSnap.exists()) {
          const ownerUid = String((handleSnap.data() as { uid?: string }).uid || '');
          if (ownerUid && ownerUid !== targetExcludeUid) {
            return {
              available: false,
              normalized,
              error: REFERRAL_CODE_TAKEN_ERROR,
            };
          }
        }
      } catch (err) {
        if (isFirestoreOfflineError(err)) {
          throw new Error('You appear to be offline. Please reconnect to check referral code availability.');
        }
        handleFirestoreError(err, OperationType.GET, `handles/${normalized}`);
      }

      if (isAdminUser) {
        try {
          const userMatchSnap = await getDocs(
            query(collection(db, 'users'), where('referralCode', '==', normalized), limit(2))
          );
          const conflictDoc = userMatchSnap.docs.find((d) => d.id !== targetExcludeUid);
          if (conflictDoc) {
            return {
              available: false,
              normalized,
              error: REFERRAL_CODE_TAKEN_ERROR,
            };
          }
        } catch {
          // Non-fatal fallback; handles/{code} remains authoritative lock
        }
      }

      return { available: true, normalized };
    },
    [authUser?.uid, isAdminUser]
  );

  const updateUserReferralCode = async (rawCode: string): Promise<string> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const validation = validateCustomReferralCode(rawCode);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid referral code.');
    }
    const newCode = validation.normalized;
    const currentEffective = getEffectiveReferralCode(userProfile);
    if (newCode === currentEffective && userProfile.referralCode === newCode) {
      return newCode;
    }

    const availability = await checkReferralCodeAvailability(newCode, authUser.uid);
    if (!availability.available) {
      throw new Error(availability.error || REFERRAL_CODE_TAKEN_ERROR);
    }

    const userRef = doc(db, 'users', authUser.uid);
    const newHandleRef = doc(db, 'handles', newCode);

    try {
      await runTransaction(db, async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) {
          throw new Error('User profile not found.');
        }
        const liveUser = userSnap.data() as UserProfile;
        const originalHandle = (liveUser.handle || '').trim().toUpperCase();
        const prevCustomCode = (liveUser.referralCode || '').trim().toUpperCase();

        const newHandleSnap = await tx.get(newHandleRef);
        if (newHandleSnap.exists()) {
          const ownerUid = String((newHandleSnap.data() as { uid?: string }).uid || '');
          if (ownerUid && ownerUid !== authUser.uid) {
            throw new Error(REFERRAL_CODE_TAKEN_ERROR);
          }
        }

        let oldHandleRefToDelete: ReturnType<typeof doc> | null = null;
        if (
          prevCustomCode &&
          prevCustomCode !== originalHandle &&
          prevCustomCode !== newCode &&
          /^[a-zA-Z0-9_-]{1,32}$/.test(prevCustomCode)
        ) {
          const oldRef = doc(db, 'handles', prevCustomCode);
          const oldSnap = await tx.get(oldRef);
          if (oldSnap.exists() && String((oldSnap.data() as { uid?: string }).uid || '') === authUser.uid) {
            oldHandleRefToDelete = oldRef;
          }
        }

        if (!newHandleSnap.exists()) {
          tx.set(newHandleRef, {
            uid: authUser.uid,
            handle: newCode,
            displayName: (liveUser.fullName || originalHandle || 'Vault Client').slice(0, 120),
            uplineUids: Array.isArray(liveUser.uplineChain) ? liveUser.uplineChain.slice(0, 3) : [],
            ...(liveUser.isMentor ? { isMentor: true } : {}),
            createdAt: serverTimestamp(),
          });
        }

        // Only update referralCode & updatedAt on users/{uid} so referredByUid, uplineChain, and all existing downline referrals remain untouched
        tx.update(userRef, {
          referralCode: newCode,
          updatedAt: serverTimestamp(),
        });

        if (oldHandleRefToDelete) {
          tx.delete(oldHandleRefToDelete);
        }
      });
      return newCode;
    } catch (err) {
      if (err instanceof Error && err.message === REFERRAL_CODE_TAKEN_ERROR) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const updateAccountEmail = async (
    newEmail: string,
    currentPassword?: string
  ): Promise<{ status: 'updated' | 'verification_sent'; email: string }> => {
    const current = auth.currentUser;
    if (!current || !userProfile) throw new Error('Authentication required.');
    const cleanEmail = newEmail.trim().toLowerCase().slice(0, 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Please enter a valid email address.');
    }
    if (cleanEmail === (current.email || userProfile.email).toLowerCase()) {
      throw new Error('The new email address is the same as your current email.');
    }

    const usesGoogle = current.providerData.some((p) => p.providerId === 'google.com');
    const usesPassword = current.providerData.some((p) => p.providerId === 'password');

    if (currentPassword && current.email && usesPassword) {
      const cred = EmailAuthProvider.credential(current.email, currentPassword);
      await reauthenticateWithCredential(current, cred);
    }

    const applyEmailSync = async () => {
      try {
        await updateDoc(doc(db, 'users', current.uid), {
          email: cleanEmail,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${current.uid}`);
      }
      try {
        const emailHash = await sha256Hex(cleanEmail);
        const existingHash = await getDoc(doc(db, 'emailHashes', emailHash));
        if (!existingHash.exists()) {
          await setDoc(doc(db, 'emailHashes', emailHash), {
            uid: current.uid,
            handle: userProfile.handle,
            displayName: userProfile.fullName,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-fatal email lookup index sync
      }
    };

    try {
      await updateEmail(current, cleanEmail);
      await applyEmailSync();
      setAuthUser({ ...current, email: cleanEmail } as User);
      return { status: 'updated', email: cleanEmail };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/requires-recent-login') {
        if (usesGoogle && !currentPassword) {
          await reauthenticateWithPopup(current, googleProvider);
          try {
            await updateEmail(current, cleanEmail);
            await applyEmailSync();
            setAuthUser({ ...current, email: cleanEmail } as User);
            return { status: 'updated', email: cleanEmail };
          } catch (retryErr) {
            const retryCode = (retryErr as { code?: string })?.code || '';
            if (retryCode === 'auth/operation-not-allowed') {
              await verifyBeforeUpdateEmail(current, cleanEmail);
              return { status: 'verification_sent', email: cleanEmail };
            }
            throw retryErr;
          }
        }
        throw new Error(
          'Security check required: enter your current account password above to confirm this email change.'
        );
      }
      if (code === 'auth/operation-not-allowed') {
        await verifyBeforeUpdateEmail(current, cleanEmail, AUTH_ACTION_CODE_SETTINGS);
        return { status: 'verification_sent', email: cleanEmail };
      }
      if (code === 'auth/email-already-in-use') {
        throw new Error('That email address is already registered to another account.');
      }
      throw err;
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('No active session.');
    await sendEmailVerification(auth.currentUser, AUTH_ACTION_CODE_SETTINGS);
  };

  const refreshAuthVerification = async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const updated = auth.currentUser;
    if (updated.emailVerified) {
      await updated.getIdToken(true);
      setAuthUser(updated);
      setAuthSyncTick((t) => t + 1);
      const rawDraft =
        localStorage.getItem(`vtv_kyc_draft_${updated.uid}`) ||
        localStorage.getItem('vtv_pending_kyc_draft');
      let draft: KycDraft | null = null;
      if (rawDraft) {
        try {
          draft = JSON.parse(rawDraft) as KycDraft;
        } catch {
          draft = null;
        }
      }
      await ensureUserProvisioned(updated, draft);
      return true;
    }
    return false;
  };

  const retryProfileSync = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setProvisioningError(
        'Your device appears to be offline. Vault ledger sync will resume automatically once your internet connection is restored.'
      );
      return;
    }
    try {
      if (!current.emailVerified) {
        await current.reload();
        if (current.emailVerified) {
          await current.getIdToken(true);
        }
      }
      setAuthUser(current);
      if (current.emailVerified) {
        let draft: KycDraft | null = null;
        try {
          const rawDraft =
            localStorage.getItem(`vtv_kyc_draft_${current.uid}`) ||
            localStorage.getItem('vtv_pending_kyc_draft');
          if (rawDraft) draft = JSON.parse(rawDraft) as KycDraft;
        } catch {
          draft = null;
        }
        await ensureUserProvisioned(current, draft);
        setAuthSyncTick((t) => t + 1);
      }
    } catch (err) {
      if (isFirestoreOfflineError(err)) {
        setProvisioningError(
          'Unable to reach the vault ledger right now because your connection is temporarily offline. Reconnecting automatically once online.'
        );
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      setProvisioningError(msg);
    }
  }, [ensureUserProvisioned]);

  const signOutUser = async () => {
    clearGoogleChatToken();
    await signOut(auth);
  };

  const assertKycPolicyAllowed = (
    gate: 'deposits' | 'packages' | 'claims' | 'withdrawals',
    profile: UserProfile
  ) => {
    const kycPolicy = platformConfig.kycSettings || DEFAULT_GLOBAL_KYC_SETTINGS;
    const isRequired =
      (gate === 'deposits' && kycPolicy.requireKycForDeposits) ||
      (gate === 'packages' && kycPolicy.requireKycForPackages) ||
      (gate === 'claims' && kycPolicy.requireKycForClaims) ||
      (gate === 'withdrawals' && kycPolicy.requireKycForWithdrawals);
    if (!isRequired || profile.kycStatus === 'approved') return;

    const gateLabels = {
      deposits: 'submitting deposits',
      packages: 'activating investment packages',
      claims: 'claiming accrued rewards',
      withdrawals: 'requesting withdrawals',
    };
    const statusHint =
      profile.kycStatus === 'pending'
        ? 'Your KYC submission is currently under compliance review.'
        : profile.kycStatus === 'rejected'
        ? `Your previous KYC was rejected${profile.kycRejectionReason ? ` (${profile.kycRejectionReason})` : ''}. Please resubmit under Account & Security -> KYC Verification.`
        : 'Complete your identity check under Account & Security -> KYC Verification.';
    throw new Error(`KYC Verification Required before ${gateLabels[gate]}. ${statusHint}`);
  };

  const submitCryptoDeposit = async (params: {
    network: CryptoNetwork;
    amountUsd: number;
    txId: string;
  }) => {
    if (!authUser || !userProfile) throw new Error('User vault profile required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (platformConfig.globalPaused || platformConfig.depositsPaused) {
      throw new Error('Deposits are temporarily paused by platform administration.');
    }
    assertKycPolicyAllowed('deposits', userProfile);
    const methodId = sanitizeRuleId(params.network, 'USDT_TRC20');
    const amount = Number(params.amountUsd);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Enter a valid deposit USD amount.');
    }
    const configuredMethod = platformConfig.paymentMethods.find((m) => m.id === methodId);
    if (configuredMethod && (!configuredMethod.enabled || !configuredMethod.allowDeposit)) {
      throw new Error(`${configuredMethod.name} deposits are currently disabled.`);
    }
    const web3Cfg = platformConfig.web3PaymentConfig || DEFAULT_WEB3_PAYMENT_CONFIG;
    const minDeposit = Math.max(configuredMethod?.minDepositUsd || 1, web3Cfg.minDepositUsd || 1);
    const maxDeposit = Math.max(minDeposit, web3Cfg.maxDepositUsd || 50000);
    if (amount < minDeposit) {
      throw new Error(`Minimum deposit for ${configuredMethod?.name || methodId} is $${minDeposit.toFixed(2)}.`);
    }
    if (amount > maxDeposit) {
      throw new Error(`Maximum single deposit limit is $${maxDeposit.toFixed(2)}.`);
    }
    if (!params.txId.trim()) {
      throw new Error('Transaction ID / reference hash is required.');
    }

    const fallbackWallet =
      methodId === 'USDT_BEP20'
        ? web3Cfg.bep20ReceivingAddress || platformConfig.depositWallets.usdtErc20
        : methodId === 'USDT_POLYGON'
        ? web3Cfg.polygonReceivingAddress || platformConfig.depositWallets.usdtErc20
        : methodId === 'USDT_TRC20'
        ? web3Cfg.trc20ReceivingAddress || platformConfig.depositWallets.usdtTrc20
        : methodId === 'USDT_ERC20'
        ? platformConfig.depositWallets.usdtErc20
        : platformConfig.depositWallets.sol;
    const walletAddress = (configuredMethod?.receivingAccount || fallbackWallet || 'ON_FILE').trim().slice(0, 160);

    const depId = makeId('dep');
    try {
      await setDoc(doc(db, 'cryptoDeposits', depId), {
        uid: authUser.uid,
        userEmail: userProfile.email,
        userName: userProfile.fullName,
        network: methodId,
        walletAddress,
        amountUsd: Number(amount.toFixed(2)),
        txId: params.txId.trim().slice(0, 160),
        status: 'pending',
        adminNote: '',
        verificationSource: 'manual',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void dispatchNotificationEvent({
        eventType: 'deposit_submitted',
        userEmail: userProfile.email,
        userName: userProfile.fullName,
        amountUsd: Number(amount.toFixed(2)),
        network: methodId,
        txHash: params.txId.trim().slice(0, 160),
        sourceLabel: 'Manual Deposit Submission',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `cryptoDeposits/${depId}`);
    }
  };

  const verifyWeb3AutoDeposit = async (params: { network: Web3ChainKey; txHash: string }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const idToken = await authUser.getIdToken();
    const res = await fetch('/api/web3/verify-deposit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        network: params.network,
        txHash: params.txHash.trim(),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      status?: 'pending_mining' | 'confirming' | 'credited';
      confirmations?: number;
      requiredConfirmations?: number;
      verifiedAmountUsd?: number;
      newDepositBalance?: number;
      depositId?: string;
      blockNumber?: number;
      fromAddress?: string;
      toAddress?: string;
      tokenContract?: string;
      txHash?: string;
      network?: Web3ChainKey;
      explorerUrl?: string;
      message?: string;
    };
    if (!res.ok && res.status !== 202) {
      throw new Error(data.error || 'On-chain deposit verification failed.');
    }
    return {
      status: data.status || 'pending_mining',
      confirmations: Number(data.confirmations || 0),
      requiredConfirmations: Number(data.requiredConfirmations || 3),
      verifiedAmountUsd: data.verifiedAmountUsd,
      newDepositBalance: data.newDepositBalance,
      depositId: data.depositId,
      blockNumber: data.blockNumber,
      fromAddress: data.fromAddress,
      toAddress: data.toAddress,
      tokenContract: data.tokenContract,
      txHash: data.txHash || params.txHash.trim(),
      network: data.network || params.network,
      explorerUrl: data.explorerUrl,
      message: data.message || 'Verification status updated.',
    };
  };

  const requestWithdrawalOtp = async (params: {
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => {
    if (!authUser) throw new Error('Authentication required.');
    const idToken = await authUser.getIdToken();
    const res = await fetch('/api/withdrawals/otp/request', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      emailMasked?: string;
      expiresInSeconds?: number;
      deliveryMode?: string;
      previewCode?: string;
      message?: string;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Failed to dispatch 2FA security code.');
    }
    return {
      ok: true,
      emailMasked: data.emailMasked || '',
      expiresInSeconds: Number(data.expiresInSeconds || 300),
      deliveryMode: data.deliveryMode || 'security_inbox_preview',
      previewCode: data.previewCode,
      message: data.message || '2FA code sent.',
    };
  };

  const verifyWithdrawalOtp = async (params: {
    code: string;
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => {
    if (!authUser) throw new Error('Authentication required.');
    const idToken = await authUser.getIdToken();
    const res = await fetch('/api/withdrawals/otp/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      verified?: boolean;
      otpVerificationToken?: string;
      expiresAtIso?: string;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.otpVerificationToken) {
      throw new Error(data.error || 'Invalid or expired 2FA code.');
    }
    return {
      ok: true,
      verified: true,
      otpVerificationToken: data.otpVerificationToken,
      expiresAtIso: data.expiresAtIso || '',
    };
  };

  const callAuthedTotpApi = async <T,>(
    endpoint: string,
    payload: Record<string, unknown> = {}
  ): Promise<T> => {
    if (!authUser) throw new Error('Authentication required.');
    const idToken = await authUser.getIdToken();
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Authenticator 2FA request failed.');
    }
    return data;
  };

  const setupTotp2fa = async () =>
    callAuthedTotpApi<{
      ok: boolean;
      secretFormatted: string;
      otpauthUri: string;
      qrDataUrl: string;
      issuer: string;
      expiresInSeconds: number;
    }>('/api/security/totp/setup');

  const enableTotp2fa = async (code: string) =>
    callAuthedTotpApi<{
      ok: boolean;
      enabled: boolean;
      enrolledAtMs: number;
      backupCodes: string[];
      backupCodesRemaining: number;
    }>('/api/security/totp/enable', { code });

  const verifyWithdrawalTotp = async (params: {
    code: string;
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) =>
    callAuthedTotpApi<{
      ok: boolean;
      verified: boolean;
      method: 'totp';
      usedBackupCode: boolean;
      backupCodesRemaining: number;
      otpVerificationToken: string;
      expiresAtIso: string;
    }>('/api/security/totp/verify-withdrawal', params);

  const verifyTotpAction = async (code: string, action: string) =>
    callAuthedTotpApi<{
      ok: boolean;
      verified: boolean;
      usedBackupCode: boolean;
      backupCodesRemaining: number;
    }>('/api/security/totp/verify-action', { code, action });

  const updateTotpPolicies = async (params: {
    code: string;
    requireForWithdrawals: boolean;
    requireForSensitiveChanges: boolean;
  }) =>
    callAuthedTotpApi<{
      ok: boolean;
      requireForWithdrawals: boolean;
      requireForSensitiveChanges: boolean;
      backupCodesRemaining: number;
    }>('/api/security/totp/policies', params);

  const regenerateTotpBackupCodes = async (code: string) =>
    callAuthedTotpApi<{
      ok: boolean;
      backupCodes: string[];
      backupCodesRemaining: number;
    }>('/api/security/totp/regenerate-backup-codes', { code });

  const disableTotp2fa = async (code: string) =>
    callAuthedTotpApi<{ ok: boolean; enabled: boolean }>('/api/security/totp/disable', { code });

  const addUserPaymentMethod = async (params: {
    label: string;
    methodId: string;
    methodName: string;
    accountAddress: string;
    accountHolder: string;
    isDefault?: boolean;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const cleanLabel = params.label.trim().slice(0, 80);
    const cleanMethodId = params.methodId.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    const cleanMethodName = params.methodName.trim().slice(0, 80);
    const cleanAddress = params.accountAddress.trim().slice(0, 160);
    const cleanHolder = params.accountHolder.trim().slice(0, 120);

    if (!cleanLabel || !cleanMethodId || !cleanMethodName || !cleanAddress) {
      throw new Error('Please fill in nickname, payment channel, and account/wallet address.');
    }

    const docId = makeId('pm');
    const shouldDefault = params.isDefault ?? savedPaymentMethods.length === 0;

    try {
      const batch = writeBatch(db);
      if (shouldDefault) {
        for (const existingPm of savedPaymentMethods) {
          if (existingPm.isDefault) {
            batch.update(doc(db, 'users', authUser.uid, 'paymentMethods', existingPm.id), {
              isDefault: false,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
      batch.set(doc(db, 'users', authUser.uid, 'paymentMethods', docId), {
        uid: authUser.uid,
        label: cleanLabel,
        methodId: cleanMethodId,
        methodName: cleanMethodName,
        accountAddress: cleanAddress,
        accountHolder: cleanHolder,
        isDefault: shouldDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${authUser.uid}/paymentMethods/${docId}`);
    }
  };

  const setDefaultUserPaymentMethod = async (methodDocId: string) => {
    if (!authUser) throw new Error('Authentication required.');
    try {
      const batch = writeBatch(db);
      for (const pm of savedPaymentMethods) {
        const nextDefault = pm.id === methodDocId;
        if (pm.isDefault !== nextDefault) {
          batch.update(doc(db, 'users', authUser.uid, 'paymentMethods', pm.id), {
            isDefault: nextDefault,
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}/paymentMethods/${methodDocId}`);
    }
  };

  const deleteUserPaymentMethod = async (methodDocId: string) => {
    if (!authUser) throw new Error('Authentication required.');
    try {
      await deleteDoc(doc(db, 'users', authUser.uid, 'paymentMethods', methodDocId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${authUser.uid}/paymentMethods/${methodDocId}`);
    }
  };

  const activatePackage = async (
    pkg: InvestmentPackage,
    fundingSource: PackageFundingSource = 'deposit_wallet'
  ) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    assertKycPolicyAllowed('packages', userProfile);
    if (platformConfig.moduleControls?.aiTradingEnabled === false) {
      throw new Error('AI Trading module is temporarily disabled by administration.');
    }
    if (platformConfig.globalPaused) throw new Error('Trading allocations are temporarily paused by administration.');

    if (fundingSource === 'deposit_wallet' && userProfile.usdBalance < pkg.capital) {
      throw new Error(
        `Insufficient Deposit Wallet balance. Deposit $${(pkg.capital - userProfile.usdBalance).toFixed(2)} more or switch funding source.`
      );
    }
    if (fundingSource === 'income_wallet' && userProfile.profitBalance < pkg.capital) {
      throw new Error(
        `Insufficient Income Wallet balance. Need $${(pkg.capital - userProfile.profitBalance).toFixed(2)} more or use Combined/Deposit Wallet.`
      );
    }
    if (
      fundingSource === 'combined' &&
      userProfile.usdBalance + userProfile.profitBalance < pkg.capital
    ) {
      throw new Error(
        `Insufficient combined Deposit + Income Wallet balance. Need $${(
          pkg.capital -
          (userProfile.usdBalance + userProfile.profitBalance)
        ).toFixed(2)} more.`
      );
    }

    const invId = makeId('inv');
    const pkgNumber = 400 + investments.length + Math.floor(Math.random() * 50) + 1;

    let capturedUplineChain: string[] = [];
    let capturedRefHandle = '';
    let capturedBuyerName = (userProfile.fullName || 'Vault Client').trim().slice(0, 120) || 'Vault Client';

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const current = userSnap.data() as UserProfile;

        const curUsd = Number(current.usdBalance || 0);
        const curProfit = Number(current.profitBalance || 0);
        const curTotalInvested = Number(current.totalInvested || 0);

        let deductDeposit = 0;
        let deductIncome = 0;
        if (fundingSource === 'deposit_wallet') {
          if (curUsd < pkg.capital) {
            throw new Error('Insufficient Deposit Wallet balance.');
          }
          deductDeposit = pkg.capital;
        } else if (fundingSource === 'income_wallet') {
          if (curProfit < pkg.capital) {
            throw new Error('Insufficient Income Wallet balance.');
          }
          deductIncome = pkg.capital;
        } else {
          if (curUsd + curProfit < pkg.capital) {
            throw new Error('Insufficient combined wallet balance.');
          }
          deductDeposit = Number(Math.min(curUsd, pkg.capital).toFixed(2));
          deductIncome = Number((pkg.capital - deductDeposit).toFixed(2));
        }

        capturedUplineChain = Array.isArray(current.uplineChain) ? current.uplineChain : [];
        capturedRefHandle = (current.referredByHandle || '').trim();
        capturedBuyerName = (current.fullName || userProfile.fullName || 'Vault Client').trim().slice(0, 120) || 'Vault Client';

        const nextUsdBalance = Number(Math.max(0, curUsd - deductDeposit).toFixed(2));
        const nextProfitBalance = Number(Math.max(0, curProfit - deductIncome).toFixed(2));
        const nextTotalInvested = Number((curTotalInvested + pkg.capital).toFixed(2));
        const startedAtMs = Date.now();
        const totalProfitDays = Math.max(1, Number(pkg.profitDays || platformConfig.totalProfitDays || 200));
        const capitalLockDays = Math.max(
          0,
          Number(pkg.id === 'elite' ? platformConfig.eliteCapitalLockDays : pkg.capitalLockDays) || 0
        );
        const minClaimDays = resolveMinClaimDays({
          packageId: pkg.id,
          minClaimDays: pkg.minClaimDays,
          packages: platformConfig.packages,
        });
        const safeDailyPercent = Math.min(50, Math.max(0.01, Number(pkg.dailyPercent) || 1));

        // Atomically deduct buyer capital & create investment contract
        tx.update(userRef, {
          usdBalance: nextUsdBalance,
          profitBalance: nextProfitBalance,
          totalInvested: nextTotalInvested,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'investments', invId), {
          uid: authUser.uid,
          packageNumber: pkgNumber,
          packageId: String(pkg.id || 'package').trim().slice(0, 64) || 'package',
          packageName: String(pkg.name || 'AI Trading Package').trim().slice(0, 80) || 'AI Trading Package',
          capital: Number(pkg.capital),
          dailyPercent: safeDailyPercent,
          aiMode: String(pkg.aiMode || 'AI Quantitative Engine').trim().slice(0, 100) || 'AI Quantitative Engine',
          totalProfitDays,
          capitalLockDays,
          minClaimDays,
          isMentorGifted: false,
          claimedProfit: 0,
          status: 'active',
          startedAtMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `investments/${invId}`);
    }

    // Settle upline MLM commissions & referral volume independently so an unreachable/legacy upline
    // document can never roll back the buyer's confirmed package activation.
    const rates = [platformConfig.mlmRates.level1, platformConfig.mlmRates.level2, platformConfig.mlmRates.level3];
    const uplines: { uid: string; level: number; rate: number }[] = [];
    for (let i = 0; i < Math.min(3, capturedUplineChain.length); i++) {
      const upUid = capturedUplineChain[i];
      const rate = rates[i] || 0;
      if (!upUid || upUid === authUser.uid || !/^[a-zA-Z0-9_-]+$/.test(upUid)) continue;
      if (rate <= 0 && i > 0) continue;
      uplines.push({ uid: upUid, level: i + 1, rate });
    }

    if (uplines.length > 0) {
      let level1IsMentor = false;
      if (capturedRefHandle && /^[a-zA-Z0-9_-]{1,32}$/.test(capturedRefHandle)) {
        try {
          const refHandleSnap = await getDoc(doc(db, 'handles', capturedRefHandle));
          if (refHandleSnap.exists()) {
            level1IsMentor = Boolean((refHandleSnap.data() as { isMentor?: boolean }).isMentor);
          }
        } catch {
          // Ignore optional mentor flag lookup failure
        }
      }

      const mentorCfg = platformConfig.mentorConfig || DEFAULT_PLATFORM_CONFIG.mentorConfig;
      for (const u of uplines) {
        const refCommUsd = u.rate > 0 ? Number(((pkg.capital * u.rate) / 100).toFixed(2)) : 0;
        const isLevel1Mentor =
          u.level === 1 &&
          level1IsMentor &&
          Boolean(mentorCfg.enabled) &&
          Number(mentorCfg.mentorCommissionPercent) > 0;
        const mentorBonusUsd = isLevel1Mentor
          ? Number(((pkg.capital * mentorCfg.mentorCommissionPercent) / 100).toFixed(2))
          : 0;
        const totalCredit = Number((refCommUsd + mentorBonusUsd).toFixed(2));
        const addedVolume = u.level === 1 ? pkg.capital : 0;

        if (totalCredit > 0 || addedVolume > 0) {
          try {
            const uplinePatch: Record<string, unknown> = {
              updatedAt: serverTimestamp(),
            };
            if (totalCredit > 0) {
              uplinePatch.profitBalance = increment(totalCredit);
            }
            if (addedVolume > 0) {
              uplinePatch.mentorBroughtVolume = increment(addedVolume);
            }
            await updateDoc(doc(db, 'users', u.uid), uplinePatch);
          } catch (uplineErr) {
            console.warn(`Skipped upline commission credit for ${u.uid}:`, uplineErr);
          }
        }

        if (refCommUsd > 0) {
          try {
            await setDoc(doc(db, 'mlmCommissions', makeId(`mlmL${u.level}`)), {
              beneficiaryUid: u.uid,
              fromUid: authUser.uid,
              fromName: capturedBuyerName,
              level: u.level,
              commissionType: 'referral',
              investmentAmount: pkg.capital,
              ratePercent: Math.min(50, u.rate),
              commissionUsd: refCommUsd,
              createdAt: serverTimestamp(),
            });
          } catch (commErr) {
            console.warn(`Skipped MLM ledger entry for ${u.uid}:`, commErr);
          }
        }

        if (mentorBonusUsd > 0) {
          try {
            await setDoc(doc(db, 'mlmCommissions', makeId('mentorC')), {
              beneficiaryUid: u.uid,
              fromUid: authUser.uid,
              fromName: capturedBuyerName,
              level: 1,
              commissionType: 'mentor',
              investmentAmount: pkg.capital,
              ratePercent: Math.min(50, Number(mentorCfg.mentorCommissionPercent) || 1),
              commissionUsd: mentorBonusUsd,
              createdAt: serverTimestamp(),
            });
          } catch (mentorErr) {
            console.warn(`Skipped Mentor commission entry for ${u.uid}:`, mentorErr);
          }
        }

        try {
          const refLinkRef = doc(db, 'referrals', `${authUser.uid}_L${u.level}`);
          const rSnap = await getDoc(refLinkRef);
          if (rSnap.exists()) {
            const rData = rSnap.data() as ReferralLinkRecord;
            await updateDoc(refLinkRef, {
              totalInvestedUsd: Number(((rData.totalInvestedUsd || 0) + pkg.capital).toFixed(2)),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (refErr) {
          console.warn(`Skipped referral volume update for L${u.level}:`, refErr);
        }
      }
    }
  };

  const transferIncomeToDepositWallet = async (amountUsd: number) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    const amount = Number(Number(amountUsd).toFixed(2));
    if (!Number.isFinite(amount) || amount < 1) {
      throw new Error('Minimum internal wallet transfer is $1.00 USD.');
    }
    if (userProfile.profitBalance < amount) {
      throw new Error(
        `Insufficient Income Wallet balance. Available: $${userProfile.profitBalance.toFixed(2)}.`
      );
    }

    const wtId = makeId('wtx');
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const cur = userSnap.data() as UserProfile;
        if (cur.profitBalance < amount) {
          throw new Error('Insufficient Income Wallet balance.');
        }

        tx.update(userRef, {
          usdBalance: Number((cur.usdBalance + amount).toFixed(2)),
          profitBalance: Number((cur.profitBalance - amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'walletTransfers', wtId), {
          uid: authUser.uid,
          userName: (cur.fullName || userProfile.fullName || 'Vault Client').slice(0, 120),
          direction: 'income_to_deposit',
          fromWallet: 'Income Wallet',
          toWallet: 'Deposit Wallet',
          amountUsd: amount,
          note: 'Internal wallet transfer for package funding',
          status: 'approved',
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const activateUltraProAccount = async () => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (userProfile.ultraProAccountActive) {
      throw new Error('Your Ultra Pro Trading Account is already active.');
    }
    if (userProfile.usdBalance < ULTRA_PRO_ACTIVATION_USD) {
      throw new Error(
        `Opening an Ultra Pro Account requires $${ULTRA_PRO_ACTIVATION_USD.toLocaleString()} in your Deposit Wallet. Current balance: $${userProfile.usdBalance.toFixed(2)}.`
      );
    }

    const wtId = makeId('upro');
    const nowMs = Date.now();
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const cur = userSnap.data() as UserProfile;
        if (cur.ultraProAccountActive) {
          throw new Error('Your Ultra Pro Trading Account is already active.');
        }
        if (cur.usdBalance < ULTRA_PRO_ACTIVATION_USD) {
          throw new Error(
            `Insufficient Deposit Wallet balance. Need $${ULTRA_PRO_ACTIVATION_USD.toLocaleString()} to open an Ultra Pro Account.`
          );
        }

        tx.update(userRef, {
          usdBalance: Number((cur.usdBalance - ULTRA_PRO_ACTIVATION_USD).toFixed(2)),
          tradingBalance: Number((cur.tradingBalance || 0).toFixed(2)),
          ultraProAccountActive: true,
          ultraProActivatedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'walletTransfers', wtId), {
          uid: authUser.uid,
          userName: (cur.fullName || userProfile.fullName || 'Vault Client').slice(0, 120),
          direction: 'ultra_pro_activation',
          fromWallet: 'Deposit Wallet',
          toWallet: 'Ultra Pro Account',
          amountUsd: ULTRA_PRO_ACTIVATION_USD,
          note: 'Ultra Pro Trading Account activation ($1,000)',
          status: 'approved',
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const transferDepositToTradingWallet = async (amountUsd: number) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (!userProfile.ultraProAccountActive) {
      throw new Error(
        `Open an Ultra Pro Account ($${ULTRA_PRO_ACTIVATION_USD.toLocaleString()}) first to unlock Direct Deposit-to-Trading Wallet transfers.`
      );
    }
    const amount = Number(Number(amountUsd).toFixed(2));
    if (!Number.isFinite(amount) || amount < 1) {
      throw new Error('Minimum transfer to Trading Wallet is $1.00 USD.');
    }
    if (userProfile.usdBalance < amount) {
      throw new Error(
        `Insufficient Deposit Wallet balance. Available: $${userProfile.usdBalance.toFixed(2)}.`
      );
    }

    const wtId = makeId('wtx');
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const cur = userSnap.data() as UserProfile;
        if (!cur.ultraProAccountActive) {
          throw new Error('Ultra Pro Account required before transferring to Trading Wallet.');
        }
        if (cur.usdBalance < amount) {
          throw new Error('Insufficient Deposit Wallet balance.');
        }

        tx.update(userRef, {
          usdBalance: Number((cur.usdBalance - amount).toFixed(2)),
          tradingBalance: Number(((cur.tradingBalance || 0) + amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'walletTransfers', wtId), {
          uid: authUser.uid,
          userName: (cur.fullName || userProfile.fullName || 'Vault Client').slice(0, 120),
          direction: 'deposit_to_trading',
          fromWallet: 'Deposit Wallet',
          toWallet: 'Trading Wallet',
          amountUsd: amount,
          note: 'Direct Deposit Wallet transfer to Ultra Pro Trading Wallet',
          status: 'approved',
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const transferTradingWalletOut = async (
    amountUsd: number,
    destination: 'deposit' | 'income'
  ) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (!userProfile.ultraProAccountActive) {
      throw new Error('Ultra Pro Account required to transfer from Trading Wallet.');
    }
    const amount = Number(Number(amountUsd).toFixed(2));
    if (!Number.isFinite(amount) || amount < 1) {
      throw new Error('Minimum transfer from Trading Wallet is $1.00 USD.');
    }
    const availableTrading = Number(userProfile.tradingBalance || 0);
    if (availableTrading < amount) {
      throw new Error(
        `Insufficient Trading Wallet balance. Available: $${availableTrading.toFixed(2)}.`
      );
    }

    const wtId = makeId('wtx');
    const isToDeposit = destination === 'deposit';
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const cur = userSnap.data() as UserProfile;
        if (!cur.ultraProAccountActive) {
          throw new Error('Ultra Pro Account required.');
        }
        const curTrading = Number(cur.tradingBalance || 0);
        if (curTrading < amount) {
          throw new Error('Insufficient Trading Wallet balance.');
        }

        if (isToDeposit) {
          tx.update(userRef, {
            tradingBalance: Number((curTrading - amount).toFixed(2)),
            usdBalance: Number((cur.usdBalance + amount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(userRef, {
            tradingBalance: Number((curTrading - amount).toFixed(2)),
            profitBalance: Number((cur.profitBalance + amount).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(db, 'walletTransfers', wtId), {
          uid: authUser.uid,
          userName: (cur.fullName || userProfile.fullName || 'Vault Client').slice(0, 120),
          direction: isToDeposit ? 'trading_to_deposit' : 'trading_to_income',
          fromWallet: 'Trading Wallet',
          toWallet: isToDeposit ? 'Deposit Wallet' : 'Income Wallet',
          amountUsd: amount,
          note: isToDeposit
            ? 'Trading Wallet transfer back to Deposit Wallet'
            : 'Trading Wallet profit transfer to Income Wallet',
          status: 'approved',
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const claimInvestmentProfit = async (investment: Investment): Promise<number> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    assertKycPolicyAllowed('claims', userProfile);

    const hasPurchasedPackage =
      investments.some((i) => !i.isMentorGifted) || boosterNodes.length > 0;
    const mentorVolumeMult = platformConfig.mentorConfig?.volumeMultiplier || 4;
    const preMentorVol = isMentorVolumeUnlockedForProfile(userProfile, mentorVolumeMult);
    const preCheck = evaluateProfitClaimEligibility({
      investment,
      globalPaused: platformConfig.globalPaused,
      hasPurchasedPackage,
      mentorVolumeUnlocked: preMentorVol.unlocked,
      mentorRequiredVolume: preMentorVol.requiredVolume,
      mentorBroughtVolume: preMentorVol.broughtVolume,
      packages: platformConfig.packages,
      boosterTiers: platformConfig.boosterConfig?.tiers,
    });
    if (!preCheck.eligible) {
      throw new Error(preCheck.reason || 'Profit claiming is not yet available for this package.');
    }

    let settledClaimAmount = 0;
    try {
      await runTransaction(db, async (tx) => {
        const invRef = doc(db, 'investments', investment.id);
        const userRef = doc(db, 'users', authUser.uid);
        const invSnap = await tx.get(invRef);
        const userSnap = await tx.get(userRef);
        if (!invSnap.exists() || !userSnap.exists()) throw new Error('Record not found.');

        const curInv = { id: investment.id, ...(invSnap.data() as Omit<Investment, 'id'>) } as Investment;
        const curUser = userSnap.data() as UserProfile;
        const txMentorVol = isMentorVolumeUnlockedForProfile(curUser, mentorVolumeMult);

        const txCheck = evaluateProfitClaimEligibility({
          investment: curInv,
          globalPaused: platformConfig.globalPaused,
          hasPurchasedPackage,
          mentorVolumeUnlocked: txMentorVol.unlocked,
          mentorRequiredVolume: txMentorVol.requiredVolume,
          mentorBroughtVolume: txMentorVol.broughtVolume,
          packages: platformConfig.packages,
          boosterTiers: platformConfig.boosterConfig?.tiers,
        });
        if (!txCheck.eligible || txCheck.claimableAmount < 0.01) {
          throw new Error(txCheck.reason || 'Profit claiming is not yet available for this package.');
        }

        settledClaimAmount = Number(txCheck.claimableAmount.toFixed(2));
        const nextStatus =
          txCheck.metrics.completedProfitDays >= (curInv.totalProfitDays || 200) && curInv.status === 'active'
            ? 'completed'
            : curInv.status;
        const nextClaimed = Number(((Number(curInv.claimedProfit) || 0) + settledClaimAmount).toFixed(2));
        const nextProfitBalance = Number(((Number(curUser.profitBalance) || 0) + settledClaimAmount).toFixed(2));

        tx.update(invRef, {
          claimedProfit: nextClaimed,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });

        tx.update(userRef, {
          profitBalance: nextProfitBalance,
          updatedAt: serverTimestamp(),
        });
      });
      return settledClaimAmount;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `investments/${investment.id}`);
    }
  };

  const withdrawInstantProfit = async (params: {
    amountUsd: number;
    network: CryptoNetwork;
    destinationAddress: string;
    source: 'package_profit' | 'mlm_commission' | 'mentor_profit';
    settlementMode?: 'pending' | 'completed';
    otpVerificationToken?: string;
    promoCode?: string;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    assertKycPolicyAllowed('withdrawals', userProfile);
    if (platformConfig.globalPaused || platformConfig.withdrawalsPaused) {
      throw new Error('Withdrawals are temporarily paused for scheduled maintenance by administration.');
    }
    const fridayWindow = getWeeklyFridayWindow();
    if (!fridayWindow.isFriday) {
      throw new Error(
        `Weekly withdrawal requests are open on Fridays only (UTC). Next window: ${fridayWindow.nextFridayLabel} (${fridayWindow.daysUntilFriday}d remaining).`
      );
    }
    const amount = Number(params.amountUsd);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Enter a valid withdrawal USD amount.');
    }
    const cleanNetwork = sanitizeRuleId(params.network, 'USDT_BEP20');
    const activeMethod = (platformConfig.paymentMethods || []).find((m) => m.id === cleanNetwork);
    if (activeMethod && (!activeMethod.enabled || !activeMethod.allowWithdrawal)) {
      throw new Error(`Withdrawals are currently disabled for ${activeMethod.name}.`);
    }
    const web3Cfg = platformConfig.web3PaymentConfig || DEFAULT_WEB3_PAYMENT_CONFIG;
    const isMentorWd = Boolean(userProfile.isMentor || params.source === 'mentor_profit');
    const effectiveMinWd = Math.max(
      platformConfig.minWithdrawalUsd,
      web3Cfg.minWithdrawalUsd || 10,
      activeMethod?.minWithdrawalUsd || 0,
      isMentorWd ? MENTOR_MIN_WITHDRAWAL_USD : 0
    );
    const effectiveMaxWd = Math.max(effectiveMinWd, web3Cfg.maxWithdrawalUsd || 25000);
    if (amount < effectiveMinWd) {
      throw new Error(
        isMentorWd && effectiveMinWd >= MENTOR_MIN_WITHDRAWAL_USD
          ? `Minimum withdrawal amount for Mentor accounts is $${effectiveMinWd.toFixed(2)}.`
          : `Minimum withdrawal${activeMethod ? ` for ${activeMethod.name}` : ''} is $${effectiveMinWd.toFixed(2)}.`
      );
    }
    if (amount > effectiveMaxWd) {
      throw new Error(`Maximum single withdrawal request is $${effectiveMaxWd.toFixed(2)}.`);
    }
    if (!params.destinationAddress.trim()) {
      throw new Error('Destination payout address or account number is required.');
    }
    if (amount > userProfile.profitBalance) {
      throw new Error('Insufficient withdrawable profit balance.');
    }

    // Route through secure server-side endpoint (validates 2FA OTP, KYC, limits, fees, promo codes, and atomically locks balance in Pending Admin Approval state)
    const idToken = await authUser.getIdToken();
    const res = await fetch('/api/withdrawals/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        amountUsd: Number(amount.toFixed(2)),
        network: cleanNetwork,
        destinationAddress: params.destinationAddress.trim().slice(0, 160),
        source: params.source,
        otpVerificationToken: params.otpVerificationToken || '',
        ...(params.promoCode?.trim() ? { promoCode: params.promoCode.trim().toUpperCase().slice(0, 24) } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      withdrawalId?: string;
      status?: string;
      amountUsd?: number;
      feePercent?: number;
      feeUsd?: number;
      feeDiscountUsd?: number;
      promoCode?: string;
      netPayoutUsd?: number;
      isMentorFee?: boolean;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Failed to submit withdrawal request.');
    }
    const isMentorFee = Boolean(
      data.isMentorFee ?? (userProfile.isMentor || params.source === 'mentor_profit')
    );
    const fallbackFeePct = isMentorFee
      ? params.source === 'mlm_commission'
        ? 25
        : 15
      : web3Cfg.withdrawalFeePercent || 0;
    const feeUsd = Number(data.feeUsd ?? 0);
    const grossUsd = Number(data.amountUsd ?? Number(amount.toFixed(2)));
    const netPayoutUsd = Number(data.netPayoutUsd ?? Math.max(0, grossUsd - feeUsd));
    return {
      withdrawalId: String(data.withdrawalId || ''),
      status: String(data.status || 'pending'),
      amountUsd: grossUsd,
      feePercent: Number(data.feePercent ?? fallbackFeePct),
      feeUsd,
      feeDiscountUsd: Number(data.feeDiscountUsd ?? 0),
      promoCode: String(data.promoCode || ''),
      netPayoutUsd,
      isMentorFee,
    };
  };

  const requestManualCapitalWithdrawal = async (params: {
    investment: Investment;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    assertKycPolicyAllowed('withdrawals', userProfile);
    if (platformConfig.withdrawalsPaused) {
      throw new Error('Capital withdrawals are temporarily paused for scheduled maintenance by administration.');
    }
    const inv = params.investment;
    if (inv.isMentorGifted) {
      throw new Error('Partner-allocated mentor capital cannot be withdrawn. Earned trading profits remain withdrawable.');
    }
    if (inv.status === 'capital_requested' || inv.status === 'capital_withdrawn') {
      throw new Error('Capital withdrawal already submitted for this package.');
    }
    if (!params.destinationAddress.trim()) {
      throw new Error('Destination payout address is required.');
    }

    const metrics = computeInvestmentMetrics(inv, platformConfig.globalPaused);
    if (!metrics.isCapitalUnlockEligible) {
      throw new Error(
        `Capital withdrawal unlocks 1 month (${MIN_CAPITAL_WITHDRAWAL_DAYS} days) after package purchase. ${metrics.daysRemainingForCapital} day${metrics.daysRemainingForCapital === 1 ? '' : 's'} remaining (unlocks ${metrics.capitalUnlockDateLabel}).`
      );
    }
    const breakdown = computeCapitalWithdrawalBreakdown(
      inv.capital,
      platformConfig.capitalWithdrawalFeePercent
    );

    const withId = makeId('wdc');
    const cleanNetwork = sanitizeRuleId(params.network, 'USDT_TRC20');
    const wdDoc: Omit<Withdrawal, 'id' | 'createdAt'> = {
      uid: authUser.uid,
      userEmail: userProfile.email,
      userName: userProfile.fullName,
      type: 'manual_capital',
      source: 'elite_capital',
      investmentId: inv.id,
      packageNumber: inv.packageNumber,
      investmentDate: formatTimestamp(inv.createdAt, inv.startedAtMs),
      principalCapital: breakdown.principalUsd,
      totalProfitGenerated: metrics.totalProfitGenerated,
      amountUsd: breakdown.principalUsd,
      feeUsd: breakdown.feeUsd,
      netPayoutUsd: breakdown.netPayoutUsd,
      network: cleanNetwork,
      destinationAddress: params.destinationAddress.trim().slice(0, 160),
      status: 'pending',
      adminNote: '',
    };
    try {
      await runTransaction(db, async (tx) => {
        const invRef = doc(db, 'investments', inv.id);
        const invSnap = await tx.get(invRef);
        if (!invSnap.exists()) throw new Error('Package not found.');
        const curInv = invSnap.data() as Investment;
        if (curInv.isMentorGifted) {
          throw new Error('Partner-allocated mentor capital cannot be withdrawn.');
        }
        if (curInv.status === 'capital_requested' || curInv.status === 'capital_withdrawn') {
          throw new Error('Capital withdrawal already submitted for this package.');
        }
        const curMetrics = computeInvestmentMetrics(curInv, platformConfig.globalPaused);
        if (!curMetrics.isCapitalUnlockEligible) {
          throw new Error(
            `Capital withdrawal unlocks 1 month (${MIN_CAPITAL_WITHDRAWAL_DAYS} days) after package purchase. ${curMetrics.daysRemainingForCapital} day${curMetrics.daysRemainingForCapital === 1 ? '' : 's'} remaining (unlocks ${curMetrics.capitalUnlockDateLabel}).`
          );
        }

        tx.update(invRef, {
          status: 'capital_requested',
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'withdrawals', withId), {
          ...wdDoc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      return {
        feeUsd: breakdown.feeUsd,
        netPayoutUsd: breakdown.netPayoutUsd,
        feePercent: breakdown.feePercent,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `withdrawals/${withId}`);
      throw err;
    }
  };

  const requestBoosterCapitalWithdrawal = async (params: {
    node: BoosterNode;
    packageNumber?: number;
    network: CryptoNetwork;
    destinationAddress: string;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    assertKycPolicyAllowed('withdrawals', userProfile);
    if (platformConfig.withdrawalsPaused) {
      throw new Error('Capital withdrawals are temporarily paused for scheduled maintenance by administration.');
    }
    const node = params.node;
    if (node.status === 'capital_requested' || node.status === 'capital_withdrawn') {
      throw new Error('Capital withdrawal already submitted for this booster package.');
    }
    if (!params.destinationAddress.trim()) {
      throw new Error('Destination payout address is required.');
    }

    const metrics = computeInvestmentMetrics(
      boosterNodeToInvestment(node),
      platformConfig.globalPaused
    );
    if (!metrics.isCapitalUnlockEligible) {
      throw new Error(
        `Capital withdrawal unlocks 1 month (${MIN_CAPITAL_WITHDRAWAL_DAYS} days) after booster purchase. ${metrics.daysRemainingForCapital} day${metrics.daysRemainingForCapital === 1 ? '' : 's'} remaining (unlocks ${metrics.capitalUnlockDateLabel}).`
      );
    }
    const breakdown = computeCapitalWithdrawalBreakdown(
      node.capital,
      platformConfig.capitalWithdrawalFeePercent
    );

    const withId = makeId('wdb');
    const cleanNetwork = sanitizeRuleId(params.network, 'USDT_TRC20');
    const wdDoc: Omit<Withdrawal, 'id' | 'createdAt'> = {
      uid: authUser.uid,
      userEmail: userProfile.email,
      userName: userProfile.fullName,
      type: 'manual_capital',
      source: 'booster_capital',
      investmentId: node.id,
      packageNumber: Math.max(1, Math.round(Number(params.packageNumber) || 1)),
      investmentDate: formatTimestamp(node.createdAt, node.startedAtMs),
      principalCapital: breakdown.principalUsd,
      totalProfitGenerated: metrics.totalProfitGenerated,
      amountUsd: breakdown.principalUsd,
      feeUsd: breakdown.feeUsd,
      netPayoutUsd: breakdown.netPayoutUsd,
      network: cleanNetwork,
      destinationAddress: params.destinationAddress.trim().slice(0, 160),
      status: 'pending',
      adminNote: '',
    };
    try {
      await runTransaction(db, async (tx) => {
        const nodeRef = doc(db, 'boosterNodes', node.id);
        const nodeSnap = await tx.get(nodeRef);
        if (!nodeSnap.exists()) throw new Error('Booster package not found.');
        const curNode = nodeSnap.data() as BoosterNode;
        if (curNode.status === 'capital_requested' || curNode.status === 'capital_withdrawn') {
          throw new Error('Capital withdrawal already submitted for this booster package.');
        }
        const curMetrics = computeInvestmentMetrics(
          boosterNodeToInvestment(curNode),
          platformConfig.globalPaused
        );
        if (!curMetrics.isCapitalUnlockEligible) {
          throw new Error(
            `Capital withdrawal unlocks 1 month (${MIN_CAPITAL_WITHDRAWAL_DAYS} days) after booster purchase. ${curMetrics.daysRemainingForCapital} day${curMetrics.daysRemainingForCapital === 1 ? '' : 's'} remaining (unlocks ${curMetrics.capitalUnlockDateLabel}).`
          );
        }

        tx.update(nodeRef, {
          status: 'capital_requested',
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'withdrawals', withId), {
          ...wdDoc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      return {
        feeUsd: breakdown.feeUsd,
        netPayoutUsd: breakdown.netPayoutUsd,
        feePercent: breakdown.feePercent,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `withdrawals/${withId}`);
      throw err;
    }
  };

  const sendP2PTransfer = async (params: {
    recipientQuery: string;
    amountUsd: number;
    note: string;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (platformConfig.p2pPaused || platformConfig.moduleControls?.p2pEnabled === false) {
      throw new Error('P2P internal transfers are temporarily paused by administration.');
    }
    const amount = Number(params.amountUsd);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Transfer amount must be greater than $0.');
    }
    if (amount > userProfile.usdBalance) throw new Error('Insufficient USD Vault balance.');

    const clean = params.recipientQuery.trim();
    if (!clean) throw new Error('Enter recipient email or User ID / handle.');

    let targetUid = '';
    let targetHandle = '';
    let targetName = '';

    if (clean.includes('@')) {
      const hash = await sha256Hex(clean);
      const emailSnap = await getDoc(doc(db, 'emailHashes', hash));
      if (!emailSnap.exists()) throw new Error('No registered Vault user found with that email.');
      const data = emailSnap.data() as { uid: string; handle: string; displayName: string };
      targetUid = data.uid;
      targetHandle = data.handle;
      targetName = data.displayName;
    } else {
      const handleSnap = await getDoc(doc(db, 'handles', clean.toUpperCase()));
      if (!handleSnap.exists()) throw new Error('No Vault user found with that User ID / Handle.');
      const data = handleSnap.data() as { uid: string; handle: string; displayName: string };
      targetUid = data.uid;
      targetHandle = data.handle;
      targetName = data.displayName;
    }

    if (targetUid === authUser.uid) {
      throw new Error('Cannot transfer USD to your own account.');
    }

    const p2pId = makeId('p2p');
    try {
      await runTransaction(db, async (tx) => {
        const senderRef = doc(db, 'users', authUser.uid);
        const receiverRef = doc(db, 'users', targetUid);
        const senderSnap = await tx.get(senderRef);
        if (!senderSnap.exists()) throw new Error('Account record missing.');

        const senderData = senderSnap.data() as UserProfile;
        if (senderData.usdBalance < amount) throw new Error('Insufficient USD balance.');

        const nextSenderBalance = Number((senderData.usdBalance - amount).toFixed(2));

        tx.update(senderRef, {
          usdBalance: nextSenderBalance,
          updatedAt: serverTimestamp(),
        });

        // Use atomic increment() so sender never needs read access to receiver's PII user doc
        tx.update(receiverRef, {
          usdBalance: increment(amount),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'p2pTransfers', p2pId), {
          senderUid: authUser.uid,
          senderHandle: senderData.handle,
          senderName: (senderData.fullName || 'Vault Client').trim().slice(0, 120) || 'Vault Client',
          receiverUid: targetUid,
          receiverHandle: targetHandle,
          receiverName: (targetName || 'Vault Client').trim().slice(0, 120) || 'Vault Client',
          amountUsd: amount,
          note: params.note.trim().slice(0, 200),
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `p2pTransfers/${p2pId}`);
    }
  };

  const investPumpFunMemeCoin = async (params: {
    amountUsd: number;
    paymentMethod: 'USD_VAULT' | 'SOL_WALLET';
    txSignature?: string;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (platformConfig.moduleControls?.coinMiningEnabled === false) {
      throw new Error('Coin Launchpad & Mining module is temporarily disabled by administration.');
    }
    const amount = Number(params.amountUsd);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Allocation amount must be greater than $0.');
    }

    const token = platformConfig.pumpFunToken;
    const tokenQuantity = Number((amount / Math.max(0.0000001, token.priceUsd)).toFixed(2));
    const allocId = makeId('meme');
    const memeDoc: Omit<MemeCoinInvestment, 'id' | 'createdAt'> = {
      uid: authUser.uid,
      userName: userProfile.fullName,
      tokenTicker: token.ticker,
      mintAddress: token.mintAddress,
      paymentMethod: params.paymentMethod,
      amountUsd: amount,
      tokenQuantity,
      entryPriceUsd: token.priceUsd,
      txSignature: (params.txSignature || `VAULT_${allocId}`).trim(),
    };

    try {
      await runTransaction(db, async (tx) => {
        if (params.paymentMethod === 'USD_VAULT') {
          const userRef = doc(db, 'users', authUser.uid);
          const userSnap = await tx.get(userRef);
          if (!userSnap.exists()) throw new Error('Profile missing.');
          const cur = userSnap.data() as UserProfile;
          if (cur.usdBalance < amount) throw new Error('Insufficient USD Vault balance.');

          const nextUsdBalance = Number((cur.usdBalance - amount).toFixed(2));
          tx.update(userRef, {
            usdBalance: nextUsdBalance,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(db, 'memeCoinInvestments', allocId), {
          ...memeDoc,
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `memeCoinInvestments/${allocId}`);
    }
  };

  const startCoinMiningStake = async (plan: CoinMiningPlan, amountUsd: number) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (platformConfig.moduleControls?.coinMiningEnabled === false || !platformConfig.coinMiningSettings.paidMiningEnabled) {
      throw new Error('Coin mining allocations are temporarily paused by administration.');
    }
    const hasPurchasedPackage =
      investments.some((i) => !i.isMentorGifted) || boosterNodes.length > 0;
    if (!hasPurchasedPackage) {
      throw new Error(
        'Purchase and activate at least one AI Trading Package or ATX Booster Package before activating Coin Mining income. Holding a deposit without a package only earns referral/upline commissions.'
      );
    }
    if (!plan.enabled) {
      throw new Error(`${plan.name} is currently disabled.`);
    }
    const amount = Number(amountUsd);
    if (!Number.isFinite(amount) || amount < plan.minUsd || amount > plan.maxUsd) {
      throw new Error(`Enter an amount between $${plan.minUsd} and $${plan.maxUsd} for ${plan.name}.`);
    }
    if (userProfile.usdBalance < amount) {
      throw new Error(`Insufficient Deposit Wallet balance. Need $${(amount - userProfile.usdBalance).toFixed(2)} more.`);
    }

    const stakeId = makeId('mine');
    const cleanPlanId = sanitizeRuleId(plan.id, 'asic_plan');
    const nowMs = Date.now();

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const cur = userSnap.data() as UserProfile;
        if (cur.usdBalance < amount) throw new Error('Insufficient USD Vault balance.');

        tx.update(userRef, {
          usdBalance: Number((cur.usdBalance - amount).toFixed(2)),
          totalInvested: Number((cur.totalInvested + amount).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'coinMiningStakes', stakeId), {
          uid: authUser.uid,
          userName: cur.fullName,
          planId: cleanPlanId,
          planName: plan.name.trim().slice(0, 80),
          principalUsd: Number(amount.toFixed(2)),
          dailyInterestPercent: Number(plan.dailyInterestPercent),
          durationDays: Math.max(1, Math.round(plan.durationDays)),
          coinBonusPerUsd: Math.max(0, Number(plan.coinBonusPerUsd)),
          claimedUsd: 0,
          claimedCoins: 0,
          startedAtMs: nowMs,
          lastClaimAtMs: nowMs,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `coinMiningStakes/${stakeId}`);
    }
  };

  const claimCoinMiningInterest = async (
    stake: CoinMiningStake
  ): Promise<{ claimedUsd: number; claimedCoins: number }> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const hasPurchasedPackage =
      investments.some((i) => !i.isMentorGifted) || boosterNodes.length > 0;
    if (!hasPurchasedPackage) {
      throw new Error(
        'Purchase and activate at least one AI Trading Package or ATX Booster Package before claiming Coin Mining income. Holding a deposit without a package only earns referral/upline commissions.'
      );
    }
    if (stake.status !== 'active') throw new Error('This mining rig has completed its full term.');

    const MS_PER_DAY = 86_400_000;
    const nowMs = Date.now();
    const preMetrics = computeCoinStakeMetrics(stake, nowMs);

    if (preMetrics.claimableDays <= 0) {
      throw new Error('Daily mining interest unlocks every 24 hours. Check countdown for next claim.');
    }

    let claimedUsdResult = 0;
    let claimedCoinsResult = 0;

    try {
      await runTransaction(db, async (tx) => {
        const stakeRef = doc(db, 'coinMiningStakes', stake.id);
        const userRef = doc(db, 'users', authUser.uid);
        const stakeSnap = await tx.get(stakeRef);
        const userSnap = await tx.get(userRef);
        if (!stakeSnap.exists() || !userSnap.exists()) throw new Error('Mining stake missing.');

        const curStake = { id: stake.id, ...(stakeSnap.data() as Omit<CoinMiningStake, 'id'>) } as CoinMiningStake;
        if (curStake.status !== 'active') throw new Error('Mining stake already completed.');
        const curMetrics = computeCoinStakeMetrics(curStake, nowMs);
        if (curMetrics.claimableDays <= 0) {
          throw new Error('Daily mining interest unlocks every 24 hours. Check countdown for next claim.');
        }

        const curUser = userSnap.data() as UserProfile;
        const claimUsd = curMetrics.claimableUsd;
        const claimCoins = curMetrics.claimableCoins;
        const nextLastClaimMs = curStake.startedAtMs + curMetrics.elapsedDays * MS_PER_DAY;
        const nextStatus = curMetrics.elapsedDays >= curStake.durationDays ? 'completed' : 'active';

        tx.update(stakeRef, {
          claimedUsd: Number(((curStake.claimedUsd || 0) + claimUsd).toFixed(2)),
          claimedCoins: Number(((curStake.claimedCoins || 0) + claimCoins).toFixed(2)),
          lastClaimAtMs: nextLastClaimMs,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });

        if (claimUsd > 0) {
          tx.update(userRef, {
            profitBalance: Number(((Number(curUser.profitBalance) || 0) + claimUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }

        claimedUsdResult = claimUsd;
        claimedCoinsResult = claimCoins;
      });

      return { claimedUsd: claimedUsdResult, claimedCoins: claimedCoinsResult };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coinMiningStakes/${stake.id}`);
    }
  };

  const syncTapMiningProgress = async (params: {
    addedCoins: number;
    energy: number;
    dayKey: string;
  }) => {
    if (!authUser) return;
    const added = Math.max(0, Number(params.addedCoins) || 0);
    if (added <= 0) return;

    const tapRef = doc(db, 'coinTapAccounts', authUser.uid);
    const maxCap = platformConfig.coinMiningSettings.dailyTapLimitCoins;
    const maxEnergy = platformConfig.coinMiningSettings.maxEnergy;
    const safeEnergy = Math.max(0, Math.min(maxEnergy, Math.round(params.energy)));
    const nowMs = Date.now();

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(tapRef);
        if (!snap.exists()) {
          const cappedAdded = Math.min(added, maxCap);
          tx.set(tapRef, {
            uid: authUser.uid,
            totalTappedCoins: cappedAdded,
            unclaimedTapCoins: cappedAdded,
            dailyTappedCoins: cappedAdded,
            lastTapDayKey: params.dayKey,
            totalClaimedUsdFromTap: 0,
            totalClaimedCoins: 0,
            energy: safeEnergy,
            lastEnergySyncMs: nowMs,
            updatedAt: serverTimestamp(),
          });
          return;
        }
        const cur = snap.data() as CoinTapAccount;
        const baseDaily = cur.lastTapDayKey === params.dayKey ? cur.dailyTappedCoins || 0 : 0;
        const allowedAdd = Math.max(0, Math.min(added, maxCap - baseDaily));
        if (allowedAdd <= 0) return;

        tx.update(tapRef, {
          totalTappedCoins: Number(((cur.totalTappedCoins || 0) + allowedAdd).toFixed(2)),
          unclaimedTapCoins: Number(((cur.unclaimedTapCoins || 0) + allowedAdd).toFixed(2)),
          dailyTappedCoins: Number((baseDaily + allowedAdd).toFixed(2)),
          lastTapDayKey: params.dayKey,
          energy: safeEnergy,
          lastEnergySyncMs: nowMs,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coinTapAccounts/${authUser.uid}`);
    }
  };

  const claimTapMiningRewards = async (
    pendingLocalCoins = 0
  ): Promise<{ claimedCoins: number; creditedUsd: number }> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const hasPurchasedPackage =
      investments.some((i) => !i.isMentorGifted) || boosterNodes.length > 0;
    if (!hasPurchasedPackage) {
      throw new Error(
        'Purchase and activate at least one AI Trading Package or ATX Booster Package before claiming Tap-to-Mine USD income. Holding a deposit without a package only earns referral/upline commissions.'
      );
    }
    const settings = platformConfig.coinMiningSettings;
    if (!settings.tapToMineEnabled) throw new Error('Free tap-to-mine is currently disabled.');

    const tapRef = doc(db, 'coinTapAccounts', authUser.uid);
    const userRef = doc(db, 'users', authUser.uid);
    const todayKey = getTodayDayKey();
    const nowMs = Date.now();

    try {
      let localCoinsToProcess = Math.max(0, Number(pendingLocalCoins) || 0);
      const initialCheckSnap = await getDoc(tapRef);
      if (!initialCheckSnap.exists() && localCoinsToProcess > 0) {
        await syncTapMiningProgress({
          addedCoins: localCoinsToProcess,
          energy: Math.max(0, settings.maxEnergy - settings.energyCostPerTap),
          dayKey: todayKey,
        });
        localCoinsToProcess = 0;
      }

      let result = { claimedCoins: 0, creditedUsd: 0 };
      await runTransaction(db, async (tx) => {
        const tapSnap = await tx.get(tapRef);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const curUser = userSnap.data() as UserProfile;

        const existingTap = tapSnap.exists() ? (tapSnap.data() as CoinTapAccount) : null;
        const baseDaily =
          existingTap && existingTap.lastTapDayKey === todayKey ? existingTap.dailyTappedCoins || 0 : 0;
        const extraLocal = Math.max(
          0,
          Math.min(localCoinsToProcess, settings.dailyTapLimitCoins - baseDaily)
        );
        const totalClaimableCoins = Number(
          (((existingTap?.unclaimedTapCoins || 0) + extraLocal)).toFixed(2)
        );

        if (totalClaimableCoins <= 0) {
          throw new Error('Tap the $ATX coin to mine free rewards before claiming.');
        }

        const creditedUsd = Number((totalClaimableCoins * settings.tapUsdPerCoin).toFixed(4));
        const creditRoundedUsd = Number(creditedUsd.toFixed(2));

        if (!tapSnap.exists() || !existingTap) {
          throw new Error('Tap the $ATX coin to mine free rewards before claiming.');
        }
        if (settings.tapUsdPerCoin > 0 && creditRoundedUsd <= 0) {
          throw new Error('Mine a few more taps to reach at least $0.01 USD before claiming.');
        }

        tx.update(tapRef, {
          totalTappedCoins: Number(((existingTap.totalTappedCoins || 0) + extraLocal).toFixed(2)),
          unclaimedTapCoins: 0,
          dailyTappedCoins: Number((baseDaily + extraLocal).toFixed(2)),
          lastTapDayKey: todayKey,
          totalClaimedUsdFromTap: Number(
            ((existingTap.totalClaimedUsdFromTap || 0) + creditedUsd).toFixed(4)
          ),
          totalClaimedCoins: Number(
            ((existingTap.totalClaimedCoins || 0) + totalClaimableCoins).toFixed(2)
          ),
          lastEnergySyncMs: nowMs,
          updatedAt: serverTimestamp(),
        });

        if (creditRoundedUsd > 0) {
          tx.update(userRef, {
            profitBalance: Number((curUser.profitBalance + creditRoundedUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }

        result = { claimedCoins: totalClaimableCoins, creditedUsd: creditRoundedUsd };
      });
      return result;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `coinTapAccounts/${authUser.uid}`);
    }
  };

  // =========================================================================
  // Forex WebTerminal & Copy Trade Operations
  // =========================================================================

  const openForexTrade = async (params: {
    symbol: string;
    direction: 'BUY' | 'SELL';
    tier: ForexAccountTierConfig;
    lots: number;
    leverage: number;
    entryPrice: number;
    slPrice: number;
    tpPrice: number;
    marginUsd: number;
    commissionUsd: number;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required to place Forex orders.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (platformConfig.moduleControls?.forexMarketEnabled === false) {
      throw new Error('Forex Market module is temporarily disabled by administration.');
    }
    if (platformConfig.globalPaused) {
      throw new Error('Platform trading is temporarily paused by administration.');
    }
    if (platformConfig.forexConfig?.tradingEnabled === false) {
      throw new Error('Forex WebTerminal execution is temporarily disabled by administration.');
    }
    if (!params.tier.enabled) {
      throw new Error(`${params.tier.name} account tier is currently disabled.`);
    }

    if (!userProfile.ultraProAccountActive) {
      throw new Error(
        `Trading is exclusively unlocked for Ultra Pro Account holders ($${ULTRA_PRO_ACTIVATION_USD.toLocaleString()} activation from Deposit Wallet). Activate Ultra Pro and transfer funds from your Deposit Wallet to your Trading Wallet to trade.`
      );
    }

    const lots = Number(params.lots);
    const leverage = Math.round(Number(params.leverage));
    const entryPrice = Number(params.entryPrice);
    const slPrice = Math.max(0, Number(params.slPrice) || 0);
    const tpPrice = Math.max(0, Number(params.tpPrice) || 0);
    const marginUsd = Number(Number(params.marginUsd).toFixed(2));
    const commissionUsd = Number(Math.max(0, Number(params.commissionUsd) || 0).toFixed(2));
    const totalOutlayUsd = Number((marginUsd + commissionUsd).toFixed(2));
    const currentTradingBalance = Number(userProfile.tradingBalance || 0);

    if (!Number.isFinite(lots) || lots < 0.01 || lots > 100) {
      throw new Error('Lot size must be between 0.01 and 100 lots.');
    }
    if (!Number.isFinite(leverage) || leverage < 1 || leverage > params.tier.maxLeverage) {
      throw new Error(`Leverage for ${params.tier.name} cannot exceed 1:${params.tier.maxLeverage}.`);
    }
    if (!Number.isFinite(entryPrice) || entryPrice <= 0 || marginUsd <= 0) {
      throw new Error('Live quote unavailable. Wait a moment for price sync.');
    }
    if (currentTradingBalance < params.tier.minDepositUsd) {
      throw new Error(
        `${params.tier.name} account requires at least $${params.tier.minDepositUsd.toFixed(2)} in your Trading Wallet. Transfer funds from your Deposit Wallet to your Trading Wallet.`
      );
    }
    if (currentTradingBalance < totalOutlayUsd) {
      throw new Error(
        `Insufficient Trading Wallet balance. Need $${totalOutlayUsd.toFixed(2)} (Margin $${marginUsd.toFixed(
          2
        )} + Fee $${commissionUsd.toFixed(2)}). Transfer from Deposit Wallet to Trading Wallet.`
      );
    }

    const tradeId = makeId('fx');
    const nowMs = Date.now();

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('User vault profile missing.');
        const cur = userSnap.data() as UserProfile;

        if (!cur.ultraProAccountActive) {
          throw new Error(
            `Open an Ultra Pro Account ($${ULTRA_PRO_ACTIVATION_USD.toLocaleString()}) first to unlock Live Trading.`
          );
        }
        const curTrading = Number(cur.tradingBalance || 0);
        if (curTrading < params.tier.minDepositUsd) {
          throw new Error(
            `${params.tier.name} requires $${params.tier.minDepositUsd.toFixed(2)} minimum Trading Wallet balance.`
          );
        }
        if (curTrading < totalOutlayUsd) {
          throw new Error('Insufficient Trading Wallet balance for margin + commission.');
        }

        tx.update(userRef, {
          tradingBalance: Number((curTrading - totalOutlayUsd).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'forexTrades', tradeId), {
          uid: authUser.uid,
          userName: cur.fullName.trim().slice(0, 120) || 'Vault Trader',
          symbol: params.symbol.trim().slice(0, 16),
          direction: params.direction,
          accountTierId: params.tier.id,
          accountTierName: params.tier.name.trim().slice(0, 40),
          lots: Number(lots.toFixed(2)),
          leverage,
          entryPrice,
          closePrice: 0,
          slPrice,
          tpPrice,
          marginUsd,
          commissionUsd,
          realizedPnlUsd: 0,
          status: 'open',
          openedAtMs: nowMs,
          closedAtMs: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `forexTrades/${tradeId}`);
    }
  };

  const closeForexTrade = async (
    trade: ForexTrade,
    closePrice: number,
    realizedPnlUsd: number
  ) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (trade.status !== 'open') throw new Error('Position is already closed.');

    const safeClosePrice = Number(closePrice);
    if (!Number.isFinite(safeClosePrice) || safeClosePrice <= 0) {
      throw new Error('Valid market closing quote required.');
    }

    // Cap realized loss at -marginUsd so negative balance protection holds
    const boundedPnl = Number(Math.max(-trade.marginUsd, Number(realizedPnlUsd) || 0).toFixed(2));
    const closedAtMs = Math.max(trade.openedAtMs, Date.now());

    try {
      await runTransaction(db, async (tx) => {
        const tradeRef = doc(db, 'forexTrades', trade.id);
        const userRef = doc(db, 'users', authUser.uid);
        const tradeSnap = await tx.get(tradeRef);
        const userSnap = await tx.get(userRef);
        if (!tradeSnap.exists() || !userSnap.exists()) throw new Error('Trade record missing.');

        const curTrade = tradeSnap.data() as ForexTrade;
        if (curTrade.status !== 'open') throw new Error('Trade already closed.');
        const curUser = userSnap.data() as UserProfile;

        const returnedMarginUsd =
          boundedPnl >= 0
            ? curTrade.marginUsd
            : Math.max(0, Number((curTrade.marginUsd + boundedPnl).toFixed(2)));
        const addedProfitUsd = boundedPnl > 0 ? boundedPnl : 0;
        const creditToTradingWalletUsd = Number((returnedMarginUsd + addedProfitUsd).toFixed(2));

        tx.update(tradeRef, {
          closePrice: safeClosePrice,
          realizedPnlUsd: boundedPnl,
          status: 'closed',
          closedAtMs,
          updatedAt: serverTimestamp(),
        });

        if (curUser.ultraProAccountActive) {
          tx.update(userRef, {
            tradingBalance: Number(((curUser.tradingBalance || 0) + creditToTradingWalletUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(userRef, {
            profitBalance: Number((curUser.profitBalance + creditToTradingWalletUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `forexTrades/${trade.id}`);
    }
  };

  const startCopyTrade = async (params: {
    trader: CopyTraderProfile;
    accountTierId: ForexAccountTierId;
    allocatedUsd: number;
    riskMultiplier: number;
    stopLossPercent: number;
  }) => {
    if (!authUser || !userProfile) throw new Error('Authentication required to start Copy Trading.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    if (platformConfig.moduleControls?.forexMarketEnabled === false) {
      throw new Error('Forex & Copy Trading module is temporarily disabled by administration.');
    }
    if (platformConfig.globalPaused) {
      throw new Error('Platform allocations are temporarily paused by administration.');
    }
    if (platformConfig.forexConfig?.copyTradingEnabled === false) {
      throw new Error('Copy Trading is temporarily disabled by administration.');
    }
    if (!params.trader.enabled) {
      throw new Error(`${params.trader.name} is not accepting new copiers right now.`);
    }

    if (!userProfile.ultraProAccountActive) {
      throw new Error(
        `Copy Trading is exclusively unlocked for Ultra Pro Account holders ($${ULTRA_PRO_ACTIVATION_USD.toLocaleString()} activation from Deposit Wallet). Activate Ultra Pro and fund your Trading Wallet first.`
      );
    }

    const allocatedUsd = Number(Number(params.allocatedUsd).toFixed(2));
    const riskMultiplier = Math.max(0.25, Math.min(5, Number(params.riskMultiplier) || 1));
    const stopLossPercent = Math.max(5, Math.min(95, Number(params.stopLossPercent) || 25));
    const currentTradingBalance = Number(userProfile.tradingBalance || 0);

    if (!Number.isFinite(allocatedUsd) || allocatedUsd < params.trader.minCopyUsd) {
      throw new Error(
        `Minimum copy allocation for ${params.trader.name} is $${params.trader.minCopyUsd.toFixed(2)}.`
      );
    }
    if (currentTradingBalance < allocatedUsd) {
      throw new Error(
        `Insufficient Trading Wallet balance. Need $${(allocatedUsd - currentTradingBalance).toFixed(
          2
        )} more in your Trading Wallet (transfer directly from Deposit Wallet).`
      );
    }

    const subId = makeId('copy');
    const cleanTraderId = sanitizeRuleId(params.trader.id, 'master');
    const nowMs = Date.now();

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const cur = userSnap.data() as UserProfile;
        if (!cur.ultraProAccountActive) {
          throw new Error(
            `Open an Ultra Pro Account ($${ULTRA_PRO_ACTIVATION_USD.toLocaleString()}) first before Copy Trading.`
          );
        }
        const curTrading = Number(cur.tradingBalance || 0);
        if (curTrading < allocatedUsd) {
          throw new Error('Insufficient Trading Wallet balance.');
        }

        tx.update(userRef, {
          tradingBalance: Number((curTrading - allocatedUsd).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'copyTradeSubscriptions', subId), {
          uid: authUser.uid,
          userName: cur.fullName.trim().slice(0, 120) || 'Vault Copier',
          traderId: cleanTraderId,
          traderName: params.trader.name.trim().slice(0, 80),
          traderHandle: params.trader.handle.trim().slice(0, 32),
          accountTierId: params.accountTierId,
          allocatedUsd,
          riskMultiplier,
          stopLossPercent,
          performanceFeePercent: Math.max(0, Math.min(50, Number(params.trader.performanceFeePercent) || 20)),
          dailyTargetPercent: Math.max(0, Math.min(50, Number(params.trader.dailyTargetPercent) || 1)),
          claimedProfitUsd: 0,
          startedAtMs: nowMs,
          lastSyncedAtMs: nowMs,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `copyTradeSubscriptions/${subId}`);
    }
  };

  const computeAccruedCopyNetUsd = (sub: CopyTradeSubscription, nowMs: number): number => {
    const elapsedMs = Math.max(0, nowMs - (sub.lastSyncedAtMs || sub.startedAtMs));
    const daysElapsed = elapsedMs / 86_400_000;
    const grossUsd =
      sub.allocatedUsd * (sub.dailyTargetPercent / 100) * sub.riskMultiplier * daysElapsed;
    const netFactor = 1 - Math.max(0, Math.min(50, sub.performanceFeePercent)) / 100;
    return Number((grossUsd * netFactor).toFixed(2));
  };

  const claimCopyTradeProfit = async (sub: CopyTradeSubscription): Promise<number> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (sub.status !== 'active') throw new Error('Copy subscription is already stopped.');

    const nowMs = Date.now();
    const pendingNetUsd = computeAccruedCopyNetUsd(sub, nowMs);
    if (pendingNetUsd < 0.01) {
      throw new Error(
        'Accrued net copy profit has not reached $0.01 yet. Mirrored strategy profits accrue continuously.'
      );
    }

    try {
      await runTransaction(db, async (tx) => {
        const subRef = doc(db, 'copyTradeSubscriptions', sub.id);
        const userRef = doc(db, 'users', authUser.uid);
        const subSnap = await tx.get(subRef);
        const userSnap = await tx.get(userRef);
        if (!subSnap.exists() || !userSnap.exists()) throw new Error('Subscription record missing.');

        const curSub = subSnap.data() as CopyTradeSubscription;
        if (curSub.status !== 'active') throw new Error('Copy subscription is stopped.');
        const curUser = userSnap.data() as UserProfile;

        const safeClaim = computeAccruedCopyNetUsd(curSub, nowMs);
        if (safeClaim < 0.01) throw new Error('Accrued copy profit is under $0.01.');

        tx.update(subRef, {
          claimedProfitUsd: Number(((curSub.claimedProfitUsd || 0) + safeClaim).toFixed(2)),
          lastSyncedAtMs: nowMs,
          updatedAt: serverTimestamp(),
        });

        if (curUser.ultraProAccountActive) {
          tx.update(userRef, {
            tradingBalance: Number(((curUser.tradingBalance || 0) + safeClaim).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(userRef, {
            profitBalance: Number((curUser.profitBalance + safeClaim).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      });
      return pendingNetUsd;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `copyTradeSubscriptions/${sub.id}`);
    }
  };

  const stopCopyTrade = async (
    sub: CopyTradeSubscription
  ): Promise<{ returnedCapitalUsd: number; claimedProfitUsd: number }> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (sub.status !== 'active') throw new Error('Copy subscription is already stopped.');

    const nowMs = Date.now();
    let finalClaimed = 0;

    try {
      await runTransaction(db, async (tx) => {
        const subRef = doc(db, 'copyTradeSubscriptions', sub.id);
        const userRef = doc(db, 'users', authUser.uid);
        const subSnap = await tx.get(subRef);
        const userSnap = await tx.get(userRef);
        if (!subSnap.exists() || !userSnap.exists()) throw new Error('Subscription record missing.');

        const curSub = subSnap.data() as CopyTradeSubscription;
        if (curSub.status !== 'active') throw new Error('Copy subscription already stopped.');
        const curUser = userSnap.data() as UserProfile;

        finalClaimed = computeAccruedCopyNetUsd(curSub, nowMs);
        const addProfit = finalClaimed >= 0.01 ? finalClaimed : 0;

        tx.update(subRef, {
          claimedProfitUsd: Number(((curSub.claimedProfitUsd || 0) + addProfit).toFixed(2)),
          lastSyncedAtMs: Math.max(curSub.lastSyncedAtMs, nowMs),
          status: 'stopped',
          updatedAt: serverTimestamp(),
        });

        if (curUser.ultraProAccountActive) {
          tx.update(userRef, {
            tradingBalance: Number(((curUser.tradingBalance || 0) + curSub.allocatedUsd + addProfit).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(userRef, {
            profitBalance: Number((curUser.profitBalance + curSub.allocatedUsd + addProfit).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }
      });

      return { returnedCapitalUsd: sub.allocatedUsd, claimedProfitUsd: finalClaimed };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `copyTradeSubscriptions/${sub.id}`);
    }
  };

  // =========================================================================
  // Super Admin Actions (Invoked strictly inside /shakil)
  // =========================================================================

  const updatePlatformConfig = async (next: PlatformConfig) => {
    if (!authUser || !authUser.emailVerified || !isAdminUser) {
      throw new Error('Super Admin authorization required.');
    }
    const rawAnn = next.dashboardAnnouncement || DEFAULT_PLATFORM_CONFIG.dashboardAnnouncement;
    const safeAnnouncement = {
      enabled: Boolean(rawAnn.enabled),
      tone: (['info', 'warning', 'urgent', 'success'].includes(rawAnn.tone)
        ? rawAnn.tone
        : 'info') as PlatformConfig['dashboardAnnouncement']['tone'],
      title: String(rawAnn.title || '').trim().slice(0, 240),
      message: String(rawAnn.message || '').trim().slice(0, 2500),
      updatedBy: String(rawAnn.updatedBy || authUser?.email || 'Super Admin').trim().slice(0, 120),
    };

    const rawMentor = next.mentorConfig || DEFAULT_PLATFORM_CONFIG.mentorConfig;
    const safeMentorConfig = {
      enabled: Boolean(rawMentor.enabled),
      mentorCommissionPercent: Math.max(0, Math.min(50, Number(rawMentor.mentorCommissionPercent) || 0)),
      volumeMultiplier: Math.max(1, Math.min(20, Number(rawMentor.volumeMultiplier) || 4)),
      defaultGiftCapital: Math.max(1, Number(rawMentor.defaultGiftCapital) || 500),
      defaultDailyPercent: Math.max(0.1, Math.min(50, Number(rawMentor.defaultDailyPercent) || 2.0)),
    };

    const rawTap = next.coinMiningSettings || DEFAULT_PLATFORM_CONFIG.coinMiningSettings;
    const safeCoinMiningSettings = {
      paidMiningEnabled: Boolean(rawTap.paidMiningEnabled),
      tapToMineEnabled: Boolean(rawTap.tapToMineEnabled),
      tapRewardCoins: Math.max(0.1, Number(rawTap.tapRewardCoins) || 5),
      tapUsdPerCoin: Math.max(0, Number(rawTap.tapUsdPerCoin) || 0),
      maxEnergy: Math.max(10, Math.round(Number(rawTap.maxEnergy) || 500)),
      energyCostPerTap: Math.max(1, Math.round(Number(rawTap.energyCostPerTap) || 1)),
      energyRegenPerSec: Math.max(0, Number(rawTap.energyRegenPerSec) || 2),
      dailyTapLimitCoins: Math.max(1, Math.round(Number(rawTap.dailyTapLimitCoins) || 2500)),
    };

    const safePackages = (Array.isArray(next.packages) && next.packages.length > 0
      ? next.packages
      : DEFAULT_PLATFORM_CONFIG.packages
    )
      .slice(0, 200)
      .map((p, idx) => ({
        id: sanitizeRuleId(p.id || `pkg_${idx + 1}`, `pkg_${idx + 1}`),
        name: String(p.name || `Tier ${idx + 1}`).trim().slice(0, 120),
        capital: Math.max(1, Number(p.capital) || 100),
        dailyPercent: Math.max(0.1, Math.min(50, Number(p.dailyPercent) || 1)),
        aiMode: String(p.aiMode || 'AI Execution Engine').trim().slice(0, 140),
        profitDays: Math.max(1, Math.round(Number(p.profitDays) || 200)),
        capitalLockDays: Math.max(0, Math.round(Number(p.capitalLockDays) || 200)),
        minClaimDays: resolveMinClaimDays({
          packageId: p.id,
          minClaimDays: typeof p.minClaimDays === 'number' ? p.minClaimDays : undefined,
        }),
        description: String(p.description || '').trim().slice(0, 1000),
      }));

    const safePaymentMethods: PaymentMethodConfig[] = (
      Array.isArray(next.paymentMethods) && next.paymentMethods.length > 0
        ? next.paymentMethods
        : DEFAULT_PLATFORM_CONFIG.paymentMethods
    )
      .slice(0, 200)
      .map((pm, idx) => ({
        ...pm,
        id: sanitizeRuleId(pm.id || `PM_${idx + 1}`, `PM_${idx + 1}`),
        name: String(pm.name || `Channel ${idx + 1}`).trim().slice(0, 120),
        receivingAccount: String(pm.receivingAccount || '').trim().slice(0, 240),
        withdrawAddress: String(pm.withdrawAddress ?? pm.receivingAccount ?? '').trim().slice(0, 240),
        instructions: String(pm.instructions || '').trim().slice(0, 1000),
        minDepositUsd: Math.max(1, Number(pm.minDepositUsd) || 10),
        minWithdrawalUsd: Math.max(1, Number(pm.minWithdrawalUsd) || 10),
      }));

    const safeBannerAds: BannerAdConfig[] = (Array.isArray(next.bannerAds) ? next.bannerAds : [])
      .slice(0, 100)
      .map((ad, idx) => ({
        id: sanitizeRuleId(ad.id || `ad_${idx + 1}`, `ad_${idx + 1}`),
        enabled: Boolean(ad.enabled),
        title: String(ad.title || '').trim().slice(0, 200),
        subtitle: String(ad.subtitle || '').trim().slice(0, 1000),
        badgeText: String(ad.badgeText || '').trim().slice(0, 60),
        ctaText: String(ad.ctaText || 'Learn More').trim().slice(0, 60),
        ctaUrl: String(ad.ctaUrl || '#coin-mining-desk').trim().slice(0, 500),
        imageUrl: String(ad.imageUrl || '').trim().slice(0, 1000),
        placement: ad.placement === 'all_pages' ? 'all_pages' : 'coin_page',
        theme: (['gold', 'emerald', 'sky', 'crimson'].includes(ad.theme)
          ? ad.theme
          : 'gold') as BannerAdConfig['theme'],
      }));

    const safeMiningPlans: CoinMiningPlan[] = (Array.isArray(next.coinMiningPlans)
      ? next.coinMiningPlans
      : []
    )
      .slice(0, 100)
      .map((plan, idx) => {
        const minUsd = Math.max(1, Number(plan.minUsd) || 25);
        const maxUsd = Math.max(minUsd, Number(plan.maxUsd) || minUsd * 10);
        return {
          id: sanitizeRuleId(plan.id || `rig_${idx + 1}`, `rig_${idx + 1}`),
          name: String(plan.name || `Mining Rig ${idx + 1}`).trim().slice(0, 120),
          minUsd,
          maxUsd,
          dailyInterestPercent: Math.max(0.1, Math.min(50, Number(plan.dailyInterestPercent) || 1.5)),
          durationDays: Math.max(1, Math.min(1000, Math.round(Number(plan.durationDays) || 30))),
          hashRateLabel: String(plan.hashRateLabel || '100 TH/s').trim().slice(0, 60),
          coinBonusPerUsd: Math.max(0, Number(plan.coinBonusPerUsd) || 0),
          enabled: Boolean(plan.enabled),
        };
      });

    const clampScore = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(5, Number(n.toFixed(1)))) : fallback;
    };

    const safeMlmRates = {
      level1: Math.max(0, Math.min(50, Number(next.mlmRates?.level1) || 0)),
      level2: Math.max(0, Math.min(50, Number(next.mlmRates?.level2) || 0)),
      level3: Math.max(0, Math.min(50, Number(next.mlmRates?.level3) || 0)),
    };

    const rawToken = next.pumpFunToken || DEFAULT_PLATFORM_CONFIG.pumpFunToken;
    const safePumpFunToken = {
      name: String(rawToken.name || 'Alphatrdx.com').trim().slice(0, 80) || 'Alphatrdx.com',
      ticker: String(rawToken.ticker || 'ATX').trim().slice(0, 20) || 'ATX',
      mintAddress: String(rawToken.mintAddress || DEFAULT_PLATFORM_CONFIG.pumpFunToken.mintAddress)
        .trim()
        .slice(0, 160),
      pumpFunUrl: String(rawToken.pumpFunUrl || 'https://pump.fun').trim().slice(0, 300),
      priceUsd: Math.max(0.000001, Number(rawToken.priceUsd) || 0.0042),
      marketCapUsd: Math.max(0, Number(rawToken.marketCapUsd) || 0),
      change24hPercent: Number.isFinite(Number(rawToken.change24hPercent))
        ? Number(rawToken.change24hPercent)
        : 0,
      description: String(rawToken.description || '').trim().slice(0, 600),
    };

    const safeDepositWallets = {
      usdtTrc20: String(next.depositWallets?.usdtTrc20 || '').trim().slice(0, 160),
      usdtErc20: String(next.depositWallets?.usdtErc20 || '').trim().slice(0, 160),
      sol: String(next.depositWallets?.sol || '').trim().slice(0, 160),
    };

    const defaultFx = DEFAULT_PLATFORM_CONFIG.forexConfig!;
    const rawFx = next.forexConfig || defaultFx;
    const validTierIds: ForexAccountTierId[] = ['standard', 'pro', 'raw_spread'];
    const safeAccountTiers: ForexAccountTierConfig[] = (
      Array.isArray(rawFx.accountTiers) && rawFx.accountTiers.length > 0
        ? rawFx.accountTiers
        : defaultFx.accountTiers
    )
      .slice(0, 50)
      .map((tier, idx) => ({
        id: validTierIds.includes(tier.id) ? tier.id : validTierIds[idx % 3],
        name: String(tier.name || `Tier ${idx + 1}`).trim().slice(0, 80) || `Tier ${idx + 1}`,
        tagline: String(tier.tagline || '').trim().slice(0, 300),
        commissionPerLot: Math.max(0, Math.min(100, Number(tier.commissionPerLot) || 0)),
        spreadMultiplier: Math.max(0.05, Math.min(5, Number(tier.spreadMultiplier) || 1)),
        minDepositUsd: Math.max(1, Number(tier.minDepositUsd) || 10),
        maxLeverage: Math.max(10, Math.min(2000, Math.round(Number(tier.maxLeverage) || 500))),
        executionType: String(tier.executionType || 'Market Execution').trim().slice(0, 80),
        enabled: Boolean(tier.enabled),
      }));

    const safeCopyTraders: CopyTraderProfile[] = (
      Array.isArray(rawFx.copyTraders) ? rawFx.copyTraders : []
    )
      .slice(0, 150)
      .map((ct, idx) => ({
        id: sanitizeRuleId(ct.id || `trader_${idx + 1}`, `trader_${idx + 1}`).slice(0, 64),
        name: String(ct.name || `Master Trader ${idx + 1}`).trim().slice(0, 120),
        handle: String(ct.handle || `@MASTER${idx + 1}`).trim().slice(0, 40),
        strategy: String(ct.strategy || '').trim().slice(0, 1000),
        pairs: String(ct.pairs || 'EUR/USD · XAU/USD').trim().slice(0, 80),
        riskLevel: (['Low', 'Moderate', 'Dynamic'].includes(ct.riskLevel)
          ? ct.riskLevel
          : 'Moderate') as CopyTraderProfile['riskLevel'],
        monthlyRoiPercent: Math.max(-50, Math.min(500, Number(ct.monthlyRoiPercent) || 0)),
        winRatePercent: Math.max(1, Math.min(100, Number(ct.winRatePercent) || 70)),
        maxDrawdownPercent: Math.max(0.5, Math.min(99, Number(ct.maxDrawdownPercent) || 10)),
        profitFactor: Math.max(0.1, Math.min(20, Number(ct.profitFactor) || 1.5)),
        performanceFeePercent: Math.max(0, Math.min(50, Number(ct.performanceFeePercent) || 20)),
        dailyTargetPercent: Math.max(0, Math.min(50, Number(ct.dailyTargetPercent) || 1.0)),
        minCopyUsd: Math.max(1, Number(ct.minCopyUsd) || 25),
        recommendedTierId: validTierIds.includes(ct.recommendedTierId)
          ? ct.recommendedTierId
          : 'standard',
        followersCount: Math.max(0, Math.round(Number(ct.followersCount) || 0)),
        enabled: Boolean(ct.enabled),
      }));

    const safeModuleControls: AdminModuleControls = {
      aiTradingEnabled: next.moduleControls?.aiTradingEnabled !== false,
      forexMarketEnabled: next.moduleControls?.forexMarketEnabled !== false,
      coinMiningEnabled: next.moduleControls?.coinMiningEnabled !== false,
      p2pEnabled: next.moduleControls?.p2pEnabled !== false,
      requireSignupForTradingModules:
        next.moduleControls?.requireSignupForTradingModules !== false,
    };

    const safeSupportLinks: SupportLinksConfig = {
      telegramUrl: String(next.supportLinks?.telegramUrl || '').trim().slice(0, 250),
      whatsappUrl: String(next.supportLinks?.whatsappUrl || '').trim().slice(0, 250),
      supportEmail: String(next.supportLinks?.supportEmail || '').trim().slice(0, 254),
    };

    const rawAuto = next.supportAutoResponder || DEFAULT_SUPPORT_AUTO_RESPONDER;
    const safeSupportAutoResponder: SupportAutoResponderConfig = {
      enabled: rawAuto.enabled !== false,
      notifyOnStatusChange: rawAuto.notifyOnStatusChange !== false,
      senderName:
        String(rawAuto.senderName || DEFAULT_SUPPORT_AUTO_RESPONDER.senderName)
          .trim()
          .slice(0, 120) || DEFAULT_SUPPORT_AUTO_RESPONDER.senderName,
      subjectTemplate:
        String(rawAuto.subjectTemplate || DEFAULT_SUPPORT_AUTO_RESPONDER.subjectTemplate)
          .trim()
          .slice(0, 200) || DEFAULT_SUPPORT_AUTO_RESPONDER.subjectTemplate,
      bodyTemplate:
        String(rawAuto.bodyTemplate || DEFAULT_SUPPORT_AUTO_RESPONDER.bodyTemplate)
          .trim()
          .slice(0, 5000) || DEFAULT_SUPPORT_AUTO_RESPONDER.bodyTemplate,
      slaUrgent:
        String(rawAuto.slaUrgent || DEFAULT_SUPPORT_AUTO_RESPONDER.slaUrgent)
          .trim()
          .slice(0, 80) || DEFAULT_SUPPORT_AUTO_RESPONDER.slaUrgent,
      slaHigh:
        String(rawAuto.slaHigh || DEFAULT_SUPPORT_AUTO_RESPONDER.slaHigh)
          .trim()
          .slice(0, 80) || DEFAULT_SUPPORT_AUTO_RESPONDER.slaHigh,
      slaMedium:
        String(rawAuto.slaMedium || DEFAULT_SUPPORT_AUTO_RESPONDER.slaMedium)
          .trim()
          .slice(0, 80) || DEFAULT_SUPPORT_AUTO_RESPONDER.slaMedium,
      slaLow:
        String(rawAuto.slaLow || DEFAULT_SUPPORT_AUTO_RESPONDER.slaLow)
          .trim()
          .slice(0, 80) || DEFAULT_SUPPORT_AUTO_RESPONDER.slaLow,
    };

    const rawKycCfg = next.kycSettings || DEFAULT_GLOBAL_KYC_SETTINGS;
    const allowedProviders: KycProviderId[] = [
      'free_qr_mrz_ocr',
      'free_ai_ocr',
      'didit_free',
      'sumsub',
      'veriff',
      'shufti_pro',
      'custom_webhook',
    ];
    const safeKycSettings: GlobalKycSettings = {
      enabled: rawKycCfg.enabled !== false,
      requireKycForDeposits: Boolean(rawKycCfg.requireKycForDeposits),
      requireKycForPackages: Boolean(rawKycCfg.requireKycForPackages),
      requireKycForClaims: Boolean(rawKycCfg.requireKycForClaims),
      requireKycForWithdrawals: Boolean(rawKycCfg.requireKycForWithdrawals),
      allowFreeAiOcr: rawKycCfg.allowFreeAiOcr !== false,
      requireBackSideForCards: rawKycCfg.requireBackSideForCards !== false,
      requireLiveSelfie: rawKycCfg.requireLiveSelfie !== false,
      activeProvider: allowedProviders.includes(rawKycCfg.activeProvider)
        ? rawKycCfg.activeProvider
        : 'free_qr_mrz_ocr',
      disabledCountryCodes: Array.from(
        new Set(
          (Array.isArray(rawKycCfg.disabledCountryCodes) ? rawKycCfg.disabledCountryCodes : [])
            .map((c) => String(c || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))
            .filter(Boolean)
        )
      ).slice(0, 250),
    };

    const defaultMc = DEFAULT_PLATFORM_CONFIG.marketingCardsConfig!;
    const rawMc = next.marketingCardsConfig || defaultMc;
    const allowedThemes: MarketingCardThemeId[] = [
      'navy_gold',
      'emerald_green',
      'cyber_cyan',
      'royal_purple',
    ];
    const allowedCategories: MarketingCardCategory[] = [
      'member',
      'package',
      'trading',
      'referral',
      'milestone',
      'launchpad',
      'custom',
    ];
    const safeMarketingTemplates: MarketingCardTemplateConfig[] = (
      Array.isArray(rawMc.templates) ? rawMc.templates : defaultMc.templates
    )
      .slice(0, 100)
      .map((tpl, idx) => {
        const cleanTpl: MarketingCardTemplateConfig = {
          id: sanitizeRuleId(tpl.id || `tpl_${idx + 1}`, `tpl_${idx + 1}`),
          name: String(tpl.name || `Template ${idx + 1}`).trim().slice(0, 80) || `Template ${idx + 1}`,
          category: allowedCategories.includes(tpl.category) ? tpl.category : 'custom',
          enabled: tpl.enabled !== false,
          headline: String(tpl.headline || defaultMc.defaultHeadline).trim().slice(0, 140),
          subheadline: String(tpl.subheadline || defaultMc.defaultTagline).trim().slice(0, 220),
          badgeText: String(tpl.badgeText || 'OFFICIAL').trim().slice(0, 48),
          ctaText: String(tpl.ctaText || 'Join via Referral').trim().slice(0, 64),
          defaultTheme: allowedThemes.includes(tpl.defaultTheme) ? tpl.defaultTheme : 'navy_gold',
        };
        if (tpl.isCustom) {
          cleanTpl.isCustom = true;
          if (tpl.overlayImageData) {
            cleanTpl.overlayImageData = String(tpl.overlayImageData).slice(0, 220_000);
          }
          if (tpl.photoSlot) {
            cleanTpl.photoSlot = {
              xPct: Math.max(5, Math.min(95, Number(tpl.photoSlot.xPct) || 50)),
              yPct: Math.max(5, Math.min(95, Number(tpl.photoSlot.yPct) || 38)),
              sizePct: Math.max(12, Math.min(60, Number(tpl.photoSlot.sizePct) || 28)),
            };
          }
          if (tpl.textSlot) {
            cleanTpl.textSlot = {
              xPct: Math.max(5, Math.min(95, Number(tpl.textSlot.xPct) || 50)),
              yPct: Math.max(5, Math.min(95, Number(tpl.textSlot.yPct) || 68)),
            };
          }
        }
        return cleanTpl;
      });

    const safeMarketingCardsConfig: MarketingCardsConfig = {
      enabled: rawMc.enabled !== false,
      allowQrCode: rawMc.allowQrCode !== false,
      allowReferralCode: rawMc.allowReferralCode !== false,
      allowRankBadge: rawMc.allowRankBadge !== false,
      allowPackageBadge: rawMc.allowPackageBadge !== false,
      defaultHeadline: String(rawMc.defaultHeadline || defaultMc.defaultHeadline).trim().slice(0, 140),
      defaultTagline: String(rawMc.defaultTagline || defaultMc.defaultTagline).trim().slice(0, 240),
      disclaimerText: String(rawMc.disclaimerText || defaultMc.disclaimerText).trim().slice(0, 300),
      templates: safeMarketingTemplates,
    };

    const defaultHiw = DEFAULT_PLATFORM_CONFIG.howItWorksConfig!;
    const rawHiw = next.howItWorksConfig || defaultHiw;
    const allowedLangs: GuideLanguage[] = ['en', 'hi', 'es'];
    const allowedPresets: MotionVisualPreset[] = ['overview', 'signup', 'package', 'dashboard'];
    const allowedAccents: MotionAccentColor[] = ['amber', 'emerald', 'sky', 'violet'];
    const sanitizeLoc = (
      val: Partial<GuideLocalizedText> | undefined,
      fallback: GuideLocalizedText,
      maxLen: number
    ): GuideLocalizedText => ({
      en: String(val?.en || fallback.en || '').trim().slice(0, maxLen),
      hi: String(val?.hi || fallback.hi || val?.en || fallback.en || '').trim().slice(0, maxLen),
      es: String(val?.es || fallback.es || val?.en || fallback.en || '').trim().slice(0, maxLen),
    });

    const safeHiwSteps: HowItWorksStepConfig[] = (
      Array.isArray(rawHiw.steps) && rawHiw.steps.length > 0 ? rawHiw.steps : defaultHiw.steps
    )
      .slice(0, 50)
      .map((step, idx) => {
        const fb = defaultHiw.steps[idx] || defaultHiw.steps[0];
        const ctaTarget =
          step.ctaTarget === 'auth' || step.ctaTarget === 'plans' || step.ctaTarget === 'dashboard'
            ? step.ctaTarget
            : fb.ctaTarget;
        return {
          id: sanitizeRuleId(step.id || `step_${idx + 1}`, `step_${idx + 1}`),
          stepNumber: Math.max(1, Math.min(100, Math.round(Number(step.stepNumber) || idx + 1))),
          enabled: step.enabled !== false,
          title: sanitizeLoc(step.title, fb.title, 200),
          description: sanitizeLoc(step.description, fb.description, 1200),
          highlights: (Array.isArray(step.highlights) ? step.highlights : fb.highlights)
            .slice(0, 30)
            .map((h) => String(h || '').trim().slice(0, 240))
            .filter(Boolean),
          ctaLabel: String(step.ctaLabel || fb.ctaLabel).trim().slice(0, 64),
          ctaTarget,
        };
      });

    const safeHiwVideos: MotionVideoCardConfig[] = (
      Array.isArray(rawHiw.videos) && rawHiw.videos.length > 0 ? rawHiw.videos : defaultHiw.videos
    )
      .slice(0, 50)
      .map((vid, idx) => {
        const fb = defaultHiw.videos[idx] || defaultHiw.videos[0];
        const rawUrl = String(vid.customVideoUrl || '').trim().slice(0, 1000);
        const safeVideoUrl =
          rawUrl && /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
        const safeScenes: MotionSceneBeat[] = (
          Array.isArray(vid.scenes) && vid.scenes.length > 0 ? vid.scenes : fb.scenes
        )
          .slice(0, 30)
          .map((sc, sIdx) => {
            const sFb = fb.scenes[sIdx] || fb.scenes[0];
            return {
              title: String(sc.title || sFb.title).trim().slice(0, 120),
              headline: String(sc.headline || sFb.headline).trim().slice(0, 200),
              caption: String(sc.caption || sFb.caption).trim().slice(0, 500),
              metricLabel: String(sc.metricLabel || sFb.metricLabel).trim().slice(0, 64),
              metricValue: String(sc.metricValue || sFb.metricValue).trim().slice(0, 64),
              durationSec: Math.max(2, Math.min(20, Number(sc.durationSec) || 4.5)),
              accent: allowedAccents.includes(sc.accent) ? sc.accent : sFb.accent,
              visualType: allowedPresets.includes(sc.visualType)
                ? sc.visualType
                : sFb.visualType,
            };
          });
        const cleanVid: MotionVideoCardConfig = {
          id: sanitizeRuleId(vid.id || `video_${idx + 1}`, `video_${idx + 1}`),
          stepNumber: Math.max(1, Math.min(100, Math.round(Number(vid.stepNumber) || idx + 1))),
          enabled: vid.enabled !== false,
          title: sanitizeLoc(vid.title, fb.title, 200),
          subtitle: sanitizeLoc(vid.subtitle, fb.subtitle, 400),
          caption: sanitizeLoc(vid.caption, fb.caption, 600),
          script: String(vid.script || fb.script).trim().slice(0, 4000),
          visualPreset: allowedPresets.includes(vid.visualPreset)
            ? vid.visualPreset
            : fb.visualPreset,
          customVideoUrl: safeVideoUrl,
          isDemoVisual: vid.isDemoVisual !== false,
          scenes: safeScenes,
        };
        if (vid.aiUpdatedAtIso) {
          cleanVid.aiUpdatedAtIso = String(vid.aiUpdatedAtIso).slice(0, 64);
        }
        return cleanVid;
      });

    const safeHowItWorksConfig: HowItWorksConfig = {
      enabled: rawHiw.enabled !== false,
      showOnHomepage: rawHiw.showOnHomepage !== false,
      defaultLanguage: allowedLangs.includes(rawHiw.defaultLanguage) ? rawHiw.defaultLanguage : 'en',
      disclaimerText: String(rawHiw.disclaimerText || defaultHiw.disclaimerText)
        .trim()
        .slice(0, 360),
      steps: safeHiwSteps,
      videos: safeHiwVideos,
    };

    const defaultLb = DEFAULT_PLATFORM_CONFIG.leaderboardConfig!;
    const rawLb = next.leaderboardConfig || defaultLb;
    const allowedLbTimeframes: LeaderboardTimeframe[] = ['weekly', 'monthly', 'all_time'];
    const allowedLbCats: LeaderboardCategory[] = ['referrals', 'traders'];
    const allowedLbSources: LeaderboardEntrySource[] = ['live_sync', 'demo_sample'];
    const safeLbEntries: LeaderboardEntry[] = (
      Array.isArray(rawLb.entries) ? rawLb.entries : defaultLb.entries
    )
      .slice(0, 250)
      .map((entry, idx) => ({
        id: sanitizeRuleId(entry.id || `lb_${idx + 1}`, `lb_${idx + 1}`),
        category: allowedLbCats.includes(entry.category) ? entry.category : 'referrals',
        displayName:
          String(entry.displayName || `Member ${idx + 1}`).trim().slice(0, 80) ||
          `Member ${idx + 1}`,
        handle:
          String(entry.handle || `ALPHA_${idx + 1}`)
            .trim()
            .toUpperCase()
            .replace(/[^A-Z0-9_-]/g, '')
            .slice(0, 32) || `ALPHA_${idx + 1}`,
        countryCode:
          String(entry.countryCode || 'US')
            .trim()
            .toUpperCase()
            .replace(/[^A-Z]/g, '')
            .slice(0, 2) || 'US',
        tierLabel: String(entry.tierLabel || 'Pro').trim().slice(0, 40) || 'Pro',
        primaryMetricUsd: Math.max(
          0,
          Math.min(100_000_000, Number(Number(entry.primaryMetricUsd || 0).toFixed(2)))
        ),
        secondaryMetricValue: Math.max(
          0,
          Math.min(1_000_000, Math.round(Number(entry.secondaryMetricValue) || 0))
        ),
        winRatePercent: Math.max(
          0,
          Math.min(100, Number(Number(entry.winRatePercent || 0).toFixed(1)))
        ),
        trendDeltaPercent: Math.max(
          -100,
          Math.min(9999, Number(Number(entry.trendDeltaPercent || 0).toFixed(1)))
        ),
        source: allowedLbSources.includes(entry.source) ? entry.source : 'demo_sample',
        enabled: entry.enabled !== false,
        pinnedRank: Math.max(0, Math.min(250, Math.round(Number(entry.pinnedRank) || 0))),
      }));

    const safeLeaderboardConfig: LeaderboardConfig = {
      enabled: rawLb.enabled !== false,
      title: String(rawLb.title || defaultLb.title).trim().slice(0, 160) || defaultLb.title,
      subtitle: String(rawLb.subtitle || defaultLb.subtitle).trim().slice(0, 400),
      activeTimeframe: allowedLbTimeframes.includes(rawLb.activeTimeframe)
        ? rawLb.activeTimeframe
        : 'monthly',
      maxVisibleRows: Math.max(3, Math.min(250, Math.round(Number(rawLb.maxVisibleRows) || 8))),
      showReferralTab: rawLb.showReferralTab !== false,
      showTradersTab: rawLb.showTradersTab !== false,
      allowClientSelfRank: rawLb.allowClientSelfRank !== false,
      disclaimerText: String(rawLb.disclaimerText || defaultLb.disclaimerText)
        .trim()
        .slice(0, 360),
      entries: safeLbEntries,
    };
    if (rawLb.lastLiveSyncAtIso) {
      safeLeaderboardConfig.lastLiveSyncAtIso = String(rawLb.lastLiveSyncAtIso).slice(0, 64);
    }

    const writeAdminLog = async (entry: Omit<AdminActionLog, 'id' | 'adminUid' | 'adminEmail' | 'createdAt'>) => {
      if (!authUser) return;
      try {
        const logId = makeId('alog');
        await setDoc(doc(db, 'adminLogs', logId), {
          adminUid: authUser.uid,
          adminEmail: (authUser.email || SUPER_ADMIN_EMAIL).trim().slice(0, 254),
          action: entry.action.trim().slice(0, 80),
          targetUid: entry.targetUid.trim().slice(0, 128),
          targetLabel: (entry.targetLabel.trim() || 'Platform').slice(0, 160),
          details: (entry.details.trim() || 'Admin action executed').slice(0, 500),
          amountUsd: Number.isFinite(entry.amountUsd) ? Number(entry.amountUsd.toFixed(2)) : 0,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Admin audit log write skipped:', err instanceof Error ? err.message : String(err));
      }
    };

    const rawWeb3 = next.web3PaymentConfig || DEFAULT_WEB3_PAYMENT_CONFIG;
    const cleanEvmAddr = (val: unknown, fallback: string) => {
      const s = String(val || '').trim();
      if (!s) return '';
      if (/^0x[a-fA-F0-9]{40}$/.test(s)) return s;
      return /^0x[a-fA-F0-9]{40}$/.test(fallback) ? fallback : '';
    };
    const minDepW3 = Math.max(1, Number(rawWeb3.minDepositUsd) || 10);
    const maxDepW3 = Math.max(minDepW3, Number(rawWeb3.maxDepositUsd) || 50000);
    const minWdW3 = Math.max(1, Number(rawWeb3.minWithdrawalUsd) || Number(next.minWithdrawalUsd) || 10);
    const maxWdW3 = Math.max(minWdW3, Number(rawWeb3.maxWithdrawalUsd) || 25000);

    const safeWeb3PaymentConfig: Web3PaymentConfig = {
      autoDepositEnabled: rawWeb3.autoDepositEnabled !== false,
      bep20Enabled: rawWeb3.bep20Enabled !== false,
      polygonEnabled: rawWeb3.polygonEnabled !== false,
      bep20ReceivingAddress: cleanEvmAddr(
        rawWeb3.bep20ReceivingAddress,
        DEFAULT_WEB3_PAYMENT_CONFIG.bep20ReceivingAddress
      ),
      polygonReceivingAddress: cleanEvmAddr(
        rawWeb3.polygonReceivingAddress,
        DEFAULT_WEB3_PAYMENT_CONFIG.polygonReceivingAddress
      ),
      trc20ReceivingAddress: String(rawWeb3.trc20ReceivingAddress || safeDepositWallets.usdtTrc20 || '')
        .trim()
        .slice(0, 64),
      minConfirmationsBsc: Math.max(1, Math.min(30, Math.round(Number(rawWeb3.minConfirmationsBsc) || 3))),
      minConfirmationsPolygon: Math.max(
        1,
        Math.min(60, Math.round(Number(rawWeb3.minConfirmationsPolygon) || 5))
      ),
      minDepositUsd: minDepW3,
      maxDepositUsd: maxDepW3,
      minWithdrawalUsd: minWdW3,
      maxWithdrawalUsd: maxWdW3,
      withdrawalFeePercent: Math.max(0, Math.min(15, Number(rawWeb3.withdrawalFeePercent) || 0)),
      withdrawalFlatFeeUsd: Math.max(0, Math.min(50, Number(rawWeb3.withdrawalFlatFeeUsd) || 0)),
      require2faForWithdrawals: rawWeb3.require2faForWithdrawals !== false,
      requireKycForWithdrawals: Boolean(rawWeb3.requireKycForWithdrawals),
      requirePayoutTxHashOnApprove: rawWeb3.requirePayoutTxHashOnApprove !== false,
      walletConnectProjectId: String(rawWeb3.walletConnectProjectId || '').trim().slice(0, 80),
    };

    const rawLp = next.memeLaunchpadConfig || DEFAULT_MEME_LAUNCHPAD_CONFIG;
    const safeFinite = (val: unknown, fallback: number) => {
      const n = Number(val);
      return Number.isFinite(n) ? n : fallback;
    };
    const allowedDeployStatuses = new Set(['pending', 'deployed', 'listed', 'paused']);
    const safeCustomContracts = (
      Array.isArray(rawLp.customContracts) ? rawLp.customContracts : []
    )
      .slice(0, 250)
      .map((entry, idx) => {
        const cleanPair = String(entry?.dexPairUrl || '').trim().slice(0, 300);
        const safePair = cleanPair && /^https?:\/\//i.test(cleanPair) ? cleanPair : '';
        const rawStatus = String(entry?.deploymentStatus || 'pending').trim();
        const safeDeployStatus = (
          allowedDeployStatuses.has(rawStatus) ? rawStatus : 'pending'
        ) as 'pending' | 'deployed' | 'listed' | 'paused';
        const cleanTicker = String(entry?.ticker || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 16);
        return {
          id: sanitizeRuleId(entry?.id || `contract_${idx + 1}`, `contract_${idx + 1}`),
          tokenName: String(entry?.tokenName || `Meme Token ${idx + 1}`).trim().slice(0, 64) || `Meme Token ${idx + 1}`,
          ticker: cleanTicker || `MEME${idx + 1}`,
          contractAddress: String(entry?.contractAddress || '').trim().slice(0, 128),
          network: (entry?.network === 'BSC' ? 'BSC' : 'Solana') as 'BSC' | 'Solana',
          deploymentStatus: safeDeployStatus,
          dexName: String(entry?.dexName || '').trim().slice(0, 60),
          dexPairUrl: safePair,
          notes: String(entry?.notes || '').trim().slice(0, 240),
          updatedAtIso: String(entry?.updatedAtIso || new Date().toISOString()).slice(0, 40),
        };
      });

    const safeMemeLaunchpadConfig: MemeLaunchpadConfig = {
      enabled: rawLp.enabled !== false,
      allowUserLaunches: rawLp.allowUserLaunches !== false,
      launchFeeUsd: Math.max(
        0,
        Math.min(10000, safeFinite(rawLp.launchFeeUsd, DEFAULT_MEME_LAUNCHPAD_CONFIG.launchFeeUsd))
      ),
      tradingFeePercent: Math.max(
        0,
        Math.min(
          15,
          safeFinite(rawLp.tradingFeePercent, DEFAULT_MEME_LAUNCHPAD_CONFIG.tradingFeePercent)
        )
      ),
      graduationTargetUsd: Math.max(
        1000,
        Math.min(
          10000000,
          safeFinite(rawLp.graduationTargetUsd, DEFAULT_MEME_LAUNCHPAD_CONFIG.graduationTargetUsd)
        )
      ),
      defaultLockDays: Math.max(
        0,
        Math.min(
          3650,
          Math.round(safeFinite(rawLp.defaultLockDays, DEFAULT_MEME_LAUNCHPAD_CONFIG.defaultLockDays))
        )
      ),
      customContracts: safeCustomContracts,
    };

    const rawBooster = next.boosterConfig || DEFAULT_BOOSTER_CONFIG;
    const allowedBoosterAccents: BoosterTierConfig['accent'][] = ['amber', 'teal', 'sky', 'violet'];
    const safeBoosterTiers: BoosterTierConfig[] = (
      Array.isArray(rawBooster.tiers) && rawBooster.tiers.length > 0
        ? rawBooster.tiers
        : DEFAULT_BOOSTER_CONFIG.tiers
    )
      .slice(0, 100)
      .map((tier, idx) => ({
        id: sanitizeRuleId(tier.id || `booster_tier_${idx + 1}`, `booster_tier_${idx + 1}`),
        name: String(tier.name || `Core Tier ${idx + 1}`).trim().slice(0, 120) || `Core Tier ${idx + 1}`,
        capital: Math.max(10, Math.min(100000000, Number(tier.capital) || 100)),
        dailyPercent: Math.max(0.1, Math.min(50, Number(tier.dailyPercent) || 1.0)),
        boostPowerLabel: String(tier.boostPowerLabel || '1.25 TH/u').trim().slice(0, 60) || '1.25 TH/u',
        profitDays: Math.max(1, Math.min(3650, Math.round(Number(tier.profitDays) || 200))),
        capitalLockDays: Math.max(0, Math.min(3650, Math.round(Number(tier.capitalLockDays) || 70))),
        minClaimDays: resolveMinClaimDays({
          packageId: tier.id,
          minClaimDays: typeof tier.minClaimDays === 'number' ? tier.minClaimDays : undefined,
        }),
        thermalEfficiency: String(tier.thermalEfficiency || '97.5%').trim().slice(0, 32) || '97.5%',
        description: String(tier.description || '').trim().slice(0, 1000),
        accent: allowedBoosterAccents.includes(tier.accent) ? tier.accent : 'amber',
        enabled: tier.enabled !== false,
      }));

    const resolvedBoosterBrandName =
      String(
        next.boosterBrandName ||
          rawBooster.brandName ||
          DEFAULT_BOOSTER_CONFIG.brandName
      )
        .trim()
        .slice(0, 80) || DEFAULT_BOOSTER_CONFIG.brandName;

    const safeBoosterConfig: BoosterConfig = {
      enabled: rawBooster.enabled !== false,
      brandName: resolvedBoosterBrandName,
      tagline: String(rawBooster.tagline || DEFAULT_BOOSTER_CONFIG.tagline).trim().slice(0, 400),
      turboBonusLabel: String(rawBooster.turboBonusLabel || DEFAULT_BOOSTER_CONFIG.turboBonusLabel)
        .trim()
        .slice(0, 120),
      tiers: safeBoosterTiers,
    };

    const rawRoadmap = next.roadmapConfig || DEFAULT_ROADMAP_CONFIG;
    const allowedRoadmapStatuses: RoadmapPhaseStatus[] = ['completed', 'active', 'upcoming'];
    const safeRoadmapPhases: RoadmapPhase[] = (
      Array.isArray(rawRoadmap.phases) && rawRoadmap.phases.length > 0
        ? rawRoadmap.phases
        : DEFAULT_ROADMAP_CONFIG.phases
    )
      .slice(0, 60)
      .map((ph, idx) => ({
        id: sanitizeRuleId(ph.id || `phase_${idx + 1}`, `phase_${idx + 1}`),
        phaseLabel: String(ph.phaseLabel || `Phase 0${idx + 1}`).trim().slice(0, 48),
        quarter: String(ph.quarter || '').trim().slice(0, 64),
        title: String(ph.title || `Phase ${idx + 1}`).trim().slice(0, 200),
        status: allowedRoadmapStatuses.includes(ph.status) ? ph.status : 'upcoming',
        description: String(ph.description || '').trim().slice(0, 1000),
        milestones: (Array.isArray(ph.milestones) ? ph.milestones : [])
          .map((m) => String(m || '').trim().slice(0, 260))
          .filter(Boolean)
          .slice(0, 30),
      }));

    const safeRoadmapConfig: RoadmapConfig = {
      enabled: rawRoadmap.enabled !== false,
      title: String(rawRoadmap.title || DEFAULT_ROADMAP_CONFIG.title).trim().slice(0, 180) || DEFAULT_ROADMAP_CONFIG.title,
      subtitle: String(rawRoadmap.subtitle || DEFAULT_ROADMAP_CONFIG.subtitle).trim().slice(0, 600),
      phases: safeRoadmapPhases,
    };

    const cleanConfigPayload = {
      companyName:
        String(next.companyName || DEFAULT_PLATFORM_CONFIG.companyName).trim().slice(0, 160) ||
        'Alphatrdx.com',
      companyTagline: String(next.companyTagline || '').trim().slice(0, 400),
      companyDescription: String(next.companyDescription || '').trim().slice(0, 5000),
      companyGoal: String(next.companyGoal || '').trim().slice(0, 5000),
      riskDisclosure: String(next.riskDisclosure || '').trim().slice(0, 5000),
      trustpilotScore: clampScore(next.trustpilotScore, 4.9),
      trustpilotReviews: Math.max(0, Math.round(Number(next.trustpilotReviews) || 0)),
      nortonScore: clampScore(next.nortonScore, 4.9),
      isoScore: clampScore(next.isoScore, 5.0),
      certikScore: clampScore(next.certikScore, 4.9),
      minWithdrawalUsd: Math.max(1, Number(next.minWithdrawalUsd) || 10),
      eliteCapitalLockDays: Math.max(1, Math.round(Number(next.eliteCapitalLockDays) || 70)),
      capitalWithdrawalFeePercent:
        typeof next.capitalWithdrawalFeePercent === 'number' &&
        Number.isFinite(next.capitalWithdrawalFeePercent)
          ? Math.max(0, Math.min(50, Number(next.capitalWithdrawalFeePercent.toFixed(2))))
          : DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT,
      totalProfitDays: Math.max(1, Math.round(Number(next.totalProfitDays) || 200)),
      globalPaused: Boolean(next.globalPaused),
      depositsPaused: Boolean(next.depositsPaused),
      withdrawalsPaused: Boolean(next.withdrawalsPaused),
      signupsPaused: Boolean(next.signupsPaused),
      p2pPaused: Boolean(next.p2pPaused),
      moduleControls: safeModuleControls,
      launchCountdownConfig: {
        enabled: next.launchCountdownConfig?.enabled !== false,
        headline:
          String(
            next.launchCountdownConfig?.headline || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline
          )
            .trim()
            .slice(0, 220) || DEFAULT_LAUNCH_COUNTDOWN_CONFIG.headline,
        targetTimestampIso: (() => {
          const rawIso = String(
            next.launchCountdownConfig?.targetTimestampIso ||
              DEFAULT_LAUNCH_COUNTDOWN_CONFIG.targetTimestampIso
          ).trim();
          const parsed = Date.parse(rawIso);
          return Number.isFinite(parsed)
            ? new Date(parsed).toISOString()
            : DEFAULT_LAUNCH_COUNTDOWN_CONFIG.targetTimestampIso;
        })(),
        simulateMidnightUnlock: Boolean(next.launchCountdownConfig?.simulateMidnightUnlock),
      },
      supportLinks: safeSupportLinks,
      mlmRates: safeMlmRates,
      depositWallets: safeDepositWallets,
      pumpFunToken: safePumpFunToken,
      packages: safePackages,
      mentorConfig: safeMentorConfig,
      paymentMethods: safePaymentMethods,
      dashboardAnnouncement: safeAnnouncement,
      bannerAds: safeBannerAds,
      coinMiningSettings: safeCoinMiningSettings,
      coinMiningPlans: safeMiningPlans,
      forexConfig: {
        tradingEnabled: rawFx.tradingEnabled !== false,
        copyTradingEnabled: rawFx.copyTradingEnabled !== false,
        accountTiers: safeAccountTiers,
        copyTraders: safeCopyTraders,
      },
      supportAutoResponder: safeSupportAutoResponder,
      kycSettings: safeKycSettings,
      marketingCardsConfig: safeMarketingCardsConfig,
      howItWorksConfig: safeHowItWorksConfig,
      leaderboardConfig: safeLeaderboardConfig,
      web3PaymentConfig: safeWeb3PaymentConfig,
      memeLaunchpadConfig: safeMemeLaunchpadConfig,
      boosterBrandName: resolvedBoosterBrandName,
      boosterConfig: safeBoosterConfig,
      roadmapConfig: safeRoadmapConfig,
      exchangerConfig: next.exchangerConfig || DEFAULT_EXCHANGER_CONFIG,
      updatedAt: serverTimestamp(),
    };

    const sectionPayloads: Record<PlatformConfigSectionId, Record<string, unknown>> = {
      general: {
        section: 'general',
        companyName: cleanConfigPayload.companyName,
        companyTagline: cleanConfigPayload.companyTagline,
        companyDescription: cleanConfigPayload.companyDescription,
        companyGoal: cleanConfigPayload.companyGoal,
        riskDisclosure: cleanConfigPayload.riskDisclosure,
        trustpilotScore: cleanConfigPayload.trustpilotScore,
        trustpilotReviews: cleanConfigPayload.trustpilotReviews,
        nortonScore: cleanConfigPayload.nortonScore,
        isoScore: cleanConfigPayload.isoScore,
        certikScore: cleanConfigPayload.certikScore,
        minWithdrawalUsd: cleanConfigPayload.minWithdrawalUsd,
        eliteCapitalLockDays: cleanConfigPayload.eliteCapitalLockDays,
        capitalWithdrawalFeePercent: cleanConfigPayload.capitalWithdrawalFeePercent,
        totalProfitDays: cleanConfigPayload.totalProfitDays,
        globalPaused: cleanConfigPayload.globalPaused,
        depositsPaused: cleanConfigPayload.depositsPaused,
        withdrawalsPaused: cleanConfigPayload.withdrawalsPaused,
        signupsPaused: cleanConfigPayload.signupsPaused,
        p2pPaused: cleanConfigPayload.p2pPaused,
        moduleControls: cleanConfigPayload.moduleControls,
        launchCountdownConfig: cleanConfigPayload.launchCountdownConfig,
        supportLinks: cleanConfigPayload.supportLinks,
        supportAutoResponder: cleanConfigPayload.supportAutoResponder,
        kycSettings: cleanConfigPayload.kycSettings,
        dashboardAnnouncement: cleanConfigPayload.dashboardAnnouncement,
        updatedAt: serverTimestamp(),
      },
      packages: {
        section: 'packages',
        packages: cleanConfigPayload.packages,
        mlmRates: cleanConfigPayload.mlmRates,
        mentorConfig: cleanConfigPayload.mentorConfig,
        updatedAt: serverTimestamp(),
      },
      payments: {
        section: 'payments',
        depositWallets: cleanConfigPayload.depositWallets,
        paymentMethods: cleanConfigPayload.paymentMethods,
        web3PaymentConfig: cleanConfigPayload.web3PaymentConfig,
        pumpFunToken: cleanConfigPayload.pumpFunToken,
        updatedAt: serverTimestamp(),
      },
      marketing: {
        section: 'marketing',
        marketingCardsConfig: cleanConfigPayload.marketingCardsConfig,
        bannerAds: cleanConfigPayload.bannerAds,
        howItWorksConfig: cleanConfigPayload.howItWorksConfig,
        leaderboardConfig: cleanConfigPayload.leaderboardConfig,
        updatedAt: serverTimestamp(),
      },
      trading: {
        section: 'trading',
        forexConfig: cleanConfigPayload.forexConfig,
        coinMiningSettings: cleanConfigPayload.coinMiningSettings,
        coinMiningPlans: cleanConfigPayload.coinMiningPlans,
        updatedAt: serverTimestamp(),
      },
      boosters: {
        section: 'boosters',
        boosterBrandName: cleanConfigPayload.boosterBrandName,
        boosterConfig: cleanConfigPayload.boosterConfig,
        updatedAt: serverTimestamp(),
      },
      launchpad: {
        section: 'launchpad',
        memeLaunchpadConfig: cleanConfigPayload.memeLaunchpadConfig,
        updatedAt: serverTimestamp(),
      },
      roadmap: {
        section: 'roadmap',
        roadmapConfig: cleanConfigPayload.roadmapConfig,
        updatedAt: serverTimestamp(),
      },
      exchanger: {
        section: 'exchanger',
        exchangerConfig: cleanConfigPayload.exchangerConfig,
        updatedAt: serverTimestamp(),
      },
    };

    // Smart diff-only section writes: only write sections that actually changed
    // compared to the active platformConfig, cutting Firestore writes by up to 89%
    // and keeping rapid unlimited editing fast and quota-friendly.
    const currentSectionSnapshots: Record<PlatformConfigSectionId, Record<string, unknown>> = {
      general: {
        companyName: platformConfig.companyName,
        companyTagline: platformConfig.companyTagline,
        companyDescription: platformConfig.companyDescription,
        companyGoal: platformConfig.companyGoal,
        riskDisclosure: platformConfig.riskDisclosure,
        trustpilotScore: platformConfig.trustpilotScore,
        trustpilotReviews: platformConfig.trustpilotReviews,
        nortonScore: platformConfig.nortonScore,
        isoScore: platformConfig.isoScore,
        certikScore: platformConfig.certikScore,
        minWithdrawalUsd: platformConfig.minWithdrawalUsd,
        eliteCapitalLockDays: platformConfig.eliteCapitalLockDays,
        capitalWithdrawalFeePercent:
          typeof platformConfig.capitalWithdrawalFeePercent === 'number'
            ? platformConfig.capitalWithdrawalFeePercent
            : DEFAULT_CAPITAL_WITHDRAWAL_FEE_PERCENT,
        totalProfitDays: platformConfig.totalProfitDays,
        globalPaused: platformConfig.globalPaused,
        depositsPaused: platformConfig.depositsPaused,
        withdrawalsPaused: platformConfig.withdrawalsPaused,
        signupsPaused: platformConfig.signupsPaused,
        p2pPaused: platformConfig.p2pPaused,
        moduleControls: platformConfig.moduleControls,
        launchCountdownConfig:
          platformConfig.launchCountdownConfig || DEFAULT_LAUNCH_COUNTDOWN_CONFIG,
        supportLinks: platformConfig.supportLinks,
        supportAutoResponder: platformConfig.supportAutoResponder,
        kycSettings: platformConfig.kycSettings,
        dashboardAnnouncement: platformConfig.dashboardAnnouncement,
      },
      packages: {
        packages: platformConfig.packages,
        mlmRates: platformConfig.mlmRates,
        mentorConfig: platformConfig.mentorConfig,
      },
      payments: {
        depositWallets: platformConfig.depositWallets,
        paymentMethods: platformConfig.paymentMethods,
        web3PaymentConfig: platformConfig.web3PaymentConfig,
        pumpFunToken: platformConfig.pumpFunToken,
      },
      marketing: {
        marketingCardsConfig: platformConfig.marketingCardsConfig,
        bannerAds: platformConfig.bannerAds,
        howItWorksConfig: platformConfig.howItWorksConfig,
        leaderboardConfig: platformConfig.leaderboardConfig,
      },
      trading: {
        forexConfig: platformConfig.forexConfig,
        coinMiningSettings: platformConfig.coinMiningSettings,
        coinMiningPlans: platformConfig.coinMiningPlans,
      },
      boosters: {
        boosterBrandName: platformConfig.boosterBrandName,
        boosterConfig: platformConfig.boosterConfig,
      },
      launchpad: {
        memeLaunchpadConfig: platformConfig.memeLaunchpadConfig,
      },
      roadmap: {
        roadmapConfig: platformConfig.roadmapConfig,
      },
      exchanger: {
        exchangerConfig: platformConfig.exchangerConfig,
      },
    };

    const stripMeta = (obj: Record<string, unknown>) => {
      const copy: Record<string, unknown> = {};
      Object.keys(obj).forEach((k) => {
        if (k !== 'section' && k !== 'updatedAt') copy[k] = obj[k];
      });
      return copy;
    };

    const changedEntries = (
      Object.entries(sectionPayloads) as Array<[PlatformConfigSectionId, Record<string, unknown>]>
    ).filter(([secId, secPayload]) => {
      try {
        return JSON.stringify(stripMeta(secPayload)) !== JSON.stringify(currentSectionSnapshots[secId]);
      } catch {
        return true;
      }
    });

    const entriesToWrite: Array<[PlatformConfigSectionId, Record<string, unknown>]> =
      changedEntries.length > 0 ? changedEntries : [['general', sectionPayloads.general]];

    const commitModularBatch = async (forceRefresh = false) => {
      if (auth.currentUser && forceRefresh) {
        await auth.currentUser.getIdToken(true);
      }
      const batch = writeBatch(db);
      entriesToWrite.forEach(([secId, secPayload]) => {
        batch.set(doc(db, 'platform_config', secId), secPayload, { merge: true });
      });
      await batch.commit();
    };

    try {
      try {
        await commitModularBatch(false);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : String(firstErr).toLowerCase();
        if (msg.includes('permission') || msg.includes('unauthenticated') || msg.includes('403')) {
          await commitModularBatch(true);
        } else {
          throw firstErr;
        }
      }
      const writtenLabels = entriesToWrite.map(([id]) => id).join(', ');
      await writeAdminLog({
        action: 'CONFIG_PUBLISHED',
        targetUid: '',
        targetLabel: `platform_config/${writtenLabels}`,
        details: `Updated ${entriesToWrite.length} section(s): ${writtenLabels} · Global Pause=${Boolean(next.globalPaused)} · Deposits Paused=${Boolean(next.depositsPaused)} · Withdrawals Paused=${Boolean(next.withdrawalsPaused)}`,
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platform_config');
    }
  };

  const updatePlatformConfigSection = async (
    sectionId: PlatformConfigSectionId | string,
    payload: Record<string, unknown>
  ) => {
    if (!authUser || !isAdminUser) throw new Error('Super Admin authorization required.');
    const cleanSectionId = sanitizeRuleId(sectionId, 'custom').slice(0, 80);
    const docPayload: Record<string, unknown> = {
      ...payload,
      section: cleanSectionId,
      updatedAt: serverTimestamp(),
    };
    const sectionRef = doc(db, 'platform_config', cleanSectionId);
    const writeSection = async (forceRefresh = false) => {
      if (auth.currentUser && forceRefresh) {
        await auth.currentUser.getIdToken(true);
      }
      await setDoc(sectionRef, docPayload, { merge: true });
    };
    try {
      try {
        await writeSection(false);
      } catch (firstErr) {
        const msg = firstErr instanceof Error ? firstErr.message.toLowerCase() : String(firstErr).toLowerCase();
        if (msg.includes('permission') || msg.includes('unauthenticated') || msg.includes('403')) {
          await writeSection(true);
        } else {
          throw firstErr;
        }
      }
      await recordAdminAudit({
        action: 'CONFIG_SECTION_UPDATED',
        targetUid: '',
        targetLabel: `platform_config/${cleanSectionId}`,
        details: `Updated modular config section "${cleanSectionId}"`,
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `platform_config/${cleanSectionId}`);
    }
  };

  const saveLiveOverride: PlatformContextValue['saveLiveOverride'] = async ({
    kind,
    key,
    value,
    configField,
    brandingPatch,
  }) => {
    if (!authUser || !authUser.emailVerified || !isAdminUser) {
      throw new Error('Super Admin authorization required.');
    }

    const currentOverrides: LiveContentOverrides = {
      text: { ...(platformConfig.liveOverrides?.text || {}) },
      images: { ...(platformConfig.liveOverrides?.images || {}) },
      brandLogoUrl: platformConfig.liveOverrides?.brandLogoUrl || '',
      brandSubtitle: platformConfig.liveOverrides?.brandSubtitle || '',
      updatedAtIso: new Date().toISOString(),
    };

    // Unified Branding Quick-Edit (updates canonical companyName/companyTagline + custom logo)
    if (kind === 'branding' && brandingPatch) {
      const generalPatch: Record<string, unknown> = {};
      if (typeof brandingPatch.companyName === 'string' && brandingPatch.companyName.trim()) {
        generalPatch.companyName = brandingPatch.companyName.trim().slice(0, 160);
      }
      if (typeof brandingPatch.companyTagline === 'string') {
        generalPatch.companyTagline = brandingPatch.companyTagline.trim().slice(0, 400);
      }
      if (typeof brandingPatch.brandLogoUrl === 'string') {
        currentOverrides.brandLogoUrl = brandingPatch.brandLogoUrl.trim().slice(0, 320_000);
      }

      // Optimistic live state update (zero reload)
      setPlatformConfig((prev) => ({
        ...prev,
        ...(typeof generalPatch.companyName === 'string'
          ? { companyName: generalPatch.companyName }
          : {}),
        ...(typeof generalPatch.companyTagline === 'string'
          ? { companyTagline: generalPatch.companyTagline }
          : {}),
        liveOverrides: currentOverrides,
      }));

      const tasks: Promise<void>[] = [
        updatePlatformConfigSection('live_overrides', { liveOverrides: currentOverrides }),
      ];
      if (Object.keys(generalPatch).length > 0) {
        tasks.push(updatePlatformConfigSection('general', generalPatch));
      }
      await Promise.all(tasks);
      return;
    }

    // Canonical config-backed fields (hero title, tagline, description, goal, risk disclosure, booster brand)
    if (configField && configField !== 'brandLogoUrl') {
      const maxLen =
        configField === 'companyName'
          ? 160
          : configField === 'companyTagline'
          ? 400
          : configField === 'boosterBrandName'
          ? 80
          : 5000;
      const cleanVal = String(value || '').trim().slice(0, maxLen);
      if (configField === 'boosterBrandName') {
        setPlatformConfig((prev) => ({
          ...prev,
          boosterBrandName: cleanVal || prev.boosterBrandName,
          boosterConfig: prev.boosterConfig
            ? { ...prev.boosterConfig, brandName: cleanVal || prev.boosterConfig.brandName }
            : prev.boosterConfig,
        }));
        await updatePlatformConfigSection('boosters', {
          boosterBrandName: cleanVal || DEFAULT_BOOSTER_CONFIG.brandName,
          boosterConfig: {
            ...(platformConfig.boosterConfig || DEFAULT_BOOSTER_CONFIG),
            brandName: cleanVal || DEFAULT_BOOSTER_CONFIG.brandName,
          },
        });
      } else {
        setPlatformConfig((prev) => ({ ...prev, [configField]: cleanVal }));
        await updatePlatformConfigSection('general', { [configField]: cleanVal });
      }
      return;
    }

    const cleanKey = String(key || '').trim().slice(0, 120);
    if (!cleanKey) throw new Error('Invalid element key.');

    if (kind === 'image' || configField === 'brandLogoUrl') {
      const cleanUrl = String(value || '').trim().slice(0, 320_000);
      if (configField === 'brandLogoUrl') {
        currentOverrides.brandLogoUrl = cleanUrl;
      } else {
        currentOverrides.images[cleanKey] = cleanUrl;
      }
    } else {
      currentOverrides.text[cleanKey] = String(value ?? '').slice(0, 5000);
    }

    setPlatformConfig((prev) => ({ ...prev, liveOverrides: currentOverrides }));
    await updatePlatformConfigSection('live_overrides', { liveOverrides: currentOverrides });
  };

  const resetLiveOverride = async (kind: 'text' | 'image' | 'branding', key: string) => {
    if (!authUser || !authUser.emailVerified || !isAdminUser) {
      throw new Error('Super Admin authorization required.');
    }
    const currentOverrides: LiveContentOverrides = {
      text: { ...(platformConfig.liveOverrides?.text || {}) },
      images: { ...(platformConfig.liveOverrides?.images || {}) },
      brandLogoUrl: platformConfig.liveOverrides?.brandLogoUrl || '',
      brandSubtitle: platformConfig.liveOverrides?.brandSubtitle || '',
      updatedAtIso: new Date().toISOString(),
    };
    if (kind === 'branding') {
      currentOverrides.brandLogoUrl = '';
      currentOverrides.brandSubtitle = '';
    } else if (kind === 'image') {
      delete currentOverrides.images[key];
    } else {
      delete currentOverrides.text[key];
    }
    setPlatformConfig((prev) => ({ ...prev, liveOverrides: currentOverrides }));
    await updatePlatformConfigSection('live_overrides', { liveOverrides: currentOverrides });
  };

  const resetAllLiveOverrides = async () => {
    if (!authUser || !authUser.emailVerified || !isAdminUser) {
      throw new Error('Super Admin authorization required.');
    }
    const emptyOverrides: LiveContentOverrides = {
      text: {},
      images: {},
      brandLogoUrl: '',
      brandSubtitle: '',
      updatedAtIso: new Date().toISOString(),
    };
    setPlatformConfig((prev) => ({ ...prev, liveOverrides: emptyOverrides }));
    await updatePlatformConfigSection('live_overrides', { liveOverrides: emptyOverrides });
  };

  const recordAdminAudit = async (entry: Omit<AdminActionLog, 'id' | 'adminUid' | 'adminEmail' | 'createdAt'>) => {
    if (!authUser) return;
    try {
      const logId = makeId('alog');
      await setDoc(doc(db, 'adminLogs', logId), {
        adminUid: authUser.uid,
        adminEmail: (authUser.email || SUPER_ADMIN_EMAIL).trim().slice(0, 254),
        action: entry.action.trim().slice(0, 80),
        targetUid: entry.targetUid.trim().slice(0, 128),
        targetLabel: (entry.targetLabel.trim() || 'Platform').slice(0, 160),
        details: (entry.details.trim() || 'Admin action executed').slice(0, 500),
        amountUsd: Number.isFinite(entry.amountUsd) ? Number(entry.amountUsd.toFixed(2)) : 0,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('Admin audit log write skipped:', err instanceof Error ? err.message : String(err));
    }
  };

  const approveCryptoDeposit = async (deposit: CryptoDeposit, adminNote = 'TxID verified on-chain') => {
    try {
      await runTransaction(db, async (tx) => {
        const depRef = doc(db, 'cryptoDeposits', deposit.id);
        const userRef = doc(db, 'users', deposit.uid);
        const depSnap = await tx.get(depRef);
        const userSnap = await tx.get(userRef);
        if (!depSnap.exists() || !userSnap.exists()) throw new Error('Deposit or user missing.');
        if ((depSnap.data() as CryptoDeposit).status !== 'pending') {
          throw new Error('Deposit already processed.');
        }
        const curUser = userSnap.data() as UserProfile;
        const nextUsdBalance = Number((curUser.usdBalance + deposit.amountUsd).toFixed(2));

        tx.update(depRef, {
          status: 'approved',
          adminNote,
          updatedAt: serverTimestamp(),
        });

        tx.update(userRef, {
          usdBalance: nextUsdBalance,
          updatedAt: serverTimestamp(),
        });
      });
      await recordAdminAudit({
        action: 'DEPOSIT_APPROVED',
        targetUid: deposit.uid,
        targetLabel: deposit.userName || deposit.userEmail,
        details: `Approved ${deposit.network} deposit (TxID: ${deposit.txId})`,
        amountUsd: deposit.amountUsd,
      });
      void dispatchNotificationEvent({
        eventType: 'deposit_confirmed',
        userEmail: deposit.userEmail,
        userName: deposit.userName || deposit.userEmail,
        amountUsd: deposit.amountUsd,
        network: deposit.network,
        txHash: deposit.txId,
        sourceLabel: 'Super Admin Verified Deposit',
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cryptoDeposits/${deposit.id}`);
    }
  };

  const rejectCryptoDeposit = async (deposit: CryptoDeposit, adminNote: string) => {
    const note = adminNote || 'TxID verification failed';
    try {
      await updateDoc(doc(db, 'cryptoDeposits', deposit.id), {
        status: 'rejected',
        adminNote: note,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: 'DEPOSIT_REJECTED',
        targetUid: deposit.uid,
        targetLabel: deposit.userName || deposit.userEmail,
        details: `Rejected ${deposit.network} deposit: ${note}`,
        amountUsd: deposit.amountUsd,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `cryptoDeposits/${deposit.id}`);
    }
  };

  const sendKycDecisionEmail = async (params: {
    status: 'approved' | 'rejected' | 'resubmit';
    userEmail: string;
    userName?: string;
    note?: string;
  }): Promise<{ emailSent: boolean; emailError?: string }> => {
    const cleanEmail = params.userEmail.trim();
    if (!cleanEmail) return { emailSent: false };

    try {
      const caller = auth.currentUser;
      if (!caller) {
        return { emailSent: false, emailError: 'Admin session expired; KYC email was not sent.' };
      }
      const token = await caller.getIdToken();

      // Always send via /api/send-email using the Firestore Secret Vault RESEND_API_KEY
      // and safe ALPHATRDX <noreply@alphatrdx.com> sender on Cloudflare Pages (and preview parity).
      const savedCfg = await loadResendConfigFromFirestore();
      if (!savedCfg.kycStatusEmailEnabled) {
        return { emailSent: false };
      }

      const tpl = buildKycStatusEmail({
        status: params.status,
        userName: params.userName,
        note: params.note,
      });

      const sendRes = await sendViaSendEmailEndpoint({
        idToken: token,
        to: cleanEmail,
        subject: tpl.subject,
        html: tpl.html,
        text: tpl.text,
        apiKey: savedCfg.resendApiKey || undefined,
        from: savedCfg.fromEmail,
      });

      if (!sendRes.success) {
        return {
          emailSent: false,
          emailError: sendRes.error || 'KYC notification email failed via /api/send-email.',
        };
      }
      return { emailSent: true };
    } catch (err) {
      return {
        emailSent: false,
        emailError: err instanceof Error ? err.message : 'Unable to send KYC notification email.',
      };
    }
  };

  const approveKyc = async (
    targetUid: string,
    note = ''
  ): Promise<{ emailSent?: boolean; emailError?: string } | void> => {
    try {
      const userRef = doc(db, 'users', targetUid);
      const snap = await getDoc(userRef);
      const targetUser = snap.exists() ? (snap.data() as UserProfile) : null;
      const hasPhone = Boolean(targetUser?.phoneNumber);
      const reviewerLabel = (authUser?.email || SUPER_ADMIN_EMAIL).trim().slice(0, 120);
      await updateDoc(userRef, {
        kycStatus: 'approved',
        kycRejectionReason: '',
        kycResubmissionRequested: false,
        kycReviewedAtMs: Date.now(),
        kycReviewedBy: reviewerLabel,
        ...(hasPhone ? { phoneVerified: true } : {}),
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: 'KYC_APPROVED',
        targetUid,
        targetLabel: targetUser ? `${targetUser.fullName} (${targetUser.handle})` : targetUid,
        details: `KYC approved (${targetUser?.kycCountryName || targetUser?.countryName || 'Global'} · ${targetUser?.idType || 'ID'})${hasPhone ? ' + phone verified' : ''}${note.trim() ? ` · Note: ${note.trim()}` : ''}`.slice(0, 500),
        amountUsd: 0,
      });
      if (targetUser?.email) {
        return await sendKycDecisionEmail({
          status: 'approved',
          userEmail: targetUser.email,
          userName: targetUser.fullName,
          note: note.trim(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const rejectKyc = async (
    targetUid: string,
    reason = 'Document image unclear or details mismatch.'
  ): Promise<{ emailSent?: boolean; emailError?: string } | void> => {
    try {
      const userRef = doc(db, 'users', targetUid);
      const snap = await getDoc(userRef);
      const targetUser = snap.exists() ? (snap.data() as UserProfile) : null;
      const cleanReason =
        reason.trim().slice(0, 400) || 'Document image unclear or details mismatch.';
      const reviewerLabel = (authUser?.email || SUPER_ADMIN_EMAIL).trim().slice(0, 120);
      await updateDoc(userRef, {
        kycStatus: 'rejected',
        kycRejectionReason: cleanReason,
        kycResubmissionRequested: false,
        kycReviewedAtMs: Date.now(),
        kycReviewedBy: reviewerLabel,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: 'KYC_REJECTED',
        targetUid,
        targetLabel: targetUser ? `${targetUser.fullName} (${targetUser.handle})` : targetUid,
        details: `KYC rejected: ${cleanReason}`.slice(0, 500),
        amountUsd: 0,
      });
      if (targetUser?.email) {
        return await sendKycDecisionEmail({
          status: 'rejected',
          userEmail: targetUser.email,
          userName: targetUser.fullName,
          note: cleanReason,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const requestKycResubmission = async (
    targetUid: string,
    reason: string
  ): Promise<{ emailSent?: boolean; emailError?: string } | void> => {
    try {
      const userRef = doc(db, 'users', targetUid);
      const snap = await getDoc(userRef);
      const targetUser = snap.exists() ? (snap.data() as UserProfile) : null;
      const cleanReason =
        reason.trim().slice(0, 400) ||
        'Please re-upload clearer front/back document photos and a live selfie.';
      const reviewerLabel = (authUser?.email || SUPER_ADMIN_EMAIL).trim().slice(0, 120);
      await updateDoc(userRef, {
        kycStatus: 'rejected',
        kycRejectionReason: cleanReason,
        kycResubmissionRequested: true,
        kycReviewedAtMs: Date.now(),
        kycReviewedBy: reviewerLabel,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: 'KYC_RESUBMISSION_REQUESTED',
        targetUid,
        targetLabel: targetUser ? `${targetUser.fullName} (${targetUser.handle})` : targetUid,
        details: `Requested KYC re-submission: ${cleanReason}`.slice(0, 500),
        amountUsd: 0,
      });
      if (targetUser?.email) {
        return await sendKycDecisionEmail({
          status: 'resubmit',
          userEmail: targetUser.email,
          userName: targetUser.fullName,
          note: cleanReason,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const setUserKycStatus = async (
    targetUid: string,
    status: UserProfile['kycStatus'],
    reason = ''
  ) => {
    try {
      const userRef = doc(db, 'users', targetUid);
      const snap = await getDoc(userRef);
      const targetUser = snap.exists() ? (snap.data() as UserProfile) : null;
      const reviewerLabel = (authUser?.email || SUPER_ADMIN_EMAIL).trim().slice(0, 120);
      await updateDoc(userRef, {
        kycStatus: status,
        kycRejectionReason: status === 'rejected' ? reason.trim().slice(0, 400) : '',
        kycResubmissionRequested: false,
        kycReviewedAtMs: Date.now(),
        kycReviewedBy: reviewerLabel,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: 'KYC_STATUS_OVERRIDE',
        targetUid,
        targetLabel: targetUser ? `${targetUser.fullName} (${targetUser.handle})` : targetUid,
        details: `Admin override: KYC status set to ${status}${reason.trim() ? ` (${reason.trim()})` : ''}`.slice(0, 500),
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const verifyUserPhone = async (targetUid: string, verified: boolean) => {
    try {
      const userRef = doc(db, 'users', targetUid);
      const snap = await getDoc(userRef);
      const targetUser = snap.exists() ? (snap.data() as UserProfile) : null;
      await updateDoc(userRef, {
        phoneVerified: verified,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: verified ? 'PHONE_VERIFIED' : 'PHONE_UNVERIFIED',
        targetUid,
        targetLabel: targetUser ? `${targetUser.fullName} (${targetUser.handle})` : targetUid,
        details: `Phone verification set to ${verified ? 'VERIFIED' : 'PENDING'}`,
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const adminUpdateUserReferralCode = async (targetUid: string, rawCode: string): Promise<string> => {
    if (!isAdminUser) throw new Error('Super Admin privileges required.');
    const validation = validateCustomReferralCode(rawCode);
    if (!validation.valid) {
      throw new Error(validation.error || 'Invalid referral code.');
    }
    const newCode = validation.normalized;
    const availability = await checkReferralCodeAvailability(newCode, targetUid);
    if (!availability.available) {
      throw new Error(availability.error || REFERRAL_CODE_TAKEN_ERROR);
    }

    const userRef = doc(db, 'users', targetUid);
    const newHandleRef = doc(db, 'handles', newCode);
    let targetLabel = targetUid;
    let previousDisplayCode = '';

    try {
      await runTransaction(db, async (tx) => {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) {
          throw new Error('Target user profile not found.');
        }
        const liveUser = userSnap.data() as UserProfile;
        targetLabel = `${liveUser.fullName} (${liveUser.handle})`;
        const originalHandle = (liveUser.handle || '').trim().toUpperCase();
        const prevCustomCode = (liveUser.referralCode || '').trim().toUpperCase();
        previousDisplayCode = prevCustomCode || originalHandle;

        const newHandleSnap = await tx.get(newHandleRef);
        if (newHandleSnap.exists()) {
          const ownerUid = String((newHandleSnap.data() as { uid?: string }).uid || '');
          if (ownerUid && ownerUid !== targetUid) {
            throw new Error(REFERRAL_CODE_TAKEN_ERROR);
          }
        }

        let oldHandleRefToDelete: ReturnType<typeof doc> | null = null;
        if (
          prevCustomCode &&
          prevCustomCode !== originalHandle &&
          prevCustomCode !== newCode &&
          /^[a-zA-Z0-9_-]{1,32}$/.test(prevCustomCode)
        ) {
          const oldRef = doc(db, 'handles', prevCustomCode);
          const oldSnap = await tx.get(oldRef);
          if (oldSnap.exists() && String((oldSnap.data() as { uid?: string }).uid || '') === targetUid) {
            oldHandleRefToDelete = oldRef;
          }
        }

        if (!newHandleSnap.exists()) {
          tx.set(newHandleRef, {
            uid: targetUid,
            handle: newCode,
            displayName: (liveUser.fullName || originalHandle || 'Vault Client').slice(0, 120),
            uplineUids: Array.isArray(liveUser.uplineChain) ? liveUser.uplineChain.slice(0, 3) : [],
            ...(liveUser.isMentor ? { isMentor: true } : {}),
            createdAt: serverTimestamp(),
          });
        }

        tx.update(userRef, {
          referralCode: newCode,
          updatedAt: serverTimestamp(),
        });

        if (oldHandleRefToDelete) {
          tx.delete(oldHandleRefToDelete);
        }
      });

      await recordAdminAudit({
        action: 'REFERRAL_CODE_UPDATED',
        targetUid,
        targetLabel,
        details: `Updated referral code from ${previousDisplayCode || 'default'} to ${newCode}`,
        amountUsd: 0,
      });
      return newCode;
    } catch (err) {
      if (err instanceof Error && err.message === REFERRAL_CODE_TAKEN_ERROR) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const bulkApproveKyc = async (targetUids: string[]): Promise<number> => {
    const unique = Array.from(new Set(targetUids.filter(Boolean)));
    if (unique.length === 0) return 0;
    let count = 0;
    try {
      for (let i = 0; i < unique.length; i += 200) {
        const slice = unique.slice(i, i + 200);
        const batch = writeBatch(db);
        for (const uid of slice) {
          const userRef = doc(db, 'users', uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) continue;
          const u = snap.data() as UserProfile;
          batch.update(userRef, {
            kycStatus: 'approved',
            kycRejectionReason: '',
            kycResubmissionRequested: false,
            kycReviewedAtMs: Date.now(),
            kycReviewedBy: (authUser?.email || SUPER_ADMIN_EMAIL).trim().slice(0, 120),
            ...(u.phoneNumber ? { phoneVerified: true } : {}),
            updatedAt: serverTimestamp(),
          });
          count++;
        }
        await batch.commit();
      }
      await recordAdminAudit({
        action: 'BULK_KYC_APPROVED',
        targetUid: '',
        targetLabel: `${count} Clients`,
        details: `Bulk approved KYC for ${count} selected client accounts`,
        amountUsd: 0,
      });
      return count;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users/bulk-kyc');
    }
  };

  const bulkVerifyPhones = async (targetUids: string[]): Promise<number> => {
    const unique = Array.from(new Set(targetUids.filter(Boolean)));
    if (unique.length === 0) return 0;
    let count = 0;
    try {
      for (let i = 0; i < unique.length; i += 200) {
        const slice = unique.slice(i, i + 200);
        const batch = writeBatch(db);
        for (const uid of slice) {
          const userRef = doc(db, 'users', uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) continue;
          const u = snap.data() as UserProfile;
          if (!u.phoneNumber) continue;
          batch.update(userRef, {
            phoneVerified: true,
            updatedAt: serverTimestamp(),
          });
          count++;
        }
        await batch.commit();
      }
      await recordAdminAudit({
        action: 'BULK_PHONE_VERIFIED',
        targetUid: '',
        targetLabel: `${count} Clients`,
        details: `Bulk verified phone numbers for ${count} clients`,
        amountUsd: 0,
      });
      return count;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'users/bulk-phone');
    }
  };

  const approveCapitalWithdrawal = async (
    withdrawal: Withdrawal,
    adminNote?: string,
    payoutTxHash?: string
  ) => {
    const cleanTxHash = (payoutTxHash || '').trim().slice(0, 160);
    const web3Cfg = platformConfig.web3PaymentConfig || DEFAULT_WEB3_PAYMENT_CONFIG;
    if (web3Cfg.requirePayoutTxHashOnApprove && !cleanTxHash) {
      throw new Error(
        'Payout Transaction Hash (txHash) is required before marking a withdrawal as Paid. Send the payout from your cold/Web3 wallet and paste the txHash.'
      );
    }
    const defaultNote =
      withdrawal.type === 'manual_capital'
        ? 'Manual capital payout released'
        : withdrawal.source === 'mlm_commission'
        ? 'Referral commission payout processed'
        : 'Trading profit payout processed';
    const cleanNote = (adminNote || '').trim().slice(0, 300) || (cleanTxHash ? `Paid · TxHash: ${cleanTxHash}` : defaultNote);
    const adminUid = authUser?.uid || 'admin';
    const adminEmail = (authUser?.email || SUPER_ADMIN_EMAIL).trim().slice(0, 254);

    try {
      await runTransaction(db, async (tx) => {
        const wdRef = doc(db, 'withdrawals', withdrawal.id);
        const wdSnap = await tx.get(wdRef);
        if (!wdSnap.exists()) throw new Error('Withdrawal missing.');
        if ((wdSnap.data() as Withdrawal).status !== 'pending') {
          throw new Error('Withdrawal already processed.');
        }

        const userRef = doc(db, 'users', withdrawal.uid);
        const userSnap = await tx.get(userRef);

        if (withdrawal.investmentId) {
          const targetCol =
            withdrawal.source === 'booster_capital' || withdrawal.investmentId.startsWith('bst_')
              ? 'boosterNodes'
              : 'investments';
          const invRef = doc(db, targetCol, withdrawal.investmentId);
          const invSnap = await tx.get(invRef);
          if (invSnap.exists()) {
            tx.update(invRef, {
              status: 'capital_withdrawn',
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (userSnap.exists()) {
          const curUser = userSnap.data() as UserProfile;
          const creditedWithdrawnUsd =
            withdrawal.type === 'manual_capital'
              ? Number((withdrawal.netPayoutUsd ?? withdrawal.amountUsd).toFixed(2))
              : withdrawal.amountUsd;
          const nextWithdrawn = Number((curUser.totalWithdrawn + creditedWithdrawnUsd).toFixed(2));
          tx.update(userRef, {
            totalWithdrawn: nextWithdrawn,
            updatedAt: serverTimestamp(),
          });
        }

        tx.update(wdRef, {
          status: 'approved',
          adminNote: cleanNote,
          payoutTxHash: cleanTxHash,
          reviewedByUid: adminUid,
          reviewedByEmail: adminEmail,
          updatedAt: serverTimestamp(),
        });

        const wtId = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', wtId), {
          uid: withdrawal.uid,
          userEmail: withdrawal.userEmail,
          userName: withdrawal.userName,
          type: 'withdrawal_paid',
          wallet: 'income_wallet',
          direction: 'debit',
          amountUsd: withdrawal.amountUsd,
          feeUsd: Number(withdrawal.feeUsd || 0),
          netAmountUsd: Number(withdrawal.netPayoutUsd ?? withdrawal.amountUsd),
          network: withdrawal.network,
          txHash: cleanTxHash,
          referenceId: withdrawal.id,
          status: 'approved',
          details: `Super Admin (${adminEmail}) approved & marked paid -> ${withdrawal.destinationAddress}`,
          createdAt: serverTimestamp(),
        });

        const audId = makeId('aud');
        tx.set(doc(db, 'auditLogs', audId), {
          actorUid: adminUid,
          actorEmail: adminEmail,
          actorRole: 'admin',
          eventType: 'WITHDRAWAL_APPROVED_PAID',
          targetUid: withdrawal.uid,
          network: withdrawal.network,
          txHash: cleanTxHash,
          amountUsd: withdrawal.amountUsd,
          details: `Approved withdrawal ${withdrawal.id} ($${withdrawal.amountUsd.toFixed(2)} gross, net $${Number(
            withdrawal.netPayoutUsd ?? withdrawal.amountUsd
          ).toFixed(2)}) -> ${withdrawal.destinationAddress} · ${cleanNote}`.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      });
      await recordAdminAudit({
        action:
          withdrawal.type === 'manual_capital'
            ? 'CAPITAL_WITHDRAWAL_APPROVED'
            : 'PROFIT_WITHDRAWAL_APPROVED',
        targetUid: withdrawal.uid,
        targetLabel: withdrawal.userName || withdrawal.userEmail,
        details: `${
          withdrawal.type === 'manual_capital'
            ? `Released Package #${withdrawal.packageNumber} capital payout`
            : `Processed ${withdrawal.source === 'mlm_commission' ? 'Referral Commission' : 'Trading Profit'} payout`
        }${cleanTxHash ? ` · TxHash: ${cleanTxHash}` : ''} · ${cleanNote}`.slice(0, 500),
        amountUsd: withdrawal.amountUsd,
      });
      void dispatchNotificationEvent({
        eventType: 'withdrawal_approved',
        userEmail: withdrawal.userEmail,
        userName: withdrawal.userName || withdrawal.userEmail,
        amountUsd: withdrawal.amountUsd,
        network: withdrawal.network,
        destinationAddress: withdrawal.destinationAddress,
        txHash: cleanTxHash,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${withdrawal.id}`);
    }
  };

  const rejectCapitalWithdrawal = async (withdrawal: Withdrawal, adminNote: string) => {
    const note = adminNote.trim().slice(0, 300) || 'Rejected by administration';
    const adminUid = authUser?.uid || 'admin';
    const adminEmail = (authUser?.email || SUPER_ADMIN_EMAIL).trim().slice(0, 254);

    try {
      await runTransaction(db, async (tx) => {
        const wdRef = doc(db, 'withdrawals', withdrawal.id);
        const wdSnap = await tx.get(wdRef);
        if (!wdSnap.exists()) throw new Error('Withdrawal missing.');
        if ((wdSnap.data() as Withdrawal).status !== 'pending') {
          throw new Error('Withdrawal already processed.');
        }

        if (withdrawal.investmentId) {
          const targetCol =
            withdrawal.source === 'booster_capital' || withdrawal.investmentId.startsWith('bst_')
              ? 'boosterNodes'
              : 'investments';
          const invRef = doc(db, targetCol, withdrawal.investmentId);
          const invSnap = await tx.get(invRef);
          if (invSnap.exists()) {
            tx.update(invRef, {
              status: 'active',
              updatedAt: serverTimestamp(),
            });
          }
        } else if (withdrawal.type === 'instant_profit') {
          const userRef = doc(db, 'users', withdrawal.uid);
          const userSnap = await tx.get(userRef);
          if (userSnap.exists()) {
            const curUser = userSnap.data() as UserProfile;
            const refundedBalance = Number(
              ((curUser.profitBalance || 0) + withdrawal.amountUsd).toFixed(2)
            );
            tx.update(userRef, {
              profitBalance: refundedBalance,
              updatedAt: serverTimestamp(),
            });
          }
        }

        tx.update(wdRef, {
          status: 'rejected',
          adminNote: note,
          payoutTxHash: '',
          reviewedByUid: adminUid,
          reviewedByEmail: adminEmail,
          updatedAt: serverTimestamp(),
        });

        const wtId = makeId('wtx');
        tx.set(doc(db, 'walletTransactions', wtId), {
          uid: withdrawal.uid,
          userEmail: withdrawal.userEmail,
          userName: withdrawal.userName,
          type: 'withdrawal_refund',
          wallet: 'income_wallet',
          direction: 'release',
          amountUsd: withdrawal.amountUsd,
          feeUsd: 0,
          netAmountUsd: withdrawal.amountUsd,
          network: withdrawal.network,
          txHash: '',
          referenceId: withdrawal.id,
          status: 'refunded',
          details: `Withdrawal ${withdrawal.id} rejected by Super Admin (${adminEmail}) & balance refunded: ${note}`.slice(
            0,
            500
          ),
          createdAt: serverTimestamp(),
        });

        const audId = makeId('aud');
        tx.set(doc(db, 'auditLogs', audId), {
          actorUid: adminUid,
          actorEmail: adminEmail,
          actorRole: 'admin',
          eventType: 'WITHDRAWAL_REJECTED_REFUNDED',
          targetUid: withdrawal.uid,
          network: withdrawal.network,
          txHash: '',
          amountUsd: withdrawal.amountUsd,
          details: `Rejected withdrawal ${withdrawal.id} & refunded $${withdrawal.amountUsd.toFixed(
            2
          )} to user balance. Reason: ${note}`.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      });
      await recordAdminAudit({
        action:
          withdrawal.type === 'manual_capital'
            ? 'CAPITAL_WITHDRAWAL_REJECTED'
            : 'PROFIT_WITHDRAWAL_REJECTED',
        targetUid: withdrawal.uid,
        targetLabel: withdrawal.userName || withdrawal.userEmail,
        details:
          withdrawal.type === 'manual_capital'
            ? `Rejected Package #${withdrawal.packageNumber} capital withdrawal: ${note}`
            : `Rejected ${withdrawal.source === 'mlm_commission' ? 'Referral Commission' : 'Trading Profit'} payout (refunded to Income Wallet): ${note}`,
        amountUsd: withdrawal.amountUsd,
      });
      void dispatchNotificationEvent({
        eventType: 'withdrawal_rejected',
        userEmail: withdrawal.userEmail,
        userName: withdrawal.userName || withdrawal.userEmail,
        amountUsd: withdrawal.amountUsd,
        network: withdrawal.network,
        destinationAddress: withdrawal.destinationAddress,
        reason: note,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${withdrawal.id}`);
    }
  };

  const updateWithdrawalNote = async (
    withdrawalId: string,
    adminNote: string,
    payoutTxHash?: string
  ) => {
    const cleanNote = adminNote.trim().slice(0, 300);
    const patch: Record<string, unknown> = {
      adminNote: cleanNote,
      updatedAt: serverTimestamp(),
    };
    if (payoutTxHash !== undefined) {
      patch.payoutTxHash = payoutTxHash.trim().slice(0, 160);
    }
    try {
      await updateDoc(doc(db, 'withdrawals', withdrawalId), patch);
      await recordAdminAudit({
        action: 'WITHDRAWAL_NOTE_UPDATED',
        targetUid: '',
        targetLabel: withdrawalId,
        details: `Updated payout TXID / reference: ${payoutTxHash?.trim() || cleanNote || '(cleared)'}`,
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
    }
  };

  const giftMentorAccount = async (params: {
    targetUid: string;
    giftedCapital: number;
    dailyPercent: number;
    aiMode: string;
  }) => {
    const giftAmount = Number(params.giftedCapital);
    if (giftAmount <= 0) throw new Error('Gifted capital must be greater than $0.');
    const invId = makeId('mentor_inv');
    let targetLabel = params.targetUid;

    let targetHandle = '';

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', params.targetUid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Target user not found.');
        const cur = userSnap.data() as UserProfile;
        targetLabel = `${cur.fullName} (${cur.handle})`;
        targetHandle = (cur.handle || '').trim();

        const multiplier = Math.max(1, Number(platformConfig.mentorConfig?.volumeMultiplier) || 4);
        const nextGifted = Number(((cur.mentorGiftedCapital || 0) + giftAmount).toFixed(2));
        const nextRequired = Number((nextGifted * multiplier).toFixed(2));

        tx.update(userRef, {
          isMentor: true,
          mentorGiftedCapital: nextGifted,
          mentorRequiredVolume: nextRequired,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'investments', invId), {
          uid: params.targetUid,
          packageNumber: 700 + Math.floor(Math.random() * 200),
          packageId: 'mentor_gifted',
          packageName: 'Mentor Gifted Vault',
          capital: giftAmount,
          dailyPercent: Number(params.dailyPercent) || 2.0,
          aiMode: params.aiMode || 'AI Mentor Institutional Desk',
          totalProfitDays: platformConfig.totalProfitDays,
          capitalLockDays: platformConfig.totalProfitDays,
          minClaimDays: resolveMinClaimDays({ packageId: 'mentor_gifted' }),
          isMentorGifted: true,
          claimedProfit: 0,
          status: 'active',
          startedAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      if (targetHandle && /^[a-zA-Z0-9_-]{1,32}$/.test(targetHandle)) {
        void updateDoc(doc(db, 'handles', targetHandle), { isMentor: true }).catch(() => {
          // Non-blocking public mentor flag sync
        });
      }
      const targetCustomCode = (
        (await getDoc(doc(db, 'users', params.targetUid)).catch(() => null))?.data() as
          | UserProfile
          | undefined
      )?.referralCode?.trim().toUpperCase();
      if (
        targetCustomCode &&
        targetCustomCode !== targetHandle.toUpperCase() &&
        /^[a-zA-Z0-9_-]{1,32}$/.test(targetCustomCode)
      ) {
        void updateDoc(doc(db, 'handles', targetCustomCode), { isMentor: true }).catch(() => {
          // Non-blocking custom referral code mentor flag sync
        });
      }
      await recordAdminAudit({
        action: 'MENTOR_GIFTED',
        targetUid: params.targetUid,
        targetLabel,
        details: `Gifted $${giftAmount.toFixed(2)} mentor vault (${Number(params.dailyPercent) || 2}%/day)`,
        amountUsd: giftAmount,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${params.targetUid}`);
    }
  };

  const revokeMentorAccess = async (targetUid: string) => {
    let targetLabel = targetUid;
    try {
      const userRef = doc(db, 'users', targetUid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) throw new Error('Target user not found.');
      const cur = userSnap.data() as UserProfile;
      targetLabel = `${cur.fullName} (${cur.handle})`;
      await setDoc(
        userRef,
        {
          isMentor: false,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      const curHandle = (cur.handle || '').trim();
      if (curHandle && /^[a-zA-Z0-9_-]{1,32}$/.test(curHandle)) {
        void updateDoc(doc(db, 'handles', curHandle), { isMentor: false }).catch(() => {
          // Non-blocking public mentor flag sync
        });
      }
      const curCustomCode = (cur.referralCode || '').trim().toUpperCase();
      if (
        curCustomCode &&
        curCustomCode !== curHandle.toUpperCase() &&
        /^[a-zA-Z0-9_-]{1,32}$/.test(curCustomCode)
      ) {
        void updateDoc(doc(db, 'handles', curCustomCode), { isMentor: false }).catch(() => {
          // Non-blocking custom referral code mentor flag sync
        });
      }
      await recordAdminAudit({
        action: 'MENTOR_REVOKED',
        targetUid,
        targetLabel,
        details: 'Revoked Mentor account access (Mentor options hidden from client dashboard)',
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const giftUserDepositWallet = async (params: {
    targetUid: string;
    amountUsd: number;
    note?: string;
  }) => {
    if (!authUser || !authUser.emailVerified || !isAdminUser) {
      throw new Error('Super Admin authorization required.');
    }
    const amount = Number(Number(params.amountUsd).toFixed(2));
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) {
      throw new Error('Gift amount must be between $0.01 and $10,000,000.');
    }
    const cleanNote =
      (params.note || '').trim().slice(0, 300) ||
      'Super Admin Deposit Wallet Gift — ready for AI Trading package activation';
    const notifId = makeId('gift_ntf');
    const giftCode = `GIFT-${Math.floor(100000 + Math.random() * 900000)}`;
    let targetLabel = params.targetUid;
    let nextBal = 0;

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', params.targetUid);
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('Target user not found.');
        const cur = snap.data() as UserProfile;
        targetLabel = `${cur.fullName} (@${cur.handle})`;
        nextBal = Number(((cur.usdBalance || 0) + amount).toFixed(2));

        tx.update(userRef, {
          usdBalance: nextBal,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', params.targetUid, 'notifications', notifId), {
          uid: params.targetUid,
          type: 'deposit_gift',
          ticketId: notifId,
          ticketNumber: giftCode,
          recipientEmail: (cur.email || 'client@alphatradex.pro').slice(0, 254),
          senderName: `${platformConfig.companyName || 'AlphaTradex'} Admin Desk`.slice(0, 120),
          title: `+$${amount.toFixed(2)} Deposit Wallet Gift Credited`.slice(0, 160),
          emailSubject: `Deposit Wallet Gift Credited: +$${amount.toFixed(2)} USD`.slice(0, 200),
          message: `You received a $${amount.toFixed(2)} USD gift directly in your Deposit Wallet (New Balance: $${nextBal.toFixed(2)}). You can immediately use these funds to activate any AI Trading package or open an Ultra Pro Account. Note: ${cleanNote}`.slice(0, 2500),
          category: 'deposit',
          priority: 'high',
          estimatedResponseTime: 'Instant Credit',
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      await recordAdminAudit({
        action: 'DEPOSIT_WALLET_GIFTED',
        targetUid: params.targetUid,
        targetLabel,
        details: `Gifted +$${amount.toFixed(2)} to Deposit Wallet (New: $${nextBal.toFixed(2)}) · ${cleanNote}`,
        amountUsd: amount,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${params.targetUid}`);
    }
  };

  const adminSetUltraProStatus = async (targetUid: string, active: boolean) => {
    if (!authUser || !authUser.emailVerified || !isAdminUser) {
      throw new Error('Super Admin authorization required.');
    }
    let targetLabel = targetUid;
    try {
      const userRef = doc(db, 'users', targetUid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) throw new Error('Target user not found.');
      const cur = snap.data() as UserProfile;
      targetLabel = `${cur.fullName} (@${cur.handle})`;
      await updateDoc(userRef, {
        ultraProAccountActive: active,
        ultraProActivatedAtMs: active ? Date.now() : 0,
        tradingBalance: Number((cur.tradingBalance || 0).toFixed(2)),
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: active ? 'ULTRA_PRO_ACTIVATED_BY_ADMIN' : 'ULTRA_PRO_REVOKED_BY_ADMIN',
        targetUid,
        targetLabel,
        details: active
          ? 'Super Admin activated Ultra Pro Trading Account & unlocked Direct Deposit-to-Trading Wallet transfers'
          : 'Super Admin revoked Ultra Pro Trading Account access',
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const adjustUserBalance = async (params: {
    targetUid: string;
    wallet: 'usdBalance' | 'profitBalance' | 'tradingBalance';
    mode: 'credit' | 'debit';
    amountUsd: number;
    reason: string;
  }) => {
    const amount = Number(Number(params.amountUsd).toFixed(2));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Adjustment amount must be greater than $0.00.');
    }
    const cleanReason = params.reason.trim().slice(0, 300) || 'Admin manual balance adjustment';
    const walletLabel =
      params.wallet === 'usdBalance'
        ? 'Deposit Wallet'
        : params.wallet === 'tradingBalance'
        ? 'Trading Wallet'
        : 'Income Wallet';
    let targetLabel = params.targetUid;
    let nextBal = 0;

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', params.targetUid);
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('Client account not found.');
        const cur = snap.data() as UserProfile;
        targetLabel = `${cur.fullName} (${cur.handle})`;
        const prevBal = Number(cur[params.wallet] || 0);
        if (params.mode === 'debit' && prevBal < amount) {
          throw new Error(
            `Cannot debit $${amount.toFixed(2)}; current ${walletLabel} balance is $${prevBal.toFixed(2)}.`
          );
        }
        nextBal =
          params.mode === 'credit'
            ? Number((prevBal + amount).toFixed(2))
            : Number(Math.max(0, prevBal - amount).toFixed(2));
        tx.update(userRef, {
          [params.wallet]: nextBal,
          updatedAt: serverTimestamp(),
        });
      });

      await recordAdminAudit({
        action: params.mode === 'credit' ? 'BALANCE_CREDITED' : 'BALANCE_DEBITED',
        targetUid: params.targetUid,
        targetLabel,
        details: `${params.mode === 'credit' ? 'Credited +' : 'Debited -'}$${amount.toFixed(2)} on ${walletLabel} (New: $${nextBal.toFixed(2)}) · ${cleanReason}`,
        amountUsd: params.mode === 'credit' ? amount : -amount,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${params.targetUid}`);
    }
  };

  const setUserSuspension = async (targetUid: string, suspended: boolean, reason: string) => {
    const cleanReason = suspended
      ? reason.trim().slice(0, 300) || 'Account frozen by administration for compliance review.'
      : '';
    try {
      const userRef = doc(db, 'users', targetUid);
      const snap = await getDoc(userRef);
      const targetUser = snap.exists() ? (snap.data() as UserProfile) : null;
      await updateDoc(userRef, {
        suspended,
        suspensionReason: cleanReason,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: suspended ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_UNFROZEN',
        targetUid,
        targetLabel: targetUser ? `${targetUser.fullName} (${targetUser.handle})` : targetUid,
        details: suspended ? `Account suspended: ${cleanReason}` : 'Account suspension lifted',
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  // =========================================================================
  // Live Support Chat & Complaint Tickets
  // =========================================================================
  const sendClientSupportMessage = async (text: string, topicTag = '') => {
    if (!authUser || !userProfile) throw new Error('Sign in to send a live support message.');
    const cleanText = text.trim().slice(0, 2000);
    if (!cleanText) throw new Error('Please type a message or select a suggestion.');
    const cleanTag = topicTag.trim().slice(0, 80);
    const uid = authUser.uid;
    const threadRef = doc(db, 'supportChats', uid);
    const msgId = makeId('msg');
    const msgRef = doc(db, 'supportChats', uid, 'messages', msgId);

    try {
      const threadSnap = await getDoc(threadRef);
      if (!threadSnap.exists()) {
        await setDoc(threadRef, {
          uid,
          userName: (userProfile.fullName || 'Vault Client').slice(0, 120),
          userEmail: (userProfile.email || authUser.email || 'client@alphatrdx.com').slice(0, 254),
          userHandle: (userProfile.handle || 'CLIENT').slice(0, 32),
          status: 'open',
          lastMessage: cleanText.slice(0, 500),
          lastSender: 'client',
          unreadByAdmin: 1,
          unreadByClient: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const cur = threadSnap.data() as SupportChatThread;
        await updateDoc(threadRef, {
          lastMessage: cleanText.slice(0, 500),
          lastSender: 'client',
          status: 'open',
          unreadByAdmin: Math.min(9999, Number(cur.unreadByAdmin || 0) + 1),
          unreadByClient: 0,
          updatedAt: serverTimestamp(),
        });
      }

      await setDoc(msgRef, {
        uid,
        senderUid: uid,
        senderRole: 'client',
        senderName: (userProfile.fullName || 'Vault Client').slice(0, 120),
        text: cleanText,
        topicTag: cleanTag,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supportChats/${uid}`);
    }
  };

  const markClientChatRead = async () => {
    if (!authUser || !supportChatThread || supportChatThread.unreadByClient <= 0) return;
    const uid = authUser.uid;
    try {
      await updateDoc(doc(db, 'supportChats', uid), {
        unreadByClient: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportChats/${uid}`);
    }
  };

  const resolveTicketSla = (priority: SupportTicketPriority): string => {
    const cfg = platformConfig.supportAutoResponder || DEFAULT_SUPPORT_AUTO_RESPONDER;
    if (priority === 'urgent') return cfg.slaUrgent || DEFAULT_SUPPORT_AUTO_RESPONDER.slaUrgent;
    if (priority === 'high') return cfg.slaHigh || DEFAULT_SUPPORT_AUTO_RESPONDER.slaHigh;
    if (priority === 'low') return cfg.slaLow || DEFAULT_SUPPORT_AUTO_RESPONDER.slaLow;
    return cfg.slaMedium || DEFAULT_SUPPORT_AUTO_RESPONDER.slaMedium;
  };

  const renderAutoResponseTemplate = (
    template: string,
    vars: {
      ticketNumber: string;
      userName: string;
      subject: string;
      category: string;
      priority: string;
      referenceId: string;
      sla: string;
      companyName: string;
    }
  ): string => {
    const referenceLine = vars.referenceId ? ` · Ref: ${vars.referenceId}` : '';
    return template
      .replace(/\{\{ticketNumber\}\}/g, vars.ticketNumber)
      .replace(/\{\{userName\}\}/g, vars.userName)
      .replace(/\{\{subject\}\}/g, vars.subject)
      .replace(/\{\{category\}\}/g, vars.category)
      .replace(/\{\{priority\}\}/g, vars.priority)
      .replace(/\{\{referenceId\}\}/g, vars.referenceId || 'N/A')
      .replace(/\{\{referenceLine\}\}/g, referenceLine)
      .replace(/\{\{sla\}\}/g, vars.sla)
      .replace(/\{\{companyName\}\}/g, vars.companyName);
  };

  const createSupportTicket = async (params: {
    category: SupportTicketCategory;
    priority: SupportTicketPriority;
    subject: string;
    description: string;
    referenceId?: string;
  }): Promise<TicketConfirmationReceipt> => {
    if (!authUser || !userProfile) throw new Error('Sign in to submit a complaint ticket.');
    const cleanSubject = params.subject.trim().slice(0, 140);
    const cleanDesc = params.description.trim().slice(0, 2500);
    const cleanRef = (params.referenceId || '').trim().slice(0, 120);
    if (cleanSubject.length < 3) throw new Error('Ticket subject must be at least 3 characters.');
    if (cleanDesc.length < 5) throw new Error('Please describe your issue in at least 5 characters.');

    const ticketId = makeId('tkt');
    const notificationId = makeId('notif');
    const ticketNumber = `TKT-${Date.now().toString().slice(-6)}`;
    const recipientEmail = (
      userProfile.email ||
      authUser.email ||
      'client@alphatrdx.com'
    ).slice(0, 254);
    const cleanUserName = (userProfile.fullName || 'Vault Client').slice(0, 120);
    const cleanHandle = (userProfile.handle || 'CLIENT').slice(0, 32);

    const autoCfg = platformConfig.supportAutoResponder || DEFAULT_SUPPORT_AUTO_RESPONDER;
    const estimatedResponseTime = resolveTicketSla(params.priority).slice(0, 80);
    const senderName = (
      autoCfg.senderName ||
      `${platformConfig.companyName || 'Alphatrdx.com'} Support Desk`
    ).slice(0, 120);

    const templateVars = {
      ticketNumber,
      userName: cleanUserName,
      subject: cleanSubject,
      category: params.category.toUpperCase(),
      priority: params.priority.toUpperCase(),
      referenceId: cleanRef,
      sla: estimatedResponseTime,
      companyName: platformConfig.companyName || 'Alphatrdx.com',
    };

    const emailSubject = renderAutoResponseTemplate(
      autoCfg.subjectTemplate || DEFAULT_SUPPORT_AUTO_RESPONDER.subjectTemplate,
      templateVars
    ).slice(0, 200);
    const autoAckMessage = renderAutoResponseTemplate(
      autoCfg.bodyTemplate || DEFAULT_SUPPORT_AUTO_RESPONDER.bodyTemplate,
      templateVars
    ).slice(0, 2000);

    try {
      const batch = writeBatch(db);
      const ticketRef = doc(db, 'supportTickets', ticketId);
      batch.set(ticketRef, {
        uid: authUser.uid,
        userName: cleanUserName,
        userEmail: recipientEmail,
        userHandle: cleanHandle,
        ticketNumber,
        category: params.category,
        priority: params.priority,
        subject: cleanSubject,
        description: cleanDesc,
        referenceId: cleanRef,
        status: 'open',
        adminReply: '',
        resolvedBy: '',
        autoAckMessage,
        estimatedResponseTime,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (autoCfg.enabled !== false) {
        const notifRef = doc(db, 'users', authUser.uid, 'notifications', notificationId);
        batch.set(notifRef, {
          uid: authUser.uid,
          type: 'ticket_received',
          ticketId,
          ticketNumber,
          recipientEmail,
          senderName,
          title: `Ticket ${ticketNumber} Received — Confirmation Sent`.slice(0, 160),
          emailSubject,
          message: autoAckMessage,
          category: params.category,
          priority: params.priority,
          estimatedResponseTime,
          read: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      return {
        ticketId,
        ticketNumber,
        notificationId: autoCfg.enabled !== false ? notificationId : '',
        recipientEmail,
        senderName,
        emailSubject,
        message: autoAckMessage,
        category: params.category,
        priority: params.priority,
        subject: cleanSubject,
        referenceId: cleanRef,
        estimatedResponseTime,
        sentAtIso: new Date().toISOString(),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `supportTickets/${ticketId}`);
    }
  };

  const markNotificationRead = async (notificationId: string) => {
    if (!authUser) return;
    try {
      await updateDoc(doc(db, 'users', authUser.uid, 'notifications', notificationId), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `users/${authUser.uid}/notifications/${notificationId}`
      );
    }
  };

  const markAllNotificationsRead = async () => {
    if (!authUser) return;
    const unread = userNotifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const n of unread) {
        batch.update(doc(db, 'users', authUser.uid, 'notifications', n.id), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}/notifications`);
    }
  };

  const sendAdminSupportReply = async (
    targetUser: { uid: string; fullName: string; email: string; handle: string },
    text: string
  ) => {
    if (!authUser) throw new Error('Admin session required.');
    const cleanText = text.trim().slice(0, 2000);
    if (!cleanText) throw new Error('Reply message cannot be empty.');
    const targetUid = targetUser.uid;
    const threadRef = doc(db, 'supportChats', targetUid);
    const msgId = makeId('msg');
    const msgRef = doc(db, 'supportChats', targetUid, 'messages', msgId);

    try {
      const snap = await getDoc(threadRef);
      if (!snap.exists()) {
        await setDoc(threadRef, {
          uid: targetUid,
          userName: (targetUser.fullName || 'Vault Client').slice(0, 120),
          userEmail: (targetUser.email || 'client@alphatrdx.com').slice(0, 254),
          userHandle: (targetUser.handle || 'CLIENT').slice(0, 32),
          status: 'open',
          lastMessage: cleanText.slice(0, 500),
          lastSender: 'admin',
          unreadByAdmin: 0,
          unreadByClient: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const cur = snap.data() as SupportChatThread;
        await updateDoc(threadRef, {
          lastMessage: cleanText.slice(0, 500),
          lastSender: 'admin',
          unreadByAdmin: 0,
          unreadByClient: Math.min(9999, Number(cur.unreadByClient || 0) + 1),
          updatedAt: serverTimestamp(),
        });
      }

      await setDoc(msgRef, {
        uid: targetUid,
        senderUid: authUser.uid,
        senderRole: 'admin',
        senderName: 'Support Desk',
        text: cleanText,
        topicTag: '',
        createdAt: serverTimestamp(),
      });

      await recordAdminAudit({
        action: 'LIVE_CHAT_REPLIED',
        targetUid,
        targetLabel: `${targetUser.fullName} (${targetUser.handle})`,
        details: cleanText.slice(0, 220),
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `supportChats/${targetUid}`);
    }
  };

  const markAdminChatRead = async (targetUid: string) => {
    try {
      await updateDoc(doc(db, 'supportChats', targetUid), {
        unreadByAdmin: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportChats/${targetUid}`);
    }
  };

  const setSupportChatStatus = async (targetUid: string, status: 'open' | 'resolved') => {
    try {
      await updateDoc(doc(db, 'supportChats', targetUid), {
        status,
        unreadByAdmin: 0,
        updatedAt: serverTimestamp(),
      });
      await recordAdminAudit({
        action: status === 'resolved' ? 'CHAT_RESOLVED' : 'CHAT_REOPENED',
        targetUid,
        targetLabel: targetUid,
        details: `Support chat thread marked as ${status}`,
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportChats/${targetUid}`);
    }
  };

  const updateSupportTicket = async (
    ticketId: string,
    params: { status: SupportTicketStatus; adminReply: string }
  ) => {
    if (!authUser) throw new Error('Admin session required.');
    const cleanReply = params.adminReply.trim().slice(0, 2000);
    const ticketRef = doc(db, 'supportTickets', ticketId);
    try {
      const snap = await getDoc(ticketRef);
      if (!snap.exists()) throw new Error('Support ticket not found.');
      const tkt = snap.data() as SupportTicket;
      await updateDoc(ticketRef, {
        status: params.status,
        adminReply: cleanReply,
        resolvedBy:
          params.status === 'resolved' || params.status === 'closed'
            ? (authUser.email || SUPER_ADMIN_EMAIL).slice(0, 120)
            : tkt.resolvedBy || '',
        updatedAt: serverTimestamp(),
      });

      const autoCfg = platformConfig.supportAutoResponder || DEFAULT_SUPPORT_AUTO_RESPONDER;
      if (autoCfg.notifyOnStatusChange !== false && tkt.uid) {
        const statusLabel =
          params.status === 'in_progress'
            ? 'In Progress'
            : params.status === 'resolved' || params.status === 'closed'
            ? 'Resolved'
            : 'Pending';
        const notifId = makeId('notif');
        const senderName = (
          autoCfg.senderName ||
          `${platformConfig.companyName || 'Alphatrdx.com'} Support Desk`
        ).slice(0, 120);
        const bodyLines = [
          `Hello ${tkt.userName || 'Vault Client'},`,
          '',
          `Your support ticket ${tkt.ticketNumber} ("${tkt.subject}") has been updated to: ${statusLabel}.`,
          cleanReply
            ? `\nOfficial Support Desk Response:\n${cleanReply}`
            : '\nA support specialist has updated your ticket stage. Open Track Ticket in your dashboard for live progress.',
          '',
          `Regards,\n${platformConfig.companyName || 'Alphatrdx.com'} Client Support Desk`,
        ];
        try {
          await setDoc(doc(db, 'users', tkt.uid, 'notifications', notifId), {
            uid: tkt.uid,
            type: 'ticket_status_update',
            ticketId,
            ticketNumber: tkt.ticketNumber,
            recipientEmail: (tkt.userEmail || 'client@alphatrdx.com').slice(0, 254),
            senderName,
            title: `Ticket ${tkt.ticketNumber} Updated: ${statusLabel}`.slice(0, 160),
            emailSubject: `Ticket Update [${tkt.ticketNumber}]: Status is now ${statusLabel}`.slice(
              0,
              200
            ),
            message: bodyLines.join('\n').slice(0, 2500),
            category: tkt.category || 'other',
            priority: tkt.priority || 'medium',
            estimatedResponseTime: tkt.estimatedResponseTime || resolveTicketSla(tkt.priority),
            read: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (notifErr) {
          console.warn(
            'Status notification delivery skipped:',
            notifErr instanceof Error ? notifErr.message : String(notifErr)
          );
        }
      }

      await recordAdminAudit({
        action: 'TICKET_UPDATED',
        targetUid: tkt.uid,
        targetLabel: `${tkt.ticketNumber} · ${tkt.userName}`,
        details: `Status=${params.status} · Reply: ${cleanReply.slice(0, 200) || '(no reply text)'}`,
        amountUsd: 0,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticketId}`);
    }
  };

  // --- Security Whitelist & Engagement Missions ---
  const toggleWhitelistStrictMode = async (enabled: boolean) => {
    if (!authUser) throw new Error('Authentication required.');
    try {
      await updateDoc(doc(db, 'users', authUser.uid), {
        whitelistStrictMode: Boolean(enabled),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const toggleWhitelist24hLock = async (enabled: boolean) => {
    if (!authUser) throw new Error('Authentication required.');
    try {
      await updateDoc(doc(db, 'users', authUser.uid), {
        whitelist24hLockEnabled: Boolean(enabled),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const addWhitelistedWallet = async (params: {
    label: string;
    network: 'BEP20' | 'POLYGON' | 'TRC20' | 'ERC20';
    address: string;
    verifiedViaOtp: boolean;
  }) => {
    if (!authUser) throw new Error('Authentication required.');
    const cleanLabel = params.label.trim().slice(0, 80);
    const cleanAddr = params.address.trim().slice(0, 160);
    if (!cleanLabel || !cleanAddr) {
      throw new Error('Wallet label and destination address are required.');
    }
    const nowMs = Date.now();
    const unlockAtMs = params.verifiedViaOtp ? nowMs : nowMs + 24 * 60 * 60 * 1000;
    const wlId = makeId('wl');
    try {
      await setDoc(doc(db, 'users', authUser.uid, 'whitelistedWallets', wlId), {
        uid: authUser.uid,
        label: cleanLabel,
        network: params.network,
        address: cleanAddr,
        verifiedViaOtp: Boolean(params.verifiedViaOtp),
        createdAtMs: nowMs,
        unlockAtMs,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `users/${authUser.uid}/whitelistedWallets/${wlId}`
      );
    }
  };

  const removeWhitelistedWallet = async (walletId: string) => {
    if (!authUser) throw new Error('Authentication required.');
    try {
      await deleteDoc(doc(db, 'users', authUser.uid, 'whitelistedWallets', walletId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `users/${authUser.uid}/whitelistedWallets/${walletId}`
      );
    }
  };

  const claimDailyCheckIn = async (): Promise<{ streak: number; xpEarned: number }> => {
    if (!authUser) throw new Error('Authentication required.');
    const todayKey = getTodayDayKey();
    const yesterdayKey = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const missionRef = doc(db, 'userMissions', authUser.uid);

    let result = { streak: 1, xpEarned: 25 };
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(missionRef);
        const cur: UserMissionProfile = snap.exists()
          ? (snap.data() as UserMissionProfile)
          : {
              uid: authUser.uid,
              currentStreak: 0,
              longestStreak: 0,
              lastCheckInDayKey: '',
              totalCheckIns: 0,
              totalXp: 0,
              claimedMissionIds: [],
              badges: [],
            };

        if (cur.lastCheckInDayKey === todayKey) {
          throw new Error('You have already claimed today’s daily check-in reward. Come back tomorrow!');
        }

        const continued = cur.lastCheckInDayKey === yesterdayKey;
        const nextStreak = continued ? cur.currentStreak + 1 : 1;
        const cycleDay = ((nextStreak - 1) % 7) + 1;
        const xpEarned = cycleDay === 7 ? 100 : 25 + (cycleDay - 1) * 5;
        const nextLongest = Math.max(cur.longestStreak || 0, nextStreak);
        const nextBadges = Array.from(
          new Set([
            ...(Array.isArray(cur.badges) ? cur.badges : []),
            ...(nextStreak >= 7 ? ['7-Day Streak'] : []),
          ])
        ).slice(0, 30);

        tx.set(missionRef, {
          uid: authUser.uid,
          currentStreak: nextStreak,
          longestStreak: nextLongest,
          lastCheckInDayKey: todayKey,
          totalCheckIns: Math.min(3650, (cur.totalCheckIns || 0) + 1),
          totalXp: Math.min(1000000, (cur.totalXp || 0) + xpEarned),
          claimedMissionIds: Array.isArray(cur.claimedMissionIds) ? cur.claimedMissionIds.slice(0, 30) : [],
          badges: nextBadges,
          updatedAt: serverTimestamp(),
        });
        result = { streak: nextStreak, xpEarned };
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes('already claimed')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `userMissions/${authUser.uid}`);
    }
    return result;
  };

  const claimMissionReward = async (missionId: string, xpReward: number, badgeName: string) => {
    if (!authUser) throw new Error('Authentication required.');
    const cleanMissionId = missionId.trim().slice(0, 64);
    const cleanBadge = badgeName.trim().slice(0, 64);
    const safeXp = Math.max(10, Math.min(5000, Math.round(Number(xpReward) || 50)));
    const missionRef = doc(db, 'userMissions', authUser.uid);

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(missionRef);
        const cur: UserMissionProfile = snap.exists()
          ? (snap.data() as UserMissionProfile)
          : {
              uid: authUser.uid,
              currentStreak: 0,
              longestStreak: 0,
              lastCheckInDayKey: '',
              totalCheckIns: 0,
              totalXp: 0,
              claimedMissionIds: [],
              badges: [],
            };

        const existingClaimed = Array.isArray(cur.claimedMissionIds) ? cur.claimedMissionIds : [];
        if (existingClaimed.includes(cleanMissionId)) {
          throw new Error('This mission reward has already been claimed.');
        }

        const nextClaimed = [...existingClaimed, cleanMissionId].slice(0, 30);
        const nextBadges = Array.from(
          new Set([...(Array.isArray(cur.badges) ? cur.badges : []), cleanBadge])
        ).slice(0, 30);

        tx.set(missionRef, {
          uid: authUser.uid,
          currentStreak: cur.currentStreak || 0,
          longestStreak: Math.max(cur.longestStreak || 0, cur.currentStreak || 0),
          lastCheckInDayKey: cur.lastCheckInDayKey || '',
          totalCheckIns: cur.totalCheckIns || 0,
          totalXp: Math.min(1000000, (cur.totalXp || 0) + safeXp),
          claimedMissionIds: nextClaimed,
          badges: nextBadges,
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes('already been claimed')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `userMissions/${authUser.uid}`);
    }
  };

  // =========================================================================
  // Auto-Reinvest / Compounding Rules, Live Price Alerts & Promo Vouchers
  // =========================================================================

  const saveAutoCompoundConfig = async (cfg: AutoCompoundConfig) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const thresholdUsd = Math.max(10, Math.min(1000000, Number(Number(cfg.thresholdUsd || 100).toFixed(2))));
    const sanitized: AutoCompoundConfig = {
      enabled: Boolean(cfg.enabled),
      mode: cfg.mode === 'auto_activate_package' ? 'auto_activate_package' : 'route_to_deposit',
      thresholdUsd,
      targetPackageId: String(cfg.targetPackageId || platformConfig.packages[0]?.id || '').trim().slice(0, 64),
      autoClaimOnThreshold: Boolean(cfg.autoClaimOnThreshold),
      lastExecutedAtMs: Math.max(0, Number(cfg.lastExecutedAtMs ?? userProfile.autoCompoundConfig?.lastExecutedAtMs ?? 0)),
      totalAutoCompoundedUsd: Math.max(
        0,
        Number(cfg.totalAutoCompoundedUsd ?? userProfile.autoCompoundConfig?.totalAutoCompoundedUsd ?? 0)
      ),
      executionsCount: Math.max(
        0,
        Math.floor(Number(cfg.executionsCount ?? userProfile.autoCompoundConfig?.executionsCount ?? 0))
      ),
    };
    try {
      await updateDoc(doc(db, 'users', authUser.uid), {
        autoCompoundConfig: sanitized,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}`);
    }
  };

  const executeAutoCompoundNow = async (): Promise<{
    claimedUsd: number;
    amountCompoundedUsd: number;
    actionSummary: string;
  }> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    const cfg = userProfile.autoCompoundConfig;
    if (!cfg || !cfg.enabled) {
      throw new Error('Enable Auto-Reinvest rules first before running a compounding cycle.');
    }

    let claimedUsd = 0;
    const hasPurchasedPackage =
      investments.some((i) => !i.isMentorGifted) || boosterNodes.length > 0;
    if (cfg.autoClaimOnThreshold) {
      for (const inv of investments) {
        if (inv.status !== 'active') continue;
        const eligibility = evaluateProfitClaimEligibility({
          investment: inv,
          globalPaused: platformConfig.globalPaused,
          hasPurchasedPackage,
          packages: platformConfig.packages,
          boosterTiers: platformConfig.boosterConfig?.tiers,
        });
        if (eligibility.eligible && eligibility.claimableAmount >= 0.01) {
          const got = await claimInvestmentProfit(inv);
          claimedUsd = Number((claimedUsd + got).toFixed(2));
        }
      }
    }

    const latestSnap = await getDoc(doc(db, 'users', authUser.uid));
    const latestProfile = (latestSnap.exists() ? latestSnap.data() : userProfile) as UserProfile;
    const availIncome = Number(latestProfile.profitBalance || 0);
    const threshold = Math.max(10, Number(cfg.thresholdUsd || 100));

    let amountCompoundedUsd = 0;
    let actionSummary = '';

    if (cfg.mode === 'route_to_deposit') {
      if (availIncome < threshold) {
        throw new Error(
          `Income Wallet ($${availIncome.toFixed(2)}) has not reached your $${threshold.toFixed(2)} auto-reinvest threshold yet${
            claimedUsd > 0 ? ` (claimed +$${claimedUsd.toFixed(2)} into Income Wallet)` : ''
          }.`
        );
      }
      const transferAmt = Number(availIncome.toFixed(2));
      await transferIncomeToDepositWallet(transferAmt);
      amountCompoundedUsd = transferAmt;
      actionSummary = `Routed $${transferAmt.toFixed(2)} from Income Wallet to Deposit Wallet.`;
    } else {
      const targetPkg =
        platformConfig.packages.find((p) => p.id === cfg.targetPackageId) ||
        platformConfig.packages[0];
      if (!targetPkg) {
        throw new Error('No valid target AI package is configured for Auto-Reinvest.');
      }
      const requiredUsd = Math.max(threshold, targetPkg.capital);
      if (availIncome < requiredUsd) {
        throw new Error(
          `Income Wallet ($${availIncome.toFixed(2)}) needs at least $${requiredUsd.toFixed(2)} to auto-activate ${targetPkg.name}${
            claimedUsd > 0 ? ` (claimed +$${claimedUsd.toFixed(2)} into Income Wallet)` : ''
          }.`
        );
      }
      await activatePackage(targetPkg, 'income_wallet');
      amountCompoundedUsd = targetPkg.capital;
      actionSummary = `Auto-activated ${targetPkg.name} ($${targetPkg.capital.toLocaleString()}) directly from Income Wallet.`;
    }

    const nextCfg: AutoCompoundConfig = {
      ...cfg,
      lastExecutedAtMs: Date.now(),
      totalAutoCompoundedUsd: Number(
        ((cfg.totalAutoCompoundedUsd || 0) + amountCompoundedUsd).toFixed(2)
      ),
      executionsCount: (cfg.executionsCount || 0) + 1,
    };
    await updateDoc(doc(db, 'users', authUser.uid), {
      autoCompoundConfig: nextCfg,
      updatedAt: serverTimestamp(),
    });

    return { claimedUsd, amountCompoundedUsd, actionSummary };
  };

  const createPriceAlert = async (params: {
    symbol: PriceAlertSymbol;
    condition: PriceAlertCondition;
    targetPrice: number;
    notifyEmail: boolean;
    notifyInApp: boolean;
    note?: string;
  }) => {
    if (!authUser) throw new Error('Authentication required.');
    const targetPrice = Number(params.targetPrice);
    if (!Number.isFinite(targetPrice) || targetPrice <= 0 || targetPrice > 100_000_000) {
      throw new Error('Enter a valid positive target price.');
    }
    const alertId = makeId('pal');
    try {
      await setDoc(doc(db, 'users', authUser.uid, 'priceAlerts', alertId), {
        uid: authUser.uid,
        symbol: params.symbol,
        condition: params.condition === 'below' ? 'below' : 'above',
        targetPrice,
        notifyEmail: Boolean(params.notifyEmail),
        notifyInApp: Boolean(params.notifyInApp),
        status: 'active' as PriceAlertStatus,
        triggeredPrice: 0,
        triggeredAtMs: 0,
        emailSent: false,
        note: String(params.note || '').trim().slice(0, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${authUser.uid}/priceAlerts/${alertId}`);
    }
  };

  const updatePriceAlert = async (
    alertId: string,
    patch: Partial<
      Pick<
        PriceAlert,
        | 'condition'
        | 'targetPrice'
        | 'notifyEmail'
        | 'notifyInApp'
        | 'status'
        | 'triggeredPrice'
        | 'triggeredAtMs'
        | 'emailSent'
        | 'note'
      >
    >
  ) => {
    if (!authUser) throw new Error('Authentication required.');
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.condition !== undefined) cleanPatch.condition = patch.condition;
    if (patch.targetPrice !== undefined) cleanPatch.targetPrice = Number(patch.targetPrice);
    if (patch.notifyEmail !== undefined) cleanPatch.notifyEmail = Boolean(patch.notifyEmail);
    if (patch.notifyInApp !== undefined) cleanPatch.notifyInApp = Boolean(patch.notifyInApp);
    if (patch.status !== undefined) cleanPatch.status = patch.status;
    if (patch.triggeredPrice !== undefined) cleanPatch.triggeredPrice = Number(patch.triggeredPrice);
    if (patch.triggeredAtMs !== undefined) cleanPatch.triggeredAtMs = Number(patch.triggeredAtMs);
    if (patch.emailSent !== undefined) cleanPatch.emailSent = Boolean(patch.emailSent);
    if (patch.note !== undefined) cleanPatch.note = String(patch.note).trim().slice(0, 160);
    try {
      await updateDoc(doc(db, 'users', authUser.uid, 'priceAlerts', alertId), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${authUser.uid}/priceAlerts/${alertId}`);
    }
  };

  const deletePriceAlert = async (alertId: string) => {
    if (!authUser) throw new Error('Authentication required.');
    try {
      await deleteDoc(doc(db, 'users', authUser.uid, 'priceAlerts', alertId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${authUser.uid}/priceAlerts/${alertId}`);
    }
  };

  const validatePromoCode = async (params: {
    code: string;
    context: 'withdrawal' | 'bonus';
    amountUsd?: number;
    source?: 'package_profit' | 'mlm_commission' | 'mentor_profit';
  }) => {
    if (!authUser) throw new Error('Authentication required.');
    const idToken = await authUser.getIdToken();
    const res = await fetch('/api/promo/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        code: params.code.trim().toUpperCase(),
        context: params.context,
        amountUsd: Number(params.amountUsd || 0),
        ...(params.source ? { source: params.source } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      promo?: {
        code: string;
        title: string;
        description: string;
        type: PromoCodeType;
        discountPercent: number;
        bonusUsd: number;
        minAmountUsd: number;
        feeSavedUsd: number;
        discountedFeeUsd: number;
      };
    };
    if (!res.ok || !data.ok || !data.promo) {
      throw new Error(data.error || 'Promo code could not be validated.');
    }
    return data.promo;
  };

  const redeemBonusPromoCode = async (code: string) => {
    if (!authUser) throw new Error('Authentication required.');
    const idToken = await authUser.getIdToken();
    const res = await fetch('/api/promo/redeem-bonus', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ code: code.trim().toUpperCase() }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      code?: string;
      bonusUsd?: number;
      creditedWallet?: string;
      message?: string;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'Unable to redeem promo voucher.');
    }
    return {
      code: data.code || code.trim().toUpperCase(),
      bonusUsd: Number(data.bonusUsd || 0),
      creditedWallet: data.creditedWallet || 'Deposit Wallet',
      message: data.message || 'Promo voucher redeemed successfully!',
    };
  };

  const createPromoCode = async (params: {
    code: string;
    title: string;
    description: string;
    type: PromoCodeType;
    discountPercent: number;
    bonusUsd: number;
    minAmountUsd: number;
    maxTotalUses: number;
    maxUsesPerUser: number;
    expiresAtMs: number;
    active: boolean;
  }) => {
    if (!authUser || !isAdminUser) throw new Error('Super Admin authorization required.');
    const cleanCode = params.code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 24);
    if (!/^[A-Z0-9_-]{3,24}$/.test(cleanCode)) {
      throw new Error('Promo code must be 3–24 uppercase letters, numbers, underscores, or hyphens.');
    }
    const existing = await getDoc(doc(db, 'promoCodes', cleanCode));
    if (existing.exists()) {
      throw new Error(`Promo code "${cleanCode}" already exists. Choose a unique code.`);
    }
    const discountPercent =
      params.type === 'withdrawal_fee_waiver'
        ? 100
        : params.type === 'withdrawal_fee_discount'
        ? Math.max(1, Math.min(100, Number(params.discountPercent) || 50))
        : 0;
    const bonusUsd =
      params.type === 'deposit_bonus_usd' || params.type === 'milestone_bonus_usd'
        ? Math.max(1, Math.min(10000, Number(Number(params.bonusUsd || 0).toFixed(2))))
        : 0;

    try {
      await setDoc(doc(db, 'promoCodes', cleanCode), {
        code: cleanCode,
        title: params.title.trim().slice(0, 80) || cleanCode,
        description: params.description.trim().slice(0, 240),
        type: params.type,
        discountPercent,
        bonusUsd,
        minAmountUsd: Math.max(0, Math.min(1000000, Number(params.minAmountUsd || 0))),
        maxTotalUses: Math.max(1, Math.min(1000000, Math.floor(Number(params.maxTotalUses || 100)))),
        maxUsesPerUser: Math.max(1, Math.min(100, Math.floor(Number(params.maxUsesPerUser || 1)))),
        currentUses: 0,
        expiresAtMs: Math.max(0, Number(params.expiresAtMs || 0)),
        active: Boolean(params.active),
        createdByEmail: (authUser.email || SUPER_ADMIN_EMAIL).slice(0, 254),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `promoCodes/${cleanCode}`);
    }
  };

  const updatePromoCode = async (
    codeId: string,
    patch: Partial<
      Pick<
        PromoCode,
        | 'title'
        | 'description'
        | 'type'
        | 'discountPercent'
        | 'bonusUsd'
        | 'minAmountUsd'
        | 'maxTotalUses'
        | 'maxUsesPerUser'
        | 'expiresAtMs'
        | 'active'
      >
    >
  ) => {
    if (!authUser || !isAdminUser) throw new Error('Super Admin authorization required.');
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.title !== undefined) cleanPatch.title = patch.title.trim().slice(0, 80);
    if (patch.description !== undefined) cleanPatch.description = patch.description.trim().slice(0, 240);
    if (patch.type !== undefined) cleanPatch.type = patch.type;
    if (patch.discountPercent !== undefined)
      cleanPatch.discountPercent = Math.max(0, Math.min(100, Number(patch.discountPercent)));
    if (patch.bonusUsd !== undefined)
      cleanPatch.bonusUsd = Math.max(0, Math.min(10000, Number(patch.bonusUsd)));
    if (patch.minAmountUsd !== undefined)
      cleanPatch.minAmountUsd = Math.max(0, Math.min(1000000, Number(patch.minAmountUsd)));
    if (patch.maxTotalUses !== undefined)
      cleanPatch.maxTotalUses = Math.max(1, Math.min(1000000, Math.floor(Number(patch.maxTotalUses))));
    if (patch.maxUsesPerUser !== undefined)
      cleanPatch.maxUsesPerUser = Math.max(1, Math.min(100, Math.floor(Number(patch.maxUsesPerUser))));
    if (patch.expiresAtMs !== undefined)
      cleanPatch.expiresAtMs = Math.max(0, Number(patch.expiresAtMs));
    if (patch.active !== undefined) cleanPatch.active = Boolean(patch.active);
    try {
      await updateDoc(doc(db, 'promoCodes', codeId), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `promoCodes/${codeId}`);
    }
  };

  const deletePromoCode = async (codeId: string) => {
    if (!authUser || !isAdminUser) throw new Error('Super Admin authorization required.');
    try {
      await deleteDoc(doc(db, 'promoCodes', codeId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `promoCodes/${codeId}`);
    }
  };

  // =========================================================================
  // Meme Launchpad & ATXBooster Engine Transactional Operations
  // =========================================================================

  const launchMemeToken = async (params: {
    name: string;
    ticker: string;
    chain: MemeLaunchpadChain;
    description: string;
    logoUrl: string;
    accentColor: string;
    telegramUrl: string;
    twitterUrl: string;
    websiteUrl: string;
    creatorAddress: string;
    initialBuyUsd: number;
    lockDays: number;
  }): Promise<MemeLaunchpadToken> => {
    if (!authUser || !userProfile) throw new Error('Sign in with a verified Alphatrdx.com account to launch a token.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact support.'}`);
    }
    const lpCfg = platformConfig.memeLaunchpadConfig || DEFAULT_MEME_LAUNCHPAD_CONFIG;
    if (!lpCfg.enabled || !lpCfg.allowUserLaunches) {
      throw new Error('New Meme Launchpad deployments are temporarily paused by administration.');
    }
    const cleanName = params.name.trim().slice(0, 64);
    const cleanTicker = params.ticker.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (cleanName.length < 2) throw new Error('Token name must be at least 2 characters.');
    if (cleanTicker.length < 2) throw new Error('Ticker must be 2–16 uppercase alphanumeric characters.');

    const launchFeeUsd = Number(Math.max(0, lpCfg.launchFeeUsd || 0).toFixed(2));
    const initialBuyUsd = Number(Math.max(0, Math.min(250000, Number(params.initialBuyUsd) || 0)).toFixed(2));
    const totalDebitUsd = Number((launchFeeUsd + initialBuyUsd).toFixed(2));

    if (userProfile.usdBalance < totalDebitUsd) {
      throw new Error(
        `Insufficient Deposit Wallet balance. Need $${totalDebitUsd.toFixed(2)} ($${launchFeeUsd.toFixed(
          2
        )} launch fee + $${initialBuyUsd.toFixed(2)} initial buy).`
      );
    }

    const tokenId = makeId('meme');
    const graduationTargetUsd = Math.max(1000, Number(lpCfg.graduationTargetUsd || 69000));
    const raisedUsd = initialBuyUsd;
    const progressPercent = Number(Math.min(100, (raisedUsd / graduationTargetUsd) * 100).toFixed(2));
    const marketCapUsd = Number((12500 + raisedUsd * 2.4).toFixed(2));
    const safeStatus: MemeLaunchpadStatus = 'live';
    const lockDays = Math.max(0, Math.min(3650, Math.round(Number(params.lockDays) || lpCfg.defaultLockDays || 365)));
    const creatorAddress =
      params.creatorAddress.trim().slice(0, 120) ||
      (params.chain === 'BSC'
        ? `0x${authUser.uid.replace(/[^a-fA-F0-9]/g, '').padEnd(40, 'a').slice(0, 40)}`
        : `${authUser.uid.replace(/[^a-zA-Z0-9]/g, '').padEnd(44, 'X').slice(0, 44)}`);

    const tokenPayload: Omit<MemeLaunchpadToken, 'id'> = {
      name: cleanName,
      ticker: cleanTicker,
      chain: params.chain === 'BSC' ? 'BSC' : 'Solana',
      description: params.description.trim().slice(0, 600) || `Fair-launch meme token on ${params.chain} via Alphatrdx.com.`,
      logoUrl: params.logoUrl.trim().slice(0, 260000),
      accentColor: params.accentColor.trim().slice(0, 24) || '#f59e0b',
      telegramUrl: params.telegramUrl.trim().slice(0, 240),
      twitterUrl: params.twitterUrl.trim().slice(0, 240),
      websiteUrl: params.websiteUrl.trim().slice(0, 240),
      creatorUid: authUser.uid,
      creatorHandle: (userProfile.handle || 'CREATOR').slice(0, 32),
      creatorAddress,
      status: safeStatus,
      dexListingStatus: 'pending',
      contractAddress: '',
      dexName: '',
      dexPairUrl: '',
      featured: false,
      liquidityLocked: lockDays > 0,
      lockDays,
      antiRugAudit: true,
      raisedUsd,
      graduationTargetUsd,
      marketCapUsd,
      volume24hUsd: initialBuyUsd,
      progressPercent,
      holdersCount: initialBuyUsd > 0 ? 1 : 0,
      initialBuyUsd,
      launchFeePaidUsd: launchFeeUsd,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('User profile missing.');
        const cur = userSnap.data() as UserProfile;
        if (cur.usdBalance < totalDebitUsd) {
          throw new Error('Insufficient Deposit Wallet balance for launch.');
        }

        if (totalDebitUsd > 0) {
          tx.update(userRef, {
            usdBalance: Number(Math.max(0, cur.usdBalance - totalDebitUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(db, 'memeLaunchpadTokens', tokenId), tokenPayload);

        if (initialBuyUsd > 0) {
          const priceUsd = Number((marketCapUsd / 1_000_000_000).toFixed(8));
          const tokenQuantity = Number((initialBuyUsd / Math.max(priceUsd, 0.00000001)).toFixed(2));
          tx.set(doc(db, 'memeLaunchpadTrades', makeId('lptrade')), {
            uid: authUser.uid,
            userName: cur.fullName.slice(0, 120),
            tokenId,
            tokenTicker: cleanTicker,
            chain: tokenPayload.chain,
            side: 'buy',
            amountUsd: initialBuyUsd,
            feeUsd: 0,
            netUsd: initialBuyUsd,
            tokenQuantity,
            priceUsd,
            createdAt: serverTimestamp(),
          });
        }
      });
      return { id: tokenId, ...tokenPayload };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `memeLaunchpadTokens/${tokenId}`);
      throw err;
    }
  };

  const tradeMemeLaunchpadToken = async (params: {
    token: MemeLaunchpadToken;
    side: 'buy' | 'sell';
    amountUsd: number;
  }): Promise<{ tokenQuantity: number; feeUsd: number; newProgress: number }> => {
    if (!authUser || !userProfile) throw new Error('Sign in with a verified Alphatrdx.com account to trade.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact support.'}`);
    }
    const { token, side } = params;
    const amountUsd = Number(Number(params.amountUsd || 0).toFixed(2));
    if (!Number.isFinite(amountUsd) || amountUsd < 5) {
      throw new Error('Minimum launchpad order is $5.00.');
    }
    if (token.status !== 'live') {
      throw new Error(`Token $${token.ticker} is currently ${token.status} and not accepting bonding curve orders.`);
    }

    const lpCfg = platformConfig.memeLaunchpadConfig || DEFAULT_MEME_LAUNCHPAD_CONFIG;
    const feePct = Math.max(0, Math.min(15, Number(lpCfg.tradingFeePercent ?? 1.0)));
    const feeUsd = Number(((amountUsd * feePct) / 100).toFixed(2));
    const netUsd = Number(Math.max(0.01, amountUsd - feeUsd).toFixed(2));
    const unitPrice = Math.max(0.0000001, Number(((token.marketCapUsd || 15000) / 1_000_000_000).toFixed(8)));
    const tokenQuantity = Number((netUsd / unitPrice).toFixed(2));
    const tradeId = makeId('lptrade');

    if (side === 'buy' && userProfile.usdBalance < amountUsd) {
      throw new Error(`Insufficient Deposit Wallet balance. Need $${amountUsd.toFixed(2)}.`);
    }

    // If token is a curated showcase preview (not yet persisted in Firestore), execute trade against user balance & log trade cleanly
    const isShowcase = token.id.startsWith('showcase_');
    let newProgress = token.progressPercent;

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('User profile missing.');
        const cur = userSnap.data() as UserProfile;

        const tokenRef = doc(db, 'memeLaunchpadTokens', token.id);
        const tokenSnap = isShowcase ? null : await tx.get(tokenRef);

        if (side === 'buy') {
          if (cur.usdBalance < amountUsd) throw new Error('Insufficient Deposit Wallet balance.');
          tx.update(userRef, {
            usdBalance: Number(Math.max(0, cur.usdBalance - amountUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        } else {
          // Verify user bought at least this amount on this token
          const netBought = launchpadTrades
            .filter((t) => t.tokenId === token.id)
            .reduce((acc, t) => acc + (t.side === 'buy' ? t.netUsd : -t.amountUsd), 0);
          if (netBought < amountUsd) {
            throw new Error(`Insufficient $${token.ticker} launchpad position to sell $${amountUsd.toFixed(2)}.`);
          }
          tx.update(userRef, {
            usdBalance: Number((cur.usdBalance + netUsd).toFixed(2)),
            updatedAt: serverTimestamp(),
          });
        }

        if (tokenSnap && tokenSnap.exists()) {
          const liveTok = tokenSnap.data() as MemeLaunchpadToken;
          const nextRaised = Number(
            Math.max(0, liveTok.raisedUsd + (side === 'buy' ? netUsd : -netUsd)).toFixed(2)
          );
          const target = Math.max(1000, liveTok.graduationTargetUsd || 69000);
          const nextProg = Number(Math.min(100, (nextRaised / target) * 100).toFixed(2));
          newProgress = nextProg;
          const nextMcap = Number(Math.max(12500, 12500 + nextRaised * 2.4).toFixed(2));
          const nextVol = Number((liveTok.volume24hUsd + amountUsd).toFixed(2));
          const nextHolders = Math.max(0, liveTok.holdersCount + (side === 'buy' ? 1 : 0));
          const nextStatus: MemeLaunchpadStatus = nextProg >= 100 ? 'graduated' : 'live';

          tx.update(tokenRef, {
            raisedUsd: nextRaised,
            marketCapUsd: nextMcap,
            volume24hUsd: nextVol,
            progressPercent: nextProg,
            holdersCount: nextHolders,
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
        } else {
          const nextRaised = Math.max(0, token.raisedUsd + (side === 'buy' ? netUsd : -netUsd));
          newProgress = Number(Math.min(100, (nextRaised / Math.max(1000, token.graduationTargetUsd)) * 100).toFixed(2));
        }

        tx.set(doc(db, 'memeLaunchpadTrades', tradeId), {
          uid: authUser.uid,
          userName: cur.fullName.slice(0, 120),
          tokenId: token.id,
          tokenTicker: token.ticker,
          chain: token.chain,
          side,
          amountUsd,
          feeUsd,
          netUsd,
          tokenQuantity,
          priceUsd: unitPrice,
          createdAt: serverTimestamp(),
        });
      });

      return { tokenQuantity, feeUsd, newProgress };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `memeLaunchpadTrades/${tradeId}`);
      throw err;
    }
  };

  const adminUpdateLaunchpadToken = async (
    tokenId: string,
    patch: Partial<
      Pick<
        MemeLaunchpadToken,
        | 'status'
        | 'featured'
        | 'liquidityLocked'
        | 'antiRugAudit'
        | 'lockDays'
        | 'dexListingStatus'
        | 'contractAddress'
        | 'dexName'
        | 'dexPairUrl'
      >
    >
  ) => {
    if (!authUser || !isAdminUser) throw new Error('Super Admin authorization required.');
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.status !== undefined) cleanPatch.status = patch.status;
    if (patch.featured !== undefined) cleanPatch.featured = Boolean(patch.featured);
    if (patch.liquidityLocked !== undefined) cleanPatch.liquidityLocked = Boolean(patch.liquidityLocked);
    if (patch.antiRugAudit !== undefined) cleanPatch.antiRugAudit = Boolean(patch.antiRugAudit);
    if (patch.lockDays !== undefined) {
      cleanPatch.lockDays = Math.max(0, Math.min(3650, Math.round(Number(patch.lockDays) || 0)));
    }
    if (patch.contractAddress !== undefined) {
      cleanPatch.contractAddress = patch.contractAddress.trim().slice(0, 128);
    }
    if (patch.dexName !== undefined) {
      cleanPatch.dexName = patch.dexName.trim().slice(0, 60);
    }
    if (patch.dexPairUrl !== undefined) {
      const cleanUrl = patch.dexPairUrl.trim().slice(0, 300);
      if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
        throw new Error('DEX Pair URL must start with https:// or http://.');
      }
      cleanPatch.dexPairUrl = cleanUrl;
    }
    if (patch.dexListingStatus !== undefined) {
      const nextDexStatus = patch.dexListingStatus === 'listed' ? 'listed' : 'pending';
      if (
        nextDexStatus === 'listed' &&
        patch.contractAddress !== undefined &&
        !patch.contractAddress.trim()
      ) {
        throw new Error(
          'Enter the deployed BSC or Solana smart contract address before marking this token as Listed on DEX.'
        );
      }
      cleanPatch.dexListingStatus = nextDexStatus;
    }
    try {
      await updateDoc(doc(db, 'memeLaunchpadTokens', tokenId), cleanPatch);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `memeLaunchpadTokens/${tokenId}`);
    }
  };

  const adminDeleteLaunchpadToken = async (tokenId: string) => {
    if (!authUser || !isAdminUser) throw new Error('Super Admin authorization required.');
    try {
      await deleteDoc(doc(db, 'memeLaunchpadTokens', tokenId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `memeLaunchpadTokens/${tokenId}`);
    }
  };

  const activateBoosterNode = async (
    tier: BoosterTierConfig,
    fundingSource: PackageFundingSource = 'deposit_wallet',
    turboMode = true
  ) => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    assertKycPolicyAllowed('packages', userProfile);
    const bCfg = platformConfig.boosterConfig || DEFAULT_BOOSTER_CONFIG;
    if (!bCfg.enabled || platformConfig.globalPaused) {
      throw new Error(`${bCfg.brandName || 'ATXBooster'} activations are temporarily paused by administration.`);
    }
    if (!tier.enabled) throw new Error('Selected booster tier is currently disabled.');

    if (fundingSource === 'deposit_wallet' && userProfile.usdBalance < tier.capital) {
      throw new Error(
        `Insufficient Deposit Wallet balance. Need $${(tier.capital - userProfile.usdBalance).toFixed(2)} more.`
      );
    }
    if (fundingSource === 'income_wallet' && userProfile.profitBalance < tier.capital) {
      throw new Error(
        `Insufficient Income Wallet balance. Need $${(tier.capital - userProfile.profitBalance).toFixed(2)} more.`
      );
    }
    if (fundingSource === 'combined' && userProfile.usdBalance + userProfile.profitBalance < tier.capital) {
      throw new Error(
        `Insufficient combined wallet balance. Need $${(
          tier.capital -
          (userProfile.usdBalance + userProfile.profitBalance)
        ).toFixed(2)} more.`
      );
    }

    const nodeId = makeId('bnode');
    const boosterBrandSnapshot = (bCfg.brandName || 'ATXBooster').trim().slice(0, 60) || 'ATXBooster';

    let capturedUplineChain: string[] = [];
    let capturedRefHandle = '';
    let capturedBuyerName = (userProfile.fullName || 'Vault Client').trim().slice(0, 120) || 'Vault Client';

    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Profile missing.');
        const current = userSnap.data() as UserProfile;

        const curUsd = Number(current.usdBalance || 0);
        const curProfit = Number(current.profitBalance || 0);
        const curTotalInvested = Number(current.totalInvested || 0);

        let deductDeposit = 0;
        let deductIncome = 0;
        if (fundingSource === 'deposit_wallet') {
          if (curUsd < tier.capital) throw new Error('Insufficient Deposit Wallet balance.');
          deductDeposit = tier.capital;
        } else if (fundingSource === 'income_wallet') {
          if (curProfit < tier.capital) throw new Error('Insufficient Income Wallet balance.');
          deductIncome = tier.capital;
        } else {
          if (curUsd + curProfit < tier.capital) {
            throw new Error('Insufficient combined wallet balance.');
          }
          deductDeposit = Number(Math.min(curUsd, tier.capital).toFixed(2));
          deductIncome = Number((tier.capital - deductDeposit).toFixed(2));
        }

        capturedUplineChain = Array.isArray(current.uplineChain) ? current.uplineChain : [];
        capturedRefHandle = (current.referredByHandle || '').trim();
        capturedBuyerName = (current.fullName || userProfile.fullName || 'Vault Client').trim().slice(0, 120) || 'Vault Client';

        const safeTierName = String(tier.name || 'Booster Node').trim().slice(0, 80) || 'Booster Node';
        const safePowerLabel = String(tier.boostPowerLabel || '1.00 TH/u').trim().slice(0, 40) || '1.00 TH/u';
        const safeDailyPercent = Math.min(50, Math.max(0.01, Number(tier.dailyPercent) || 1));
        const safeProfitDays = Math.min(1000, Math.max(1, Number(tier.profitDays || platformConfig.totalProfitDays || 200)));
        const safeLockDays = Math.min(1000, Math.max(0, Number(tier.capitalLockDays ?? 70)));
        const safeMinClaimDays = resolveMinClaimDays({
          packageId: tier.id,
          minClaimDays: tier.minClaimDays,
          boosterTiers: bCfg.tiers,
        });

        tx.update(userRef, {
          usdBalance: Number(Math.max(0, curUsd - deductDeposit).toFixed(2)),
          profitBalance: Number(Math.max(0, curProfit - deductIncome).toFixed(2)),
          totalInvested: Number((curTotalInvested + tier.capital).toFixed(2)),
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'boosterNodes', nodeId), {
          uid: authUser.uid,
          userName: capturedBuyerName,
          tierId: sanitizeRuleId(tier.id, 'spark_core'),
          tierName: safeTierName,
          boosterBrandSnapshot,
          capital: Number(tier.capital),
          dailyPercent: safeDailyPercent,
          boostPowerLabel: safePowerLabel,
          totalProfitDays: safeProfitDays,
          capitalLockDays: safeLockDays,
          minClaimDays: safeMinClaimDays,
          turboMode: Boolean(turboMode),
          claimedProfit: 0,
          status: 'active',
          startedAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `boosterNodes/${nodeId}`);
      throw err;
    }

    // Settle upline MLM commissions & referral volume independently so an unreachable/legacy upline
    // document can never roll back the buyer's confirmed booster node activation.
    const rates = [platformConfig.mlmRates.level1, platformConfig.mlmRates.level2, platformConfig.mlmRates.level3];
    const uplines: { uid: string; level: number; rate: number }[] = [];
    for (let i = 0; i < Math.min(3, capturedUplineChain.length); i++) {
      const upUid = capturedUplineChain[i];
      const rate = rates[i] || 0;
      if (!upUid || upUid === authUser.uid || !/^[a-zA-Z0-9_-]+$/.test(upUid)) continue;
      if (rate <= 0 && i > 0) continue;
      uplines.push({ uid: upUid, level: i + 1, rate });
    }

    if (uplines.length > 0) {
      let level1IsMentor = false;
      if (capturedRefHandle && /^[a-zA-Z0-9_-]{1,32}$/.test(capturedRefHandle)) {
        try {
          const refHandleSnap = await getDoc(doc(db, 'handles', capturedRefHandle));
          if (refHandleSnap.exists()) {
            level1IsMentor = Boolean((refHandleSnap.data() as { isMentor?: boolean }).isMentor);
          }
        } catch {
          // Ignore optional mentor flag lookup failure
        }
      }

      const mentorCfg = platformConfig.mentorConfig || DEFAULT_PLATFORM_CONFIG.mentorConfig;
      for (const u of uplines) {
        const refCommUsd = u.rate > 0 ? Number(((tier.capital * u.rate) / 100).toFixed(2)) : 0;
        const isLevel1Mentor =
          u.level === 1 &&
          level1IsMentor &&
          Boolean(mentorCfg.enabled) &&
          Number(mentorCfg.mentorCommissionPercent) > 0;
        const mentorBonusUsd = isLevel1Mentor
          ? Number(((tier.capital * mentorCfg.mentorCommissionPercent) / 100).toFixed(2))
          : 0;
        const totalCredit = Number((refCommUsd + mentorBonusUsd).toFixed(2));
        const addedVolume = u.level === 1 ? tier.capital : 0;

        if (totalCredit > 0 || addedVolume > 0) {
          try {
            const uplinePatch: Record<string, unknown> = {
              updatedAt: serverTimestamp(),
            };
            if (totalCredit > 0) {
              uplinePatch.profitBalance = increment(totalCredit);
            }
            if (addedVolume > 0) {
              uplinePatch.mentorBroughtVolume = increment(addedVolume);
            }
            await updateDoc(doc(db, 'users', u.uid), uplinePatch);
          } catch (uplineErr) {
            console.warn(`Skipped upline booster commission credit for ${u.uid}:`, uplineErr);
          }
        }

        if (refCommUsd > 0) {
          try {
            await setDoc(doc(db, 'mlmCommissions', makeId(`mlmB${u.level}`)), {
              beneficiaryUid: u.uid,
              fromUid: authUser.uid,
              fromName: capturedBuyerName,
              level: u.level,
              commissionType: 'referral',
              investmentAmount: tier.capital,
              ratePercent: Math.min(50, u.rate),
              commissionUsd: refCommUsd,
              createdAt: serverTimestamp(),
            });
          } catch (commErr) {
            console.warn(`Skipped booster MLM ledger entry for ${u.uid}:`, commErr);
          }
        }

        if (mentorBonusUsd > 0) {
          try {
            await setDoc(doc(db, 'mlmCommissions', makeId('mentorB')), {
              beneficiaryUid: u.uid,
              fromUid: authUser.uid,
              fromName: capturedBuyerName,
              level: 1,
              commissionType: 'mentor',
              investmentAmount: tier.capital,
              ratePercent: Math.min(50, Number(mentorCfg.mentorCommissionPercent) || 1),
              commissionUsd: mentorBonusUsd,
              createdAt: serverTimestamp(),
            });
          } catch (mentorErr) {
            console.warn(`Skipped booster Mentor commission entry for ${u.uid}:`, mentorErr);
          }
        }

        try {
          const refLinkRef = doc(db, 'referrals', `${authUser.uid}_L${u.level}`);
          const rSnap = await getDoc(refLinkRef);
          if (rSnap.exists()) {
            const rData = rSnap.data() as ReferralLinkRecord;
            await updateDoc(refLinkRef, {
              totalInvestedUsd: Number(((rData.totalInvestedUsd || 0) + tier.capital).toFixed(2)),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (refErr) {
          console.warn(`Skipped booster referral volume update for L${u.level}:`, refErr);
        }
      }
    }
  };

  const claimBoosterProfit = async (node: BoosterNode): Promise<number> => {
    if (!authUser || !userProfile) throw new Error('Authentication required.');
    if (userProfile.suspended) {
      throw new Error(`Account suspended: ${userProfile.suspensionReason || 'Contact compliance support.'}`);
    }
    assertKycPolicyAllowed('claims', userProfile);

    const preCheck = evaluateProfitClaimEligibility({
      investment: boosterNodeToInvestment(node),
      globalPaused: platformConfig.globalPaused,
      hasPurchasedPackage: true,
      packages: platformConfig.packages,
      boosterTiers: platformConfig.boosterConfig?.tiers,
    });
    if (!preCheck.eligible) {
      throw new Error(
        preCheck.reason || 'No weekday rewards ready to claim yet. Settlements accrue Monday–Friday.'
      );
    }

    let claimedNow = 0;
    try {
      await runTransaction(db, async (tx) => {
        const userRef = doc(db, 'users', authUser.uid);
        const nodeRef = doc(db, 'boosterNodes', node.id);
        const [userSnap, nodeSnap] = await Promise.all([tx.get(userRef), tx.get(nodeRef)]);
        if (!userSnap.exists() || !nodeSnap.exists()) throw new Error('Booster record missing.');
        const curUser = userSnap.data() as UserProfile;
        const curNode = { id: node.id, ...(nodeSnap.data() as Omit<BoosterNode, 'id'>) } as BoosterNode;

        const txCheck = evaluateProfitClaimEligibility({
          investment: boosterNodeToInvestment(curNode),
          globalPaused: platformConfig.globalPaused,
          hasPurchasedPackage: true,
          packages: platformConfig.packages,
          boosterTiers: platformConfig.boosterConfig?.tiers,
        });
        if (!txCheck.eligible || txCheck.claimableAmount < 0.01) {
          throw new Error(txCheck.reason || 'No accrued weekday profit available.');
        }

        claimedNow = Number(txCheck.claimableAmount.toFixed(2));
        const nextClaimed = Number(((Number(curNode.claimedProfit) || 0) + claimedNow).toFixed(2));
        const nextStatus: BoosterNode['status'] =
          txCheck.metrics.completedProfitDays >= curNode.totalProfitDays ? 'completed' : 'active';

        tx.update(nodeRef, {
          claimedProfit: nextClaimed,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });

        tx.update(userRef, {
          profitBalance: Number(((Number(curUser.profitBalance) || 0) + claimedNow).toFixed(2)),
          updatedAt: serverTimestamp(),
        });
      });
      return claimedNow;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `boosterNodes/${node.id}`);
      throw err;
    }
  };

  const toggleBoosterNodeTurbo = async (nodeId: string, turboMode: boolean) => {
    if (!authUser) throw new Error('Authentication required.');
    try {
      await updateDoc(doc(db, 'boosterNodes', nodeId), {
        turboMode: Boolean(turboMode),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `boosterNodes/${nodeId}`);
    }
  };

  const normalizeSafeDailyRate = (raw: number): number => {
    const val = Number(Number(raw).toFixed(4));
    if (!Number.isFinite(val) || val < 0.01 || val > 50) {
      throw new Error('Daily profit % must be between 0.01% and 50%.');
    }
    return val;
  };

  const adminUpdateRunningInvestmentRates = async (params: {
    targetIds: string[];
    newDailyPercent: number;
    scopeLabel?: string;
  }): Promise<{ updatedCount: number; skippedCount: number }> => {
    if (!isAdminUser) throw new Error('Super Admin access required.');
    const rate = normalizeSafeDailyRate(params.newDailyPercent);
    const uniqueIds = Array.from(new Set(params.targetIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { updatedCount: 0, skippedCount: 0 };
    }

    const nowMs = Date.now();
    let updatedCount = 0;
    let skippedCount = 0;

    for (const invId of uniqueIds) {
      try {
        const updated = await runTransaction(db, async (tx) => {
          const ref = doc(db, 'investments', invId);
          const snap = await tx.get(ref);
          if (!snap.exists()) return false;
          const curInv = { id: invId, ...(snap.data() as Omit<Investment, 'id'>) } as Investment;
          if (curInv.status !== 'active' && curInv.status !== 'capital_requested') return false;

          const curMetrics = computeInvestmentMetrics(curInv, platformConfig.globalPaused, nowMs);
          const prevRate = Number(curInv.dailyPercent) || 0;
          const entry: ProfitRateChangeEntry = {
            dailyPercent: rate,
            previousDailyPercent: prevRate,
            effectiveFromMs: nowMs,
            lockedDays: curMetrics.completedProfitDays,
            lockedProfitUsd: curMetrics.totalProfitGenerated,
          };
          const prevHistory = Array.isArray(curInv.rateHistory) ? curInv.rateHistory : [];
          const nextHistory = [...prevHistory, entry].slice(-20);

          tx.update(ref, {
            dailyPercent: rate,
            accruedProfitLockedUsd: curMetrics.totalProfitGenerated,
            accruedDaysLocked: curMetrics.completedProfitDays,
            rateChangedAtMs: nowMs,
            rateHistory: nextHistory,
            updatedAt: serverTimestamp(),
          });
          return true;
        });
        if (updated) updatedCount += 1;
        else skippedCount += 1;
      } catch (err) {
        console.warn(`Skipped investment rate update for ${invId}:`, err);
        skippedCount += 1;
      }
    }

    if (updatedCount > 0) {
      await recordAdminAudit({
        action: 'UPDATE_RUNNING_AI_RATE',
        targetUid: uniqueIds.length === 1 ? uniqueIds[0] : 'BULK',
        targetLabel: params.scopeLabel || `${updatedCount} AI Package(s)`,
        details: `Safe rate update to ${rate}%/day (past accrued profit locked). Updated: ${updatedCount}, Skipped: ${skippedCount}.`,
        amountUsd: 0,
      });
    }

    return { updatedCount, skippedCount };
  };

  const adminUpdateRunningBoosterRates = async (params: {
    targetIds: string[];
    newDailyPercent: number;
    scopeLabel?: string;
  }): Promise<{ updatedCount: number; skippedCount: number }> => {
    if (!isAdminUser) throw new Error('Super Admin access required.');
    const rate = normalizeSafeDailyRate(params.newDailyPercent);
    const uniqueIds = Array.from(new Set(params.targetIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { updatedCount: 0, skippedCount: 0 };
    }

    const nowMs = Date.now();
    let updatedCount = 0;
    let skippedCount = 0;

    for (const nodeId of uniqueIds) {
      try {
        const updated = await runTransaction(db, async (tx) => {
          const ref = doc(db, 'boosterNodes', nodeId);
          const snap = await tx.get(ref);
          if (!snap.exists()) return false;
          const curNode = { id: nodeId, ...(snap.data() as Omit<BoosterNode, 'id'>) } as BoosterNode;
          if (curNode.status !== 'active' && curNode.status !== 'capital_requested') return false;

          const curMetrics = computeInvestmentMetrics(
            boosterNodeToInvestment(curNode),
            platformConfig.globalPaused,
            nowMs
          );
          const prevRate = Number(curNode.dailyPercent) || 0;
          const entry: ProfitRateChangeEntry = {
            dailyPercent: rate,
            previousDailyPercent: prevRate,
            effectiveFromMs: nowMs,
            lockedDays: curMetrics.completedProfitDays,
            lockedProfitUsd: curMetrics.totalProfitGenerated,
          };
          const prevHistory = Array.isArray(curNode.rateHistory) ? curNode.rateHistory : [];
          const nextHistory = [...prevHistory, entry].slice(-20);

          tx.update(ref, {
            dailyPercent: rate,
            accruedProfitLockedUsd: curMetrics.totalProfitGenerated,
            accruedDaysLocked: curMetrics.completedProfitDays,
            rateChangedAtMs: nowMs,
            rateHistory: nextHistory,
            updatedAt: serverTimestamp(),
          });
          return true;
        });
        if (updated) updatedCount += 1;
        else skippedCount += 1;
      } catch (err) {
        console.warn(`Skipped booster rate update for ${nodeId}:`, err);
        skippedCount += 1;
      }
    }

    if (updatedCount > 0) {
      await recordAdminAudit({
        action: 'UPDATE_RUNNING_BOOSTER_RATE',
        targetUid: uniqueIds.length === 1 ? uniqueIds[0] : 'BULK',
        targetLabel: params.scopeLabel || `${updatedCount} Booster Node(s)`,
        details: `Safe rate update to ${rate}%/day (past accrued profit locked). Updated: ${updatedCount}, Skipped: ${skippedCount}.`,
        amountUsd: 0,
      });
    }

    return { updatedCount, skippedCount };
  };

  const adminUpdateRunningCoinStakeRates = async (params: {
    targetIds: string[];
    newDailyPercent: number;
    scopeLabel?: string;
  }): Promise<{ updatedCount: number; skippedCount: number }> => {
    if (!isAdminUser) throw new Error('Super Admin access required.');
    const rate = normalizeSafeDailyRate(params.newDailyPercent);
    const uniqueIds = Array.from(new Set(params.targetIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { updatedCount: 0, skippedCount: 0 };
    }

    const nowMs = Date.now();
    let updatedCount = 0;
    let skippedCount = 0;

    for (const stakeId of uniqueIds) {
      try {
        const updated = await runTransaction(db, async (tx) => {
          const ref = doc(db, 'coinMiningStakes', stakeId);
          const snap = await tx.get(ref);
          if (!snap.exists()) return false;
          const curStake = { id: stakeId, ...(snap.data() as Omit<CoinMiningStake, 'id'>) } as CoinMiningStake;
          if (curStake.status !== 'active') return false;

          const curMetrics = computeCoinStakeMetrics(curStake, nowMs);
          const prevRate = Number(curStake.dailyInterestPercent) || 0;
          const entry: ProfitRateChangeEntry = {
            dailyPercent: rate,
            previousDailyPercent: prevRate,
            effectiveFromMs: nowMs,
            lockedDays: curMetrics.elapsedDays,
            lockedProfitUsd: curMetrics.totalEarnedUsd,
          };
          const prevHistory = Array.isArray(curStake.rateHistory) ? curStake.rateHistory : [];
          const nextHistory = [...prevHistory, entry].slice(-20);

          tx.update(ref, {
            dailyInterestPercent: rate,
            accruedUsdLocked: curMetrics.totalEarnedUsd,
            accruedDaysLocked: curMetrics.elapsedDays,
            rateChangedAtMs: nowMs,
            rateHistory: nextHistory,
            updatedAt: serverTimestamp(),
          });
          return true;
        });
        if (updated) updatedCount += 1;
        else skippedCount += 1;
      } catch (err) {
        console.warn(`Skipped coin mining stake rate update for ${stakeId}:`, err);
        skippedCount += 1;
      }
    }

    if (updatedCount > 0) {
      await recordAdminAudit({
        action: 'UPDATE_RUNNING_MINING_RATE',
        targetUid: uniqueIds.length === 1 ? uniqueIds[0] : 'BULK',
        targetLabel: params.scopeLabel || `${updatedCount} Mining Stake(s)`,
        details: `Safe rate update to ${rate}%/day (past accrued profit locked). Updated: ${updatedCount}, Skipped: ${skippedCount}.`,
        amountUsd: 0,
      });
    }

    return { updatedCount, skippedCount };
  };

  return (
    <PlatformContext.Provider
      value={{
        authUser,
        authReady,
        userProfile,
        profileLoading,
        provisioningError,
        authRedirectError,
        retryProfileSync,
        isAdminUser,
        adminCheckReady,
        platformConfig,
        investments,
        deposits,
        withdrawals,
        p2pTransfers,
        walletTransfers,
        mlmCommissions,
        memeCoinInvestments,
        coinMiningStakes,
        coinTapAccount,
        downlineReferrals,
        referralLinkClicks,
        savedPaymentMethods,
        forexTrades,
        copyTradeSubscriptions,
        supportChatThread,
        supportChatMessages,
        supportTickets,
        userNotifications,
        whitelistedWallets,
        loginActivities,
        missionProfile,
        priceAlerts,
        promoRedemptions,
        launchpadTokens,
        launchpadTrades,
        boosterNodes,
        signInWithGoogle,
        signInWithEmail,
        sendPasswordReset,
        signUpWithKyc,
        submitKycUpdate,
        updateProfileAvatar,
        updateUserPhone,
        updateAccountEmail,
        checkReferralCodeAvailability,
        updateUserReferralCode,
        adminUpdateUserReferralCode,
        resendVerificationEmail,
        refreshAuthVerification,
        signOutUser,
        submitCryptoDeposit,
        verifyWeb3AutoDeposit,
        requestWithdrawalOtp,
        verifyWithdrawalOtp,
        setupTotp2fa,
        enableTotp2fa,
        verifyWithdrawalTotp,
        verifyTotpAction,
        updateTotpPolicies,
        regenerateTotpBackupCodes,
        disableTotp2fa,
        activatePackage,
        transferIncomeToDepositWallet,
        activateUltraProAccount,
        transferDepositToTradingWallet,
        transferTradingWalletOut,
        claimInvestmentProfit,
        withdrawInstantProfit,
        requestManualCapitalWithdrawal,
        requestBoosterCapitalWithdrawal,
        sendP2PTransfer,
        investPumpFunMemeCoin,
        startCoinMiningStake,
        claimCoinMiningInterest,
        syncTapMiningProgress,
        claimTapMiningRewards,
        addUserPaymentMethod,
        setDefaultUserPaymentMethod,
        deleteUserPaymentMethod,
        openForexTrade,
        closeForexTrade,
        startCopyTrade,
        claimCopyTradeProfit,
        stopCopyTrade,
        globalEditMode,
        setGlobalEditMode,
        saveLiveOverride,
        resetLiveOverride,
        resetAllLiveOverrides,
        updatePlatformConfig,
        updatePlatformConfigSection,
        approveCryptoDeposit,
        rejectCryptoDeposit,
        approveKyc,
        rejectKyc,
        requestKycResubmission,
        setUserKycStatus,
        verifyUserPhone,
        bulkApproveKyc,
        bulkVerifyPhones,
        approveCapitalWithdrawal,
        rejectCapitalWithdrawal,
        updateWithdrawalNote,
        giftMentorAccount,
        revokeMentorAccess,
        giftUserDepositWallet,
        adminSetUltraProStatus,
        adjustUserBalance,
        setUserSuspension,
        sendClientSupportMessage,
        markClientChatRead,
        createSupportTicket,
        markNotificationRead,
        markAllNotificationsRead,
        sendAdminSupportReply,
        markAdminChatRead,
        setSupportChatStatus,
        updateSupportTicket,
        marketingCardStats,
        trackMarketingCardEvent,
        toggleWhitelistStrictMode,
        toggleWhitelist24hLock,
        addWhitelistedWallet,
        removeWhitelistedWallet,
        claimDailyCheckIn,
        claimMissionReward,
        saveAutoCompoundConfig,
        executeAutoCompoundNow,
        createPriceAlert,
        updatePriceAlert,
        deletePriceAlert,
        validatePromoCode,
        redeemBonusPromoCode,
        createPromoCode,
        updatePromoCode,
        deletePromoCode,
        launchMemeToken,
        tradeMemeLaunchpadToken,
        adminUpdateLaunchpadToken,
        adminDeleteLaunchpadToken,
        activateBoosterNode,
        claimBoosterProfit,
        toggleBoosterNodeTurbo,
        adminUpdateRunningInvestmentRates,
        adminUpdateRunningBoosterRates,
        adminUpdateRunningCoinStakeRates,
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export function usePlatform() {
  const ctx = useContext(PlatformContext);
  if (!ctx) throw new Error('usePlatform must be used within PlatformProvider');
  return ctx;
}
