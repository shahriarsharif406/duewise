/**
 * Capability detection. NOT lazy: this module must stay tiny and must not import three.
 */

let webglCache: boolean | null = null;

export function webglAvailable(): boolean {
  if (webglCache !== null) return webglCache;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    webglCache = !!gl;
    // Release the probe context right away so we do not hold a GPU context for nothing.
    const lose = gl && (gl as WebGLRenderingContext).getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  } catch {
    webglCache = false;
  }
  return webglCache;
}

/** Reads only the `scene3d` flag of the saved settings (never any invoice data). */
function savedScene3d(): boolean {
  try {
    const raw = localStorage.getItem('duewise.settings.v1');
    if (!raw) return true;
    const parsed = JSON.parse(raw) as { scene3d?: unknown };
    return parsed.scene3d !== false;
  } catch {
    return true;
  }
}

/**
 * True when the 2D "lite" shelf should be used instead of the WebGL scene.
 * `settings` is optional: when omitted the saved settings flag is read directly.
 * Reduced motion does NOT force lite; it only disables animation.
 */
export function shouldUseLite(settings?: { scene3d?: boolean }): boolean {
  const scene3d = settings ? settings.scene3d !== false : savedScene3d();
  const nav = navigator as Navigator & { deviceMemory?: number };
  return (
    !scene3d ||
    !webglAvailable() ||
    new URLSearchParams(location.search).has('lite') ||
    (navigator.hardwareConcurrency ?? 8) <= 2 ||
    (nav.deviceMemory !== undefined && nav.deviceMemory <= 2)
  );
}
