import React, { useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createSafeWebGLRenderer,
  markWebGLContextLost,
  observeStageVisibility,
} from '../utils/webglSupport';
import { ArrowRight, Box, Cpu, Flame, Gauge, Image as ImageIcon, Layers, Move3d, ShieldCheck, Zap } from 'lucide-react';

const MINING_RIG_FALLBACK_IMG = new URL(
  '../assets/images/asic_mining_rig_3d_1795964340430.jpg',
  import.meta.url
).href;

function detectLimitedMobileViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const isNarrowMobile = window.matchMedia('(max-width: 767px)').matches;
  const isCoarseTablet = window.matchMedia('(pointer: coarse) and (max-width: 1024px)').matches;
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const isLowMemory = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 3;
  const isLowCoreCount =
    typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2;
  return isNarrowMobile || isCoarseTablet || prefersReducedMotion || isLowMemory || isLowCoreCount;
}

export interface InstitutionalBitcoinMining3DProps {
  boosterName?: string;
  turboMode?: boolean;
  onAccessMiningPortal?: () => void;
}

type MiningTierId = 'eco' | 'pro' | 'institutional' | 'overdrive';

interface MiningTierSpec {
  id: MiningTierId;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
  preset: number;
  summary: string;
  labelColorClass: string;
  activeButtonClass: string;
  stageBorderClass: string;
  framePulseClass: string;
}

const MINING_TIERS: MiningTierSpec[] = [
  {
    id: 'eco',
    label: 'Tier 1 · Eco Node',
    shortLabel: 'Eco Node',
    min: 0,
    max: 29,
    preset: 18,
    summary: 'Quiet baseline cooling & steady BTC + ATX trickle yield',
    labelColorClass: 'text-emerald-300',
    activeButtonClass: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/70',
    stageBorderClass: 'border-emerald-400/50',
    framePulseClass:
      'animate-rig-frame-eco border-emerald-400/80 shadow-[inset_0_0_26px_rgba(16,185,129,0.3),0_0_26px_rgba(16,185,129,0.22)]',
  },
  {
    id: 'pro',
    label: 'Tier 2 · Pro Cluster',
    shortLabel: 'Pro Cluster',
    min: 30,
    max: 59,
    preset: 46,
    summary: 'Balanced dual-pool hash output with warm amber thermal cadence',
    labelColorClass: 'text-amber-300',
    activeButtonClass: 'bg-amber-500/20 text-amber-200 border border-amber-400/70',
    stageBorderClass: 'border-amber-400/55',
    framePulseClass:
      'animate-rig-frame-pro border-amber-400/85 shadow-[inset_0_0_30px_rgba(245,158,11,0.34),0_0_32px_rgba(245,158,11,0.26)]',
  },
  {
    id: 'institutional',
    label: 'Tier 3 · Institutional',
    shortLabel: 'Institutional',
    min: 60,
    max: 84,
    preset: 74,
    summary: 'High-velocity turbine cooling & accelerated dual BTC + ATX extraction',
    labelColorClass: 'text-orange-300',
    activeButtonClass: 'bg-orange-500/20 text-orange-200 border border-orange-400/75',
    stageBorderClass: 'border-orange-400/65',
    framePulseClass:
      'animate-rig-frame-institutional border-orange-400/90 shadow-[inset_0_0_36px_rgba(249,115,22,0.38),0_0_38px_rgba(249,115,22,0.32)]',
  },
  {
    id: 'overdrive',
    label: 'Tier 4 · Overdrive Core',
    shortLabel: 'Overdrive',
    min: 85,
    max: 100,
    preset: 96,
    summary: 'Peak hydro-cooled turbine speed & maximum molten-amber hash output',
    labelColorClass: 'text-rose-300',
    activeButtonClass: 'bg-rose-500/20 text-rose-200 border border-rose-400/75',
    stageBorderClass: 'border-rose-400/70',
    framePulseClass:
      'animate-rig-frame-overdrive border-rose-400/95 shadow-[inset_0_0_42px_rgba(244,63,94,0.42),0_0_46px_rgba(244,63,94,0.36)]',
  },
];

function getMiningTier(intensity: number): MiningTierSpec {
  const clamped = Math.max(0, Math.min(100, intensity));
  return (
    MINING_TIERS.find((tier) => clamped >= tier.min && clamped <= tier.max) || MINING_TIERS[2]
  );
}

// Pre-allocated color helpers at module scope (zero GC inside animation loop)
const COOL_AMBER_COLOR = new THREE.Color(0xd95800);
const HOT_AMBER_COLOR = new THREE.Color(0xffb82e);
const BLENDED_AMBER_COLOR = new THREE.Color();

const COOL_EMISSIVE_COLOR = new THREE.Color(0xc2410c);
const HOT_EMISSIVE_COLOR = new THREE.Color(0xff9f1c);
const BLENDED_EMISSIVE_COLOR = new THREE.Color();

// Tier-specific 3D chassis frame emissive pulse colors (zero per-frame allocations)
const TIER_FRAME_COLORS: Record<MiningTierId, THREE.Color> = {
  eco: new THREE.Color(0x10b981),
  pro: new THREE.Color(0xf59e0b),
  institutional: new THREE.Color(0xff7a18),
  overdrive: new THREE.Color(0xff3d2e),
};
const FRAME_CURRENT_COLOR = new THREE.Color(0xff7a18);

type OrbitFeatureId =
  | 'bitbooster'
  | 'btc-booster'
  | 'miner'
  | 'mining-farms'
  | 'mining-bot';

interface OrbitFeatureSpec {
  id: OrbitFeatureId;
  title: string;
  subtitle: string;
  dualHashNote: string;
  badge?: string;
  desktopPosClass: string;
}

const ORBIT_FEATURES: OrbitFeatureSpec[] = [
  {
    id: 'bitbooster',
    title: 'BitBooster',
    subtitle: 'USB Hash-Accelerator',
    dualHashNote:
      'Hardware-level SHA-256 throughput amplifier that routes surplus clock cycles directly into combined BTC + ATX yield shares.',
    desktopPosClass: 'xl:top-5 xl:left-4',
  },
  {
    id: 'btc-booster',
    title: 'Bitcoin Mining Booster',
    subtitle: 'BTC + ATX Dual Pool',
    dualHashNote:
      'Synchronizes primary Bitcoin block rewards with automated ALPHATRDX (ATX) bonus token settlement on every Mon–Fri cycle.',
    desktopPosClass: 'xl:top-1/2 xl:-translate-y-1/2 xl:left-2',
  },
  {
    id: 'miner',
    title: 'Miner',
    subtitle: 'Industrial ASIC Nodes',
    dualHashNote:
      'Dedicated matte-carbon hydro-cooled ASIC blades engineered for continuous institutional hash extraction and low thermal drift.',
    desktopPosClass: 'xl:bottom-5 xl:left-4',
  },
  {
    id: 'mining-bot',
    title: 'Crypto Mining Bot',
    subtitle: 'Autonomous Allocation',
    dualHashNote:
      'AI difficulty-switching engine that automatically rebalances compute power between BTC & ATX pools for optimal net return.',
    badge: 'UPCOMING',
    desktopPosClass: 'xl:top-[30%] xl:right-3',
  },
  {
    id: 'mining-farms',
    title: 'Mining Farms',
    subtitle: 'Global Rack Clusters',
    dualHashNote:
      'Tier-4 institutional colocation racks across low-cost renewable energy corridors delivering verified 99.94% uptime.',
    desktopPosClass: 'xl:bottom-5 xl:right-4',
  },
];

// Custom Metallic Gold & Obsidian SVG Icons for the 5 Orbiting Cards
const BitBoosterUsbIcon: React.FC = () => (
  <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
    <defs>
      <linearGradient id="atx-gold-1" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <rect x="3" y="3" width="30" height="30" rx="8" fill="#0B0F19" stroke="url(#atx-gold-1)" strokeWidth="1.2" />
    {/* USB Connector Tip */}
    <rect x="13" y="6.5" width="10" height="6" rx="1.2" fill="url(#atx-gold-1)" />
    <rect x="15.2" y="8.4" width="2" height="2.2" rx="0.4" fill="#0B0F19" />
    <rect x="18.8" y="8.4" width="2" height="2.2" rx="0.4" fill="#0B0F19" />
    {/* Matte Carbon Accelerator Body */}
    <rect x="10.5" y="12.5" width="15" height="16.5" rx="3" fill="#151A26" stroke="url(#atx-gold-1)" strokeWidth="1.3" />
    {/* Gold Hash Bolt */}
    <path d="M19.2 15.2L15 21H18.1L16.8 26.2L21 20.4H17.9L19.2 15.2Z" fill="url(#atx-gold-1)" />
  </svg>
);

const BitcoinCoinIcon: React.FC = () => (
  <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
    <defs>
      <radialGradient id="atx-btc-coin" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stopColor="#FEF9C3" />
        <stop offset="45%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#92400E" />
      </radialGradient>
    </defs>
    <circle cx="18" cy="18" r="14.5" fill="url(#atx-btc-coin)" stroke="#FDE68A" strokeWidth="1.2" />
    <circle cx="18" cy="18" r="11.2" fill="#120F0A" fillOpacity="0.28" stroke="#FEF08A" strokeOpacity="0.65" strokeWidth="0.9" />
    <path
      d="M16.2 10.5V12.5M19.4 10.5V12.5M16.2 23.5V25.5M19.4 23.5V25.5M14.2 12.6H19.4C21.1 12.6 22.3 13.5 22.3 15.1C22.3 16.3 21.6 17.1 20.5 17.5C22 17.9 22.9 18.9 22.9 20.4C22.9 22.3 21.5 23.4 19.3 23.4H14.2V12.6ZM16.5 16.9H18.9C19.8 16.9 20.3 16.4 20.3 15.6C20.3 14.8 19.8 14.4 18.9 14.4H16.5V16.9ZM16.5 21.6H19.2C20.2 21.6 20.8 21.1 20.8 20.1C20.8 19.2 20.2 18.7 19.2 18.7H16.5V21.6Z"
      fill="#FFFBEB"
      stroke="#FFFBEB"
      strokeWidth="0.35"
    />
  </svg>
);

const IndustrialPickaxeIcon: React.FC = () => (
  <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
    <defs>
      <linearGradient id="atx-pick-gold" x1="6" y1="6" x2="30" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <rect x="3" y="3" width="30" height="30" rx="8" fill="#0B0F19" stroke="url(#atx-pick-gold)" strokeWidth="1.2" />
    {/* Carbon Shaft */}
    <path d="M10.5 26.5L22.5 14.5" stroke="#475569" strokeWidth="3.2" strokeLinecap="round" />
    <path d="M10.5 26.5L22.5 14.5" stroke="#F59E0B" strokeWidth="1" strokeLinecap="round" strokeDasharray="2 3" />
    {/* Gold Pickaxe Head */}
    <path
      d="M12.2 10.6C16.2 9.2 21.1 10.1 24.4 13.4C26.4 15.4 27.6 18.1 27.9 21L24.5 21.8C24.2 19.5 23.3 17.5 21.7 15.9C19.6 13.8 16.6 13 13.6 13.5L12.2 10.6Z"
      fill="url(#atx-pick-gold)"
    />
    <circle cx="21.6" cy="15.4" r="2.1" fill="#0B0F19" stroke="#FDE68A" strokeWidth="1.1" />
  </svg>
);

const MiningFarmsRackIcon: React.FC = () => (
  <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
    <defs>
      <linearGradient id="atx-rack-gold" x1="5" y1="6" x2="31" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#92400E" />
      </linearGradient>
    </defs>
    <rect x="3" y="3" width="30" height="30" rx="8" fill="#0B0F19" stroke="url(#atx-rack-gold)" strokeWidth="1.2" />
    {/* Isometric Server Cluster */}
    <path d="M18 7.5L28 12.6V17L18 22.1L8 17V12.6L18 7.5Z" fill="#171E2E" stroke="url(#atx-rack-gold)" strokeWidth="1.2" />
    <path d="M8 12.6L18 17.7L28 12.6" stroke="url(#atx-rack-gold)" strokeWidth="1.1" />
    <path d="M8 19.6L18 24.7L28 19.6V23.5L18 28.6L8 23.5V19.6Z" fill="#121826" stroke="url(#atx-rack-gold)" strokeWidth="1.2" />
    <circle cx="12.2" cy="16.2" r="1.1" fill="#FBBF24" />
    <circle cx="15.2" cy="17.7" r="1.1" fill="#34D399" />
    <circle cx="12.2" cy="23.1" r="1.1" fill="#FBBF24" />
    <circle cx="15.2" cy="24.6" r="1.1" fill="#F97316" />
  </svg>
);

const RoboticMiningArmIcon: React.FC = () => (
  <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
    <defs>
      <linearGradient id="atx-bot-gold" x1="4" y1="4" x2="32" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="50%" stopColor="#F97316" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <rect x="3" y="3" width="30" height="30" rx="8" fill="#0B0F19" stroke="url(#atx-bot-gold)" strokeWidth="1.2" />
    {/* Base Pedestal */}
    <rect x="9" y="25.5" width="12" height="3" rx="1.4" fill="url(#atx-bot-gold)" />
    {/* Lower Arm */}
    <path d="M14 25.5L11.5 17.5L19.5 11.5" stroke="url(#atx-bot-gold)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    {/* Forearm & Claw */}
    <path d="M19.5 11.5L25.5 14.5" stroke="#E2E8F0" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M25.5 11.8L28 14.5L25.5 17.2" stroke="url(#atx-bot-gold)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    {/* Articulated Joints */}
    <circle cx="11.5" cy="17.5" r="2.2" fill="#0B0F19" stroke="#FDE68A" strokeWidth="1.3" />
    <circle cx="19.5" cy="11.5" r="2.2" fill="#0B0F19" stroke="#F59E0B" strokeWidth="1.3" />
  </svg>
);

function renderOrbitFeatureIcon(id: OrbitFeatureId) {
  switch (id) {
    case 'bitbooster':
      return <BitBoosterUsbIcon />;
    case 'btc-booster':
      return <BitcoinCoinIcon />;
    case 'miner':
      return <IndustrialPickaxeIcon />;
    case 'mining-farms':
      return <MiningFarmsRackIcon />;
    case 'mining-bot':
      return <RoboticMiningArmIcon />;
  }
}

// Helper: Generate brushed obsidian metal canvas texture
function createBrushedMetalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#14171f';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 2) {
      const shade = 16 + ((y * 13) % 14);
      ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 7})`;
      ctx.fillRect(0, y, 512, 1);
    }
    // Subtle precision panel seam lines
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 476, 476);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Helper: Generate high-res glowing Bitcoin emblem plaque texture for ASIC side panel
function createBitcoinEmblemTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 512);

    // Obsidian circular recess
    const bgGrad = ctx.createRadialGradient(256, 256, 30, 256, 256, 240);
    bgGrad.addColorStop(0, '#2a1805');
    bgGrad.addColorStop(0.58, '#120d08');
    bgGrad.addColorStop(1, '#080a0f');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.arc(256, 256, 236, 0, Math.PI * 2);
    ctx.fill();

    // Glowing gold orbital rings inside emblem
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(256, 256, 212, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(256, 256, 184, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing Bitcoin Symbol
    ctx.save();
    ctx.translate(256, 266);
    ctx.rotate(-0.12);
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 32;
    const textGrad = ctx.createLinearGradient(0, -110, 0, 110);
    textGrad.addColorStop(0, '#fffbeb');
    textGrad.addColorStop(0.45, '#fde047');
    textGrad.addColorStop(1, '#ea580c');
    ctx.fillStyle = textGrad;
    ctx.font = '900 220px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('₿', 0, 0);
    ctx.restore();

    // Dual-Mining Micro Legend
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BTC × ATX DUAL HASH', 256, 424);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Helper: Generate top-deck BTC + ATX Dual-Hash Controller OLED display texture
function createDualHashControllerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070a12';
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '800 28px monospace';
    ctx.fillText('ALPHATRDX · ATXBOOSTER', 28, 52);

    ctx.fillStyle = '#f97316';
    ctx.font = '700 22px monospace';
    ctx.fillText('BTC SHA-256  [ACTIVE]', 28, 108);

    // BTC Bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 122, 456, 18);
    const btcGrad = ctx.createLinearGradient(28, 0, 460, 0);
    btcGrad.addColorStop(0, '#f59e0b');
    btcGrad.addColorStop(1, '#fde047');
    ctx.fillStyle = btcGrad;
    ctx.fillRect(28, 122, 392, 18);

    ctx.fillStyle = '#34d399';
    ctx.font = '700 22px monospace';
    ctx.fillText('ATX COMBINED [SYNCED]', 28, 182);

    // ATX Bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 196, 456, 18);
    const atxGrad = ctx.createLinearGradient(28, 0, 440, 0);
    atxGrad.addColorStop(0, '#10b981');
    atxGrad.addColorStop(1, '#f59e0b');
    ctx.fillStyle = atxGrad;
    ctx.fillRect(28, 196, 360, 18);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Helper: Soft radial particle texture
function createParticleSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 248, 220, 1)');
    grad.addColorStop(0.35, 'rgba(251, 191, 36, 0.85)');
    grad.addColorStop(0.75, 'rgba(245, 158, 11, 0.25)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Helper: Contact shadow radial disc
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(18, 11, 4, 0.32)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

export const InstitutionalBitcoinMining3D: React.FC<InstitutionalBitcoinMining3DProps> = ({
  boosterName = 'ATXBooster',
  turboMode = true,
  onAccessMiningPortal,
}) => {
  const sliderId = useId();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pointerTargetRef = useRef({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);

  const [miningIntensity, setMiningIntensity] = useState<number>(() => (turboMode ? 74 : 46));
  const intensityTargetRef = useRef<number>(turboMode ? 74 : 46);
  const [activeFeatureId, setActiveFeatureId] = useState<OrbitFeatureId>('btc-booster');
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [isMobileLimited, setIsMobileLimited] = useState<boolean>(detectLimitedMobileViewport);
  const [renderModeOverride, setRenderModeOverride] = useState<'auto' | '3d' | 'static'>('auto');
  const [fallbackImageError, setFallbackImageError] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mqNarrow = window.matchMedia('(max-width: 767px)');
    const mqCoarse = window.matchMedia('(pointer: coarse) and (max-width: 1024px)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncViewportCapability = () => {
      setIsMobileLimited(detectLimitedMobileViewport());
    };
    mqNarrow.addEventListener('change', syncViewportCapability);
    mqCoarse.addEventListener('change', syncViewportCapability);
    mqMotion.addEventListener('change', syncViewportCapability);
    return () => {
      mqNarrow.removeEventListener('change', syncViewportCapability);
      mqCoarse.removeEventListener('change', syncViewportCapability);
      mqMotion.removeEventListener('change', syncViewportCapability);
    };
  }, []);

  const useStaticFallback =
    webglUnavailable ||
    renderModeOverride === 'static' ||
    (renderModeOverride === 'auto' && isMobileLimited);

  useEffect(() => {
    const nextDefault = turboMode ? 74 : 46;
    setMiningIntensity(nextDefault);
    intensityTargetRef.current = nextDefault;
  }, [turboMode]);

  useEffect(() => {
    intensityTargetRef.current = miningIntensity;
  }, [miningIntensity]);

  const activeTier = getMiningTier(miningIntensity);
  const intensityRatio = miningIntensity / 100;
  const fanRpm = Math.round(2200 + intensityRatio * 7400);
  const estHashrateTh = Math.round(45 + Math.pow(intensityRatio, 1.35) * 1205);
  const amberGlowPct = Math.round(20 + intensityRatio * 80);

  const activeFeature =
    ORBIT_FEATURES.find((f) => f.id === activeFeatureId) || ORBIT_FEATURES[1];

  useEffect(() => {
    if (useStaticFallback) return;
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let contextLost = false;
    let isMounted = true;

    const safeGl = createSafeWebGLRenderer({
      alpha: true,
      powerPreference: 'default',
      onFatalError: () => {
        contextLost = true;
        if (isMounted) setWebglUnavailable(true);
      },
    });
    if (!safeGl) {
      setWebglUnavailable(true);
      return;
    }

    const { renderer, isSoftwareGl, hasFailed, release: releaseRenderer } = safeGl;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const initWidth = Math.max(container.clientWidth, 320);
    const initHeight = Math.max(container.clientHeight, 340);
    renderer.setSize(initWidth, initHeight, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Procedural Studio Environment Map for Brushed Gold & Metallic Reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    let envTarget: THREE.WebGLRenderTarget;
    try {
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    } finally {
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    if (hasFailed() || renderer.getContext().isContextLost()) {
      envTarget.dispose();
      releaseRenderer();
      if (isMounted) setWebglUnavailable(true);
      return;
    }

    scene.environment = envTarget.texture;

    const camera = new THREE.PerspectiveCamera(36, initWidth / initHeight, 0.1, 60);
    camera.position.set(3.55, 2.05, 4.95);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.enableRotate = true;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.66;
    controls.target.set(0, 0.05, 0);
    controls.update();

    const onControlStart = () => {
      isDraggingRef.current = true;
    };
    const onControlEnd = () => {
      isDraggingRef.current = false;
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('end', onControlEnd);

    // Three-Point Studio + Warm Amber Point Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0x8aa8d6, 0x261708, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(5, 7, 5);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 1.35);
    rimLight.position.set(-5.5, 3.5, -4.5);
    scene.add(rimLight);

    const frontFanGlowLight = new THREE.PointLight(0xff8c1a, 5.2, 8, 1.8);
    frontFanGlowLight.position.set(0, 0.05, 2.35);
    scene.add(frontFanGlowLight);

    const sideEmblemLight = new THREE.PointLight(0xfbbf24, 3.8, 7, 1.8);
    sideEmblemLight.position.set(2.35, 0.2, 0.35);
    scene.add(sideEmblemLight);

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const brushedMetalTex = createBrushedMetalTexture();
    brushedMetalTex.anisotropy = maxAniso;
    const btcEmblemTex = createBitcoinEmblemTexture();
    btcEmblemTex.anisotropy = maxAniso;
    const dualControllerTex = createDualHashControllerTexture();
    dualControllerTex.anisotropy = maxAniso;
    const particleTex = createParticleSpriteTexture();
    const shadowTex = createContactShadowTexture();

    // Shared PBR Materials
    const matteChassisMat = new THREE.MeshStandardMaterial({
      color: 0x161a24,
      map: brushedMetalTex,
      metalness: 0.72,
      roughness: 0.44,
    });
    const darkCarbonMat = new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      metalness: 0.55,
      roughness: 0.62,
    });
    const brushedGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5b027,
      metalness: 0.94,
      roughness: 0.19,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
    });
    // Dedicated 3D Chassis Frame Material: brushed gold base with subtle tier-matched emissive pulse
    const chassisFrameMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5b027,
      emissive: TIER_FRAME_COLORS[getMiningTier(intensityTargetRef.current).id].clone(),
      emissiveIntensity: 0.65,
      metalness: 0.88,
      roughness: 0.22,
      clearcoat: 0.5,
      clearcoatRoughness: 0.18,
    });
    const darkGoldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xb47412,
      metalness: 0.88,
      roughness: 0.28,
    });
    const fanBladeLedMat = new THREE.MeshStandardMaterial({
      color: 0xffa726,
      emissive: 0xff6d00,
      emissiveIntensity: 1.55,
      metalness: 0.35,
      roughness: 0.25,
    });
    const ledRingMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xff8c00,
      emissiveIntensity: 2.0,
      metalness: 0.2,
      roughness: 0.2,
    });
    const emblemFaceMat = new THREE.MeshStandardMaterial({
      map: btcEmblemTex,
      emissiveMap: btcEmblemTex,
      emissive: 0xffa822,
      emissiveIntensity: 1.05,
      metalness: 0.5,
      roughness: 0.25,
      transparent: true,
    });
    const controllerScreenMat = new THREE.MeshStandardMaterial({
      map: dualControllerTex,
      emissiveMap: dualControllerTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.22,
      metalness: 0.3,
    });
    const orbitalRingMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      metalness: 0.85,
      roughness: 0.18,
      transparent: true,
      opacity: 0.88,
    });

    // Root Showcase Assembly (for smooth hover parallax + subtle floating cadence)
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // =========================================================================
    // 1. COMPOSITE 3D INDUSTRIAL ASIC CRYPTO MINING RIG (12+ DISTINCT PARTS)
    // =========================================================================
    const rigGroup = new THREE.Group();
    rootGroup.add(rigGroup);

    // (A) Main Matte-Black Metallic Chassis Core
    const chassisW = 2.05;
    const chassisH = 1.24;
    const chassisD = 2.38;
    const mainChassis = new THREE.Mesh(
      new THREE.BoxGeometry(chassisW, chassisH, chassisD),
      matteChassisMat
    );
    mainChassis.castShadow = !isSoftwareGl;
    mainChassis.receiveShadow = !isSoftwareGl;
    rigGroup.add(mainChassis);

    // (B) Recessed Front Faceplate & Rear Exhaust Plate
    const frontFace = new THREE.Mesh(
      new THREE.BoxGeometry(chassisW - 0.14, chassisH - 0.14, 0.08),
      darkCarbonMat
    );
    frontFace.position.set(0, 0, chassisD / 2 + 0.01);
    rigGroup.add(frontFace);

    const rearPlate = new THREE.Mesh(
      new THREE.BoxGeometry(chassisW - 0.16, chassisH - 0.16, 0.08),
      darkCarbonMat
    );
    rearPlate.position.set(0, 0, -chassisD / 2 - 0.01);
    rigGroup.add(rearPlate);

    // (C) Precision Brushed Gold Chassis Frame Rails with Tier-Matched Emissive Pulse
    const sideRailGeo = new THREE.BoxGeometry(0.06, 0.06, chassisD + 0.08);
    const railOffsets: [number, number][] = [
      [chassisW / 2 + 0.01, chassisH / 2 + 0.01],
      [-chassisW / 2 - 0.01, chassisH / 2 + 0.01],
      [chassisW / 2 + 0.01, -chassisH / 2 - 0.01],
      [-chassisW / 2 - 0.01, -chassisH / 2 - 0.01],
    ];
    railOffsets.forEach(([x, y]) => {
      const rail = new THREE.Mesh(sideRailGeo, chassisFrameMat);
      rail.position.set(x, y, 0);
      rigGroup.add(rail);
    });

    // Front & Rear Pulsing Frame Bezel Collars
    const frontHorizGeo = new THREE.BoxGeometry(chassisW + 0.08, 0.055, 0.06);
    const frontVertGeo = new THREE.BoxGeometry(0.055, chassisH + 0.08, 0.06);
    [chassisD / 2 + 0.03, -chassisD / 2 - 0.03].forEach((zPos) => {
      const topBar = new THREE.Mesh(frontHorizGeo, chassisFrameMat);
      topBar.position.set(0, chassisH / 2 + 0.01, zPos);
      rigGroup.add(topBar);

      const botBar = new THREE.Mesh(frontHorizGeo, chassisFrameMat);
      botBar.position.set(0, -chassisH / 2 - 0.01, zPos);
      rigGroup.add(botBar);

      const leftBar = new THREE.Mesh(frontVertGeo, chassisFrameMat);
      leftBar.position.set(-chassisW / 2 - 0.01, 0, zPos);
      rigGroup.add(leftBar);

      const rightBar = new THREE.Mesh(frontVertGeo, chassisFrameMat);
      rightBar.position.set(chassisW / 2 + 0.01, 0, zPos);
      rigGroup.add(rightBar);
    });

    // (D) Top Heatsink Cooling Fin Array (InstancedMesh of 16 Metallic Fins)
    const finCount = 16;
    const finGeo = new THREE.BoxGeometry(chassisW - 0.34, 0.14, 0.04);
    const finsInstanced = new THREE.InstancedMesh(finGeo, darkGoldTrimMat, finCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < finCount; i++) {
      const z = -0.88 + (i / (finCount - 1)) * 1.18;
      dummy.position.set(0, chassisH / 2 + 0.075, z);
      dummy.updateMatrix();
      finsInstanced.setMatrixAt(i, dummy.matrix);
    }
    finsInstanced.instanceMatrix.needsUpdate = true;
    finsInstanced.computeBoundingSphere();
    rigGroup.add(finsInstanced);

    // (E) Top-Mounted BTC + ATX Dual-Hash Controller Module & OLED Display
    const controllerBox = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.22, 0.66),
      darkCarbonMat
    );
    controllerBox.position.set(0, chassisH / 2 + 0.12, 0.68);
    rigGroup.add(controllerBox);

    const controllerTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.22, 0.04, 0.7),
      brushedGoldMat
    );
    controllerTrim.position.set(0, chassisH / 2 + 0.23, 0.68);
    rigGroup.add(controllerTrim);

    const controllerScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.06, 0.52),
      controllerScreenMat
    );
    controllerScreen.rotation.x = -Math.PI / 2;
    controllerScreen.position.set(0, chassisH / 2 + 0.252, 0.68);
    rigGroup.add(controllerScreen);

    // (F) Top Carry Handles & 4 Rubberized Isolation Feet
    const footGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.1, 16);
    [
      [-0.78, -0.92],
      [0.78, -0.92],
      [-0.78, 0.92],
      [0.78, 0.92],
    ].forEach(([fx, fz]) => {
      const foot = new THREE.Mesh(footGeo, darkCarbonMat);
      foot.position.set(fx, -chassisH / 2 - 0.06, fz);
      rigGroup.add(foot);
      const footRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.115, 0.015, 10, 24),
        brushedGoldMat
      );
      footRing.rotation.x = Math.PI / 2;
      footRing.position.set(fx, -chassisH / 2 - 0.03, fz);
      rigGroup.add(footRing);
    });

    // (G) Dual Front Cooling Fans with Continuously Spinning Orange/Gold LED Blades
    const fanRotors: THREE.Group[] = [];
    const buildCoolingFan = (xPos: number) => {
      const fanAssembly = new THREE.Group();
      fanAssembly.position.set(xPos, -0.02, chassisD / 2 + 0.065);

      // Outer Shroud Housing
      const shroud = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.47, 0.12, 32, 1, true),
        darkCarbonMat
      );
      shroud.rotation.x = Math.PI / 2;
      fanAssembly.add(shroud);

      // Metallic Gold Bezel Ring
      const goldBezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.032, 14, 40),
        brushedGoldMat
      );
      goldBezel.position.z = 0.05;
      fanAssembly.add(goldBezel);

      // Glowing Orange/Gold LED Stator Ring inside fan duct
      const ledStator = new THREE.Mesh(
        new THREE.TorusGeometry(0.415, 0.016, 10, 40),
        ledRingMat
      );
      ledStator.position.z = 0.032;
      fanAssembly.add(ledStator);

      // Protective Concentric Guard Wire
      const guardRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.008, 8, 32),
        darkGoldTrimMat
      );
      guardRing.position.z = 0.075;
      fanAssembly.add(guardRing);

      // Spinning Rotor Group (Central Hub + 7 Curved LED Blades)
      const rotor = new THREE.Group();
      rotor.position.z = 0.015;

      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.125, 0.08, 24),
        brushedGoldMat
      );
      hub.rotation.x = Math.PI / 2;
      rotor.add(hub);

      const hubCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.065, 0.095, 20),
        darkCarbonMat
      );
      hubCore.rotation.x = Math.PI / 2;
      rotor.add(hubCore);

      const bladeCount = 7;
      const bladeGeo = new THREE.BoxGeometry(0.11, 0.28, 0.018);
      for (let i = 0; i < bladeCount; i++) {
        const angle = (i / bladeCount) * Math.PI * 2;
        const bladePivot = new THREE.Group();
        bladePivot.rotation.z = angle;

        const blade = new THREE.Mesh(bladeGeo, fanBladeLedMat);
        blade.position.set(0.025, 0.23, 0);
        blade.rotation.y = 0.46;
        blade.rotation.z = -0.22;
        bladePivot.add(blade);
        rotor.add(bladePivot);
      }

      fanAssembly.add(rotor);
      fanRotors.push(rotor);
      rigGroup.add(fanAssembly);
    };

    buildCoolingFan(-0.49);
    buildCoolingFan(0.49);

    // Subtle Front Status LED Strip above the dual fans
    const frontStatusLed = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.028, 0.025),
      ledRingMat
    );
    frontStatusLed.position.set(0, 0.49, chassisD / 2 + 0.058);
    rigGroup.add(frontStatusLed);

    // (H) Glowing Bitcoin Emblem Medallion on Both Side Flanks (+X and -X)
    const addSideBitcoinEmblem = (sideSign: 1 | -1) => {
      const emblemGroup = new THREE.Group();
      emblemGroup.position.set(sideSign * (chassisW / 2 + 0.025), 0.02, 0.05);
      emblemGroup.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;

      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.44, 0.032, 16, 48),
        brushedGoldMat
      );
      emblemGroup.add(bezel);

      const backingDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.43, 0.43, 0.03, 40),
        darkCarbonMat
      );
      backingDisc.rotation.x = Math.PI / 2;
      backingDisc.position.z = -0.01;
      emblemGroup.add(backingDisc);

      const faceMesh = new THREE.Mesh(new THREE.CircleGeometry(0.42, 48), emblemFaceMat);
      faceMesh.position.z = 0.012;
      emblemGroup.add(faceMesh);

      // Decorative side vent louvers flanking the emblem
      const louverGeo = new THREE.BoxGeometry(0.04, 0.56, 0.02);
      [-0.68, -0.58, 0.58, 0.68].forEach((lx) => {
        const louver = new THREE.Mesh(louverGeo, darkGoldTrimMat);
        louver.position.set(lx, 0, -0.005);
        emblemGroup.add(louver);
      });

      rigGroup.add(emblemGroup);
    };

    addSideBitcoinEmblem(1);
    addSideBitcoinEmblem(-1);

    // =========================================================================
    // 2. THREE TILTED LUMINOUS GOLDEN ORBITAL ENERGY RINGS + ORBITING NODES
    // =========================================================================
    const orbitalRingsGroup = new THREE.Group();
    rootGroup.add(orbitalRingsGroup);

    interface RingSpec {
      radius: number;
      tube: number;
      tiltX: number;
      tiltY: number;
      tiltZ: number;
      speed: number;
      mesh: THREE.Group;
    }

    const ringConfigs = [
      { radius: 2.15, tube: 0.022, tiltX: 1.18, tiltY: 0.25, tiltZ: 0.15, speed: 0.42 },
      { radius: 2.48, tube: 0.017, tiltX: -1.04, tiltY: 0.55, tiltZ: -0.35, speed: -0.31 },
      { radius: 2.78, tube: 0.013, tiltX: 0.68, tiltY: -0.78, tiltZ: 0.58, speed: 0.24 },
    ];

    const ringNodes: RingSpec[] = ringConfigs.map((cfg) => {
      const ringHolder = new THREE.Group();
      ringHolder.rotation.set(cfg.tiltX, cfg.tiltY, cfg.tiltZ);

      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.radius, cfg.tube, 14, 96),
        orbitalRingMat
      );
      ringHolder.add(torus);

      // 2 Luminous Energy Packets orbiting on each ring
      const nodeGeo = new THREE.SphereGeometry(cfg.tube * 2.8, 12, 12);
      const node1 = new THREE.Mesh(nodeGeo, ledRingMat);
      node1.position.set(cfg.radius, 0, 0);
      ringHolder.add(node1);

      const node2 = new THREE.Mesh(nodeGeo, ledRingMat);
      node2.position.set(-cfg.radius, 0, 0);
      ringHolder.add(node2);

      orbitalRingsGroup.add(ringHolder);
      return { ...cfg, mesh: ringHolder };
    });

    // =========================================================================
    // 3. SUBTLE FLOATING DATA PARTICLES (GOLDEN HASH STREAM)
    // =========================================================================
    const particleCount = 210;
    const pPositions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);
    const palette = [
      new THREE.Color(0xfef08a),
      new THREE.Color(0xf59e0b),
      new THREE.Color(0xff7a00),
      new THREE.Color(0x34d399),
    ];

    for (let i = 0; i < particleCount; i++) {
      const r = 1.85 + Math.random() * 2.1;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pPositions[i * 3 + 1] = r * Math.cos(phi) * 0.72;
      pPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % palette.length];
      pColors[i * 3] = c.r;
      pColors[i * 3 + 1] = c.g;
      pColors[i * 3 + 2] = c.b;
    }

    const particlesGeo = new THREE.BufferGeometry();
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particlesGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

    const particlesMat = new THREE.PointsMaterial({
      size: 0.11,
      map: particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const particlesMesh = new THREE.Points(particlesGeo, particlesMat);
    rootGroup.add(particlesMesh);

    // Subtle Contact Ground Shadow Plane
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.18;
    scene.add(shadowPlane);

    if (!isSoftwareGl && !hasFailed()) {
      renderer.compile(scene, camera);
    }

    // ResizeObserver for crisp responsive sizing
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 280);
      const h = Math.max(Math.floor(entry.contentRect.height), 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    // WebGL Context Loss Safety
    let isStageVisible = true;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      markWebGLContextLost();
      if (isMounted) setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      contextLost = false;
      if (isMounted) setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Animation Loop (Zero GC, Software WebGL fence-synced pacing)
    let disposed = false;
    let frameId = 0;
    let lastNow = performance.now();
    let elapsed = 0;
    let smoothedIntensity = intensityTargetRef.current / 100;
    let framePulsePhase = 0;
    FRAME_CURRENT_COLOR.copy(TIER_FRAME_COLORS[getMiningTier(intensityTargetRef.current).id]);

    const afterDraw = (cb: () => void) => {
      if (disposed || contextLost || !isStageVisible) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl.isContextLost() || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || contextLost) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || contextLost || !isStageVisible) return;
      if (hasFailed() || renderer.getContext().isContextLost()) {
        contextLost = true;
        markWebGLContextLost();
        if (isMounted) setWebglUnavailable(true);
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;

      // Smooth physically damped spool-up / spool-down toward Mining Intensity slider
      const targetNorm = Math.max(0, Math.min(1, intensityTargetRef.current / 100));
      smoothedIntensity = THREE.MathUtils.damp(smoothedIntensity, targetNorm, 5.2, dt);

      const motionScale = prefersReducedMotion ? 0.15 : 1;
      const fanSpeed = (3.2 + smoothedIntensity * 25.3) * motionScale;

      // Spin Dual Front Cooling Fans continuously in real-time (scales with Mining Intensity)
      fanRotors[0].rotation.z -= dt * fanSpeed;
      fanRotors[1].rotation.z += dt * fanSpeed * 1.04;

      // Rotate 3 Tilted Golden Orbital Rings proportionally to tier intensity
      const ringSpeedMult = (0.45 + smoothedIntensity * 1.7) * motionScale;
      for (let i = 0; i < ringNodes.length; i++) {
        ringNodes[i].mesh.rotation.z += dt * ringNodes[i].speed * ringSpeedMult;
      }

      // Gentle Particle Orbit & Luminous Flux
      particlesMesh.rotation.y += dt * (0.08 + smoothedIntensity * 0.24) * motionScale;
      particlesMesh.rotation.x = Math.sin(elapsed * 0.35) * 0.08 * motionScale;
      particlesMat.opacity = 0.42 + smoothedIntensity * 0.56;

      // Subtle Hover Parallax Tilt + Levitation Cadence (cooperates with OrbitControls)
      const targetHoverY = isDraggingRef.current ? 0 : pointerTargetRef.current.x * 0.24;
      const targetHoverX = isDraggingRef.current ? 0 : pointerTargetRef.current.y * 0.16;
      rootGroup.rotation.y = THREE.MathUtils.damp(rootGroup.rotation.y, targetHoverY, 4.5, dt);
      rootGroup.rotation.x = THREE.MathUtils.damp(rootGroup.rotation.x, targetHoverX, 4.5, dt);
      rigGroup.position.y = Math.sin(elapsed * 1.45) * 0.055 * motionScale;

      // Dynamic Amber Glow Modulation across Lights & Emissive Rig Materials
      BLENDED_AMBER_COLOR.copy(COOL_AMBER_COLOR).lerp(HOT_AMBER_COLOR, smoothedIntensity);
      BLENDED_EMISSIVE_COLOR.copy(COOL_EMISSIVE_COLOR).lerp(
        HOT_EMISSIVE_COLOR,
        smoothedIntensity
      );

      const pulseFreq = 3.2 + smoothedIntensity * 3.8;
      const pulseAmp = (0.18 + smoothedIntensity * 0.62) * motionScale;
      frontFanGlowLight.color.copy(BLENDED_AMBER_COLOR);
      frontFanGlowLight.distance = 5.6 + smoothedIntensity * 4.8;
      frontFanGlowLight.intensity =
        1.6 + smoothedIntensity * 9.4 + Math.sin(elapsed * pulseFreq) * pulseAmp;

      sideEmblemLight.color.copy(BLENDED_AMBER_COLOR);
      sideEmblemLight.intensity = 1.2 + smoothedIntensity * 5.6;
      rimLight.intensity = 0.65 + smoothedIntensity * 1.6;

      fanBladeLedMat.emissive.copy(BLENDED_EMISSIVE_COLOR);
      fanBladeLedMat.emissiveIntensity = 0.45 + smoothedIntensity * 3.0;

      ledRingMat.emissive.copy(BLENDED_EMISSIVE_COLOR);
      ledRingMat.emissiveIntensity = 0.65 + smoothedIntensity * 3.15;

      emblemFaceMat.emissiveIntensity = 0.4 + smoothedIntensity * 1.55;
      orbitalRingMat.emissiveIntensity = 0.45 + smoothedIntensity * 2.1;
      orbitalRingMat.opacity = 0.45 + smoothedIntensity * 0.53;
      controllerScreenMat.emissiveIntensity = 0.55 + smoothedIntensity * 0.65;

      // Subtle Tier-Matched Color-Pulsing Animation on 3D Rig Chassis Frame
      const liveTierId = getMiningTier(intensityTargetRef.current).id;
      const targetFrameColor = TIER_FRAME_COLORS[liveTierId];
      const colorLerpAlpha = 1 - Math.exp(-5.5 * dt);
      FRAME_CURRENT_COLOR.lerp(targetFrameColor, colorLerpAlpha);
      chassisFrameMat.emissive.copy(FRAME_CURRENT_COLOR);

      const framePulseSpeed =
        liveTierId === 'overdrive'
          ? 5.0
          : liveTierId === 'institutional'
            ? 3.4
            : liveTierId === 'pro'
              ? 2.3
              : 1.45;
      framePulsePhase += dt * framePulseSpeed * motionScale;
      const frameBreath = 0.5 + 0.5 * Math.sin(framePulsePhase);
      const frameBase = 0.22 + smoothedIntensity * 0.68;
      const frameSwing = (0.24 + smoothedIntensity * 0.72) * (prefersReducedMotion ? 0.2 : 1);
      chassisFrameMat.emissiveIntensity = frameBase + frameBreath * frameSwing;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const stopVisibility = observeStageVisibility(container, (visible) => {
      const wasHidden = !isStageVisible;
      isStageVisible = visible;
      if (visible && wasHidden && !disposed && !contextLost) {
        lastNow = performance.now();
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        frameId = requestAnimationFrame(tick);
      } else if (!visible) {
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      }
    });

    tick();

    return () => {
      isMounted = false;
      disposed = true;
      stopVisibility();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('end', onControlEnd);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      // Dispose all geometries, materials, and textures
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      brushedMetalTex.dispose();
      btcEmblemTex.dispose();
      dualControllerTex.dispose();
      particleTex.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      releaseRenderer();
    };
  }, [useStaticFallback]);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    pointerTargetRef.current = { x: nx, y: ny };
  };

  const handleStagePointerLeave = () => {
    pointerTargetRef.current = { x: 0, y: 0 };
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-[#05070D] shadow-[0_28px_80px_rgba(0,0,0,0.8)]">
      {/* Deep Obsidian & Warm Amber Ambient Radial Backlight (scales smoothly with Mining Intensity) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-24 left-1/4 w-[460px] h-[460px] rounded-full bg-amber-500/20 blur-[130px] transition-opacity duration-200 ${
          miningIntensity >= 85
            ? 'opacity-100'
            : miningIntensity >= 60
              ? 'opacity-80'
              : miningIntensity >= 30
                ? 'opacity-55'
                : 'opacity-30'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -bottom-28 right-10 w-[400px] h-[400px] rounded-full bg-orange-600/18 blur-[120px] transition-opacity duration-200 ${
          miningIntensity >= 85
            ? 'opacity-100'
            : miningIntensity >= 60
              ? 'opacity-75'
              : miningIntensity >= 30
                ? 'opacity-50'
                : 'opacity-25'
        }`}
      />

      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center p-5 sm:p-7 lg:p-8">
        {/* LEFT + CENTER: Interactive 3D ASIC Mining Rig & 5 Orbiting Glassmorphism Feature Cards */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div
            ref={stageRef}
            onPointerMove={useStaticFallback ? undefined : handleStagePointerMove}
            onPointerLeave={useStaticFallback ? undefined : handleStagePointerLeave}
            className={`relative w-full h-[290px] sm:h-[420px] xl:h-[510px] rounded-2xl border ${activeTier.stageBorderClass} bg-[radial-gradient(circle_at_50%_48%,rgba(245,158,11,0.14)_0%,rgba(12,15,24,0.92)_52%,rgba(5,7,13,1)_100%)] overflow-hidden transition-colors duration-300`}
          >
            {/* Subtle Real-Time Tier-Matched Color-Pulsing Frame Overlay (Compositor-Only Opacity) */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 z-[15] rounded-2xl border transition-colors duration-300 ${activeTier.framePulseClass}`}
            />

            {/* Dedicated Isolated Three.js WebGL Canvas Mount OR High-Resolution Mobile Static Fallback */}
            {!useStaticFallback ? (
              <div
                ref={mountRef}
                aria-label="Interactive 3D Industrial ASIC Bitcoin and ATX Combined Mining Rig"
                className="w-full h-full cursor-grab active:cursor-grabbing"
              />
            ) : (
              <div className="relative w-full h-full flex items-center justify-center bg-[#05070D]">
                {/* Dynamic Amber Aura Responding to Mining Intensity Slider in Static Mode */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_52%,rgba(245,158,11,0.34)_0%,rgba(234,88,12,0.12)_38%,rgba(5,7,13,0)_74%)] transition-opacity duration-200 ${
                    miningIntensity >= 85
                      ? 'opacity-100'
                      : miningIntensity >= 60
                        ? 'opacity-75'
                        : miningIntensity >= 30
                          ? 'opacity-50'
                          : 'opacity-25'
                  }`}
                />

                {!fallbackImageError ? (
                  <img
                    src={MINING_RIG_FALLBACK_IMG}
                    alt="ALPHATRDX Institutional 3D Industrial ASIC Bitcoin and ATX Combined Mining Rig"
                    referrerPolicy="no-referrer"
                    loading="eager"
                    decoding="async"
                    onError={() => setFallbackImageError(true)}
                    className={`relative z-[1] w-full h-full object-contain px-2 py-4 sm:px-6 sm:py-5 select-none transition-[filter,transform] duration-200 ${
                      miningIntensity >= 85
                        ? 'brightness-115 saturate-125 scale-[1.02]'
                        : miningIntensity >= 60
                          ? 'brightness-105 saturate-110 scale-100'
                          : miningIntensity >= 30
                            ? 'brightness-95 saturate-100 scale-100'
                            : 'brightness-75 saturate-75 scale-[0.98]'
                    }`}
                  />
                ) : (
                  <div className="relative z-[1] flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <div className="w-24 h-24 rounded-2xl border border-amber-400/50 bg-gradient-to-br from-[#141720] via-[#1f1608] to-[#080a10] flex items-center justify-center shadow-[0_0_40px_rgba(245,158,11,0.3)]">
                      <BitcoinCoinIcon />
                    </div>
                    <div className="font-display font-bold text-white text-base">
                      ALPHATRDX ASIC Dual-Hash Rig
                    </div>
                    <p className="text-xs text-slate-400 max-w-xs">
                      Combined BTC + ATX hardware mining cluster telemetry active.
                    </p>
                  </div>
                )}

                {/* Seamless Edge Scrim Blending Image Perimeter into Obsidian Frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[2] bg-[radial-gradient(circle_at_50%_50%,transparent_54%,rgba(5,7,13,0.72)_100%)]"
                />
              </div>
            )}

            {/* Subtle Top Mode Indicator + Optional Live 3D / Lite View Toggle */}
            <div className="absolute top-3 left-3 right-3 z-10 flex items-center justify-between gap-2 pointer-events-none">
              <div className="px-2.5 sm:px-3 py-1 rounded-md bg-[#090D18]/90 border border-amber-500/25 text-[11px] font-mono text-amber-200/90 inline-flex items-center gap-1.5 min-w-0 truncate">
                {useStaticFallback ? (
                  <>
                    <ImageIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">HD Rig Render · BTC + ATX</span>
                  </>
                ) : (
                  <>
                    <Move3d className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate">Drag to Rotate · BTC + ATX Core</span>
                  </>
                )}
              </div>

              {!webglUnavailable && (
                <button
                  type="button"
                  onClick={() => setRenderModeOverride(useStaticFallback ? '3d' : 'static')}
                  className="pointer-events-auto px-2.5 py-1.5 rounded-md bg-[#090D18]/90 border border-amber-500/35 hover:border-amber-400 text-[11px] font-medium text-amber-200 hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  title={
                    useStaticFallback
                      ? 'Switch to interactive WebGL 3D view'
                      : 'Switch to lightweight HD static image'
                  }
                >
                  {useStaticFallback ? (
                    <>
                      <Box className="w-3.5 h-3.5 text-amber-400" />
                      <span className="hidden sm:inline">Interactive 3D</span>
                      <span className="sm:hidden">3D View</span>
                    </>
                  ) : (
                    <>
                      <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                      <span>Lite View</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* 5 Floating Translucent Dark-Gold Cards Orbiting Around the 3D Rig (XL Desktop) */}
            <div className="hidden xl:block pointer-events-none absolute inset-0 z-20">
              {ORBIT_FEATURES.map((item) => {
                const isSelected = activeFeatureId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveFeatureId(item.id)}
                    aria-pressed={isSelected}
                    className={`pointer-events-auto absolute ${item.desktopPosClass} w-[198px] p-3 rounded-xl border text-left transition-all duration-200 ${
                      isSelected
                        ? 'bg-[#121622]/95 border-amber-400 shadow-[0_0_26px_rgba(245,158,11,0.32)] -translate-y-0.5'
                        : 'bg-[#0B0F1A]/90 border-amber-500/35 hover:border-amber-400/80 hover:bg-[#101524]/95 shadow-[0_14px_34px_rgba(0,0,0,0.65)]'
                    }`}
                  >
                    {item.badge && (
                      <span className="absolute -top-2.5 right-2.5 px-2 py-0.5 rounded text-[9px] font-mono font-extrabold tracking-wider text-slate-950 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 shadow-[0_0_14px_rgba(251,146,60,0.7)]">
                        {item.badge}
                      </span>
                    )}
                    <div className="flex items-center gap-2.5">
                      {renderOrbitFeatureIcon(item.id)}
                      <div className="min-w-0">
                        <div className="font-display font-bold text-xs text-white leading-tight truncate">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-amber-300/85 truncate mt-0.5">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile / Tablet Responsive Grid for the 5 Feature Cards (Graceful Fallback below 3D Rig) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 xl:hidden">
            {ORBIT_FEATURES.map((item) => {
              const isSelected = activeFeatureId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveFeatureId(item.id)}
                  aria-pressed={isSelected}
                  className={`relative p-3 rounded-xl border text-left transition-colors ${
                    isSelected
                      ? 'bg-[#121622] border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.22)]'
                      : 'bg-[#0A0E19]/90 border-amber-500/30 hover:border-amber-400/70'
                  }`}
                >
                  {item.badge && (
                    <span className="absolute -top-2 right-2.5 px-2 py-0.5 rounded text-[9px] font-mono font-extrabold tracking-wider text-slate-950 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 shadow-[0_0_12px_rgba(251,146,60,0.65)]">
                      {item.badge}
                    </span>
                  )}
                  <div className="flex items-center gap-2.5">
                    {renderOrbitFeatureIcon(item.id)}
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-amber-300/85 truncate">{item.subtitle}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Mining Intensity Dock (Adjusts 3D Fan Speed & Amber Glow Across Tiers) */}
          <div className="p-4 rounded-xl bg-[#0B0F1A] border border-amber-500/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Gauge className="w-4 h-4 text-amber-400 shrink-0" />
                <label
                  htmlFor={sliderId}
                  className="font-display font-bold text-xs sm:text-sm text-white whitespace-nowrap"
                >
                  Mining Intensity
                </label>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className={`font-mono text-xs font-semibold truncate transition-colors duration-200 ${activeTier.labelColorClass}`}>
                  {activeTier.label}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono tabular-nums text-slate-300">
                <span>
                  <strong className="text-amber-300">{fanRpm.toLocaleString()}</strong> RPM
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span>
                  <strong className="text-emerald-300">{estHashrateTh.toLocaleString()}</strong> TH/s
                </span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3 h-3 text-orange-400 shrink-0" />
                  <strong className="text-orange-300">{amberGlowPct}%</strong> Glow
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={miningIntensity}
                onChange={(e) => setMiningIntensity(Number(e.target.value))}
                aria-label="Mining Intensity"
                aria-valuetext={`${miningIntensity} percent, ${activeTier.label}, ${fanRpm} RPM`}
                className="w-full h-2.5 rounded-lg appearance-none cursor-pointer bg-slate-800 accent-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F1A]"
              />

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-0.5">
                {MINING_TIERS.map((tier) => {
                  const isActive = activeTier.id === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => setMiningIntensity(tier.preset)}
                      aria-pressed={isActive}
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap truncate ${
                        isActive
                          ? tier.activeButtonClass
                          : 'bg-[#070A12] text-slate-400 border border-slate-800 hover:text-slate-200 hover:border-amber-500/40'
                      }`}
                    >
                      {tier.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">{activeTier.summary}</p>
          </div>

          {/* Active Inspected Module Info Strip */}
          <div className="px-4 py-3 rounded-xl bg-[#0B0F1A]/90 border border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-display font-bold text-amber-200 whitespace-nowrap">
                {activeFeature.title}:
              </span>
              <span className="text-slate-300 truncate sm:whitespace-normal">
                {activeFeature.dualHashNote}
              </span>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE: Headline, BTC & ATX Combined Mining Architecture, and Glowing Metallic Gold CTA */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-amber-400">
              <span>{boosterName} Engine</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400 font-semibold">BTC + ATX Combined Mining</span>
            </div>

            <h1 className="font-display font-extrabold text-white text-3xl sm:text-4xl tracking-tight leading-[1.08] text-balance">
              Institutional Bitcoin Mining
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              Access the global computing hash rate. Secure and optimize your mining with our integrated platform and intelligent automation.
            </p>
          </div>

          {/* BTC & ATX Combined Dual-Mining Architecture Card */}
          <div className="p-4 rounded-xl bg-[#0B0F1B] border border-amber-500/30 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-display font-bold text-amber-300 inline-flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-amber-400" />
                <span>BTC &amp; ATX Dual-Hash Architecture</span>
              </span>
              <span className="font-mono text-[11px] text-emerald-400 font-semibold">
                2-in-1 Yield
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Every active <strong className="text-white">{boosterName}</strong> hardware cluster simultaneously mines{' '}
              <strong className="text-amber-300">Bitcoin (BTC · SHA-256)</strong> and compounds bonus{' '}
              <strong className="text-emerald-300">ALPHATRDX Coin (ATX)</strong> allocations from one unified hash stream—doubling asset exposure with zero extra power fee.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
              <div className="p-2.5 rounded-lg bg-[#070A12] border border-amber-500/25">
                <div className="text-[10px] font-mono text-amber-400">PRIMARY HASH</div>
                <div className="font-display font-bold text-white mt-0.5">Bitcoin (BTC)</div>
                <div className="text-[11px] font-mono text-slate-400 tabular-nums">SHA-256 Pool</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#070A12] border border-emerald-500/25">
                <div className="text-[10px] font-mono text-emerald-400">COMBINED BONUS</div>
                <div className="font-display font-bold text-white mt-0.5">ALPHATRDX (ATX)</div>
                <div className="text-[11px] font-mono text-slate-400 tabular-nums">Auto Dual-Credit</div>
              </div>
            </div>
          </div>

          {/* Quick Trust Specs */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>60fps Live ASIC Telemetry</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Mon–Fri Auto Settlement</span>
            </span>
          </div>

          {/* Glowing Metallic Gold Call-to-Action Button */}
          <div className="pt-1">
            <button
              type="button"
              onClick={onAccessMiningPortal}
              className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-500 hover:from-amber-400 hover:via-yellow-300 hover:to-orange-400 text-slate-950 font-display font-extrabold text-sm sm:text-base tracking-tight shadow-[0_0_28px_rgba(245,158,11,0.48)] hover:shadow-[0_0_36px_rgba(251,191,36,0.68)] transition-all duration-200 inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <span>Access Mining Portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
