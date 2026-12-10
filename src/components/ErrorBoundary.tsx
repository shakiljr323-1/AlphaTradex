import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  countdown: number;
}

export class ErrorBoundary extends Component<Props, State> {
  private countdownTimer: number | null = null;

  public state: State = {
    hasError: false,
    errorMessage: '',
    countdown: 15,
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
      countdown: 15,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught ErrorBoundary exception:', error, errorInfo);
    window.hideAlphatrdxSplash?.();
    this.startAutoReconnect();
  }

  public componentWillUnmount() {
    this.clearTimer();
  }

  private clearTimer() {
    if (this.countdownTimer !== null) {
      window.clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private startAutoReconnect() {
    this.clearTimer();
    this.setState({ countdown: 15 });
    this.countdownTimer = window.setInterval(() => {
      this.setState((prev) => {
        if (prev.countdown <= 1) {
          this.clearTimer();
          window.location.reload();
          return { ...prev, countdown: 0 };
        }
        return { ...prev, countdown: prev.countdown - 1 };
      });
    }, 1000);
  }

  private handleReset = () => {
    this.clearTimer();
    this.setState({ hasError: false, errorMessage: '', countdown: 15 });
  };

  private handleHardReload = () => {
    this.clearTimer();
    window.location.reload();
  };

  private getFriendlyMessage(): string {
    const raw = this.state.errorMessage || '';
    if (!raw) {
      return 'Alphatrdx.com encountered a temporary terminal interruption and is syncing your session.';
    }
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.error) {
        return 'Secure market data synchronization was temporarily interrupted. Please retry to restore your terminal.';
      }
    } catch {
      // plain string
    }
    if (raw.includes('{') && raw.includes('}')) {
      return 'Alphatrdx.com encountered a temporary gateway interruption. Reconnecting automatically.';
    }
    return raw.length > 180
      ? 'Alphatrdx.com encountered a temporary terminal interruption and is restoring your session.'
      : raw;
  }

  public render() {
    if (this.state.hasError) {
      const friendly = this.getFriendlyMessage();

      return (
        <div
          id="atx-splash"
          data-mode="error"
          role="alert"
          aria-live="assertive"
          style={{ position: 'fixed', inset: 0, zIndex: 99999 }}
        >
          <div className="atx-ambient-aura" aria-hidden="true" />

          <div className="atx-orbit-stage" aria-hidden="true">
            <div className="atx-track atx-track-outer" />
            <div className="atx-track atx-track-inner" />

            {/* Outer Orbit (Clockwise): Gold (XAU), Crude Oil (WTI), Forex (FX) */}
            <div className="atx-rotator atx-rot-cw">
              <div
                className="atx-slot"
                style={{ '--slot-angle': '-90deg', '--orbit-r': 'var(--atx-outer-r)' } as React.CSSProperties}
              >
                <div className="atx-slot-upright">
                  <div className="atx-badge atx-counter-cw atx-badge-xau" title="Gold (XAU)">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M5.5 17.5L7.3 13.5H12.2L14 17.5H5.5Z"
                        fill="#F59E0B"
                        stroke="#FDE68A"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M11.6 17.5L13.4 13.5H17.9L19.5 17.5H11.6Z"
                        fill="#D97706"
                        stroke="#FCD34D"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M8.5 12.2L10.3 8.2H14.9L16.7 12.2H8.5Z"
                        fill="#FBBF24"
                        stroke="#FEF3C7"
                        strokeWidth="1.2"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M12.6 4.2V6M16.8 5.6L15.6 6.8M8.4 5.6L9.6 6.8"
                        stroke="#FDE68A"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="atx-badge-label">XAU</span>
                  </div>
                </div>
              </div>

              <div
                className="atx-slot"
                style={{ '--slot-angle': '30deg', '--orbit-r': 'var(--atx-outer-r)' } as React.CSSProperties}
              >
                <div className="atx-slot-upright">
                  <div className="atx-badge atx-counter-cw atx-badge-wti" title="Crude Oil (WTI)">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M12 3.5C12 3.5 6.5 10.1 6.5 14.3C6.5 17.45 8.96 20 12 20C15.04 20 17.5 17.45 17.5 14.3C17.5 10.1 12 3.5 12 3.5Z"
                        fill="rgba(14,165,233,0.28)"
                        stroke="#38BDF8"
                        strokeWidth="1.6"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M9.6 14.5C9.6 16.05 10.72 17.25 12.25 17.35"
                        stroke="#BAE6FD"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <circle cx="14.2" cy="13.2" r="1.1" fill="#7DD3FC" />
                    </svg>
                    <span className="atx-badge-label">WTI</span>
                  </div>
                </div>
              </div>

              <div
                className="atx-slot"
                style={{ '--slot-angle': '150deg', '--orbit-r': 'var(--atx-outer-r)' } as React.CSSProperties}
              >
                <div className="atx-slot-upright">
                  <div className="atx-badge atx-counter-cw atx-badge-fx" title="Forex (FX)">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M4.8 9.2H18.4L15.4 6.2"
                        stroke="#34D399"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M19.2 14.8H5.6L8.6 17.8"
                        stroke="#A7F3D0"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx="12"
                        cy="12"
                        r="8.2"
                        stroke="rgba(52,211,153,0.34)"
                        strokeWidth="1.1"
                        strokeDasharray="2.5 2.5"
                      />
                    </svg>
                    <span className="atx-badge-label">FX</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Inner Orbit (Counter-Clockwise): Bitcoin (BTC), Ethereum (ETH) */}
            <div className="atx-rotator atx-rot-ccw">
              <div
                className="atx-slot"
                style={{ '--slot-angle': '-30deg', '--orbit-r': 'var(--atx-inner-r)' } as React.CSSProperties}
              >
                <div className="atx-slot-upright">
                  <div className="atx-badge atx-counter-ccw atx-badge-btc" title="Bitcoin (BTC)">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M9.4 5V19M12.6 5V19" stroke="#FB923C" strokeWidth="1.5" strokeLinecap="round" />
                      <path
                        d="M8 7.2H13.5C15.1 7.2 16.3 8.15 16.3 9.55C16.3 10.95 15.1 11.85 13.5 11.85H8V7.2Z"
                        fill="rgba(249,115,22,0.22)"
                        stroke="#FED7AA"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M8 11.85H14.2C15.95 11.85 17.1 12.85 17.1 14.35C17.1 15.9 15.9 16.9 14.2 16.9H8V11.85Z"
                        fill="rgba(249,115,22,0.28)"
                        stroke="#FB923C"
                        strokeWidth="1.5"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span className="atx-badge-label">BTC</span>
                  </div>
                </div>
              </div>

              <div
                className="atx-slot"
                style={{ '--slot-angle': '150deg', '--orbit-r': 'var(--atx-inner-r)' } as React.CSSProperties}
              >
                <div className="atx-slot-upright">
                  <div className="atx-badge atx-counter-ccw atx-badge-eth" title="Ethereum (ETH)">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M12 3.5L6.8 12.1L12 15.1L17.2 12.1L12 3.5Z"
                        fill="rgba(129,140,248,0.32)"
                        stroke="#C7D2FE"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                      <path d="M12 3.5V15.1L17.2 12.1L12 3.5Z" fill="rgba(99,102,241,0.38)" />
                      <path
                        d="M6.8 13.8L12 20.5L17.2 13.8L12 16.8L6.8 13.8Z"
                        fill="rgba(99,102,241,0.28)"
                        stroke="#818CF8"
                        strokeWidth="1.4"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <span className="atx-badge-label">ETH</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Central Glowing Hub */}
            <div className="atx-hub-wrap">
              <div className="atx-scanner-ring" />
              <div className="atx-hub-core">
                <span className="atx-hub-brand">ALPHATRDX</span>
                <span className="atx-hub-live">
                  <span className="atx-live-dot" />
                  <span>RECONNECT</span>
                </span>
              </div>
            </div>
          </div>

          <div className="atx-status-panel">
            <div className="atx-error-card" style={{ display: 'flex' }}>
              <div className="atx-error-badge">
                <span className="atx-error-badge-dot" aria-hidden="true" />
                <span>TERMINAL SYNC • RECOVERY MODE</span>
              </div>
              <p className="atx-error-msg">{friendly}</p>
              <div className="atx-error-actions">
                <button type="button" onClick={this.handleHardReload} className="atx-retry-btn">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                    <polyline points="21 3 21 9 15 9" />
                  </svg>
                  <span>Retry Connection</span>
                </button>
                <div className="flex items-center justify-center gap-3 text-xs">
                  <span className="atx-countdown-row">
                    <span>Auto-reconnect in</span>
                    <span className="atx-countdown-sec">{this.state.countdown}s</span>
                  </span>
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={this.handleReset}
                    className="font-mono text-[11px] text-amber-300/90 hover:text-amber-200 underline underline-offset-4 cursor-pointer"
                  >
                    Resume View
                  </button>
                </div>
              </div>
            </div>
            <div className="atx-domain-foot">ALPHATRDX.COM · XAU · WTI · FX · BTC · ETH</div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
