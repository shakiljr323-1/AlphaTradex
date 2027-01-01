import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export type PuzzleShape = 'jigsaw' | 'shield' | 'heart';
type CaptchaStatus = 'idle' | 'dragging' | 'success' | 'error';

export interface PuzzleSliderCaptchaModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  logoUrl?: string;
  brandName?: string;
  title?: string;
  tolerancePx?: number;
}

interface PuzzleSpec {
  targetX: number;
  targetY: number;
  shape: PuzzleShape;
  sceneIndex: number;
  seed: number;
}

const CANVAS_W = 360;
const CANVAS_H = 192;
const PIECE_SIZE = 46;
const PIECE_PAD = 12;
const PIECE_CANVAS_W = PIECE_SIZE + PIECE_PAD * 2;
const PIECE_CANVAS_H = PIECE_SIZE + PIECE_PAD * 2;
const START_X = 14;
const MAX_TARGET_X = CANVAS_W - PIECE_SIZE - 18;
const KNOB_W = 48;
const SHAPES: PuzzleShape[] = ['jigsaw', 'shield', 'heart'];
const SCENE_COUNT = 3;

function createRng(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generatePuzzleSpec(prev?: PuzzleSpec): PuzzleSpec {
  const seed = Math.floor(Math.random() * 999999) + Date.now() % 10000;
  const rng = createRng(seed);

  let nextShape = SHAPES[Math.floor(rng() * SHAPES.length)];
  if (prev && nextShape === prev.shape) {
    nextShape = SHAPES[(SHAPES.indexOf(prev.shape) + 1) % SHAPES.length];
  }

  let nextScene = Math.floor(rng() * SCENE_COUNT);
  if (prev && nextScene === prev.sceneIndex) {
    nextScene = (prev.sceneIndex + 1) % SCENE_COUNT;
  }

  const targetX = Math.round(136 + rng() * (MAX_TARGET_X - 150));
  const targetY = Math.round(28 + rng() * (CANVAS_H - PIECE_SIZE - 56));

  return { targetX, targetY, shape: nextShape, sceneIndex: nextScene, seed };
}

function tracePuzzleShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shape: PuzzleShape
): void {
  ctx.beginPath();

  if (shape === 'shield') {
    const cx = x + size / 2;
    ctx.moveTo(cx, y + 1);
    ctx.quadraticCurveTo(x + size * 0.8, y + size * 0.08, x + size - 2, y + size * 0.22);
    ctx.quadraticCurveTo(x + size - 1, y + size * 0.64, cx, y + size - 1);
    ctx.quadraticCurveTo(x + 1, y + size * 0.64, x + 2, y + size * 0.22);
    ctx.quadraticCurveTo(x + size * 0.2, y + size * 0.08, cx, y + 1);
    ctx.closePath();
    return;
  }

  if (shape === 'heart') {
    const cx = x + size / 2;
    const topY = y + size * 0.3;
    ctx.moveTo(cx, y + size * 0.94);
    ctx.bezierCurveTo(
      x + size * 0.06,
      y + size * 0.68,
      x + size * 0.02,
      y + size * 0.28,
      x + size * 0.26,
      y + size * 0.14
    );
    ctx.bezierCurveTo(
      x + size * 0.4,
      y + size * 0.06,
      cx,
      y + size * 0.18,
      cx,
      topY
    );
    ctx.bezierCurveTo(
      cx,
      y + size * 0.18,
      x + size * 0.6,
      y + size * 0.06,
      x + size * 0.74,
      y + size * 0.14
    );
    ctx.bezierCurveTo(
      x + size * 0.98,
      y + size * 0.28,
      x + size * 0.94,
      y + size * 0.68,
      cx,
      y + size * 0.94
    );
    ctx.closePath();
    return;
  }

  // Classic interlocking rounded jigsaw piece
  const r = 5;
  const tab = size * 0.18;
  const mid = size * 0.5;
  const neck = size * 0.12;

  ctx.moveTo(x + r, y);
  // Top edge with outward tab
  ctx.lineTo(x + mid - neck, y);
  ctx.bezierCurveTo(
    x + mid - tab * 1.15,
    y - tab * 1.28,
    x + mid + tab * 1.15,
    y - tab * 1.28,
    x + mid + neck,
    y
  );
  ctx.lineTo(x + size - r, y);
  ctx.quadraticCurveTo(x + size, y, x + size, y + r);

  // Right edge with outward tab
  ctx.lineTo(x + size, y + mid - neck);
  ctx.bezierCurveTo(
    x + size + tab * 1.28,
    y + mid - tab * 1.15,
    x + size + tab * 1.28,
    y + mid + tab * 1.15,
    x + size,
    y + mid + neck
  );
  ctx.lineTo(x + size, y + size - r);
  ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);

  // Bottom edge
  ctx.lineTo(x + r, y + size);
  ctx.quadraticCurveTo(x, y + size, x, y + size - r);

  // Left edge with inward notch
  ctx.lineTo(x, y + mid + neck);
  ctx.bezierCurveTo(
    x + tab * 1.05,
    y + mid + tab * 1.02,
    x + tab * 1.05,
    y + mid - tab * 1.02,
    x,
    y + mid - neck
  );
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTradingBackground(
  ctx: CanvasRenderingContext2D,
  sceneIndex: number,
  seed: number,
  brandName: string,
  logoImg: HTMLImageElement | null
): void {
  const rng = createRng(seed + 7919);

  // Base Obsidian Charcoal Surface
  const baseGrad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  if (sceneIndex === 0) {
    baseGrad.addColorStop(0, '#0a0d14');
    baseGrad.addColorStop(0.55, '#131620');
    baseGrad.addColorStop(1, '#1b160d');
  } else if (sceneIndex === 1) {
    baseGrad.addColorStop(0, '#0b0c10');
    baseGrad.addColorStop(0.5, '#14171f');
    baseGrad.addColorStop(1, '#0f1722');
  } else {
    baseGrad.addColorStop(0, '#0f0d09');
    baseGrad.addColorStop(0.55, '#161412');
    baseGrad.addColorStop(1, '#0b0e14');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Soft Ambient Gold & Emerald Spotlights
  const glowA = ctx.createRadialGradient(
    CANVAS_W * (0.2 + rng() * 0.25),
    CANVAS_H * 0.25,
    10,
    CANVAS_W * 0.3,
    CANVAS_H * 0.3,
    170
  );
  glowA.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
  glowA.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const glowB = ctx.createRadialGradient(
    CANVAS_W * 0.78,
    CANVAS_H * 0.72,
    8,
    CANVAS_W * 0.78,
    CANVAS_H * 0.72,
    150
  );
  glowB.addColorStop(0, sceneIndex === 1 ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 176, 65, 0.18)');
  glowB.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Precision Chart Grid Lines
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 176, 65, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= CANVAS_W; gx += 30) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, CANVAS_H);
    ctx.stroke();
  }
  for (let gy = 0; gy <= CANVAS_H; gy += 28) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(CANVAS_W, gy);
    ctx.stroke();
  }
  ctx.restore();

  if (sceneIndex === 0) {
    // Scene A: Institutional Candlestick Desk & Rising Trend Ribbon
    const candleCount = 24;
    const stepX = (CANVAS_W - 24) / candleCount;
    let priceY = 128 + (rng() - 0.5) * 20;
    const linePoints: Array<{ x: number; y: number }> = [];

    for (let i = 0; i < candleCount; i++) {
      const cx = 14 + i * stepX + stepX / 2;
      const move = (rng() - 0.44) * 26;
      const openY = priceY;
      const closeY = Math.max(26, Math.min(156, openY - move));
      const highY = Math.min(openY, closeY) - (4 + rng() * 11);
      const lowY = Math.max(openY, closeY) + (4 + rng() * 11);
      const bullish = closeY < openY;
      priceY = closeY;
      linePoints.push({ x: cx, y: (openY + closeY) / 2 - 4 });

      // Volume bar
      const volH = 8 + rng() * 24;
      ctx.fillStyle = bullish ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 176, 65, 0.16)';
      ctx.fillRect(cx - stepX * 0.3, CANVAS_H - volH, stepX * 0.6, volH);

      // Wick
      ctx.strokeStyle = bullish ? 'rgba(52, 211, 153, 0.72)' : 'rgba(245, 176, 65, 0.68)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, highY);
      ctx.lineTo(cx, lowY);
      ctx.stroke();

      // Candle Body
      const bodyTop = Math.min(openY, closeY);
      const bodyH = Math.max(4, Math.abs(closeY - openY));
      ctx.fillStyle = bullish ? 'rgba(16, 185, 129, 0.78)' : 'rgba(212, 175, 55, 0.72)';
      ctx.fillRect(cx - stepX * 0.28, bodyTop, stepX * 0.56, bodyH);
    }

    // Smooth Glowing EMA Trend Line
    ctx.save();
    ctx.beginPath();
    linePoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else {
        const prev = linePoints[idx - 1];
        const midX = (prev.x + pt.x) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, midX, (prev.y + pt.y) / 2);
      }
    });
    ctx.strokeStyle = '#F5B041';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(245, 176, 65, 0.65)';
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.restore();
  } else if (sceneIndex === 1) {
    // Scene B: Dual Graph Desk & Stylized Trader at Laptop Silhouette
    // Glowing area chart curves
    const drawWave = (baseY: number, amp: number, stroke: string, fill: string) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, CANVAS_H);
      for (let x = 0; x <= CANVAS_W; x += 12) {
        const y =
          baseY -
          Math.sin(x * 0.025 + rng() * 0.35) * amp -
          (x / CANVAS_W) * 34 +
          Math.cos(x * 0.06) * 6;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(CANVAS_W, CANVAS_H);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.beginPath();
      for (let x = 0; x <= CANVAS_W; x += 12) {
        const y =
          baseY -
          Math.sin(x * 0.025 + rng() * 0.35) * amp -
          (x / CANVAS_W) * 34 +
          Math.cos(x * 0.06) * 6;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 9;
      ctx.stroke();
      ctx.restore();
    };

    drawWave(132, 18, 'rgba(16, 185, 129, 0.85)', 'rgba(16, 185, 129, 0.14)');
    drawWave(150, 12, 'rgba(245, 176, 65, 0.9)', 'rgba(245, 176, 65, 0.12)');

    // Minimalist Glass Desk & Laptop Trader Silhouette
    ctx.save();
    ctx.fillStyle = 'rgba(7, 9, 13, 0.86)';
    // Monitor backdrop
    ctx.fillRect(36, 48, 86, 52);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(36, 48, 86, 52);
    // Mini candlestick bars inside monitor
    for (let i = 0; i < 8; i++) {
      const h = 10 + rng() * 24;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(16, 185, 129, 0.7)' : 'rgba(245, 176, 65, 0.65)';
      ctx.fillRect(44 + i * 9, 90 - h, 5, h);
    }

    // Stylized Laptop Silhouette on Desk Right
    ctx.fillStyle = 'rgba(8, 10, 14, 0.92)';
    ctx.beginPath();
    ctx.moveTo(256, 152);
    ctx.lineTo(318, 152);
    ctx.lineTo(332, 168);
    ctx.lineTo(242, 168);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 176, 65, 0.4)';
    ctx.stroke();

    ctx.fillStyle = 'rgba(14, 18, 26, 0.94)';
    ctx.fillRect(262, 112, 52, 38);
    ctx.strokeStyle = 'rgba(245, 176, 65, 0.55)';
    ctx.strokeRect(262, 112, 52, 38);
    ctx.beginPath();
    ctx.moveTo(268, 142);
    ctx.lineTo(278, 134);
    ctx.lineTo(289, 138);
    ctx.lineTo(306, 121);
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  } else {
    // Scene C: Gold Liquidity Constellation & Fibonacci Arcs
    ctx.save();
    for (let r = 46; r <= 240; r += 44) {
      ctx.beginPath();
      ctx.arc(40, CANVAS_H + 10, r, Math.PI * 1.45, Math.PI * 2.02);
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const nodes = Array.from({ length: 16 }, () => ({
      x: 20 + rng() * (CANVAS_W - 40),
      y: 22 + rng() * (CANVAS_H - 44),
      r: 2 + rng() * 2.6,
    }));

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < 105) {
          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.strokeStyle = `rgba(245, 176, 65, ${(1 - dist / 105) * 0.34})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    nodes.forEach((n) => {
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = '#F5B041';
      ctx.shadowColor = 'rgba(245, 176, 65, 0.8)';
      ctx.shadowBlur = 8;
      ctx.fill();
    });
    ctx.restore();

    // Subtle rising price ribbon across bottom
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 152);
    for (let x = 0; x <= CANVAS_W; x += 24) {
      ctx.lineTo(x, 152 - (x / CANVAS_W) * 78 + Math.sin(x * 0.05) * 14);
    }
    ctx.strokeStyle = 'rgba(253, 230, 138, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Subtle Price Bokeh Dots
  for (let b = 0; b < 18; b++) {
    ctx.beginPath();
    ctx.arc(rng() * CANVAS_W, rng() * CANVAS_H, 1 + rng() * 2.2, 0, Math.PI * 2);
    ctx.fillStyle = b % 3 === 0 ? 'rgba(16,185,129,0.22)' : 'rgba(245,176,65,0.2)';
    ctx.fill();
  }

  // White-labeled Centered Brand Overlay (Logo Image or "ALPHATRDX" Wordmark)
  ctx.save();
  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    const maxH = 38;
    const aspect = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
    const drawW = Math.min(180, maxH * aspect);
    const drawH = drawW / aspect;
    ctx.globalAlpha = 0.24;
    ctx.drawImage(logoImg, (CANVAS_W - drawW) / 2, (CANVAS_H - drawH) / 2, drawW, drawH);
  } else {
    ctx.font = '800 34px "Outfit", "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(254, 243, 199, 0.14)';
    ctx.fillText(brandName.toUpperCase(), CANVAS_W / 2, CANVAS_H / 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
    ctx.strokeText(brandName.toUpperCase(), CANVAS_W / 2, CANVAS_H / 2);
  }
  ctx.restore();

  // Gentle vignette edge polish
  const vignette = ctx.createRadialGradient(
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_W * 0.28,
    CANVAS_W / 2,
    CANVAS_H / 2,
    CANVAS_W * 0.72
  );
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(4,6,10,0.52)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

export const PuzzleSliderCaptchaModal: React.FC<PuzzleSliderCaptchaModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  logoUrl,
  brandName = 'ALPHATRDX',
  title = 'Slide to complete the puzzle',
  tolerancePx = 7,
}) => {
  const { isWhiteGlass } = useTheme();
  const [spec, setSpec] = useState<PuzzleSpec>(() => generatePuzzleSpec());
  const [status, setStatus] = useState<CaptchaStatus>('idle');
  const [ratio, setRatio] = useState<number>(0);
  const [feedbackText, setFeedbackText] = useState<string>('');
  const [shakeTick, setShakeTick] = useState<number>(0);
  const [refreshSpinning, setRefreshSpinning] = useState<boolean>(false);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [trackWidth, setTrackWidth] = useState<number>(360);
  const [stageWidth, setStageWidth] = useState<number>(360);

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pieceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const onCloseRef = useRef(onClose);
  const onSuccessRef = useRef(onSuccess);
  const ratioRef = useRef<number>(0);
  const trackWidthRef = useRef<number>(360);
  const stageWidthRef = useRef<number>(360);
  const failCountRef = useRef<number>(0);
  const didCompleteRef = useRef<boolean>(false);
  const paintToneRef = useRef<'default' | 'success' | 'error'>('default');
  const dragOriginXRef = useRef<number>(0);
  const dragStartRatioRef = useRef<number>(0);
  const dragActiveRef = useRef<boolean>(false);
  const resetTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);

  // Keep latest callbacks in refs so parent re-renders never reset the puzzle or cancel timers
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  // Load optional custom logo image safely
  useEffect(() => {
    if (!logoUrl || !logoUrl.trim()) {
      setLogoImg(null);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (!cancelled) setLogoImg(img);
    };
    img.onerror = () => {
      if (!cancelled) setLogoImg(null);
    };
    img.src = logoUrl.trim();
    return () => {
      cancelled = true;
    };
  }, [logoUrl]);

  // Clear pending timers cleanly
  const clearTimers = useCallback(() => {
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  }, []);

  // Measure live inner width (excluding borders) for exact 1:1 visual & drag sync
  const updateMeasurements = useCallback(() => {
    if (trackRef.current) {
      const tw = trackRef.current.clientWidth || trackRef.current.getBoundingClientRect().width || 360;
      trackWidthRef.current = tw;
      setTrackWidth(tw);
    }
    if (stageRef.current) {
      const sw = stageRef.current.clientWidth || stageRef.current.getBoundingClientRect().width || 360;
      stageWidthRef.current = sw;
      setStageWidth(sw);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateMeasurements();
    const rafId = window.requestAnimationFrame(updateMeasurements);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateMeasurements) : null;
    if (ro && trackRef.current) ro.observe(trackRef.current);
    if (ro && stageRef.current) ro.observe(stageRef.current);
    window.addEventListener('resize', updateMeasurements);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', updateMeasurements);
    };
  }, [isOpen, updateMeasurements]);

  // Reset freshly ONLY when modal transitions closed -> open
  useEffect(() => {
    if (!isOpen) {
      clearTimers();
      dragActiveRef.current = false;
      didCompleteRef.current = false;
      return;
    }
    clearTimers();
    dragActiveRef.current = false;
    didCompleteRef.current = false;
    ratioRef.current = 0;
    failCountRef.current = 0;
    setSpec((prev) => generatePuzzleSpec(prev));
    setStatus('idle');
    setRatio(0);
    setFeedbackText('');

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !didCompleteRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearTimers();
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, clearTimers]);

  // 1. Generate & cache the clean offscreen scene only when spec/branding changes
  const paintTone = status === 'success' ? 'success' : status === 'error' ? 'error' : 'default';
  paintToneRef.current = paintTone;

  const paintPuzzleCanvases = useCallback(
    (tone: 'default' | 'success' | 'error') => {
      const offscreen = offscreenCanvasRef.current;
      const bgCanvas = bgCanvasRef.current;
      const pieceCanvas = pieceCanvasRef.current;
      if (!offscreen || !bgCanvas || !pieceCanvas) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);

      // Render main background canvas with dark translucent cutout shadow + glowing outline
      if (bgCanvas.width !== CANVAS_W * dpr || bgCanvas.height !== CANVAS_H * dpr) {
        bgCanvas.width = CANVAS_W * dpr;
        bgCanvas.height = CANVAS_H * dpr;
      }
      const bgCtx = bgCanvas.getContext('2d');
      if (!bgCtx) return;
      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      bgCtx.drawImage(offscreen, 0, 0, CANVAS_W, CANVAS_H);

      bgCtx.save();
      tracePuzzleShape(bgCtx, spec.targetX, spec.targetY, PIECE_SIZE, spec.shape);
      bgCtx.fillStyle = 'rgba(4, 6, 10, 0.72)';
      bgCtx.fill();
      bgCtx.shadowColor =
        tone === 'success'
          ? 'rgba(16, 185, 129, 0.9)'
          : tone === 'error'
          ? 'rgba(244, 63, 94, 0.85)'
          : 'rgba(245, 176, 65, 0.75)';
      bgCtx.shadowBlur = tone === 'success' ? 12 : 8;
      bgCtx.lineWidth = 1.6;
      bgCtx.strokeStyle =
        tone === 'success'
          ? '#10B981'
          : tone === 'error'
          ? '#F43F5E'
          : 'rgba(245, 176, 65, 0.92)';
      bgCtx.stroke();
      bgCtx.restore();

      // Inner dark bevel for 3D recessed slot feel
      bgCtx.save();
      tracePuzzleShape(bgCtx, spec.targetX, spec.targetY, PIECE_SIZE, spec.shape);
      bgCtx.clip();
      bgCtx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      bgCtx.lineWidth = 5;
      bgCtx.shadowColor = 'rgba(0, 0, 0, 0.95)';
      bgCtx.shadowBlur = 8;
      bgCtx.stroke();
      bgCtx.restore();

      // Render cropped matching puzzle piece with drop shadow & glowing border
      if (
        pieceCanvas.width !== PIECE_CANVAS_W * dpr ||
        pieceCanvas.height !== PIECE_CANVAS_H * dpr
      ) {
        pieceCanvas.width = PIECE_CANVAS_W * dpr;
        pieceCanvas.height = PIECE_CANVAS_H * dpr;
      }
      const pCtx = pieceCanvas.getContext('2d');
      if (!pCtx) return;
      pCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pCtx.clearRect(0, 0, PIECE_CANVAS_W, PIECE_CANVAS_H);

      pCtx.save();
      pCtx.shadowColor =
        tone === 'success'
          ? 'rgba(16, 185, 129, 0.75)'
          : tone === 'error'
          ? 'rgba(244, 63, 94, 0.8)'
          : 'rgba(0, 0, 0, 0.85)';
      pCtx.shadowBlur = tone === 'success' ? 14 : 10;
      pCtx.shadowOffsetX = 0;
      pCtx.shadowOffsetY = 2;
      tracePuzzleShape(pCtx, PIECE_PAD, PIECE_PAD, PIECE_SIZE, spec.shape);
      pCtx.fillStyle = '#141416';
      pCtx.fill();
      pCtx.restore();

      pCtx.save();
      tracePuzzleShape(pCtx, PIECE_PAD, PIECE_PAD, PIECE_SIZE, spec.shape);
      pCtx.clip();
      pCtx.drawImage(
        offscreen,
        0,
        0,
        CANVAS_W * dpr,
        CANVAS_H * dpr,
        PIECE_PAD - spec.targetX,
        PIECE_PAD - spec.targetY,
        CANVAS_W,
        CANVAS_H
      );
      const sheen = pCtx.createLinearGradient(0, PIECE_PAD, 0, PIECE_PAD + PIECE_SIZE);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      sheen.addColorStop(0.45, 'rgba(255, 255, 255, 0.02)');
      sheen.addColorStop(1, 'rgba(0, 0, 0, 0.24)');
      pCtx.fillStyle = sheen;
      pCtx.fillRect(0, 0, PIECE_CANVAS_W, PIECE_CANVAS_H);
      pCtx.restore();

      pCtx.save();
      tracePuzzleShape(pCtx, PIECE_PAD, PIECE_PAD, PIECE_SIZE, spec.shape);
      pCtx.lineWidth = tone === 'success' ? 2.2 : 1.8;
      pCtx.strokeStyle =
        tone === 'success' ? '#34D399' : tone === 'error' ? '#FB7185' : '#FDE68A';
      pCtx.shadowColor =
        tone === 'success'
          ? 'rgba(16, 185, 129, 0.9)'
          : tone === 'error'
          ? 'rgba(244, 63, 94, 0.85)'
          : 'rgba(245, 176, 65, 0.8)';
      pCtx.shadowBlur = 7;
      pCtx.stroke();
      pCtx.restore();
    },
    [spec]
  );

  useEffect(() => {
    if (!isOpen) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const offscreen = document.createElement('canvas');
    offscreen.width = CANVAS_W * dpr;
    offscreen.height = CANVAS_H * dpr;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;
    offCtx.scale(dpr, dpr);
    drawTradingBackground(offCtx, spec.sceneIndex, spec.seed, brandName, logoImg);
    offscreenCanvasRef.current = offscreen;
    paintPuzzleCanvases(paintToneRef.current);
  }, [isOpen, spec, brandName, logoImg, paintPuzzleCanvases]);

  // 2. Only repaint outline glow on status tone change (never on idle <-> dragging)
  useEffect(() => {
    if (!isOpen || !offscreenCanvasRef.current) return;
    paintPuzzleCanvases(paintTone);
  }, [isOpen, paintTone, paintPuzzleCanvases]);

  const handleRefresh = useCallback(() => {
    if (status === 'success' || didCompleteRef.current) return;
    clearTimers();
    dragActiveRef.current = false;
    ratioRef.current = 0;
    failCountRef.current = 0;
    setRefreshSpinning(true);
    setSpec((prev) => generatePuzzleSpec(prev));
    setStatus('idle');
    setRatio(0);
    setFeedbackText('');
    window.setTimeout(() => setRefreshSpinning(false), 500);
  }, [status, clearTimers]);

  const evaluateAlignment = useCallback(
    (finalRatio: number) => {
      if (didCompleteRef.current) return;
      const pieceX = START_X + finalRatio * (MAX_TARGET_X - START_X);
      const delta = Math.abs(pieceX - spec.targetX);

      if (delta <= tolerancePx) {
        didCompleteRef.current = true;
        const exactRatio = Math.max(0, Math.min(1, (spec.targetX - START_X) / (MAX_TARGET_X - START_X)));
        ratioRef.current = exactRatio;
        setRatio(exactRatio);
        setStatus('success');
        setFeedbackText('Verified');
        clearTimers();
        finishTimerRef.current = window.setTimeout(() => {
          onSuccessRef.current();
          onCloseRef.current();
        }, 720);
        return;
      }

      const nextFails = failCountRef.current + 1;
      failCountRef.current = nextFails;
      setStatus('error');
      setShakeTick((t) => t + 1);
      setFeedbackText(
        nextFails >= 2 ? 'Generating a fresh puzzle...' : 'Almost there — please align and retry'
      );

      clearTimers();
      resetTimerRef.current = window.setTimeout(() => {
        ratioRef.current = 0;
        setRatio(0);
        setStatus('idle');
        if (nextFails >= 2) {
          failCountRef.current = 0;
          setSpec((prev) => generatePuzzleSpec(prev));
          setFeedbackText('');
        }
      }, 620);
    },
    [spec.targetX, tolerancePx, clearTimers]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (status === 'success' || status === 'error' || didCompleteRef.current) return;
    e.preventDefault();
    updateMeasurements();
    dragActiveRef.current = true;
    dragOriginXRef.current = e.clientX;
    dragStartRatioRef.current = ratioRef.current;
    setStatus('dragging');
    setFeedbackText('');
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragActiveRef.current) return;
    const maxTravel = Math.max(1, trackWidthRef.current - KNOB_W - 4);
    const dx = e.clientX - dragOriginXRef.current;
    const nextRatio = Math.max(0, Math.min(1, dragStartRatioRef.current + dx / maxTravel));
    ratioRef.current = nextRatio;
    setRatio(nextRatio);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragActiveRef.current) return;
    dragActiveRef.current = false;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore release errors
    }
    const maxTravel = Math.max(1, trackWidthRef.current - KNOB_W - 4);
    const dx = e.clientX - dragOriginXRef.current;
    const finalRatio =
      e.type === 'pointercancel'
        ? ratioRef.current
        : Math.max(0, Math.min(1, dragStartRatioRef.current + dx / maxTravel));
    ratioRef.current = finalRatio;
    setRatio(finalRatio);
    evaluateAlignment(finalRatio);
  };

  // Keyboard accessibility support on the slider handle
  const handleKnobKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (status === 'success' || status === 'error' || didCompleteRef.current) return;
    const step = 0.03;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.min(1, ratioRef.current + step);
      ratioRef.current = next;
      setRatio(next);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = Math.max(0, ratioRef.current - step);
      ratioRef.current = next;
      setRatio(next);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      evaluateAlignment(ratioRef.current);
    }
  };

  if (!isOpen) return null;

  const scale = stageWidth / CANVAS_W;
  const maxKnobTravel = Math.max(1, trackWidth - KNOB_W - 4);
  const knobOffsetPx = ratio * maxKnobTravel;
  const pieceLogicalX = START_X + ratio * (MAX_TARGET_X - START_X);
  const pieceOffsetPx = (pieceLogicalX - PIECE_PAD) * scale;
  const pieceTopPct = ((spec.targetY - PIECE_PAD) / CANVAS_H) * 100;
  const pieceWidthPct = (PIECE_CANVAS_W / CANVAS_W) * 100;
  const pieceHeightPct = (PIECE_CANVAS_H / CANVAS_H) * 100;
  const isAnimatingReset = status === 'idle' || status === 'error' || status === 'success';

  const trackFillColor =
    status === 'success'
      ? 'bg-emerald-500/20 border-emerald-400/65'
      : status === 'error'
      ? 'bg-rose-500/18 border-rose-500/65'
      : status === 'dragging'
      ? 'bg-amber-400/14 border-amber-400/55'
      : 'bg-transparent border-transparent';

  const trackShellBorder =
    status === 'success'
      ? isWhiteGlass
        ? 'border-emerald-500/75 shadow-[inset_3px_3px_8px_rgba(148,163,184,0.28),0_0_16px_rgba(16,185,129,0.22)]'
        : 'border-emerald-400/70 shadow-[inset_3px_3px_8px_rgba(0,0,0,0.75),0_0_20px_rgba(16,185,129,0.28)]'
      : status === 'error'
      ? isWhiteGlass
        ? 'border-rose-500/75 shadow-[inset_3px_3px_8px_rgba(148,163,184,0.28),0_0_16px_rgba(244,63,94,0.2)]'
        : 'border-rose-500/70 shadow-[inset_3px_3px_8px_rgba(0,0,0,0.75),0_0_18px_rgba(244,63,94,0.25)]'
      : isWhiteGlass
      ? 'border-slate-300/80 shadow-[inset_4px_4px_9px_rgba(148,163,184,0.34),inset_-4px_-4px_9px_rgba(255,255,255,0.95)]'
      : 'border-amber-400/25 shadow-[inset_4px_4px_10px_rgba(0,0,0,0.88),inset_-2px_-2px_6px_rgba(255,255,255,0.03)]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="atx-puzzle-captcha-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && status !== 'success') onCloseRef.current();
      }}
      className={`fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-md ${
        isWhiteGlass ? 'bg-slate-900/35' : 'bg-black/75'
      }`}
    >
      <div
        data-shake-tick={shakeTick}
        className={`relative w-full max-w-[404px] rounded-2xl overflow-hidden ${
          isWhiteGlass
            ? 'wg-neu-card border border-white/95 shadow-[0_28px_70px_rgba(71,85,105,0.28)]'
            : 'bg-[#141416]/95 border border-amber-400/25 shadow-[0_28px_80px_rgba(0,0,0,0.85),-6px_-6px_20px_rgba(255,255,255,0.03),inset_0_1px_0_rgba(254,243,199,0.12)]'
        } ${
          status === 'error' ? 'animate-atx-captcha-shake' : ''
        }`}
      >
        {/* Sleek Top Gold Accent Border Line */}
        <div
          className="h-[3px] w-full"
          style={{
            background:
              status === 'success'
                ? 'linear-gradient(90deg, transparent 0%, #10B981 30%, #6EE7B7 50%, #10B981 70%, transparent 100%)'
                : status === 'error'
                ? 'linear-gradient(90deg, transparent 0%, #F43F5E 30%, #FDA4AF 50%, #F43F5E 70%, transparent 100%)'
                : 'linear-gradient(90deg, transparent 0%, #D4AF37 22%, #F5B041 50%, #FDE68A 62%, #D4AF37 82%, transparent 100%)',
          }}
          aria-hidden="true"
        />

        <div className="p-5 space-y-4">
          {/* Header */}
          <div className="text-center space-y-1">
            <h2
              id="atx-puzzle-captcha-title"
              className={`font-display font-bold text-lg tracking-tight ${
                isWhiteGlass ? 'text-slate-900' : 'text-white'
              }`}
            >
              {title}
            </h2>
            <p className={`text-[11px] ${isWhiteGlass ? 'text-slate-600' : 'text-slate-400'}`}>
              {status === 'success'
                ? 'Security check passed · Continuing securely'
                : 'Drag the gold arrow right to align the cutout'}
            </p>
          </div>

          {/* Interactive HTML5 Canvas Puzzle Stage */}
          <div
            ref={stageRef}
            className={`relative w-full aspect-[360/192] rounded-xl overflow-hidden bg-[#0c0d11] border transition-colors duration-200 select-none ${
              status === 'success'
                ? 'border-emerald-400/70'
                : status === 'error'
                ? 'border-rose-500/70'
                : isWhiteGlass
                ? 'border-slate-300/80 shadow-md'
                : 'border-amber-400/25'
            }`}
          >
            <canvas
              ref={bgCanvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="w-full h-full block"
              aria-label="Puzzle background image"
            />

            {/* Floating Draggable Matching Puzzle Piece */}
            <canvas
              ref={pieceCanvasRef}
              width={PIECE_CANVAS_W}
              height={PIECE_CANVAS_H}
              aria-hidden="true"
              className={`pointer-events-none absolute left-0 block ${
                isAnimatingReset ? 'transition-transform duration-300 ease-out' : ''
              }`}
              style={{
                top: `${pieceTopPct}%`,
                width: `${pieceWidthPct}%`,
                height: `${pieceHeightPct}%`,
                transform: `translate3d(${pieceOffsetPx}px, 0, 0)`,
              }}
            />

            {/* Celebratory Green Sweep Overlay on Success */}
            {status === 'success' && (
              <>
                <div
                  className="animate-atx-captcha-sweep pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-emerald-300/35 to-transparent"
                  aria-hidden="true"
                />
                <div className="pointer-events-none absolute bottom-2.5 inset-x-3 rounded-lg bg-emerald-950/85 border border-emerald-400/50 py-1.5 px-3 flex items-center justify-center gap-1.5 text-xs font-bold text-emerald-300">
                  <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                  <span>Verified</span>
                </div>
              </>
            )}

            {/* Brief Inline Error Feedback */}
            {status === 'error' && feedbackText && (
              <div
                role="alert"
                className="pointer-events-none absolute bottom-2.5 inset-x-3 rounded-lg bg-rose-950/90 border border-rose-400/55 py-1.5 px-3 text-center text-[11px] font-semibold text-rose-200"
              >
                {feedbackText}
              </div>
            )}
          </div>

          {/* Smooth Horizontal Slider Track */}
          <div
            ref={trackRef}
            className={`relative h-[48px] rounded-xl border select-none overflow-hidden transition-all duration-200 ${
              isWhiteGlass ? 'bg-[#e6edf5]' : 'bg-[#0e0f13]'
            } ${trackShellBorder}`}
          >
            {/* Dynamic Progress Fill */}
            <div
              className={`absolute inset-y-0 left-0 rounded-l-xl border-r transition-colors duration-200 ${
                isAnimatingReset ? 'transition-all duration-300 ease-out' : ''
              } ${trackFillColor}`}
              style={{
                width: `${knobOffsetPx + (ratio > 0 ? KNOB_W / 2 : 0)}px`,
              }}
              aria-hidden="true"
            />

            {/* Centered Track Helper Label */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-12 text-xs font-medium tracking-wide">
              <span
                className={`transition-opacity duration-150 ${
                  status === 'success'
                    ? isWhiteGlass
                      ? 'text-emerald-700 font-semibold opacity-100'
                      : 'text-emerald-300 font-semibold opacity-100'
                    : status === 'error'
                    ? isWhiteGlass
                      ? 'text-rose-700 font-semibold opacity-100'
                      : 'text-rose-300 font-semibold opacity-100'
                    : ratio > 0.14
                    ? 'opacity-0'
                    : isWhiteGlass
                    ? 'text-slate-600 opacity-100'
                    : 'text-slate-400 opacity-100'
                }`}
              >
                {status === 'success'
                  ? 'Verified'
                  : status === 'error'
                  ? 'Not aligned'
                  : 'Slide right to fit the piece'}
              </span>
            </div>

            {/* Draggable Gold Arrow Button */}
            <button
              type="button"
              role="slider"
              aria-label="Slide to align puzzle piece"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(ratio * 100)}
              disabled={status === 'success'}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerEnd}
              onPointerCancel={handlePointerEnd}
              onKeyDown={handleKnobKeyDown}
              style={{
                width: `${KNOB_W}px`,
                transform: `translate3d(${knobOffsetPx}px, 0, 0)`,
              }}
              className={`touch-none absolute left-[2px] top-[2px] h-[42px] rounded-[10px] flex items-center justify-center cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                isAnimatingReset ? 'transition-transform duration-300 ease-out' : ''
              } ${
                status === 'success'
                  ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-slate-950 shadow-[0_0_18px_rgba(16,185,129,0.55)] cursor-default'
                  : status === 'error'
                  ? 'bg-gradient-to-b from-rose-400 to-rose-600 text-white shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                  : 'bg-gradient-to-b from-[#FDE68A] via-[#F5B041] to-[#D4AF37] text-slate-950 shadow-[0_4px_14px_rgba(0,0,0,0.45),0_0_16px_rgba(245,176,65,0.32),inset_0_1px_1px_rgba(255,255,255,0.65)] hover:brightness-105'
              }`}
            >
              {status === 'success' ? (
                <Check className="w-5 h-5 stroke-[2.6]" />
              ) : status === 'error' ? (
                <X className="w-5 h-5 stroke-[2.4]" />
              ) : (
                <ArrowRight className="w-5 h-5 stroke-[2.4]" />
              )}
            </button>
          </div>

          {/* Footer Controls: Close (X) & Refresh (↻) bottom-left */}
          <div
            className={`flex items-center justify-between pt-2 border-t ${
              isWhiteGlass ? 'border-slate-200/90' : 'border-white/[0.07]'
            }`}
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (status !== 'success') onCloseRef.current();
                }}
                aria-label="Close verification"
                title="Close"
                className={`w-9 h-9 rounded-lg flex items-center justify-center cursor-pointer ${
                  isWhiteGlass
                    ? 'wg-neu-button text-slate-700 hover:text-amber-700'
                    : 'neu-obsidian-button text-slate-300 hover:text-amber-300'
                }`}
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative group">
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={status === 'success'}
                  aria-label="Refresh puzzle"
                  className={`w-9 h-9 rounded-lg flex items-center justify-center disabled:opacity-45 cursor-pointer ${
                    isWhiteGlass
                      ? 'wg-neu-button text-slate-700 hover:text-amber-700'
                      : 'neu-obsidian-button text-slate-300 hover:text-amber-300'
                  }`}
                >
                  <RefreshCw
                    className={`w-4 h-4 transition-transform duration-500 ${
                      refreshSpinning ? 'rotate-[360deg]' : ''
                    }`}
                  />
                </button>
                <span
                  role="tooltip"
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 -top-8 px-2 py-0.5 rounded border text-[10px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-150 ${
                    isWhiteGlass
                      ? 'bg-white border-slate-200 text-slate-800 shadow-sm'
                      : 'bg-[#0c0d11] border-amber-400/30 text-amber-200'
                  }`}
                >
                  Refresh
                </span>
              </div>
            </div>

            <div
              className={`flex items-center gap-1.5 text-[11px] ${
                isWhiteGlass ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              <ShieldCheck
                className={`w-3.5 h-3.5 shrink-0 ${
                  isWhiteGlass ? 'text-amber-700' : 'text-amber-400'
                }`}
              />
              <span>{brandName} Security</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
