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
  hasFailed: () => boolean;
  release: () => void;
}

/**
 * Verifies that the acquired WebGL2 context can actually compile and link a minimal
 * GLSL ES 3.00 shader program before handing it to Three.js. Prevents cascading
 * `THREE.WebGLProgram: Shader Error 0 / 1282 - VALIDATE_STATUS false` logs when a
 * browser/headless GPU process silently fails shader linking while reporting isContextLost() === false.
 */
function canLinkMinimalWebGL2Shader(gl: WebGL2RenderingContext): boolean {
  let vert: WebGLShader | null = null;
  let frag: WebGLShader | null = null;
  let program: WebGLProgram | null = null;
  try {
    vert = gl.createShader(gl.VERTEX_SHADER);
    frag = gl.createShader(gl.FRAGMENT_SHADER);
    program = gl.createProgram();
    if (!vert || !frag || !program) return false;

    gl.shaderSource(vert, '#version 300 es\nvoid main(){gl_Position=vec4(0.0,0.0,0.0,1.0);}');
    gl.compileShader(vert);
    if (!gl.getShaderParameter(vert, gl.COMPILE_STATUS)) return false;

    gl.shaderSource(frag, '#version 300 es\nprecision mediump float;out vec4 c;void main(){c=vec4(0.0);}');
    gl.compileShader(frag);
    if (!gl.getShaderParameter(frag, gl.COMPILE_STATUS)) return false;

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;

    return !gl.isContextLost();
  } catch {
    return false;
  } finally {
    if (program) {
      if (vert) gl.detachShader(program, vert);
      if (frag) gl.detachShader(program, frag);
      gl.deleteProgram(program);
    }
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
  }
}

/**
 * Safely acquires a single WebGL2 context directly on the target canvas and constructs
 * THREE.WebGLRenderer without creating throwaway probe contexts.
 * Returns null cleanly (without triggering Three.js console.error logs) if WebGL2 is
 * unavailable, blocked by browser GPU policy, fails shader linking, or exceeds the safe budget.
 */
export function createSafeWebGLRenderer(options?: {
  alpha?: boolean;
  powerPreference?: WebGLPowerPreference;
  onFatalError?: () => void;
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
  let context: WebGL2RenderingContext | null = null;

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
    // Three.js r163+ strictly requires WebGL2 (WebGL1 throws inside WebGLRenderer).
    context = canvas.getContext('webgl2', baseAttributes) as WebGL2RenderingContext | null;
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

  if (!canLinkMinimalWebGL2Shader(context)) {
    webglBlocked = true;
    try {
      context.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore cleanup errors on broken context
    }
    return null;
  }

  const actualAntialias = Boolean(context.getContextAttributes()?.antialias);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: actualAntialias,
      alpha,
      powerPreference,
    });
  } catch {
    webglBlocked = true;
    return null;
  }

  let shaderFailed = false;
  renderer.debug.onShaderError = (gl, program, glVertexShader, glFragmentShader) => {
    const wasAlreadyFailed = shaderFailed;
    shaderFailed = true;

    const lost = gl.isContextLost();
    const programLog = (gl.getProgramInfoLog(program) || '').trim();
    const vertexLog = (gl.getShaderInfoLog(glVertexShader) || '').trim();
    const fragmentLog = (gl.getShaderInfoLog(glFragmentShader) || '').trim();

    // Only log genuine GLSL diagnostics on a healthy context; suppress empty cascading errors
    // caused by a broken/lost WebGL2 driver or GPU process reset.
    if (!lost && !wasAlreadyFailed && (programLog || vertexLog || fragmentLog)) {
      console.error('THREE.WebGLProgram shader failure:', {
        programLog,
        vertexLog,
        fragmentLog,
      });
    }

    if (!wasAlreadyFailed) {
      webglBlocked = true;
      options?.onFatalError?.();
    }
  };

  activeWebGLCount += 1;
  let released = false;

  const hasFailed = () => shaderFailed || webglBlocked || context.isContextLost();

  const release = () => {
    if (released) return;
    released = true;
    activeWebGLCount = Math.max(0, activeWebGLCount - 1);
    try {
      if (shaderFailed && !context.isContextLost()) {
        renderer.forceContextLoss();
      }
      renderer.dispose();
    } catch {
      // Ignore dispose errors on lost context
    }
  };

  return { renderer, isSoftwareGl, hasFailed, release };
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
