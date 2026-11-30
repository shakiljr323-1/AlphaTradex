import { ExchangerAssetOverride, ExchangerCategoryId, ExchangerConfig } from '../types/platform';

export interface ExchangeAsset {
  id: string;
  name: string;
  ticker: string;
  networkOrRail: string;
  category: ExchangerCategoryId;
  usdRate: number; // 1 unit of asset in USD
  feePercent: number; // Per-asset swap fee percentage (0 = zero fee)
  accentHex: string;
  markCode: string;
  settlementWindow: string;
  minUsd: number;
  maxUsd: number;
  enabled: boolean;
}

export interface PreviewCorridor {
  id: string;
  fromId: string;
  toId: string;
  spreadLabel: string;
  speedLabel: string;
  liquidityNote: string;
  category: ExchangerCategoryId;
}

export const DEFAULT_EXCHANGE_ASSETS: ExchangeAsset[] = [
  // 1. E-Wallets
  {
    id: 'skrill',
    name: 'Skrill',
    ticker: 'SKRILL',
    networkOrRail: 'USD / EUR E-Wallet',
    category: 'e-wallets',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#A855F7',
    markCode: 'SK',
    settlementWindow: '~20 sec',
    minUsd: 25,
    maxUsd: 25000,
    enabled: true,
  },
  {
    id: 'neteller',
    name: 'Neteller',
    ticker: 'NETELLER',
    networkOrRail: 'USD / EUR E-Wallet',
    category: 'e-wallets',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#22C55E',
    markCode: 'NT',
    settlementWindow: '~20 sec',
    minUsd: 25,
    maxUsd: 25000,
    enabled: true,
  },
  {
    id: 'paypal',
    name: 'PayPal',
    ticker: 'PAYPAL',
    networkOrRail: 'Global Balance',
    category: 'e-wallets',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#38BDF8',
    markCode: 'PP',
    settlementWindow: '~30 sec',
    minUsd: 20,
    maxUsd: 15000,
    enabled: true,
  },
  {
    id: 'payoneer',
    name: 'Payoneer',
    ticker: 'PAYONEER',
    networkOrRail: 'USD Business / Personal',
    category: 'e-wallets',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#FB923C',
    markCode: 'PY',
    settlementWindow: '~45 sec',
    minUsd: 50,
    maxUsd: 50000,
    enabled: true,
  },
  {
    id: 'wise',
    name: 'Wise',
    ticker: 'WISE',
    networkOrRail: 'Multi-Currency USD / EUR',
    category: 'e-wallets',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#34D399',
    markCode: 'WS',
    settlementWindow: '~25 sec',
    minUsd: 25,
    maxUsd: 50000,
    enabled: true,
  },
  // 2. Crypto & Stablecoins
  {
    id: 'usdt-trc20',
    name: 'USDT (TRC20)',
    ticker: 'USDT',
    networkOrRail: 'Tron TRC20',
    category: 'crypto',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#10B981',
    markCode: '₮',
    settlementWindow: '~15 sec',
    minUsd: 10,
    maxUsd: 100000,
    enabled: true,
  },
  {
    id: 'usdt-erc20',
    name: 'USDT (ERC20)',
    ticker: 'USDT',
    networkOrRail: 'Ethereum ERC20',
    category: 'crypto',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#14B8A6',
    markCode: '₮',
    settlementWindow: '~35 sec',
    minUsd: 25,
    maxUsd: 100000,
    enabled: true,
  },
  {
    id: 'btc',
    name: 'Bitcoin',
    ticker: 'BTC',
    networkOrRail: 'Bitcoin Mainnet',
    category: 'crypto',
    usdRate: 94250,
    feePercent: 0.0,
    accentHex: '#F59E0B',
    markCode: '₿',
    settlementWindow: '1 Confirm',
    minUsd: 50,
    maxUsd: 100000,
    enabled: true,
  },
  {
    id: 'eth',
    name: 'Ethereum',
    ticker: 'ETH',
    networkOrRail: 'Ethereum Mainnet',
    category: 'crypto',
    usdRate: 3420,
    feePercent: 0.0,
    accentHex: '#818CF8',
    markCode: 'Ξ',
    settlementWindow: '~30 sec',
    minUsd: 30,
    maxUsd: 100000,
    enabled: true,
  },
  {
    id: 'sol',
    name: 'Solana',
    ticker: 'SOL',
    networkOrRail: 'Solana SPL',
    category: 'crypto',
    usdRate: 218.5,
    feePercent: 0.0,
    accentHex: '#2DD4BF',
    markCode: '◎',
    settlementWindow: '~8 sec',
    minUsd: 15,
    maxUsd: 75000,
    enabled: true,
  },
  {
    id: 'bnb',
    name: 'BNB',
    ticker: 'BNB',
    networkOrRail: 'BNB Smart Chain',
    category: 'crypto',
    usdRate: 642.0,
    feePercent: 0.0,
    accentHex: '#FBBF24',
    markCode: '◆',
    settlementWindow: '~12 sec',
    minUsd: 15,
    maxUsd: 75000,
    enabled: true,
  },
  // 3. Global Gift Cards
  {
    id: 'amazon-gc',
    name: 'Amazon Gift Card',
    ticker: 'AMZN',
    networkOrRail: 'US / UK / EU Voucher',
    category: 'gift-cards',
    usdRate: 0.91,
    feePercent: 0.0,
    accentHex: '#F59E0B',
    markCode: 'AZ',
    settlementWindow: '~40 sec',
    minUsd: 25,
    maxUsd: 2000,
    enabled: true,
  },
  {
    id: 'apple-gc',
    name: 'Apple / iTunes',
    ticker: 'APPLE',
    networkOrRail: 'App Store & iTunes',
    category: 'gift-cards',
    usdRate: 0.89,
    feePercent: 0.0,
    accentHex: '#E2E8F0',
    markCode: 'AP',
    settlementWindow: '~40 sec',
    minUsd: 25,
    maxUsd: 2000,
    enabled: true,
  },
  {
    id: 'steam-gc',
    name: 'Steam Wallet',
    ticker: 'STEAM',
    networkOrRail: 'Global Gaming Code',
    category: 'gift-cards',
    usdRate: 0.87,
    feePercent: 0.0,
    accentHex: '#60A5FA',
    markCode: 'ST',
    settlementWindow: '~35 sec',
    minUsd: 20,
    maxUsd: 1500,
    enabled: true,
  },
  {
    id: 'google-play-gc',
    name: 'Google Play',
    ticker: 'GPLAY',
    networkOrRail: 'Digital Store Card',
    category: 'gift-cards',
    usdRate: 0.86,
    feePercent: 0.0,
    accentHex: '#34D399',
    markCode: 'GP',
    settlementWindow: '~35 sec',
    minUsd: 15,
    maxUsd: 1500,
    enabled: true,
  },
  {
    id: 'razer-gold-gc',
    name: 'Razer Gold',
    ticker: 'RAZER',
    networkOrRail: 'Global PIN Voucher',
    category: 'gift-cards',
    usdRate: 0.9,
    feePercent: 0.0,
    accentHex: '#4ADE80',
    markCode: 'RZ',
    settlementWindow: '~30 sec',
    minUsd: 20,
    maxUsd: 2500,
    enabled: true,
  },
  // 4. Instant Payouts
  {
    id: 'virtual-card',
    name: 'Virtual Visa / Mastercard',
    ticker: 'VCARD',
    networkOrRail: 'Instant Reloadable Card',
    category: 'instant-payouts',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#FBBF24',
    markCode: 'VC',
    settlementWindow: 'Instant',
    minUsd: 20,
    maxUsd: 10000,
    enabled: true,
  },
  {
    id: 'local-bank-mobile',
    name: 'Local Bank & Mobile Banking',
    ticker: 'BANK',
    networkOrRail: 'SEPA · SWIFT · Mobile Money',
    category: 'instant-payouts',
    usdRate: 1.0,
    feePercent: 0.0,
    accentHex: '#10B981',
    markCode: 'BK',
    settlementWindow: '~1–3 min',
    minUsd: 15,
    maxUsd: 50000,
    enabled: true,
  },
];

export const DEFAULT_PREVIEW_CORRIDORS: PreviewCorridor[] = [
  {
    id: 'usdt-to-paypal',
    fromId: 'usdt-trc20',
    toId: 'paypal',
    spreadLabel: '0.00% Hidden Markup',
    speedLabel: '~30s Escrow',
    liquidityNote: 'Deep Desk Reserve',
    category: 'e-wallets',
  },
  {
    id: 'skrill-to-usdt',
    fromId: 'skrill',
    toId: 'usdt-trc20',
    spreadLabel: '0.00% Hidden Markup',
    speedLabel: '~20s Escrow',
    liquidityNote: '24/7 Automated Pool',
    category: 'e-wallets',
  },
  {
    id: 'payoneer-to-wise',
    fromId: 'payoneer',
    toId: 'wise',
    spreadLabel: 'Institutional Parity',
    speedLabel: '~45s Escrow',
    liquidityNote: 'Multi-Currency Rail',
    category: 'e-wallets',
  },
  {
    id: 'sol-to-vcard',
    fromId: 'sol',
    toId: 'virtual-card',
    spreadLabel: 'Direct Card Load',
    speedLabel: 'Instant Issue',
    liquidityNote: 'Global Online Spend',
    category: 'instant-payouts',
  },
  {
    id: 'amazon-to-usdt',
    fromId: 'amazon-gc',
    toId: 'usdt-erc20',
    spreadLabel: 'Instant Voucher Quote',
    speedLabel: '~40s Audit',
    liquidityNote: 'Verified Redemption',
    category: 'gift-cards',
  },
  {
    id: 'usdt-to-bank',
    fromId: 'usdt-trc20',
    toId: 'local-bank-mobile',
    spreadLabel: 'Zero Hidden Fees',
    speedLabel: '~2m Local Rail',
    liquidityNote: 'Domestic & Mobile',
    category: 'instant-payouts',
  },
];

export function buildDefaultExchangerAssetOverrides(): Record<string, ExchangerAssetOverride> {
  const map: Record<string, ExchangerAssetOverride> = {};
  DEFAULT_EXCHANGE_ASSETS.forEach((asset) => {
    map[asset.id] = {
      usdRate: asset.usdRate,
      feePercent: asset.feePercent,
      minUsd: asset.minUsd,
      maxUsd: asset.maxUsd,
      enabled: asset.enabled,
      settlementWindow: asset.settlementWindow,
    };
  });
  return map;
}

export const DEFAULT_EXCHANGER_CONFIG: ExchangerConfig = {
  status: 'soon',
  showNavBadge: true,
  customNavBadgeText: '',
  globalFeePercent: 0,
  waitlistEnabled: true,
  maintenanceMessage:
    'Liquidity corridors are temporarily undergoing scheduled escrow maintenance.',
  assets: buildDefaultExchangerAssetOverrides(),
};

export function resolveExchangerAssets(config?: ExchangerConfig): ExchangeAsset[] {
  const overrides = config?.assets || {};
  return DEFAULT_EXCHANGE_ASSETS.map((base) => {
    const ov = overrides[base.id];
    if (!ov) return base;
    const usdRate = Number(ov.usdRate);
    const feePercent = Number(ov.feePercent);
    const minUsd = Number(ov.minUsd);
    const maxUsd = Number(ov.maxUsd);
    return {
      ...base,
      usdRate: Number.isFinite(usdRate) && usdRate > 0 ? usdRate : base.usdRate,
      feePercent: Number.isFinite(feePercent) && feePercent >= 0 ? Math.min(25, feePercent) : base.feePercent,
      minUsd: Number.isFinite(minUsd) && minUsd >= 1 ? minUsd : base.minUsd,
      maxUsd: Number.isFinite(maxUsd) && maxUsd >= base.minUsd ? maxUsd : base.maxUsd,
      enabled: ov.enabled !== false,
      settlementWindow:
        typeof ov.settlementWindow === 'string' && ov.settlementWindow.trim()
          ? ov.settlementWindow.trim().slice(0, 32)
          : base.settlementWindow,
    };
  });
}

export function resolveExchangerNavBadge(config?: ExchangerConfig): {
  text: string | null;
  tone: 'soon' | 'live' | 'maintenance';
} {
  const status = config?.status || 'soon';
  if (config?.showNavBadge === false) {
    return { text: null, tone: status };
  }
  const custom = (config?.customNavBadgeText || '').trim();
  if (custom) {
    return { text: custom.slice(0, 14).toUpperCase(), tone: status };
  }
  if (status === 'live') return { text: 'LIVE', tone: 'live' };
  if (status === 'maintenance') return { text: 'PAUSED', tone: 'maintenance' };
  return { text: 'SOON', tone: 'soon' };
}
