import React, { useEffect, useId, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Bot,
  Coins,
  Globe,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { NavSection } from '../types/platform';
import { usePlatform } from '../context/PlatformContext';
import {
  createSafeWebGLRenderer,
  markWebGLContextLost,
  observeStageVisibility,
} from '../utils/webglSupport';

export interface AlphatradexLogo3DProps {
  variant?: 'mark' | 'badge' | 'hero';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  companyName?: string;
  companyGoal?: string;
  tokenTicker?: string;
  onSelectFeature?: (section: NavSection) => void;
  className?: string;
}

const SIZE_MAP: Record<NonNullable<AlphatradexLogo3DProps['size']>, string> = {
  xs: 'w-7 h-7',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
};

const _targetQuat = new THREE.Quaternion();
const _targetEuler = new THREE.Euler();
const _instDummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

function createPrecisionDialTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;

    const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 250);
    bg.addColorStop(0, '#131d33');
    bg.addColorStop(0.6, '#09101f');
    bg.addColorStop(1, '#04070e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Subtle polar quantitative grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1.2;
    [84, 132, 182, 224].forEach((r) => {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    });

    // 60 precision market clock ticks
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const isMajor = i % 5 === 0;
      const rIn = isMajor ? 198 : 210;
      const rOut = 222;
      ctx.strokeStyle = isMajor ? 'rgba(251, 191, 36, 0.85)' : 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = isMajor ? 2.5 : 1.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      ctx.stroke();
    }

    // Subtle directional crosshairs
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 170, cy);
    ctx.lineTo(cx + 170, cy);
    ctx.moveTo(cx, cy - 170);
    ctx.lineTo(cx, cy + 170);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSymbolCoinTexture(
  symbol: string,
  bgStart: string,
  bgEnd: string,
  ringColor: string,
  textColor = '#FFFFFF'
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const grad = ctx.createRadialGradient(cx - 32, cy - 32, 16, cx, cy, 126);
    grad.addColorStop(0, bgStart);
    grad.addColorStop(1, bgEnd);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 126, 0, Math.PI * 2);
    ctx.fill();

    // Inner milled coin ridge
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, 108, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, 94, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = textColor;
    ctx.font = '800 124px Outfit, Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(symbol, cx, cy + 7);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 8, cx, cx, cx);
    grad.addColorStop(0, 'rgba(245, 158, 11, 0.34)');
    grad.addColorStop(0.42, 'rgba(16, 185, 129, 0.14)');
    grad.addColorStop(0.75, 'rgba(2, 6, 23, 0.25)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Isometric 3D metallic crest SVG (zero WebGL context overhead for navbars, sidebars, badges).
 * Visualizes: Hexagonal Crypto Vault + Ascending Trading Candlesticks + Breakout Vector + AI Node + Orbital Ring.
 */
export const AlphatradexCrestMark: React.FC<{
  sizeClass?: string;
  companyName?: string;
  className?: string;
}> = ({ sizeClass = 'w-10 h-10', companyName = 'Alphatrdx.com', className = '' }) => {
  const { platformConfig } = usePlatform();
  const customLogoUrl = platformConfig.liveOverrides?.brandLogoUrl?.trim() || '';
  const uid = useId().replace(/:/g, '');
  const goldGrad = `atx-gold-${uid}`;
  const goldDarkGrad = `atx-gold-dark-${uid}`;
  const obsidianGrad = `atx-obs-${uid}`;
  const rimGrad = `atx-rim-${uid}`;
  const emeraldGrad = `atx-em-${uid}`;
  const cyberGrad = `atx-cy-${uid}`;
  const glowId = `atx-glow-${uid}`;

  if (customLogoUrl) {
    return (
      <span
        data-edit-kind="branding"
        data-edit-key="brand_logo"
        data-edit-label="Site Brand & Logo"
        className={`relative inline-flex items-center justify-center shrink-0 select-none group overflow-hidden rounded-lg ${sizeClass} ${className}`}
        title={`${companyName} — Official Brand Mark`}
      >
        <img
          src={customLogoUrl}
          alt={companyName}
          className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
        />
      </span>
    );
  }

  return (
    <span
      data-edit-kind="branding"
      data-edit-key="brand_logo"
      data-edit-label="Site Brand & Logo"
      className={`relative inline-flex items-center justify-center shrink-0 select-none group ${sizeClass} ${className}`}
      aria-hidden="true"
      title={`${companyName} — Trading · Mining · Exchanger · BTC Vault`}
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-[0_6px_16px_rgba(245,158,11,0.42)] transition-transform duration-300 group-hover:scale-105"
      >
        <defs>
          <linearGradient id={obsidianGrad} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="45%" stopColor="#0B1222" />
            <stop offset="100%" stopColor="#030712" />
          </linearGradient>
          <linearGradient id={rimGrad} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="32%" stopColor="#F59E0B" />
            <stop offset="72%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <linearGradient id={goldGrad} x1="16" y1="12" x2="48" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="35%" stopColor="#FBBF24" />
            <stop offset="78%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={goldDarkGrad} x1="28" y1="16" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#7C2D12" />
          </linearGradient>
          <linearGradient id={emeraldGrad} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6EE7B7" />
            <stop offset="55%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#047857" />
          </linearGradient>
          <linearGradient id={cyberGrad} x1="22" y1="8" x2="48" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <filter id={glowId} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="1.25" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <path
          d="M32 5.5L55 18.8V45.2L32 58.5L9 45.2V18.8L32 5.5Z"
          fill="#020617"
          transform="translate(0, 2.4)"
          opacity="0.78"
        />

        <path
          d="M32 4L55.5 17.5V44.5L32 58L8.5 44.5V17.5L32 4Z"
          fill={`url(#${rimGrad})`}
        />

        <path
          d="M32 7.2L52.6 19.1V42.9L32 54.8L11.4 42.9V19.1L32 7.2Z"
          fill={`url(#${obsidianGrad})`}
        />

        <path
          d="M32 7.2L52.6 19.1L32 30.8L11.4 19.1L32 7.2Z"
          fill="#FFFFFF"
          opacity="0.065"
        />

        <circle
          cx="32"
          cy="31"
          r="17.2"
          stroke="#F59E0B"
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="2.5 3.2"
        />

        {/* Trading Candlesticks */}
        <g>
          <line x1="24.5" y1="32" x2="24.5" y2="43.5" stroke="#34D399" strokeWidth="1.2" strokeLinecap="round" />
          <rect x="22.6" y="34.8" width="3.8" height="6.2" rx="0.9" fill={`url(#${emeraldGrad})`} />

          <line x1="32" y1="25" x2="32" y2="41.5" stroke="#6EE7B7" strokeWidth="1.3" strokeLinecap="round" />
          <rect x="30" y="28.2" width="4" height="9.4" rx="0.9" fill={`url(#${emeraldGrad})`} />

          <line x1="39.5" y1="19.5" x2="39.5" y2="38" stroke="#FDE047" strokeWidth="1.3" strokeLinecap="round" />
          <rect x="37.5" y="22.2" width="4" height="10.8" rx="0.9" fill={`url(#${goldGrad})`} />
        </g>

        <path
          d="M32 14.2L45.2 45.2H39.4L36.5 38.2H27.5L24.6 45.2H18.8L32 14.2ZM32 22.8L29.1 32.6H34.9L32 22.8Z"
          fill={`url(#${goldDarkGrad})`}
          transform="translate(1.3, 1.8)"
          opacity="0.92"
        />

        <path
          d="M32 14.2L45.2 45.2H39.4L36.5 38.2H27.5L24.6 45.2H18.8L32 14.2ZM32 22.8L29.1 32.6H34.9L32 22.8Z"
          fill={`url(#${goldGrad})`}
          filter={`url(#${glowId})`}
        />

        <path
          d="M17.5 37.8L28.5 29.8L34.2 32.6L46.8 18.4"
          stroke="#38BDF8"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M42.2 18.2L47.3 17.8L46.5 22.9"
          stroke="#7DD3FC"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <ellipse
          cx="32"
          cy="31"
          rx="24.2"
          ry="8.4"
          transform="rotate(-24 32 31)"
          stroke={`url(#${goldGrad})`}
          strokeWidth="1.4"
          strokeOpacity="0.72"
        />

        <polygon
          points="32,8.8 35.2,12 32,15.2 28.8,12"
          fill={`url(#${cyberGrad})`}
          stroke="#E0F2FE"
          strokeWidth="0.6"
        />
      </svg>
    </span>
  );
};

interface AnimatedCandleBar {
  body: THREE.Mesh;
  wick: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
  baseX: number;
  baseY: number;
  phase: number;
  speed: number;
  amp: number;
}

interface BitcoinBubbleUnit {
  group: THREE.Group;
  coin: THREE.Mesh;
  shell: THREE.Mesh;
  xBase: number;
  zBase: number;
  y: number;
  speed: number;
  phase: number;
  popY: number;
  radius: number;
}

interface BurstSpark {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  isGold: boolean;
}

/**
 * Interactive WebGL 3D Alphatrdx.com Visual Ecosystem Stage:
 * - Central brushed 24K gold hexagonal vault + sculpted "A" monogram
 * - 5 Live oscillating Up/Down Trading Candlesticks (bullish emerald / bearish crimson / breakout gold)
 * - Orbiting composite 3D ASIC Mining Machine (chassis, cooling fins, twin high-RPM fans, hash LEDs)
 * - Orbiting 3D Exchanger Swap System (counter-rotating swap arcs, arrowheads, USD <-> USDT energy transfer)
 * - Rising iridescent Bitcoin (₿) Bubble Blast system with radial shockwave ring & InstancedMesh spark pop bursts
 * - Drag 3D emblem to inspect + click/tap anywhere on stage to trigger a live Bitcoin Bubble Blast!
 */
const HeroLogoWebGLStage: React.FC<{
  companyName: string;
  focusedDomain: NavSection | null;
}> = ({ companyName, focusedDomain }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const focusedDomainRef = useRef<NavSection | null>(focusedDomain);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    focusedDomainRef.current = focusedDomain;
  }, [focusedDomain]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let contextLost = false;
    let isStageVisible = true;
    let isMounted = true;

    const safeGl = createSafeWebGLRenderer({
      alpha: true,
      powerPreference: 'default',
      onFatalError: () => {
        contextLost = true;
        if (isMounted) setWebglFailed(true);
      },
    });
    if (!safeGl) {
      setWebglFailed(true);
      return;
    }

    const { renderer, isSoftwareGl, hasFailed, release: releaseRenderer } = safeGl;

    const width = Math.max(container.clientWidth, 260);
    const height = Math.max(container.clientHeight, 240);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      markWebGLContextLost();
      if (isMounted) setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0, 0.18, 7.65);
    camera.lookAt(0, -0.02, 0);

    // Studio reflection environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    let envTarget: THREE.WebGLRenderTarget;
    try {
      envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    } finally {
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    if (hasFailed() || contextLost) {
      envTarget.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      releaseRenderer();
      if (isMounted) setWebglFailed(true);
      return;
    }

    scene.environment = envTarget.texture;

    // 3-point + studio softbox lighting
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1c1917, 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe4b5, 2.75);
    keyLight.position.set(4.5, 5.5, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.9);
    rimLight.position.set(-5.2, -2.0, -4.5);
    scene.add(rimLight);

    const coreAmberLight = new THREE.PointLight(0xf59e0b, 3.8, 11, 1.7);
    coreAmberLight.position.set(0.3, 0.25, 2.45);
    scene.add(coreAmberLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight(0xfde68a, 4.2, 3.8, 1.4);
      softbox.position.set(-2.5, 3.0, 3.6);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    // Procedural Textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const dialTex = createPrecisionDialTexture();
    dialTex.anisotropy = maxAniso;
    const shadowTex = createContactShadowTexture();
    const btcCoinTex = createSymbolCoinTexture('₿', '#FDE047', '#EA580C', '#FEF08A', '#FFFFFF');
    btcCoinTex.anisotropy = maxAniso;
    const usdtCoinTex = createSymbolCoinTexture('₮', '#34D399', '#047857', '#A7F3D0', '#FFFFFF');
    usdtCoinTex.anisotropy = maxAniso;
    const usdCoinTex = createSymbolCoinTexture('$', '#FBBF24', '#B45309', '#FDE68A', '#FFFFFF');
    usdCoinTex.anisotropy = maxAniso;

    // PBR Materials
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf59e0b,
      metalness: 0.94,
      roughness: 0.16,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      anisotropy: 0.72,
      emissive: 0x451a03,
      emissiveIntensity: 0.24,
    });

    const brightGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      metalness: 0.96,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      anisotropy: 0.8,
      emissive: 0x92400e,
      emissiveIntensity: 0.34,
    });

    const obsidianMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1120,
      metalness: 0.45,
      roughness: 0.44,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
    });

    const titaniumMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.86,
      roughness: 0.38,
    });

    const darkChassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.75,
      roughness: 0.42,
    });

    const fanBladeMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.45,
      roughness: 0.22,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
    });

    const hashLedMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });

    const emeraldSwapMat = new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      metalness: 0.25,
      roughness: 0.14,
      clearcoat: 1.0,
      emissive: 0x10b981,
      emissiveIntensity: 1.1,
    });

    const cyberCoreMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.35,
      roughness: 0.1,
      clearcoat: 1.0,
      emissive: 0x0284c7,
      emissiveIntensity: 1.15,
    });

    const dialFaceMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.35,
      metalness: 0.45,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const glassBezelMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      metalness: 0.0,
      roughness: 0.06,
      clearcoat: 1.0,
      ior: 1.54,
      thickness: 0.35,
      transmission: isSoftwareGl ? 0 : 0.82,
      transparent: true,
      opacity: isSoftwareGl ? 0.16 : 1,
      depthWrite: false,
    });

    const bubbleShellMat = new THREE.MeshPhysicalMaterial({
      color: 0xfef3c7,
      metalness: 0.08,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.26,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.22,
      depthWrite: false,
    });

    const btcFaceMat = new THREE.MeshStandardMaterial({
      map: btcCoinTex,
      metalness: 0.6,
      roughness: 0.22,
      emissive: 0xb45309,
      emissiveIntensity: 0.28,
    });

    const usdtFaceMat = new THREE.MeshStandardMaterial({
      map: usdtCoinTex,
      metalness: 0.5,
      roughness: 0.22,
      emissive: 0x065f46,
      emissiveIntensity: 0.25,
    });

    const usdFaceMat = new THREE.MeshStandardMaterial({
      map: usdCoinTex,
      metalness: 0.62,
      roughness: 0.2,
      emissive: 0x92400e,
      emissiveIntensity: 0.25,
    });

    const energyRingMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf97316,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.5,
    });

    const emblemGroup = new THREE.Group();
    scene.add(emblemGroup);

    // 1. Hexagonal Obsidian Vault Backplate
    const hexOuter = new THREE.Shape();
    const hexRadius = 1.56;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const x = Math.cos(a) * hexRadius;
      const y = Math.sin(a) * hexRadius;
      if (i === 0) hexOuter.moveTo(x, y);
      else hexOuter.lineTo(x, y);
    }
    hexOuter.closePath();

    const hexBackGeo = new THREE.ExtrudeGeometry(hexOuter, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.07,
      bevelSegments: 4,
    });
    hexBackGeo.center();
    const hexBackMesh = new THREE.Mesh(hexBackGeo, obsidianMat);
    hexBackMesh.position.z = -0.18;
    emblemGroup.add(hexBackMesh);

    // 2. Machined Precision Chronograph Market Dial Disc
    const dialGeo = new THREE.CircleGeometry(1.22, 64);
    const dialMesh = new THREE.Mesh(dialGeo, dialFaceMat);
    dialMesh.position.z = 0.025;
    emblemGroup.add(dialMesh);

    // 3. Machined Gold Hexagonal Outer Frame Bezel
    const frameShape = new THREE.Shape();
    const outerR = 1.7;
    const innerR = 1.51;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const x = Math.cos(a) * outerR;
      const y = Math.sin(a) * outerR;
      if (i === 0) frameShape.moveTo(x, y);
      else frameShape.lineTo(x, y);
    }
    frameShape.closePath();

    const frameHole = new THREE.Path();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const x = Math.cos(a) * innerR;
      const y = Math.sin(a) * innerR;
      if (i === 0) frameHole.moveTo(x, y);
      else frameHole.lineTo(x, y);
    }
    frameHole.closePath();
    frameShape.holes.push(frameHole);

    const frameGeo = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    frameGeo.center();
    const frameMesh = new THREE.Mesh(frameGeo, goldMat);
    frameMesh.position.z = -0.02;
    emblemGroup.add(frameMesh);

    // 4. Sculpted 3D "A" Vault Monogram
    const letterShape = new THREE.Shape();
    letterShape.moveTo(0, 1.02);
    letterShape.lineTo(0.84, -0.88);
    letterShape.lineTo(0.46, -0.88);
    letterShape.lineTo(0.25, -0.36);
    letterShape.lineTo(-0.25, -0.36);
    letterShape.lineTo(-0.46, -0.88);
    letterShape.lineTo(-0.84, -0.88);
    letterShape.closePath();

    const letterAperture = new THREE.Path();
    letterAperture.moveTo(0, 0.34);
    letterAperture.lineTo(-0.17, -0.1);
    letterAperture.lineTo(0.17, -0.1);
    letterAperture.closePath();
    letterShape.holes.push(letterAperture);

    const letterGeo = new THREE.ExtrudeGeometry(letterShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.042,
      bevelSegments: 4,
    });
    letterGeo.center();
    const letterMesh = new THREE.Mesh(letterGeo, brightGoldMat);
    letterMesh.position.set(0, 0.02, 0.16);
    emblemGroup.add(letterMesh);

    // 5. LIVE UP/DOWN 5-BAR TRADING CANDLESTICK ENGINE (Dynamic Bullish Green / Bearish Red)
    const candleGroup = new THREE.Group();
    candleGroup.position.set(0, -0.06, 0.42);
    const candleBars: AnimatedCandleBar[] = [];
    const candleConfigs = [
      { x: -0.68, baseY: -0.26, phase: 0.0, speed: 2.05, amp: 0.26 },
      { x: -0.34, baseY: -0.14, phase: 1.35, speed: 2.55, amp: 0.3 },
      { x: 0.0, baseY: -0.02, phase: 2.5, speed: 1.9, amp: 0.32 },
      { x: 0.34, baseY: 0.08, phase: 3.7, speed: 2.35, amp: 0.34 },
      { x: 0.68, baseY: 0.18, phase: 4.9, speed: 2.75, amp: 0.3 },
    ];
    const sharedCandleGeo = new THREE.BoxGeometry(0.135, 1, 0.135);
    const sharedWickGeo = new THREE.CylinderGeometry(0.017, 0.017, 1, 10);

    candleConfigs.forEach((cfg) => {
      const barMat = new THREE.MeshPhysicalMaterial({
        color: 0x10b981,
        metalness: 0.16,
        roughness: 0.14,
        clearcoat: 1.0,
        emissive: 0x10b981,
        emissiveIntensity: 1.25,
      });
      const body = new THREE.Mesh(sharedCandleGeo, barMat);
      body.position.set(cfg.x, cfg.baseY, 0.02);
      candleGroup.add(body);

      const wick = new THREE.Mesh(sharedWickGeo, titaniumMat);
      wick.position.set(cfg.x, cfg.baseY, 0.02);
      candleGroup.add(wick);

      candleBars.push({
        body,
        wick,
        mat: barMat,
        baseX: cfg.x,
        baseY: cfg.baseY,
        phase: cfg.phase,
        speed: cfg.speed,
        amp: cfg.amp,
      });
    });
    emblemGroup.add(candleGroup);

    // 6. Ascending Breakout Trajectory Vector Arrow
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(-0.68, -0.44);
    arrowShape.lineTo(-0.61, -0.5);
    arrowShape.lineTo(-0.02, -0.1);
    arrowShape.lineTo(0.22, -0.22);
    arrowShape.lineTo(0.69, 0.44);
    arrowShape.lineTo(0.5, 0.49);
    arrowShape.lineTo(0.84, 0.72);
    arrowShape.lineTo(0.79, 0.31);
    arrowShape.lineTo(0.65, 0.38);
    arrowShape.lineTo(0.24, -0.3);
    arrowShape.lineTo(-0.01, -0.19);
    arrowShape.closePath();

    const arrowGeo = new THREE.ExtrudeGeometry(arrowShape, {
      depth: 0.065,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    const arrowMesh = new THREE.Mesh(arrowGeo, cyberCoreMat);
    arrowMesh.position.set(0, 0.03, 0.54);
    emblemGroup.add(arrowMesh);

    // 7. Sapphire Neural AI Core Diamond Apex + Halo
    const apexGeo = new THREE.OctahedronGeometry(0.17, 0);
    const apexMesh = new THREE.Mesh(apexGeo, cyberCoreMat);
    apexMesh.position.set(0, 1.24, 0.24);
    emblemGroup.add(apexMesh);

    const apexRingGeo = new THREE.TorusGeometry(0.25, 0.02, 10, 40);
    const apexRing = new THREE.Mesh(apexRingGeo, brightGoldMat);
    apexRing.position.set(0, 1.24, 0.24);
    apexRing.rotation.x = Math.PI * 0.4;
    emblemGroup.add(apexRing);

    // 8. Six Corner Titanium Locking Rivets (InstancedMesh)
    const rivetGeo = new THREE.CylinderGeometry(0.064, 0.064, 0.36, 16);
    const rivetInst = new THREE.InstancedMesh(rivetGeo, titaniumMat, 6);
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      _instDummy.position.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, 0.02);
      _instDummy.rotation.set(Math.PI / 2, 0, 0);
      _instDummy.scale.set(1, 1, 1);
      _instDummy.updateMatrix();
      rivetInst.setMatrixAt(i, _instDummy.matrix);
    }
    rivetInst.computeBoundingSphere();
    emblemGroup.add(rivetInst);

    // 9. Protective Optical Glass Rim Ring
    const glassRingGeo = new THREE.TorusGeometry(1.28, 0.038, 16, 72);
    const glassRing = new THREE.Mesh(glassRingGeo, glassBezelMat);
    glassRing.position.z = 0.28;
    glassRing.renderOrder = 3;
    emblemGroup.add(glassRing);

    // =========================================================================
    // 10. ORBITAL ECOSYSTEM MODULES:
    //     (A) 3D ASIC MINING MACHINE RIG (left orbit)
    //     (B) 3D EXCHANGER SWAP SYSTEM (right orbit)
    //     (C) Twin Counter-Rotating Orbital Gyroscopes
    // =========================================================================
    const orbitGroup1 = new THREE.Group();
    orbitGroup1.rotation.set(Math.PI * 0.34, 0.22, 0.1);
    scene.add(orbitGroup1);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.022, 14, 110), goldMat);
    orbitGroup1.add(ring1);

    const orbitGroup2 = new THREE.Group();
    orbitGroup2.rotation.set(-Math.PI * 0.32, -0.28, 0.2);
    scene.add(orbitGroup2);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.48, 0.015, 12, 110), energyRingMat);
    orbitGroup2.add(ring2);

    // --- (A) COMPOSITE 3D ASIC MINING MACHINE RIG (Left Flank, always legible) ---
    const miningRigGroup = new THREE.Group();
    miningRigGroup.position.set(-2.42, -0.22, 0.38);
    miningRigGroup.rotation.set(0.14, 0.44, -0.05);
    scene.add(miningRigGroup);

    // Main brushed aluminum ASIC housing
    const asicChassis = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.48, 0.42), darkChassisMat);
    miningRigGroup.add(asicChassis);

    // Gold top trim rails + heat-sink fins
    const asicTopPlate = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.44), goldMat);
    asicTopPlate.position.y = 0.25;
    miningRigGroup.add(asicTopPlate);

    for (let f = -2; f <= 2; f++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.09, 0.36), titaniumMat);
      fin.position.set(f * 0.14, 0.3, 0);
      miningRigGroup.add(fin);
    }

    // Dual front cooling fan shrouds + spinning 4-blade rotors
    const miningFanRotors: THREE.Group[] = [];
    [-0.18, 0.18].forEach((fx) => {
      const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 10, 24), goldMat);
      shroud.position.set(fx, -0.02, 0.22);
      miningRigGroup.add(shroud);

      const rotor = new THREE.Group();
      rotor.position.set(fx, -0.02, 0.22);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.03, 12), brightGoldMat);
      hub.rotation.x = Math.PI / 2;
      rotor.add(hub);

      for (let b = 0; b < 4; b++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.038, 0.012), fanBladeMat);
        blade.rotation.z = (b * Math.PI) / 2;
        rotor.add(blade);
      }
      miningRigGroup.add(rotor);
      miningFanRotors.push(rotor);
    });

    // Glowing hash-rate LED bar + rising hash micro-cubes
    const hashBar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.025), hashLedMat);
    hashBar.position.set(0, 0.18, 0.215);
    miningRigGroup.add(hashBar);

    const hashCubes: THREE.Mesh[] = [];
    const hashCubeGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    for (let h = 0; h < 3; h++) {
      const hc = new THREE.Mesh(hashCubeGeo, h === 1 ? brightGoldMat : emeraldSwapMat);
      hc.position.set((h - 1) * 0.18, 0.44 + h * 0.14, 0);
      miningRigGroup.add(hc);
      hashCubes.push(hc);
    }

    // --- (B) COMPOSITE 3D MULTI-CURRENCY EXCHANGER SYSTEM (Right Flank) ---
    const exchangerGroup = new THREE.Group();
    exchangerGroup.position.set(2.42, 0.12, 0.4);
    exchangerGroup.rotation.set(0.12, -0.4, 0.04);
    scene.add(exchangerGroup);

    // Counter-rotating circular exchange swap arrows
    const swapArrowsGroup = new THREE.Group();
    exchangerGroup.add(swapArrowsGroup);

    const upperArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.036, 12, 36, Math.PI * 0.72),
      brightGoldMat
    );
    upperArc.rotation.z = Math.PI * 0.14;
    swapArrowsGroup.add(upperArc);

    const upperTip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.17, 12), brightGoldMat);
    upperTip.position.set(-0.44, 0.2, 0);
    upperTip.rotation.z = Math.PI * 0.68;
    swapArrowsGroup.add(upperTip);

    const lowerArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.036, 12, 36, Math.PI * 0.72),
      emeraldSwapMat
    );
    lowerArc.rotation.z = Math.PI * 1.14;
    swapArrowsGroup.add(lowerArc);

    const lowerTip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.17, 12), emeraldSwapMat);
    lowerTip.position.set(0.44, -0.2, 0);
    lowerTip.rotation.z = -Math.PI * 0.32;
    swapArrowsGroup.add(lowerTip);

    // Twin Exchanging Currency Discs (USD Gold <-> USDT Emerald)
    const swapCoinGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.055, 28);
    const usdCoinMesh = new THREE.Mesh(swapCoinGeo, [goldMat, usdFaceMat, usdFaceMat]);
    usdCoinMesh.rotation.x = Math.PI / 2;
    usdCoinMesh.position.set(-0.18, 0.1, 0.08);
    exchangerGroup.add(usdCoinMesh);

    const usdtCoinMesh = new THREE.Mesh(swapCoinGeo, [emeraldSwapMat, usdtFaceMat, usdtFaceMat]);
    usdtCoinMesh.rotation.x = Math.PI / 2;
    usdtCoinMesh.position.set(0.18, -0.1, -0.06);
    exchangerGroup.add(usdtCoinMesh);

    // Central luminous liquidity swap pulse sphere
    const swapPulseOrb = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 16), cyberCoreMat);
    exchangerGroup.add(swapPulseOrb);

    // =========================================================================
    // 11. BITCOIN (₿) BUBBLE BLAST SYSTEM (Rising BTC Bubbles + Shockwave + Pop Sparks)
    // =========================================================================
    const bubbleRoot = new THREE.Group();
    scene.add(bubbleRoot);

    const btcBubbleCoinGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.042, 24);
    const bubbleSphereGeo = new THREE.SphereGeometry(0.23, 22, 18);

    const bitcoinBubbles: BitcoinBubbleUnit[] = [];
    const bubbleSeeds = [
      { x: -1.38, z: 0.75, y: -1.1, speed: 0.52, popY: 1.48, radius: 0.96, phase: 0.2 },
      { x: 1.44, z: 0.68, y: -0.2, speed: 0.58, popY: 1.56, radius: 1.05, phase: 1.7 },
      { x: -0.78, z: 1.08, y: 0.62, speed: 0.48, popY: 1.62, radius: 0.88, phase: 3.1 },
      { x: 0.92, z: 1.02, y: -0.78, speed: 0.62, popY: 1.52, radius: 0.92, phase: 4.4 },
      { x: 0.08, z: 1.18, y: -1.45, speed: 0.55, popY: 1.68, radius: 1.0, phase: 5.5 },
    ];

    bubbleSeeds.forEach((seed) => {
      const grp = new THREE.Group();
      grp.position.set(seed.x, seed.y, seed.z);
      grp.scale.setScalar(seed.radius);

      const coin = new THREE.Mesh(btcBubbleCoinGeo, [brightGoldMat, btcFaceMat, btcFaceMat]);
      coin.rotation.x = Math.PI / 2;
      grp.add(coin);

      const shell = new THREE.Mesh(bubbleSphereGeo, bubbleShellMat);
      shell.renderOrder = 4;
      grp.add(shell);

      bubbleRoot.add(grp);
      bitcoinBubbles.push({
        group: grp,
        coin,
        shell,
        xBase: seed.x,
        zBase: seed.z,
        y: seed.y,
        speed: seed.speed,
        phase: seed.phase,
        popY: seed.popY,
        radius: seed.radius,
      });
    });

    // Expanding Blast Shockwave Rings (pool of 3)
    const shockwaves: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; active: boolean }[] = [];
    const shockGeo = new THREE.RingGeometry(0.14, 0.2, 28);
    for (let s = 0; s < 3; s++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const sMesh = new THREE.Mesh(shockGeo, sMat);
      sMesh.visible = false;
      scene.add(sMesh);
      shockwaves.push({ mesh: sMesh, mat: sMat, life: 0, active: false });
    }
    let nextShockwaveIdx = 0;

    // InstancedMesh Bitcoin Blast Sparks (60 reusable golden/emerald burst droplets)
    const MAX_SPARKS = 60;
    const sparkGeo = new THREE.OctahedronGeometry(0.048, 0);
    const sparkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.85,
    });
    const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    sparkInst.frustumCulled = false;
    scene.add(sparkInst);

    const sparks: BurstSpark[] = Array.from({ length: MAX_SPARKS }, (_, idx) => ({
      active: false,
      x: 0,
      y: -99,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.75,
      scale: 0,
      isGold: idx % 3 !== 0,
    }));
    let sparkCursor = 0;

    const triggerBubbleBlast = (bx: number, by: number, bz: number, burstCount = 14) => {
      // Activate shockwave ring
      const sw = shockwaves[nextShockwaveIdx % shockwaves.length];
      nextShockwaveIdx += 1;
      sw.active = true;
      sw.life = 0;
      sw.mesh.visible = true;
      sw.mesh.position.set(bx, by, bz);
      sw.mesh.scale.setScalar(0.5);
      sw.mat.opacity = 0.92;

      // Spawn radial golden & emerald blast sparks
      for (let i = 0; i < burstCount; i++) {
        const sp = sparks[sparkCursor % MAX_SPARKS];
        sparkCursor += 1;
        const theta = (i / burstCount) * Math.PI * 2 + Math.random() * 0.45;
        const phi = (Math.random() - 0.35) * Math.PI * 0.85;
        const speed = 1.15 + Math.random() * 1.45;
        sp.active = true;
        sp.x = bx;
        sp.y = by;
        sp.z = bz;
        sp.vx = Math.cos(theta) * Math.cos(phi) * speed;
        sp.vy = Math.sin(phi) * speed + 0.45;
        sp.vz = Math.sin(theta) * Math.cos(phi) * speed * 0.65;
        sp.life = 0;
        sp.maxLife = 0.58 + Math.random() * 0.35;
        sp.scale = 0.85 + Math.random() * 0.65;
        sp.isGold = i % 4 !== 0;
      }
    };

    // Hide all sparks initially
    for (let i = 0; i < MAX_SPARKS; i++) {
      _instDummy.position.set(0, -99, 0);
      _instDummy.scale.setScalar(0.0001);
      _instDummy.updateMatrix();
      sparkInst.setMatrixAt(i, _instDummy.matrix);
      _tmpColor.setHex(i % 4 !== 0 ? 0xfde047 : 0x34d399);
      sparkInst.setColorAt(i, _tmpColor);
    }
    sparkInst.instanceMatrix.needsUpdate = true;
    if (sparkInst.instanceColor) sparkInst.instanceColor.needsUpdate = true;

    // Ambient Golden Micro-Particles
    const pCount = 52;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const r = 2.0 + Math.random() * 1.5;
      const theta = Math.random() * Math.PI * 2;
      pPos[i * 3] = Math.cos(theta) * r;
      pPos[i * 3 + 1] = (Math.random() - 0.5) * 3.2;
      pPos[i * 3 + 2] = Math.sin(theta) * r - 0.5;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xfde047,
      size: 0.045,
      transparent: true,
      opacity: 0.7,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Studio Contact Shadow Grounding Disc
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.9),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    shadowPlane.position.set(0, -1.96, -0.2);
    shadowPlane.rotation.x = -Math.PI / 2;
    scene.add(shadowPlane);

    if (!isSoftwareGl && !hasFailed()) {
      renderer.compile(scene, camera);
    }

    // Pointer hover + drag + click-to-blast interaction
    let pointerX = 0;
    let pointerY = 0;
    let isDragging = false;
    let dragDistance = 0;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragOffsetY = 0;
    let dragOffsetX = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDistance = 0;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (isDragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        dragDistance += Math.abs(dx) + Math.abs(dy);
        dragOffsetY += dx * 0.009;
        dragOffsetX = Math.max(-0.55, Math.min(0.55, dragOffsetX + dy * 0.006));
        dragStartX = e.clientX;
        dragStartY = e.clientY;
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDistance < 6) {
        const rect = container.getBoundingClientRect();
        if (rect.width && rect.height) {
          const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 3.6;
          const ny = -((e.clientY - rect.top) / rect.height - 0.5) * 2.4;
          triggerBubbleBlast(nx, ny, 1.05, 18);
        }
      }
      isDragging = false;
    };
    const onPointerLeave = () => {
      isDragging = false;
      pointerX = 0;
      pointerY = 0;
    };

    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointerleave', onPointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 220);
      const h = Math.max(container.clientHeight, 220);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      if (disposed || contextLost || !isStageVisible) return;
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl.isContextLost()) {
          contextLost = true;
          markWebGLContextLost();
          setWebglFailed(true);
          return;
        }
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } catch {
        frameId = window.setTimeout(cb, 80);
      }
    }

    const tick = () => {
      if (disposed || contextLost || !isStageVisible) return;
      if (renderer.getContext().isContextLost()) {
        contextLost = true;
        markWebGLContextLost();
        setWebglFailed(true);
        return;
      }
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const domain = focusedDomainRef.current;

      if (!prefersReducedMotion) {
        if (!isDragging) {
          dragOffsetY = THREE.MathUtils.damp(dragOffsetY, 0, 2.4, delta);
          dragOffsetX = THREE.MathUtils.damp(dragOffsetX, 0, 2.4, delta);
        }

        const focusBiasY =
          domain === 'ai-trading'
            ? -0.22
            : domain === 'pump-fun'
            ? 0.36
            : domain === 'exchanger'
            ? -0.36
            : domain === 'forex'
            ? -0.1
            : domain === 'mentor-referral'
            ? 0.14
            : 0;
        const focusBiasX = domain === 'forex' ? -0.14 : domain === 'pump-fun' ? 0.1 : 0;

        const targetY = Math.sin(elapsed * 0.72) * 0.24 + pointerX * 0.38 + dragOffsetY + focusBiasY;
        const targetX = Math.cos(elapsed * 0.56) * 0.09 - pointerY * 0.24 + dragOffsetX + focusBiasX;
        _targetEuler.set(targetX, targetY, 0, 'XYZ');
        _targetQuat.setFromEuler(_targetEuler);
        emblemGroup.quaternion.slerp(_targetQuat, 1 - Math.exp(-5.0 * delta));
        emblemGroup.position.y = Math.sin(elapsed * 1.4) * 0.065;

        // 1. Live Up/Down Trading Candlesticks Animation
        const candleBoost = domain === 'ai-trading' || domain === 'forex' ? 1.45 : 1.0;
        for (let i = 0; i < candleBars.length; i++) {
          const bar = candleBars[i];
          const wave = Math.sin(elapsed * bar.speed * candleBoost + bar.phase);
          const subWave = Math.cos(elapsed * (bar.speed * 0.65) + bar.phase * 1.4);
          const heightVal = 0.22 + (wave * 0.5 + 0.5) * 0.52;
          const yPos = bar.baseY + wave * bar.amp * 0.55;

          bar.body.scale.y = heightVal;
          bar.body.position.y = yPos;
          bar.wick.scale.y = heightVal + 0.24 + Math.abs(subWave) * 0.16;
          bar.wick.position.y = yPos;

          // Dynamic Bullish Emerald / Breakout Gold / Bearish Rose coloring
          if (wave > 0.62) {
            bar.mat.color.setHex(0xfde047);
            bar.mat.emissive.setHex(0xf59e0b);
          } else if (wave >= -0.12) {
            bar.mat.color.setHex(0x10b981);
            bar.mat.emissive.setHex(0x059669);
          } else {
            bar.mat.color.setHex(0xf43f5e);
            bar.mat.emissive.setHex(0xe11d48);
          }
        }

        // 2. Apex Neural Core & Gyro Rings
        apexMesh.rotation.y += delta * 1.65;
        apexRing.rotation.y -= delta * 1.1;

        const orbitSpeed = domain ? 1.5 : 1.0;
        orbitGroup1.rotation.z += delta * 0.44 * orbitSpeed;
        orbitGroup1.rotation.y += delta * 0.15 * orbitSpeed;
        orbitGroup2.rotation.z -= delta * 0.36 * orbitSpeed;
        orbitGroup2.rotation.x += delta * 0.12 * orbitSpeed;

        // 3. 3D ASIC Mining Machine Kinematics (high-RPM fans + hash LED pulse + rising cubes)
        const miningScaleTarget = domain === 'pump-fun' ? 1.22 : 1.0;
        const curMiningScale = THREE.MathUtils.damp(miningRigGroup.scale.x, miningScaleTarget, 5.5, delta);
        miningRigGroup.scale.setScalar(curMiningScale);
        miningRigGroup.position.y = -0.22 + Math.sin(elapsed * 1.7 + 0.4) * 0.11;
        miningRigGroup.rotation.y = 0.44 + Math.sin(elapsed * 0.9) * 0.18;

        const fanSpin = domain === 'pump-fun' ? 18.0 : 10.5;
        miningFanRotors[0].rotation.z -= delta * fanSpin;
        miningFanRotors[1].rotation.z += delta * fanSpin;
        hashLedMat.emissiveIntensity = 1.2 + Math.sin(elapsed * 7.5) * 0.75;

        for (let h = 0; h < hashCubes.length; h++) {
          const hc = hashCubes[h];
          const t = (elapsed * 0.85 + h * 0.33) % 1;
          hc.position.y = 0.34 + t * 0.62;
          hc.rotation.x += delta * 2.2;
          hc.rotation.y += delta * 2.6;
          hc.scale.setScalar(Math.sin(t * Math.PI) * 1.05);
        }

        // 4. 3D Exchanger Swap System Kinematics (counter-rotating swap arrows + orbiting currency coins)
        const exchScaleTarget = domain === 'exchanger' ? 1.24 : 1.0;
        const curExchScale = THREE.MathUtils.damp(exchangerGroup.scale.x, exchScaleTarget, 5.5, delta);
        exchangerGroup.scale.setScalar(curExchScale);
        exchangerGroup.position.y = 0.12 + Math.cos(elapsed * 1.65) * 0.11;
        exchangerGroup.rotation.y = -0.4 + Math.cos(elapsed * 0.85) * 0.18;

        const swapSpin = domain === 'exchanger' ? 3.2 : 1.65;
        swapArrowsGroup.rotation.z -= delta * swapSpin;
        usdCoinMesh.rotation.z += delta * 1.9;
        usdtCoinMesh.rotation.z -= delta * 1.9;
        const exchangeAngle = elapsed * 2.1;
        usdCoinMesh.position.set(Math.cos(exchangeAngle) * 0.22, Math.sin(exchangeAngle) * 0.12, 0.08);
        usdtCoinMesh.position.set(-Math.cos(exchangeAngle) * 0.22, -Math.sin(exchangeAngle) * 0.12, -0.05);
        swapPulseOrb.scale.setScalar(0.85 + Math.sin(elapsed * 6.0) * 0.25);

        // 5. Bitcoin (₿) Bubble Float & Pop Blast Simulation
        for (let b = 0; b < bitcoinBubbles.length; b++) {
          const unit = bitcoinBubbles[b];
          unit.y += delta * unit.speed;
          unit.group.position.x = unit.xBase + Math.sin(elapsed * 1.6 + unit.phase) * 0.22;
          unit.group.position.y = unit.y;
          unit.group.position.z = unit.zBase + Math.cos(elapsed * 1.2 + unit.phase) * 0.14;
          unit.coin.rotation.z += delta * 2.4;

          // Subtle bubble inflation before popping
          const progress = Math.max(0, Math.min(1, (unit.y + 1.6) / (unit.popY + 1.6)));
          const puff = progress > 0.82 ? 1 + (progress - 0.82) * 1.45 : 0.72 + progress * 0.34;
          unit.group.scale.setScalar(unit.radius * puff);

          if (unit.y >= unit.popY) {
            triggerBubbleBlast(
              unit.group.position.x,
              unit.group.position.y,
              unit.group.position.z,
              12
            );
            unit.y = -1.65 - Math.random() * 0.45;
            unit.xBase = (Math.random() - 0.5) * 3.1;
          }
        }

        // Update Shockwave Blast Rings
        for (let s = 0; s < shockwaves.length; s++) {
          const sw = shockwaves[s];
          if (!sw.active) continue;
          sw.life += delta * 2.2;
          if (sw.life >= 1) {
            sw.active = false;
            sw.mesh.visible = false;
          } else {
            sw.mesh.scale.setScalar(0.6 + sw.life * 3.1);
            sw.mat.opacity = (1 - sw.life) * 0.85;
          }
        }

        // Update InstancedMesh Blast Sparks
        let anySparkChanged = false;
        for (let i = 0; i < MAX_SPARKS; i++) {
          const sp = sparks[i];
          if (!sp.active) continue;
          anySparkChanged = true;
          sp.life += delta;
          if (sp.life >= sp.maxLife) {
            sp.active = false;
            _instDummy.position.set(0, -99, 0);
            _instDummy.scale.setScalar(0.0001);
          } else {
            sp.vy -= delta * 1.85;
            sp.x += sp.vx * delta;
            sp.y += sp.vy * delta;
            sp.z += sp.vz * delta;
            const remain = 1 - sp.life / sp.maxLife;
            _instDummy.position.set(sp.x, sp.y, sp.z);
            _instDummy.rotation.set(sp.life * 6, sp.life * 8, 0);
            _instDummy.scale.setScalar(sp.scale * remain);
          }
          _instDummy.updateMatrix();
          sparkInst.setMatrixAt(i, _instDummy.matrix);
        }
        if (anySparkChanged) {
          sparkInst.instanceMatrix.needsUpdate = true;
        }

        particles.rotation.y += delta * 0.12;
      } else {
        emblemGroup.rotation.set(0.08, -0.22, 0);
        candleBars.forEach((bar, idx) => {
          const h = 0.34 + idx * 0.08;
          bar.body.scale.y = h;
          bar.wick.scale.y = h + 0.24;
        });
      }

      if (hasFailed() || renderer.getContext().isContextLost()) {
        contextLost = true;
        markWebGLContextLost();
        if (isMounted) setWebglFailed(true);
        return;
      }
      renderer.render(scene, camera);
      if (prefersReducedMotion || hasFailed()) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const stopVisibility = observeStageVisibility(container, (visible) => {
      const wasHidden = !isStageVisible;
      isStageVisible = visible;
      if (visible && wasHidden && !disposed && !contextLost && !prefersReducedMotion) {
        clock.getDelta();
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
      ro.disconnect();
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      dialTex.dispose();
      shadowTex.dispose();
      btcCoinTex.dispose();
      usdtCoinTex.dispose();
      usdCoinTex.dispose();
      pGeo.dispose();
      pMat.dispose();
      envTarget.dispose();
      releaseRenderer();
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2">
        <AlphatradexCrestMark sizeClass="w-32 h-32" companyName={companyName} />
        <span className="font-mono text-[11px] text-amber-300 tracking-wider uppercase">
          {companyName}
        </span>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      aria-label={`${companyName} Interactive 3D Ecosystem Emblem — Click for Bitcoin Bubble Blast`}
    />
  );
};

export const AlphatradexLogo3D: React.FC<AlphatradexLogo3DProps> = ({
  variant = 'mark',
  size = 'md',
  companyName = 'Alphatrdx.com',
  companyGoal = 'Automated Mon–Fri AI trading vaults, daily coin mining & tap rewards, real-time Forex market access, and multi-tier crypto payouts.',
  tokenTicker = 'ATX',
  onSelectFeature,
  className = '',
}) => {
  const [focusedDomain, setFocusedDomain] = useState<NavSection | null>(null);

  if (variant === 'hero') {
    const ecosystemFeatures: {
      id: NavSection;
      title: string;
      detail: string;
      Icon: React.ComponentType<{ className?: string }>;
      accent: string;
      ringHover: string;
    }[] = [
      {
        id: 'ai-trading',
        title: 'AI Quant & Candles',
        detail: 'Live up/down Mon–Fri algorithmic yield vaults',
        Icon: Bot,
        accent: 'text-orange-400',
        ringHover: 'hover:border-orange-500/60',
      },
      {
        id: 'pump-fun',
        title: `${tokenTicker} Mining Machine`,
        detail: '3D ASIC hash rigs + BTC & token tap yield',
        Icon: Coins,
        accent: 'text-amber-400',
        ringHover: 'hover:border-amber-400/60',
      },
      {
        id: 'exchanger',
        title: 'Exchanger System',
        detail: 'E-Wallets, Crypto & Gift Cards instant swap',
        Icon: ArrowLeftRight,
        accent: 'text-emerald-400',
        ringHover: 'hover:border-emerald-500/60',
      },
      {
        id: 'forex',
        title: 'Forex & BTC Vault',
        detail: 'Live FX terminal, USDT / SOL & L1–L3 payouts',
        Icon: Globe,
        accent: 'text-sky-400',
        ringHover: 'hover:border-sky-400/60',
      },
    ];

    return (
      <div
        className={`relative w-full rounded-2xl border border-amber-500/30 bg-[#070B16] overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.72)] flex flex-col ${className}`}
      >
        {/* Studio radial rim light aura behind 3D sculpture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 30%, rgba(245, 158, 11, 0.22) 0%, rgba(16, 185, 129, 0.09) 34%, rgba(56, 189, 248, 0.05) 54%, rgba(7, 11, 22, 0.98) 78%)',
          }}
        />

        {/* Visual Header Strip */}
        <div className="relative z-10 px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlphatradexCrestMark sizeClass="w-7 h-7" companyName={companyName} />
            <div className="min-w-0">
              <div className="font-display font-bold text-white tracking-tight truncate">
                {companyName} Visual Ecosystem
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                Drag 3D emblem · Click for BTC blast · Hover a pillar
              </div>
            </div>
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-amber-300/90 whitespace-nowrap shrink-0">
            Candles · Mining · Exchanger · BTC
          </span>
        </div>

        {/* Unobstructed Interactive 3D WebGL Sculpture Viewport */}
        <div className="relative z-10 w-full h-[245px] sm:h-[280px]">
          <HeroLogoWebGLStage companyName={companyName} focusedDomain={focusedDomain} />
        </div>

        {/* 4 Core Platform Pillars (Hover focuses 3D modules; Click navigates directly) */}
        <div className="relative z-10 p-4 border-t border-slate-800/80 bg-[#080D1A] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ecosystemFeatures.map(({ id, title, detail, Icon, accent, ringHover }) => (
              <button
                key={id}
                type="button"
                onMouseEnter={() => setFocusedDomain(id)}
                onMouseLeave={() => setFocusedDomain(null)}
                onFocus={() => setFocusedDomain(id)}
                onBlur={() => setFocusedDomain(null)}
                onClick={() => onSelectFeature?.(id)}
                className={`p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800/95 border border-slate-800 ${ringHover} text-left flex items-start justify-between gap-2 transition-colors group`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${accent}`} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white group-hover:text-amber-300 transition-colors truncate">
                      {title}
                    </div>
                    <div className="text-[11px] text-slate-400 leading-snug">{detail}</div>
                  </div>
                </div>
                <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-300 shrink-0 mt-0.5 transition-colors" />
              </button>
            ))}
          </div>

          <div className="pt-2.5 border-t border-slate-800/80 space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-amber-300">
              <span className="inline-flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Platform Mission</span>
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-400 font-mono font-medium">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>KYC &amp; Crypto Custody</span>
              </span>
            </div>
            <p
              data-edit-config="companyGoal"
              data-edit-label="Platform Mission Statement"
              className="text-xs text-slate-300 leading-relaxed"
            >
              {companyGoal}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (variant === 'badge') {
    const isLight =
      typeof document !== 'undefined' &&
      document.documentElement.getAttribute('data-theme') === 'white-glass';
    return (
      <div className={`inline-flex items-center gap-2.5 ${className}`}>
        <AlphatradexCrestMark sizeClass={SIZE_MAP[size]} companyName={companyName} />
        <div className="min-w-0 leading-tight">
          <div
            className={`font-display font-extrabold text-sm tracking-tight truncate ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {companyName}
          </div>
          <div
            className={`text-[10px] font-mono tracking-wider uppercase truncate ${
              isLight ? 'text-amber-700' : 'text-amber-400/90'
            }`}
          >
            AI · Forex · Mining Vault
          </div>
        </div>
      </div>
    );
  }

  return (
    <AlphatradexCrestMark
      sizeClass={SIZE_MAP[size]}
      companyName={companyName}
      className={className}
    />
  );
};
