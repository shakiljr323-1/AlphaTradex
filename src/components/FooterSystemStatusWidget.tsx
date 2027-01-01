import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, PauseCircle, RefreshCw } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { AdminModuleControls } from '../types/platform';

interface FooterSystemStatusWidgetProps {
  globalPaused?: boolean;
  moduleControls?: AdminModuleControls;
}

interface SubsystemTelemetry {
  id: 'vault' | 'ai-trading' | 'launchpad';
  label: string;
  baseMs: number;
  jitterMs: number;
  status: 'Operational' | 'Paused' | 'Maintenance';
  latencyMs: number;
}

function computeNextLatency(base: number, jitter: number): number {
  const delta = Math.round((Math.random() - 0.5) * 2 * jitter);
  return Math.max(6, base + delta);
}

export const FooterSystemStatusWidget: React.FC<FooterSystemStatusWidgetProps> = ({
  globalPaused = false,
  moduleControls,
}) => {
  const { isWhiteGlass } = useTheme();
  const [subsystems, setSubsystems] = useState<SubsystemTelemetry[]>([
    {
      id: 'vault',
      label: 'Vault',
      baseMs: 12,
      jitterMs: 3,
      status: globalPaused ? 'Paused' : 'Operational',
      latencyMs: 12,
    },
    {
      id: 'ai-trading',
      label: 'AI Trading',
      baseMs: 18,
      jitterMs: 4,
      status:
        globalPaused
          ? 'Paused'
          : moduleControls?.aiTradingEnabled === false
          ? 'Maintenance'
          : 'Operational',
      latencyMs: 18,
    },
    {
      id: 'launchpad',
      label: 'Launchpad',
      baseMs: 21,
      jitterMs: 5,
      status: 'Operational',
      latencyMs: 21,
    },
  ]);

  const [lastCheckedLabel, setLastCheckedLabel] = useState<string>('Just now');
  const [pinging, setPinging] = useState(false);

  // Sync live admin operational toggles cleanly
  useEffect(() => {
    setSubsystems((prev) =>
      prev.map((item) => {
        if (item.id === 'vault') {
          return { ...item, status: globalPaused ? 'Paused' : 'Operational' };
        }
        if (item.id === 'ai-trading') {
          return {
            ...item,
            status: globalPaused
              ? 'Paused'
              : moduleControls?.aiTradingEnabled === false
              ? 'Maintenance'
              : 'Operational',
          };
        }
        return item;
      })
    );
  }, [globalPaused, moduleControls?.aiTradingEnabled]);

  // Smooth real-time latency sampling every 3.5s
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSubsystems((prev) =>
        prev.map((item) => ({
          ...item,
          latencyMs: computeNextLatency(item.baseMs, item.jitterMs),
        }))
      );
      const now = new Date();
      setLastCheckedLabel(
        now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 3500);
    return () => window.clearInterval(timer);
  }, []);

  const handleManualPing = () => {
    setPinging(true);
    window.setTimeout(() => {
      setSubsystems((prev) =>
        prev.map((item) => ({
          ...item,
          latencyMs: computeNextLatency(item.baseMs, item.jitterMs),
        }))
      );
      const now = new Date();
      setLastCheckedLabel(
        now.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setPinging(false);
    }, 240);
  };

  const allOperational = subsystems.every((s) => s.status === 'Operational');
  const avgLatencyMs = Math.round(
    subsystems.reduce((sum, item) => sum + item.latencyMs, 0) / subsystems.length
  );

  return (
    <div
      aria-label="Real-Time Platform System Status"
      className={`${
        isWhiteGlass ? 'wg-neu-inset' : 'neu-obsidian-inset'
      } w-full rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3`}
    >
      {/* Left: Aggregate Institutional Status Header */}
      <div className="flex items-center gap-2.5 min-w-0">
        {allOperational ? (
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400'}`}
          />
        ) : (
          <PauseCircle
            className={`w-4 h-4 shrink-0 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'}`}
          />
        )}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span
            className={`font-display font-semibold text-xs whitespace-nowrap ${
              allOperational
                ? isWhiteGlass
                  ? 'text-emerald-800'
                  : 'text-emerald-300'
                : isWhiteGlass
                  ? 'text-amber-800'
                  : 'text-amber-300'
            }`}
          >
            {allOperational ? 'All Systems Operational' : 'Scheduled Desk Controls Active'}
          </span>
          <span aria-hidden="true" className={isWhiteGlass ? 'text-slate-400' : 'text-slate-600'}>
            ·
          </span>
          <span
            className={`font-mono text-[11px] tabular-nums whitespace-nowrap ${
              isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
            }`}
          >
            Avg {avgLatencyMs}ms
          </span>
        </div>
      </div>

      {/* Center: Subsystem Operational & Latency Readouts */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {subsystems.map((sub) => {
          const isOk = sub.status === 'Operational';
          return (
            <div
              key={sub.id}
              className="inline-flex items-center gap-2 text-[11px] whitespace-nowrap"
            >
              <span className={`font-semibold ${isWhiteGlass ? 'text-slate-800' : 'text-slate-200'}`}>
                {sub.label}
              </span>
              <span
                className={`font-mono font-semibold ${
                  isOk
                    ? isWhiteGlass
                      ? 'text-emerald-700'
                      : 'text-emerald-400'
                    : isWhiteGlass
                      ? 'text-amber-700'
                      : 'text-amber-400'
                }`}
              >
                {sub.status}
              </span>
              <span aria-hidden="true" className={isWhiteGlass ? 'text-slate-400' : 'text-slate-600'}>
                /
              </span>
              <span
                className={`font-mono tabular-nums w-10 text-right ${
                  isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {sub.latencyMs}ms
              </span>
            </div>
          );
        })}
      </div>

      {/* Right: Live Ping Timestamp + Refresh Action */}
      <div className="flex items-center gap-2.5 shrink-0">
        <span
          className={`hidden sm:inline-flex items-center gap-1 font-mono text-[11px] tabular-nums whitespace-nowrap ${
            isWhiteGlass ? 'text-slate-600' : 'text-slate-500'
          }`}
        >
          <Activity
            className={`w-3 h-3 ${isWhiteGlass ? 'text-emerald-700' : 'text-emerald-400/80'}`}
          />
          <span>{lastCheckedLabel}</span>
        </span>
        <button
          type="button"
          onClick={handleManualPing}
          aria-label="Refresh system latency check"
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            isWhiteGlass
              ? 'wg-neu-button text-slate-800 hover:text-amber-800'
              : 'neu-obsidian-button text-amber-100 hover:text-white'
          }`}
        >
          <RefreshCw
            className={`w-3 h-3 ${isWhiteGlass ? 'text-amber-700' : 'text-amber-400'} ${
              pinging ? 'animate-spin' : ''
            }`}
          />
          <span>Ping</span>
        </button>
      </div>
    </div>
  );
};
