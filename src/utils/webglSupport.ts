import * as THREE from 'three';

const MAX_CONCURRENT_WEBGL_CONTEXTS = 4;

let webglBlocked = false;
let activeWebGLCount = 0;

export function markWebGLContextLost(): void {
  webglBlocked = true;
}

export function isWebGLBlocked(): boolean {
  return webglBlocked;
}

export interface SafeWebGLRendererResult {
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  release: () => void;
}

/**
 * Safely acquires a single WebGL context directly on the target canvas and constructs
 * THREE.WebGLRenderer without creating throwaway probe contexts or calling loseContext().
 * Returns null cleanly (without triggering Three.js console.error logs) if WebGL is
 * unavailable, blocked by browser GPU policy, or over the safe concurrent context budget.
 */
export function createSafeWebGLRenderer(options?: {
  alpha?: boolean;
  powerPreference?: WebGLPowerPreference;
}): SafeWebGLRendererResult | null {
  if (typeof document === 'undefined' || webglBlocked) {
    return null;
  }

  if (activeWebGLCount >= MAX_CONCURRENT_WEBGL_CONTEXTS) {
    return null;
  }

  const alpha = options?.alpha ?? true;
  const powerPreference = options?.powerPreference ?? 'default';

  const canvas = document.createElement('canvas');
  let context: WebGL2RenderingContext | WebGLRenderingContext | null = null;

  const baseAttributes: WebGLContextAttributes = {
    alpha,
    antialias: true,
    depth: true,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference,
    failIfMajorPerformanceCaveat: false,
  };

  try {
    context =
      (canvas.getContext('webgl2', baseAttributes) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', baseAttributes) as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl', baseAttributes) as WebGLRenderingContext | null);
  } catch {
    context = null;
  }

  if (!context || context.isContextLost()) {
    webglBlocked = true;
    return null;
  }

  let isSoftwareGl = false;
  try {
    const ext = context.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : context.RENDERER;
    const gpu = String(context.getParameter(param) || '');
    isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    isSoftwareGl = true;
  }

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: !isSoftwareGl,
      alpha,
      powerPreference,
    });
  } catch {
    webglBlocked = true;
    return null;
  }

  activeWebGLCount += 1;
  let released = false;

  const release = () => {
    if (released) return;
    released = true;
    activeWebGLCount = Math.max(0, activeWebGLCount - 1);
    try {
      renderer.dispose();
    } catch {
      // Ignore dispose errors on lost context
    }
  };

  return { renderer, isSoftwareGl, release };
}

/**
 * Tracks whether a 3D mount element is visible in the viewport and the browser tab is active.
 * Pauses off-screen WebGL loops to prevent GPU watchdog context loss across multi-stage pages.
 */
export function observeStageVisibility(
  element: HTMLElement,
  onVisibilityChange: (visible: boolean) => void
): () => void {
  let inViewport = true;
  let tabVisible = typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';

  const emit = () => {
    onVisibilityChange(inViewport && tabVisible);
  };

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        inViewport = entry.isIntersecting;
        emit();
      },
      { rootMargin: '120px 0px' }
    );
    observer.observe(element);
  }

  const handleTabChange = () => {
    tabVisible = document.visibilityState !== 'hidden';
    emit();
  };
  document.addEventListener('visibilitychange', handleTabChange);

  return () => {
    observer?.disconnect();
    document.removeEventListener('visibilitychange', handleTabChange);
  };
}
