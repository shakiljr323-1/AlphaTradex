import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Hand,
  Maximize2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Investment, PlatformConfig, UserProfile } from '../types/platform';
import { formatTimestamp } from '../utils/investmentMath';
import { buildReferralLink, getEffectiveReferralCode } from '../utils/referralCode';

interface ClientLanyardIdCardProps {
  userProfile: UserProfile;
  platformConfig: PlatformConfig;
  investments: Investment[];
  downlineCount?: number;
  variant?: 'dashboard' | 'full';
  onOpenFullView?: () => void;
  onCopyValue?: (label: string, val: string) => void;
  copiedText?: string;
}

const STAGE_WIDTH = 420;
const STAGE_HEIGHT = 600;
const REST_CLIP_X = STAGE_WIDTH / 2;
const REST_CLIP_Y = 148;
const LEFT_NECK_X = 118;
const RIGHT_NECK_X = 302;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function softRubber(delta: number, limit: number): number {
  const sign = delta < 0 ? -1 : 1;
  const abs = Math.abs(delta);
  return sign * limit * (1 - Math.exp(-abs / limit));
}

export const ClientLanyardIdCard: React.FC<ClientLanyardIdCardProps> = ({
  userProfile,
  platformConfig,
  investments,
  downlineCount = 0,
  variant = 'dashboard',
  onOpenFullView,
  onCopyValue,
  copiedText = '',
}) => {
  const uidPrefix = useId().replace(/[^a-zA-Z0-9]/g, '');
  const leftStrapId = `lanyard-left-${uidPrefix}`;
  const rightStrapId = `lanyard-right-${uidPrefix}`;
  const metalGradId = `lanyard-metal-${uidPrefix}`;
  const ribbonGradId = `lanyard-ribbon-${uidPrefix}`;

  const [flipped, setFlipped] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [localCopied, setLocalCopied] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const cardAnchorRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const leftRibbonPathRef = useRef<SVGPathElement | null>(null);
  const leftTextPathRef = useRef<SVGPathElement | null>(null);
  const leftEdgePathRef = useRef<SVGPathElement | null>(null);
  const rightRibbonPathRef = useRef<SVGPathElement | null>(null);
  const rightTextPathRef = useRef<SVGPathElement | null>(null);
  const rightEdgePathRef = useRef<SVGPathElement | null>(null);
  const claspGroupRef = useRef<SVGGElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);

  // Spring-pendulum physics state (mutable ref for 60fps compositor updates)
  const physicsRef = useRef({
    x: 0,
    y: 0,
    vx: 15, // Initial welcoming swing velocity on mount
    vy: 0,
    angle: -7,
    vAngle: 18,
    tiltY: -6,
    vTiltY: 12,
    tiltX: 0,
    vTiltX: 0,
    dragging: false,
    pointerId: -1,
    dragStartClientX: 0,
    dragStartClientY: 0,
    dragStartX: 0,
    dragStartY: 0,
    lastClientX: 0,
    lastClientY: 0,
    lastMoveTime: 0,
    totalDragDist: 0,
    targetX: 0,
    targetY: 0,
    ambientPhase: 0,
  });

  const activeReferralCode = getEffectiveReferralCode(userProfile);
  const referralLink = buildReferralLink(activeReferralCode);
  const activePackagesCount = useMemo(
    () => investments.filter((inv) => inv.status === 'active').length,
    [investments]
  );

  const memberTierLabel = useMemo(() => {
    if (userProfile.isMentor) return 'Mentor Executive';
    if (userProfile.ultraProAccountActive) return 'Ultra Pro Trader';
    if (activePackagesCount > 0) return 'Active Vault Investor';
    return 'Verified Vault Client';
  }, [userProfile.isMentor, userProfile.ultraProAccountActive, activePackagesCount]);

  const kycLabel = useMemo(() => {
    switch (userProfile.kycStatus) {
      case 'approved':
        return 'KYC Verified';
      case 'pending':
        return 'KYC Under Review';
      case 'rejected':
        return 'KYC Action Needed';
      default:
        return 'Standard Access';
    }
  }, [userProfile.kycStatus]);

  const memberSinceText = useMemo(() => {
    const formatted = formatTimestamp(userProfile.createdAt);
    if (!formatted || formatted === '—') return 'Active Member';
    return formatted.split(',')[0] || formatted;
  }, [userProfile.createdAt]);

  const portraitSrc = userProfile.avatarData || userProfile.portraitPhotoData || '';
  const initials = useMemo(() => {
    const parts = (userProfile.fullName || userProfile.handle || 'AT')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (parts[0] || 'AT').slice(0, 2).toUpperCase();
  }, [userProfile.fullName, userProfile.handle]);

  const serialNumber = useMemo(() => {
    const cleanUid = (userProfile.uid || 'ALPHATRDX').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    return `ATX-${cleanUid.slice(0, 4)}-${cleanUid.slice(-4)}`;
  }, [userProfile.uid]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(referralLink, {
      width: 220,
      margin: 1,
      color: { dark: '#0B111E', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [referralLink]);

  // 60fps spring-pendulum animation loop
  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const applyVisuals = () => {
      const p = physicsRef.current;
      const clipX = REST_CLIP_X + p.x;
      const clipY = REST_CLIP_Y + p.y;

      // Natural catenary-like control points for left & right woven lanyard legs
      const swayPull = p.x * 0.35;
      const sagY = Math.max(0, 14 - p.y * 0.22);

      const leftCtrlX = (LEFT_NECK_X + clipX) * 0.5 - 12 + swayPull * 0.5;
      const leftCtrlY = clipY * 0.55 + sagY;
      const leftD = `M ${LEFT_NECK_X} -14 Q ${leftCtrlX.toFixed(1)} ${leftCtrlY.toFixed(
        1
      )} ${(clipX - 4).toFixed(1)} ${(clipY - 12).toFixed(1)}`;

      const rightCtrlX = (RIGHT_NECK_X + clipX) * 0.5 + 12 + swayPull * 0.5;
      const rightCtrlY = clipY * 0.55 + sagY;
      const rightD = `M ${RIGHT_NECK_X} -14 Q ${rightCtrlX.toFixed(1)} ${rightCtrlY.toFixed(
        1
      )} ${(clipX + 4).toFixed(1)} ${(clipY - 12).toFixed(1)}`;

      // Reversed path for right ribbon text so ALPHATRDX.COM reads upright down both legs
      const rightTextD = `M ${(clipX + 4).toFixed(1)} ${(clipY - 12).toFixed(
        1
      )} Q ${rightCtrlX.toFixed(1)} ${rightCtrlY.toFixed(1)} ${RIGHT_NECK_X} -14`;

      if (leftRibbonPathRef.current) leftRibbonPathRef.current.setAttribute('d', leftD);
      if (leftEdgePathRef.current) leftEdgePathRef.current.setAttribute('d', leftD);
      if (leftTextPathRef.current) leftTextPathRef.current.setAttribute('d', leftD);

      if (rightRibbonPathRef.current) rightRibbonPathRef.current.setAttribute('d', rightD);
      if (rightEdgePathRef.current) rightEdgePathRef.current.setAttribute('d', rightD);
      if (rightTextPathRef.current) rightTextPathRef.current.setAttribute('d', rightTextD);

      if (claspGroupRef.current) {
        claspGroupRef.current.setAttribute(
          'transform',
          `translate(${clipX.toFixed(1)}, ${clipY.toFixed(1)}) rotate(${(p.angle * 0.72).toFixed(2)})`
        );
      }

      if (cardAnchorRef.current) {
        cardAnchorRef.current.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(
          2
        )}px, 0) rotateZ(${p.angle.toFixed(2)}deg) rotateY(${p.tiltY.toFixed(
          2
        )}deg) rotateX(${p.tiltX.toFixed(2)}deg)`;
      }

      if (sheenRef.current) {
        const glareX = clamp(50 + p.tiltY * 2.1 + p.angle * 1.1, 8, 92);
        const glareY = clamp(25 - p.tiltX * 2.4 + Math.abs(p.angle) * 0.5, 5, 85);
        const intensity = clamp(
          0.14 + (Math.abs(p.angle) + Math.abs(p.tiltY) + Math.abs(p.tiltX)) * 0.0085,
          0.12,
          0.42
        );
        sheenRef.current.style.opacity = intensity.toFixed(3);
        sheenRef.current.style.background = `radial-gradient(circle at ${glareX.toFixed(
          1
        )}% ${glareY.toFixed(1)}%, rgba(255, 224, 166, 0.55) 0%, rgba(251, 146, 60, 0.16) 28%, rgba(255, 255, 255, 0.03) 56%, transparent 75%)`;
      }

      if (shadowRef.current) {
        const shadowX = p.x * 0.55 - p.angle * 1.4;
        const shadowScale = clamp(1 - p.y * 0.003, 0.85, 1.08);
        shadowRef.current.style.transform = `translate3d(${shadowX.toFixed(
          1
        )}px, 0, 0) scaleX(${shadowScale.toFixed(3)})`;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 1000, 0.035);
      lastTs = now;
      const p = physicsRef.current;

      if (reducedMotion && !p.dragging) {
        p.x = 0;
        p.y = 0;
        p.angle = 0;
        p.tiltY = 0;
        p.tiltX = 0;
        applyVisuals();
        rafId = requestAnimationFrame(tick);
        return;
      }

      p.ambientPhase += dt * 1.55;
      const ambientTorque = p.dragging ? 0 : Math.sin(p.ambientPhase) * 3.8;

      if (p.dragging) {
        // Elastic tracking toward pointer while grabbing the card
        const followK = 220;
        const followDamp = 22;
        const ax = (p.targetX - p.x) * followK - p.vx * followDamp;
        const ay = (p.targetY - p.y) * followK - p.vy * followDamp;
        p.vx += ax * dt;
        p.vy += ay * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Card pivots naturally away from pull direction around its top clip
        const desiredAngle = clamp(-p.x * 0.24 - p.vx * 0.012, -34, 34);
        p.vAngle += ((desiredAngle - p.angle) * 95 - p.vAngle * 14) * dt;
        p.angle += p.vAngle * dt;

        const desiredTiltY = clamp(p.vx * 0.045 + p.x * 0.14, -26, 26);
        p.vTiltY += ((desiredTiltY - p.tiltY) * 85 - p.vTiltY * 13) * dt;
        p.tiltY += p.vTiltY * dt;

        const desiredTiltX = clamp(-p.y * 0.2, -16, 16);
        p.vTiltX += ((desiredTiltX - p.tiltX) * 85 - p.vTiltX * 13) * dt;
        p.tiltX += p.vTiltX * dt;
      } else {
        // Free damped spring-pendulum swinging back to rest
        const springX = 52;
        const dampX = 3.2;
        const springY = 120;
        const dampY = 8.5;

        const ax = -springX * p.x - dampX * p.vx;
        const ay = -springY * p.y - dampY * p.vy;
        p.vx += ax * dt;
        p.vy += ay * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Coupled pendulum angular motion + subtle ambient sway
        const angularSpring = 36;
        const angularDamp = 2.15;
        const couplingFromLinear = -ax * 0.042;
        const aAngle = -angularSpring * p.angle - angularDamp * p.vAngle + couplingFromLinear + ambientTorque;
        p.vAngle += aAngle * dt;
        p.angle = clamp(p.angle + p.vAngle * dt, -42, 42);

        // Coupled 3D Y-axis twist around the hanging lanyard
        const aTiltY = -28 * p.tiltY - 2.6 * p.vTiltY + p.vx * 0.065;
        p.vTiltY += aTiltY * dt;
        p.tiltY = clamp(p.tiltY + p.vTiltY * dt, -34, 34);

        // Coupled 3D X-axis pitch
        const aTiltX = -38 * p.tiltX - 4.2 * p.vTiltX - p.vy * 0.045;
        p.vTiltX += aTiltX * dt;
        p.tiltX = clamp(p.tiltX + p.vTiltX * dt, -20, 20);
      }

      applyVisuals();
      rafId = requestAnimationFrame(tick);
    };

    applyVisuals();
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const triggerSwingImpulse = (direction: number = 1) => {
    const p = physicsRef.current;
    p.vx += direction * 230;
    p.vAngle += -direction * 95;
    p.vTiltY += direction * 70;
    p.vTiltX += 24;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Let clicks on interactive buttons inside the card work normally
    if ((e.target as HTMLElement).closest('button, a')) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const p = physicsRef.current;
    p.dragging = true;
    p.pointerId = e.pointerId;
    p.dragStartClientX = e.clientX;
    p.dragStartClientY = e.clientY;
    p.dragStartX = p.x;
    p.dragStartY = p.y;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.lastMoveTime = performance.now();
    p.totalDragDist = 0;
    p.targetX = p.x;
    p.targetY = p.y;
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    if (!p.dragging || p.pointerId !== e.pointerId) return;

    const now = performance.now();
    const dt = Math.max((now - p.lastMoveTime) / 1000, 0.008);
    const stepX = e.clientX - p.lastClientX;
    const stepY = e.clientY - p.lastClientY;
    p.totalDragDist += Math.hypot(stepX, stepY);

    const rawX = p.dragStartX + (e.clientX - p.dragStartClientX);
    const rawY = p.dragStartY + (e.clientY - p.dragStartClientY);
    p.targetX = softRubber(rawX, 128);
    p.targetY = clamp(softRubber(rawY, 64), -28, 66);

    // Track flick velocity
    p.vx = clamp(stepX / dt, -950, 950) * 0.48;
    p.vy = clamp(stepY / dt, -650, 650) * 0.35;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.lastMoveTime = now;
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physicsRef.current;
    if (!p.dragging || p.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore pointer capture release errors
    }

    p.dragging = false;
    p.pointerId = -1;
    setIsDragging(false);

    // Quick tap impulse: nudge the hanging ID card playfully in the tapped direction
    if (p.totalDragDist < 8) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
      const dir = relX >= 0 ? -1 : 1;
      triggerSwingImpulse(dir);
    } else {
      // Transfer flick momentum into realistic rotational whip
      p.vAngle += clamp(-p.vx * 0.24, -140, 140);
      p.vTiltY += clamp(p.vx * 0.18, -110, 110);
    }
  };

  const handleCopyCode = async () => {
    if (onCopyValue) {
      onCopyValue('id-card-ref', activeReferralCode);
      return;
    }
    try {
      await navigator.clipboard.writeText(activeReferralCode);
      setLocalCopied(true);
      window.setTimeout(() => setLocalCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const isCodeCopied = copiedText === 'id-card-ref' || localCopied;

  const renderHangingStage = () => (
    <div
      ref={stageRef}
      className={`relative mx-auto w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-gradient-to-b from-[#070B14] via-[#0B111E] to-[#080D18] select-none ${
        variant === 'full' ? 'max-w-[540px] h-[615px]' : 'max-w-[420px] h-[585px]'
      }`}
    >
      {/* Subtle overhead ambient spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(249,115,22,0.16),rgba(15,23,42,0)_72%)]"
      />

      {/* Top Neck Collar Suspension Bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-slate-800/90 to-transparent border-b border-slate-700/40"
      />

      {/* Dynamic SVG Woven Lanyard Ribbon (ALPHATRDX.COM) + Swivel Metal Clasp */}
      <svg
        viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
        preserveAspectRatio="xMidYMin meet"
        className="pointer-events-none absolute inset-0 w-full h-full z-20 overflow-visible"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={ribbonGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="45%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#18181B" />
          </linearGradient>
          <linearGradient id={metalGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="35%" stopColor="#94A3B8" />
            <stop offset="70%" stopColor="#E2E8F0" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <path id={leftStrapId} ref={leftTextPathRef} d="" fill="none" />
          <path id={rightStrapId} ref={rightTextPathRef} d="" fill="none" />
        </defs>

        {/* Left Satin Woven Strap */}
        <path
          ref={leftRibbonPathRef}
          d=""
          fill="none"
          stroke={`url(#${ribbonGradId})`}
          strokeWidth="26"
          strokeLinecap="butt"
        />
        <path
          ref={leftEdgePathRef}
          d=""
          fill="none"
          stroke="#F59E0B"
          strokeOpacity="0.45"
          strokeWidth="27.5"
          strokeDasharray="1 0"
          style={{ mixBlendMode: 'screen' }}
          opacity="0.35"
        />
        <text
          fill="#F8FAFC"
          fontSize="8.8"
          fontWeight="800"
          letterSpacing="2.2"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          dy="3.2"
        >
          <textPath href={`#${leftStrapId}`} startOffset="8%">
            ALPHATRDX.COM · ALPHATRDX.COM
          </textPath>
        </text>

        {/* Right Satin Woven Strap */}
        <path
          ref={rightRibbonPathRef}
          d=""
          fill="none"
          stroke={`url(#${ribbonGradId})`}
          strokeWidth="26"
          strokeLinecap="butt"
        />
        <path
          ref={rightEdgePathRef}
          d=""
          fill="none"
          stroke="#F59E0B"
          strokeOpacity="0.45"
          strokeWidth="27.5"
          opacity="0.35"
        />
        <text
          fill="#FDBA74"
          fontSize="8.8"
          fontWeight="800"
          letterSpacing="2.2"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          dy="3.2"
        >
          <textPath href={`#${rightStrapId}`} startOffset="10%">
            ALPHATRDX.COM · ALPHATRDX.COM
          </textPath>
        </text>

        {/* Metal Swivel Clasp & Crimped Collar Assembly */}
        <g ref={claspGroupRef} transform={`translate(${REST_CLIP_X}, ${REST_CLIP_Y})`}>
          {/* Crimped Strap Collar */}
          <rect
            x="-17"
            y="-23"
            width="34"
            height="14"
            rx="3.5"
            fill="#0F172A"
            stroke="#F59E0B"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
          <line x1="-11" y1="-16" x2="11" y2="-16" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" />

          {/* Brushed Metallic D-Ring */}
          <path
            d="M -10 -9 C -10 -1, 10 -1, 10 -9"
            fill="none"
            stroke={`url(#${metalGradId})`}
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Swivel Barrel */}
          <rect
            x="-5.5"
            y="-3"
            width="11"
            height="8"
            rx="2.5"
            fill={`url(#${metalGradId})`}
            stroke="#334155"
            strokeWidth="0.7"
          />

          {/* Lobster J-Hook Clip entering Card Slot */}
          <path
            d="M 0 5 L 0 18 C 0 23, 7 23, 7 18 C 7 14, 3 12, 0 13"
            fill="none"
            stroke={`url(#${metalGradId})`}
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Badge Slot Metallic Rivet */}
          <circle cx="0" cy="18" r="2.2" fill="#0F172A" stroke="#CBD5E1" strokeWidth="1" />
        </g>
      </svg>

      {/* Interactive Hanging Card Pivot Anchor */}
      <div
        className="absolute inset-x-0 z-10 flex justify-center"
        style={{
          top: `${REST_CLIP_Y + 8}px`,
          perspective: '1100px',
        }}
      >
        <div
          ref={cardAnchorRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          style={{
            transformOrigin: '50% 6px',
            transformStyle: 'preserve-3d',
            touchAction: 'none',
            willChange: 'transform',
          }}
          className={`relative w-[292px] h-[412px] ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          role="region"
          aria-label="Interactive hanging ALPHATRDX.COM client ID badge. Drag or tap to swing."
        >
          {/* 3D Flip Container */}
          <div
            style={{
              transformStyle: 'preserve-3d',
              transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              transition: 'transform 620ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="relative w-full h-full"
          >
            {/* ==================== FRONT FACE ==================== */}
            <div
              style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
              className="absolute inset-0 rounded-[20px] border border-amber-500/35 bg-gradient-to-br from-[#121B2E] via-[#0C1322] to-[#080C16] shadow-[0_24px_55px_-12px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col"
            >
              {/* Subtle carbon geometric grid pattern */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.14]"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
                  backgroundSize: '22px 22px',
                }}
              />

              {/* Dynamic Metallic Light Reflection Overlay */}
              <div
                ref={sheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-150"
              />

              {/* Top Punched Lanyard Slot */}
              <div className="relative z-10 pt-3 pb-2 flex justify-center">
                <div className="w-12 h-3 rounded-full bg-[#060911] border border-slate-600/80 shadow-inner" />
              </div>

              {/* Card Brand Header */}
              <div className="relative z-10 px-5 pb-3 border-b border-slate-700/60 flex items-center justify-between gap-2">
                <div>
                  <div className="font-display font-extrabold text-[15px] tracking-tight text-white leading-none">
                    ALPHATRDX<span className="text-orange-400">.COM</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    Official Vault Identification Pass
                  </div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orange-500/25 to-amber-500/10 border border-orange-400/40 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-orange-400" />
                </div>
              </div>

              {/* Client Portrait & Identity Header */}
              <div className="relative z-10 px-5 pt-4 pb-3 flex items-center gap-3.5">
                <div className="w-[68px] h-[68px] rounded-xl border-2 border-amber-400/55 bg-slate-900 overflow-hidden flex items-center justify-center shrink-0 shadow-lg">
                  {portraitSrc ? (
                    <img
                      src={portraitSrc}
                      alt={`${userProfile.fullName} portrait`}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display font-extrabold text-xl text-orange-400">
                      {initials}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display font-bold text-[16px] text-white leading-tight truncate">
                    {userProfile.fullName || 'Vault Client'}
                  </div>
                  <div className="text-[11px] font-medium text-amber-300 mt-0.5 truncate">
                    {memberTierLabel}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-300">
                    <span
                      className={
                        userProfile.kycStatus === 'approved'
                          ? 'text-emerald-400 font-semibold'
                          : userProfile.kycStatus === 'pending'
                          ? 'text-amber-300 font-semibold'
                          : 'text-slate-400'
                      }
                    >
                      {kycLabel}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono text-slate-400">{serialNumber}</span>
                  </div>
                </div>
              </div>

              {/* Client Details Grid */}
              <div className="relative z-10 px-5 py-2.5 flex-1 flex flex-col justify-between">
                <div className="border-t border-slate-800/90 divide-y divide-slate-800/75 text-[11px]">
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Member ID</span>
                    <span className="font-mono font-bold text-slate-100 tabular-nums truncate">
                      {userProfile.handle}
                    </span>
                  </div>
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Referral Code</span>
                    <span className="font-mono font-bold text-orange-400 tabular-nums truncate">
                      {activeReferralCode}
                    </span>
                  </div>
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Email</span>
                    <span
                      title={userProfile.email}
                      className="font-mono text-[10.5px] text-slate-200 truncate"
                    >
                      {userProfile.email}
                    </span>
                  </div>
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Region / Phone</span>
                    <span className="font-mono text-[10.5px] text-slate-200 truncate">
                      {userProfile.phoneNumber || userProfile.countryName || 'Global Access'}
                    </span>
                  </div>
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Active Vault</span>
                    <span className="font-mono font-semibold text-emerald-300 tabular-nums truncate">
                      {activePackagesCount} Plans · $
                      {Number(userProfile.totalInvested || 0).toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-slate-400 shrink-0">Member Since</span>
                    <span className="font-mono text-slate-200 tabular-nums truncate">
                      {memberSinceText}
                    </span>
                  </div>
                </div>

                {/* Bottom Security Barcode & Authentic Strip */}
                <div className="pt-2.5 mt-1 border-t border-slate-800/90 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-[2px] h-5 opacity-75" aria-hidden="true">
                    {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 3, 1, 2, 1, 3, 1, 2, 1, 2].map((w, i) => (
                      <span
                        key={i}
                        style={{ width: `${w}px` }}
                        className="h-full bg-slate-300/80 rounded-[0.5px]"
                      />
                    ))}
                  </div>
                  <span className="font-mono text-[9.5px] tracking-wider text-slate-400">
                    ALPHATRDX.COM
                  </span>
                </div>
              </div>
            </div>

            {/* ==================== BACK FACE ==================== */}
            <div
              style={{
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
                transform: 'rotateY(180deg)',
              }}
              className="absolute inset-0 rounded-[20px] border border-amber-500/35 bg-gradient-to-br from-[#0F172A] via-[#0B111E] to-[#070B14] shadow-[0_24px_55px_-12px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col"
            >
              {/* Top Slot */}
              <div className="pt-3 pb-2 flex justify-center">
                <div className="w-12 h-3 rounded-full bg-[#060911] border border-slate-600/80 shadow-inner" />
              </div>

              {/* Magnetic Security Strip */}
              <div className="h-9 bg-slate-950 border-y border-slate-800 flex items-center justify-between px-5">
                <span className="font-mono text-[10px] tracking-widest text-amber-400 font-bold">
                  ALPHATRDX.COM
                </span>
                <span className="font-mono text-[9.5px] text-slate-400">{serialNumber}</span>
              </div>

              {/* Scannable QR Code */}
              <div className="px-5 pt-4 pb-3 flex flex-col items-center text-center flex-1 justify-between">
                <div className="space-y-2 flex flex-col items-center">
                  <div className="p-2.5 rounded-xl bg-white shadow-md">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR code for ${referralLink}`}
                        draggable={false}
                        className="w-32 h-32 block"
                      />
                    ) : (
                      <div className="w-32 h-32 bg-slate-100 rounded flex items-center justify-center text-[10px] text-slate-500 font-mono">
                        QR Ready
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Personal Invite Pass
                    </div>
                    <div className="font-mono text-[11px] text-orange-400 font-bold">
                      ?ref={activeReferralCode}
                    </div>
                  </div>
                </div>

                {/* Security Summary */}
                <div className="w-full border-t border-slate-800/90 pt-2.5 space-y-1 text-[10.5px] text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">2FA Security</span>
                    <span className="font-mono text-slate-200">
                      {userProfile.twoFactorEnabled ? 'Protected' : 'Standard'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Team Network</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {downlineCount} Members
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Official Support</span>
                    <span className="font-mono text-slate-300 truncate max-w-[165px]">
                      {platformConfig.supportLinks?.supportEmail || 'support@alphatrdx.com'}
                    </span>
                  </div>
                </div>

                <p className="text-[9.5px] text-slate-500 leading-relaxed pt-2 border-t border-slate-800/80">
                  Official digital credential issued by ALPHATRDX.COM. Scan QR to register directly under this member.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Floor Shadow reacting to card swing */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
        <div
          ref={shadowRef}
          className="w-48 h-4 rounded-full bg-black/70 blur-md"
          style={{ willChange: 'transform' }}
        />
      </div>

      {/* Subtle Interactive Hint */}
      <div className="pointer-events-none absolute bottom-2.5 inset-x-0 flex justify-center z-20">
        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
          <Hand className="w-3.5 h-3.5 text-orange-400" />
          <span>Touch, drag or flick card to swing</span>
        </span>
      </div>
    </div>
  );

  if (variant === 'full') {
    return (
      <section className="space-y-6">
        <div className="bg-[#0B111E]/82 backdrop-blur-md border border-slate-700/75 rounded-2xl p-5 sm:p-6 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
            <div>
              <h2 className="font-display font-bold text-white text-xl leading-tight">
                Official Client ID Card
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Interactive hanging lanyard pass for <span className="text-slate-200 font-medium">{userProfile.fullName}</span> · Drag or tap the card to swing it freely.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => triggerSwingImpulse(Math.random() > 0.5 ? 1 : -1)}
                className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                <span>Swing Card</span>
              </button>
              <button
                type="button"
                onClick={() => setFlipped((f) => !f)}
                className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{flipped ? 'Show Front' : 'Flip Back (QR)'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-center">
            <div className="lg:col-span-7">{renderHangingStage()}</div>

            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-1">
                <div className="text-xs font-medium text-orange-400">Member Credential Details</div>
                <h3 className="font-display font-bold text-white text-lg">
                  {userProfile.fullName}
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Your live ALPHATRDX.COM hanging credential syncs automatically with your profile avatar, KYC status, active vault plans, and custom referral code.
                </p>
              </div>

              <div className="border-t border-slate-800 divide-y divide-slate-800/80 text-xs">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">Lanyard Print</span>
                  <span className="font-mono font-bold text-amber-300">ALPHATRDX.COM</span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">Member ID</span>
                  <span className="font-mono font-semibold text-white">{userProfile.handle}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">Referral Code</span>
                  <span className="font-mono font-bold text-orange-400">{activeReferralCode}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">Account Tier</span>
                  <span className="text-slate-100 font-medium">{memberTierLabel}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">KYC Status</span>
                  <span className="text-slate-100 font-medium">{kycLabel}</span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">Total Invested</span>
                  <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                    ${Number(userProfile.totalInvested || 0).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-slate-400">Referral Team</span>
                  <span className="font-mono text-slate-200 tabular-nums">{downlineCount} Members</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-4 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  {isCodeCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>{isCodeCopied ? 'Code Copied' : 'Copy Referral Code'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlipped(false);
                    triggerSwingImpulse(1);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-slate-800 bg-slate-950 hover:bg-slate-900 text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Swing</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Dashboard Overview Showcase Card
  return (
    <section className="bg-[#0B111E]/78 backdrop-blur-md border border-slate-700/75 rounded-2xl p-5 sm:p-6 shadow-xl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left: Hanging Lanyard ID Card Interactive Stage */}
        <div className="lg:col-span-6">{renderHangingStage()}</div>

        {/* Right: Identity Summary & Interactive Controls */}
        <div className="lg:col-span-6 space-y-5">
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-orange-400">
              Official ALPHATRDX.COM Member Pass
            </div>
            <h2 className="font-display font-bold text-white text-xl sm:text-2xl leading-tight">
              Your Interactive Hanging ID Card
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              Grab, pull, or tap your hanging <span className="text-slate-200 font-medium">ALPHATRDX.COM</span> lanyard badge to swing it in real time. Flip the pass to reveal your scannable referral QR code.
            </p>
          </div>

          <div className="border-t border-slate-800/90 divide-y divide-slate-800/75 text-xs">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-400">Cardholder</span>
              <span className="font-semibold text-white truncate">{userProfile.fullName}</span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-400">Member ID / Referral</span>
              <span className="font-mono font-bold text-orange-400">
                {userProfile.handle} · {activeReferralCode}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-400">Status</span>
              <span className="text-slate-200 font-medium">
                {memberTierLabel} · {kycLabel}
              </span>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-slate-400">Email</span>
              <span className="font-mono text-slate-300 truncate">{userProfile.email}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{flipped ? 'View Front Side' : 'Flip for QR Back'}</span>
            </button>
            <button
              type="button"
              onClick={() => triggerSwingImpulse(Math.random() > 0.5 ? 1 : -1)}
              className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-orange-400" />
              <span>Swing Badge</span>
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="px-3.5 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {isCodeCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{isCodeCopied ? 'Copied' : 'Copy Code'}</span>
            </button>
            {onOpenFullView && (
              <button
                type="button"
                onClick={onOpenFullView}
                className="px-3.5 py-2 rounded-lg border border-slate-800 bg-slate-950/80 hover:border-orange-500/50 text-xs font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5 text-orange-400" />
                <span>Full Pass View</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
