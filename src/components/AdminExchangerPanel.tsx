import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildDefaultExchangerAssetOverrides,
  DEFAULT_EXCHANGE_ASSETS,
  DEFAULT_EXCHANGER_CONFIG,
} from '../constants/exchangerAssets';
import { usePlatform } from '../context/PlatformContext';
import { auth } from '../lib/firebase';
import {
  ExchangerAssetOverride,
  ExchangerCategoryId,
  ExchangerConfig,
  ExchangerStatusMode,
  ExchangerWaitlistEntry,
} from '../types/platform';
import { ExchangerBrandLogo } from './ExchangerBrandLogos';

interface AdminExchangerPanelProps {
  onNotify: (type: 'ok' | 'err', msg: string) => void;
}

const CATEGORY_TABS: { id: 'all' | ExchangerCategoryId; label: string }[] = [
  { id: 'all', label: 'All Currencies' },
  { id: 'e-wallets', label: 'E-Wallets' },
  { id: 'crypto', label: 'Crypto & Stablecoins' },
  { id: 'gift-cards', label: 'Gift Cards' },
  { id: 'instant-payouts', label: 'Instant Payouts' },
];

function sanitizeCsvCell(value: string): string {
  const raw = String(value ?? '');
  // Neutralize Excel formula injection if cell starts with =, +, -, @
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function buildInitialDraft(config?: ExchangerConfig): ExchangerConfig {
  const defaults = buildDefaultExchangerAssetOverrides();
  const mergedAssets: Record<string, ExchangerAssetOverride> = {};
  DEFAULT_EXCHANGE_ASSETS.forEach((asset) => {
    const incoming = config?.assets?.[asset.id];
    mergedAssets[asset.id] = {
      usdRate:
        incoming && Number.isFinite(Number(incoming.usdRate)) && Number(incoming.usdRate) > 0
          ? Number(incoming.usdRate)
          : defaults[asset.id].usdRate,
      feePercent:
        incoming && Number.isFinite(Number(incoming.feePercent)) && Number(incoming.feePercent) >= 0
          ? Number(incoming.feePercent)
          : defaults[asset.id].feePercent,
      minUsd:
        incoming && Number.isFinite(Number(incoming.minUsd)) && Number(incoming.minUsd) >= 1
          ? Number(incoming.minUsd)
          : defaults[asset.id].minUsd,
      maxUsd:
        incoming && Number.isFinite(Number(incoming.maxUsd)) && Number(incoming.maxUsd) >= 1
          ? Number(incoming.maxUsd)
          : defaults[asset.id].maxUsd,
      enabled: incoming ? incoming.enabled !== false : true,
      settlementWindow: incoming?.settlementWindow || defaults[asset.id].settlementWindow,
    };
  });

  return {
    status: config?.status || DEFAULT_EXCHANGER_CONFIG.status,
    showNavBadge: config?.showNavBadge !== false,
    customNavBadgeText: config?.customNavBadgeText || '',
    globalFeePercent:
      Number.isFinite(Number(config?.globalFeePercent)) && Number(config?.globalFeePercent) >= 0
        ? Number(config?.globalFeePercent)
        : 0,
    waitlistEnabled: config?.waitlistEnabled !== false,
    maintenanceMessage:
      config?.maintenanceMessage || DEFAULT_EXCHANGER_CONFIG.maintenanceMessage || '',
    assets: mergedAssets,
  };
}

export const AdminExchangerPanel: React.FC<AdminExchangerPanelProps> = ({ onNotify }) => {
  const { platformConfig, updatePlatformConfigSection } = usePlatform();

  const [subTab, setSubTab] = useState<'controls' | 'waitlist'>('controls');
  const [draft, setDraft] = useState<ExchangerConfig>(() =>
    buildInitialDraft(platformConfig.exchangerConfig)
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const [assetCategoryFilter, setAssetCategoryFilter] = useState<'all' | ExchangerCategoryId>('all');
  const [assetSearch, setAssetSearch] = useState('');

  // Waitlist state
  const [waitlistEntries, setWaitlistEntries] = useState<ExchangerWaitlistEntry[]>([]);
  const [waitlistLoading, setWaitlistLoading] = useState(false);
  const [waitlistError, setWaitlistError] = useState<string | null>(null);
  const [waitlistSearch, setWaitlistSearch] = useState('');
  const [waitlistCategoryFilter, setWaitlistCategoryFilter] = useState<string>('all');
  const [deletingEmail, setDeletingEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) {
      setDraft(buildInitialDraft(platformConfig.exchangerConfig));
    }
  }, [platformConfig.exchangerConfig, dirty]);

  const fetchWaitlist = useCallback(async () => {
    setWaitlistLoading(true);
    setWaitlistError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setWaitlistError('Sign in as Super Admin to view waitlist records.');
        setWaitlistLoading(false);
        return;
      }
      const res = await fetch('/api/exchanger/waitlist', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        entries?: ExchangerWaitlistEntry[];
        error?: string;
      };
      if (!res.ok) {
        setWaitlistError(data.error || 'Failed to fetch Exchanger waitlist.');
        return;
      }
      setWaitlistEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setWaitlistError('Network error while loading waitlist.');
    } finally {
      setWaitlistLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWaitlist();
  }, [fetchWaitlist]);

  const updateDraftField = <K extends keyof ExchangerConfig>(key: K, value: ExchangerConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
  };

  const updateAssetOverride = (
    assetId: string,
    patch: Partial<ExchangerAssetOverride>
  ) => {
    setDraft((prev) => {
      const current = prev.assets[assetId] || buildDefaultExchangerAssetOverrides()[assetId];
      return {
        ...prev,
        assets: {
          ...prev.assets,
          [assetId]: {
            ...current,
            ...patch,
          },
        },
      };
    });
    setDirty(true);
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      const cleanAssets: Record<string, ExchangerAssetOverride> = {};
      DEFAULT_EXCHANGE_ASSETS.forEach((asset) => {
        const cur = draft.assets[asset.id];
        const usdRate = Number(cur?.usdRate);
        const feePercent = Number(cur?.feePercent);
        const minUsd = Number(cur?.minUsd);
        const maxUsd = Number(cur?.maxUsd);
        cleanAssets[asset.id] = {
          usdRate: Number.isFinite(usdRate) && usdRate > 0 ? usdRate : asset.usdRate,
          feePercent:
            Number.isFinite(feePercent) && feePercent >= 0 ? Math.min(25, feePercent) : 0,
          minUsd: Number.isFinite(minUsd) && minUsd >= 1 ? minUsd : asset.minUsd,
          maxUsd:
            Number.isFinite(maxUsd) && maxUsd >= (Number.isFinite(minUsd) ? minUsd : asset.minUsd)
              ? maxUsd
              : asset.maxUsd,
          enabled: cur ? cur.enabled !== false : true,
          settlementWindow: (cur?.settlementWindow || asset.settlementWindow).trim().slice(0, 32),
        };
      });

      const payload: ExchangerConfig = {
        status: draft.status,
        showNavBadge: Boolean(draft.showNavBadge),
        customNavBadgeText: (draft.customNavBadgeText || '').trim().slice(0, 14),
        globalFeePercent:
          Number.isFinite(Number(draft.globalFeePercent)) && Number(draft.globalFeePercent) >= 0
            ? Math.min(25, Number(draft.globalFeePercent))
            : 0,
        waitlistEnabled: Boolean(draft.waitlistEnabled),
        maintenanceMessage: (draft.maintenanceMessage || '').trim().slice(0, 240),
        assets: cleanAssets,
      };

      await updatePlatformConfigSection('exchanger', { exchangerConfig: payload });
      setDraft(payload);
      setDirty(false);
      onNotify(
        'ok',
        `Exchanger settings saved (Status: ${payload.status.toUpperCase()}, Global Fee: ${payload.globalFeePercent}%).`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save Exchanger settings.';
      onNotify('err', message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft(buildInitialDraft(DEFAULT_EXCHANGER_CONFIG));
    setDirty(true);
    onNotify('ok', 'Loaded default currency rates and fees. Click Save Changes to publish.');
  };

  const handleDeleteWaitlistEntry = async (email: string) => {
    setDeletingEmail(email);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        onNotify('err', 'Super Admin session required.');
        return;
      }
      const res = await fetch('/api/exchanger/waitlist', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify('err', errBody.error || 'Could not remove waitlist entry.');
        return;
      }
      setWaitlistEntries((prev) => prev.filter((item) => item.email !== email));
      onNotify('ok', `Removed ${email} from Exchanger waitlist.`);
    } catch {
      onNotify('err', 'Network error while removing waitlist entry.');
    } finally {
      setDeletingEmail(null);
    }
  };

  const handleExportWaitlistCsv = () => {
    const rows = filteredWaitlist;
    if (rows.length === 0) {
      onNotify('err', 'No waitlist entries available to export.');
      return;
    }
    const headers = ['Email', 'Preferred Category', 'Previewed Pair', 'Registered At (UTC)'];
    const csvLines = [
      headers.map(sanitizeCsvCell).join(','),
      ...rows.map((entry) =>
        [
          entry.email,
          entry.preferredCategory,
          entry.preferredPair || '-',
          entry.registeredAtIso,
        ]
          .map(sanitizeCsvCell)
          .join(',')
      ),
    ];
    const bom = '\uFEFF';
    const blob = new Blob([bom + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `alphatrdx-exchanger-waitlist-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify('ok', `Exported ${rows.length} waitlist email(s) to CSV.`);
  };

  const enabledAssetsCount = useMemo(() => {
    return DEFAULT_EXCHANGE_ASSETS.filter((a) => draft.assets[a.id]?.enabled !== false).length;
  }, [draft.assets]);

  const filteredAssets = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    return DEFAULT_EXCHANGE_ASSETS.filter((asset) => {
      if (assetCategoryFilter !== 'all' && asset.category !== assetCategoryFilter) return false;
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q) ||
        asset.ticker.toLowerCase().includes(q) ||
        asset.networkOrRail.toLowerCase().includes(q)
      );
    });
  }, [assetCategoryFilter, assetSearch]);

  const waitlistCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: waitlistEntries.length,
      'e-wallets': 0,
      crypto: 0,
      'gift-cards': 0,
      'instant-payouts': 0,
    };
    waitlistEntries.forEach((e) => {
      const key = e.preferredCategory || 'all';
      if (key !== 'all' && counts[key] !== undefined) {
        counts[key] += 1;
      }
    });
    return counts;
  }, [waitlistEntries]);

  const filteredWaitlist = useMemo(() => {
    const q = waitlistSearch.trim().toLowerCase();
    return waitlistEntries.filter((entry) => {
      if (
        waitlistCategoryFilter !== 'all' &&
        (entry.preferredCategory || 'all') !== waitlistCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.email.toLowerCase().includes(q) ||
        (entry.preferredPair || '').toLowerCase().includes(q) ||
        (entry.preferredCategory || '').toLowerCase().includes(q)
      );
    });
  }, [waitlistEntries, waitlistCategoryFilter, waitlistSearch]);

  const statusModes: {
    id: ExchangerStatusMode;
    title: string;
    subtitle: string;
    activeClass: string;
  }[] = [
    {
      id: 'soon',
      title: 'SOON (Preview)',
      subtitle: 'Shows glowing SOON badge & preview simulator',
      activeClass: 'border-amber-400/70 bg-amber-500/15 text-amber-200',
    },
    {
      id: 'live',
      title: 'LIVE (Active Desk)',
      subtitle: 'Shows emerald LIVE badge & enables swap requests',
      activeClass: 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200',
    },
    {
      id: 'maintenance',
      title: 'MAINTENANCE',
      subtitle: 'Temporarily pauses desk & shows maintenance banner',
      activeClass: 'border-rose-400/70 bg-rose-500/15 text-rose-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#0B1222] border border-slate-800/90 rounded-2xl p-5">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-bold text-lg sm:text-xl text-white">
              Exchanger Desk Manager &amp; Waitlist
            </h2>
            <p className="text-xs text-slate-400">
              Control SOON / LIVE status, per-currency live USD rates &amp; fees, and export launch waitlist signups.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white text-xs font-semibold transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleSaveConfig}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-xs shadow-md transition-all"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Publishing...' : dirty ? 'Save Live Changes*' : 'Save Live Changes'}</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Exchanger Mode
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <span
              className={`inline-block w-2 h-2 rounded-full ${
                draft.status === 'live'
                  ? 'bg-emerald-400'
                  : draft.status === 'maintenance'
                  ? 'bg-rose-400'
                  : 'bg-amber-400'
              }`}
            />
            <span className="font-display font-bold text-lg text-white uppercase">
              {draft.status}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Active Currencies
          </div>
          <div className="mt-1.5 font-mono font-bold text-lg text-emerald-300 tabular-nums">
            {enabledAssetsCount} / {DEFAULT_EXCHANGE_ASSETS.length}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Global Swap Fee
          </div>
          <div className="mt-1.5 font-mono font-bold text-lg text-amber-300 tabular-nums">
            {Number(draft.globalFeePercent || 0).toFixed(2)}%
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
          <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
            Waitlist Signups
          </div>
          <div className="mt-1.5 font-mono font-bold text-lg text-white tabular-nums">
            {waitlistEntries.length.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('controls')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
            subTab === 'controls'
              ? 'bg-amber-500/15 border-amber-400/55 text-amber-200'
              : 'bg-[#0B1222] border-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Status, Live Rates &amp; Fees ({DEFAULT_EXCHANGE_ASSETS.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('waitlist')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
            subTab === 'waitlist'
              ? 'bg-emerald-500/15 border-emerald-400/55 text-emerald-200'
              : 'bg-[#0B1222] border-slate-800 text-slate-400 hover:text-white'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Waitlist Emails &amp; CSV Export ({waitlistEntries.length})</span>
        </button>
      </div>

      {subTab === 'controls' ? (
        <div className="space-y-6">
          {/* Status & Global Controls Card */}
          <div className="rounded-2xl border border-slate-800 bg-[#0B1222] p-5 space-y-5">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-base text-white">
                Desk Launch Status &amp; Global Settings
              </h3>
              <p className="text-xs text-slate-400">
                Switching between SOON, LIVE, and MAINTENANCE immediately updates the main Navbar badge and the Exchanger desk experience.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {statusModes.map((mode) => {
                const selected = draft.status === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => updateDraftField('status', mode.id)}
                    className={`p-4 rounded-xl border text-left transition-all ${
                      selected
                        ? mode.activeClass
                        : 'border-slate-800 bg-[#070C17] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs">{mode.title}</span>
                      {selected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    </div>
                    <p className="mt-1.5 text-[11px] opacity-80 leading-relaxed">{mode.subtitle}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-800/80">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Global Exchange Fee (%)</span>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step="0.05"
                  value={draft.globalFeePercent}
                  onChange={(e) =>
                    updateDraftField('globalFeePercent', Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-[#060A14] text-sm font-mono text-white focus:outline-none focus:border-amber-400"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  Custom Navbar Badge (Optional)
                </span>
                <input
                  type="text"
                  maxLength={14}
                  placeholder={
                    draft.status === 'live'
                      ? 'Default: LIVE'
                      : draft.status === 'maintenance'
                      ? 'Default: PAUSED'
                      : 'Default: SOON'
                  }
                  value={draft.customNavBadgeText}
                  onChange={(e) => updateDraftField('customNavBadgeText', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-700 bg-[#060A14] text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </label>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-800 bg-[#060A14]">
                <div>
                  <div className="text-xs font-semibold text-white">Show Nav Badge</div>
                  <div className="text-[11px] text-slate-400">Display badge next to Exchanger</div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.showNavBadge}
                  onChange={(e) => updateDraftField('showNavBadge', e.target.checked)}
                  className="w-4 h-4 accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-800 bg-[#060A14]">
                <div>
                  <div className="text-xs font-semibold text-white">Waitlist Signup Form</div>
                  <div className="text-[11px] text-slate-400">Collect launch alert emails</div>
                </div>
                <input
                  type="checkbox"
                  checked={draft.waitlistEnabled}
                  onChange={(e) => updateDraftField('waitlistEnabled', e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            {draft.status === 'maintenance' && (
              <label className="block space-y-1.5 pt-2 border-t border-slate-800/80">
                <span className="text-xs font-medium text-rose-300">Maintenance Notice Banner</span>
                <input
                  type="text"
                  maxLength={240}
                  value={draft.maintenanceMessage || ''}
                  onChange={(e) => updateDraftField('maintenanceMessage', e.target.value)}
                  placeholder="Describe the maintenance window for clients..."
                  className="w-full px-3 py-2 rounded-xl border border-rose-500/35 bg-[#060A14] text-sm text-white focus:outline-none focus:border-rose-400"
                />
              </label>
            )}
          </div>

          {/* Per-Currency Live Rates & Fees Editor */}
          <div className="rounded-2xl border border-slate-800 bg-[#0B1222] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-base text-white">
                  Per-Currency Live USD Rates, Fees &amp; Limits
                </h3>
                <p className="text-xs text-slate-400">
                  Adjust live USD rates, custom asset fees, min/max USD caps, or disable any individual rail.
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={assetSearch}
                  onChange={(e) => setAssetSearch(e.target.value)}
                  placeholder="Filter currency or network..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-700 bg-[#060A14] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            {/* Category filter strip */}
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setAssetCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    assetCategoryFilter === cat.id
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-[#060A14] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800/90">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#060A14] text-[11px] font-mono uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-3">Currency / Rail</th>
                    <th className="py-3 px-3 text-center">Active</th>
                    <th className="py-3 px-3">USD Rate (1 Unit)</th>
                    <th className="py-3 px-3">Asset Fee (%)</th>
                    <th className="py-3 px-3">Min USD</th>
                    <th className="py-3 px-3">Max USD</th>
                    <th className="py-3 px-3">ETA Window</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredAssets.map((asset) => {
                    const ov = draft.assets[asset.id] || {
                      usdRate: asset.usdRate,
                      feePercent: asset.feePercent,
                      minUsd: asset.minUsd,
                      maxUsd: asset.maxUsd,
                      enabled: true,
                      settlementWindow: asset.settlementWindow,
                    };
                    return (
                      <tr
                        key={asset.id}
                        className={`transition-colors ${
                          ov.enabled ? 'hover:bg-white/[0.02]' : 'opacity-55 bg-slate-950/60'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5 min-w-[180px]">
                            <ExchangerBrandLogo assetId={asset.id} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">{asset.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {asset.networkOrRail}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={ov.enabled}
                            onChange={(e) =>
                              updateAssetOverride(asset.id, { enabled: e.target.checked })
                            }
                            aria-label={`Enable ${asset.name}`}
                            className="w-4 h-4 accent-emerald-500 cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0.0001}
                            step="any"
                            value={ov.usdRate}
                            onChange={(e) =>
                              updateAssetOverride(asset.id, {
                                usdRate: parseFloat(e.target.value) || 0,
                              })
                            }
                            className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#060A14] font-mono text-white tabular-nums focus:outline-none focus:border-amber-400"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            max={25}
                            step="0.05"
                            value={ov.feePercent}
                            onChange={(e) =>
                              updateAssetOverride(asset.id, {
                                feePercent: Math.max(0, parseFloat(e.target.value) || 0),
                              })
                            }
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#060A14] font-mono text-amber-200 tabular-nums focus:outline-none focus:border-amber-400"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={1}
                            step="1"
                            value={ov.minUsd}
                            onChange={(e) =>
                              updateAssetOverride(asset.id, {
                                minUsd: Math.max(1, parseFloat(e.target.value) || 1),
                              })
                            }
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#060A14] font-mono text-slate-200 tabular-nums focus:outline-none focus:border-amber-400"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={1}
                            step="1"
                            value={ov.maxUsd}
                            onChange={(e) =>
                              updateAssetOverride(asset.id, {
                                maxUsd: Math.max(1, parseFloat(e.target.value) || 1),
                              })
                            }
                            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#060A14] font-mono text-slate-200 tabular-nums focus:outline-none focus:border-amber-400"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            maxLength={32}
                            value={ov.settlementWindow || ''}
                            onChange={(e) =>
                              updateAssetOverride(asset.id, {
                                settlementWindow: e.target.value,
                              })
                            }
                            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-700 bg-[#060A14] font-mono text-slate-300 focus:outline-none focus:border-amber-400"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* WAITLIST DASHBOARD & CSV EXPORT */
        <div className="rounded-2xl border border-slate-800 bg-[#0B1222] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base text-white">
                Exchanger Launch Waitlist Signups
              </h3>
              <p className="text-xs text-slate-400">
                Real subscriber emails captured from the &ldquo;Notify Me at Launch&rdquo; widget. Filter by rail or export as CSV.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={fetchWaitlist}
                disabled={waitlistLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${waitlistLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleExportWaitlistCsv}
                disabled={filteredWaitlist.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV ({filteredWaitlist.length})</span>
              </button>
            </div>
          </div>

          {/* Waitlist Filters & Category Counts */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: `All (${waitlistCategoryCounts.all})` },
                { id: 'e-wallets', label: `E-Wallets (${waitlistCategoryCounts['e-wallets']})` },
                { id: 'crypto', label: `Crypto (${waitlistCategoryCounts.crypto})` },
                { id: 'gift-cards', label: `Gift Cards (${waitlistCategoryCounts['gift-cards']})` },
                {
                  id: 'instant-payouts',
                  label: `Instant Payouts (${waitlistCategoryCounts['instant-payouts']})`,
                },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setWaitlistCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    waitlistCategoryFilter === cat.id
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#060A14] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={waitlistSearch}
                onChange={(e) => setWaitlistSearch(e.target.value)}
                placeholder="Search email or pair..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-700 bg-[#060A14] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              />
            </div>
          </div>

          {waitlistError && (
            <div className="flex items-center gap-2.5 p-3.5 rounded-xl border border-rose-500/40 bg-rose-950/35 text-xs text-rose-200">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{waitlistError}</span>
            </div>
          )}

          {waitlistLoading && waitlistEntries.length === 0 ? (
            <div className="py-12 text-center text-xs font-mono text-slate-400">
              Loading waitlist entries...
            </div>
          ) : filteredWaitlist.length === 0 ? (
            <div className="py-12 text-center rounded-xl border border-dashed border-slate-800 bg-[#060A14]/60 space-y-2">
              <Mail className="w-7 h-7 text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-slate-300">
                No Exchanger waitlist emails yet
              </div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Signups submitted from the &ldquo;Notify Me at Launch&rdquo; input on the Exchanger page will appear here in real time for review and CSV export.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-800/90">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#060A14] text-[11px] font-mono uppercase text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-3 px-3">#</th>
                    <th className="py-3 px-3">Email Address</th>
                    <th className="py-3 px-3">Preferred Rail</th>
                    <th className="py-3 px-3">Previewed Corridor</th>
                    <th className="py-3 px-3">Registered At</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredWaitlist.map((entry, idx) => (
                    <tr key={entry.email} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-3 font-mono text-slate-500">{idx + 1}</td>
                      <td className="py-3 px-3 font-mono font-semibold text-white">
                        {entry.email}
                      </td>
                      <td className="py-3 px-3">
                        <span className="inline-flex px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-emerald-200 text-[11px] font-mono capitalize">
                          {(entry.preferredCategory || 'all').replace('-', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-300 font-mono">
                        {entry.preferredPair || '—'}
                      </td>
                      <td className="py-3 px-3 text-slate-400 font-mono whitespace-nowrap">
                        {entry.registeredAtIso
                          ? new Date(entry.registeredAtIso).toLocaleString()
                          : '—'}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteWaitlistEntry(entry.email)}
                          disabled={deletingEmail === entry.email}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-[11px] font-medium transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>{deletingEmail === entry.email ? '...' : 'Remove'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
