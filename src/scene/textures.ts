import {
  CanvasTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

/** Seeded PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) throw new Error('2D canvas unavailable');
  return { c, g };
}

function finish(tex: CanvasTexture, color: boolean, aniso: number, repeat?: [number, number]): CanvasTexture {
  if (color) tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = aniso;
  if (repeat) {
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.generateMipmaps = true;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Draws wavy wood grain across a rect; all waves use integer frequencies so the tile wraps. */
function grainLines(
  g: CanvasRenderingContext2D,
  rnd: () => number,
  W: number,
  y0: number,
  h: number,
  count: number,
  dark: string,
  light: string,
): void {
  for (let i = 0; i < count; i++) {
    const y = y0 + rnd() * h;
    const amp = 1.5 + rnd() * 5;
    const k1 = 1 + Math.floor(rnd() * 3);
    const k2 = 3 + Math.floor(rnd() * 6);
    const p1 = rnd() * Math.PI * 2;
    const p2 = rnd() * Math.PI * 2;
    const isLight = rnd() < 0.28;
    g.strokeStyle = isLight ? light : dark;
    g.globalAlpha = isLight ? 0.06 + rnd() * 0.1 : 0.08 + rnd() * 0.2;
    g.lineWidth = 0.6 + rnd() * 1.8;
    g.beginPath();
    for (let x = 0; x <= W; x += 8) {
      const yy =
        y +
        amp * Math.sin((2 * Math.PI * k1 * x) / W + p1) +
        amp * 0.35 * Math.sin((2 * Math.PI * k2 * x) / W + p2);
      if (x === 0) g.moveTo(x, yy);
      else g.lineTo(x, yy);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
}

/** Sunlit oak planks. Planks run along x. Tiles seamlessly. */
export function createDeskWoodTexture(aniso: number, hiRes: boolean, repeat: [number, number]): CanvasTexture {
  const W = hiRes ? 2048 : 1024;
  const H = hiRes ? 1024 : 512;
  const { c, g } = makeCanvas(W, H);
  const rnd = mulberry32(7);
  const planks = 8;
  const ph = H / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    const l = (rnd() - 0.5) * 30; // brightness jitter
    const r = Math.round(150 + l), gr = Math.round(88 + l * 0.8), b = Math.round(48 + l * 0.6);
    g.fillStyle = `rgb(${r},${gr},${b})`;
    g.fillRect(0, y0, W, ph);
    // soft vertical lightness drift along the plank (wraps: integer cycles)
    const grad = g.createLinearGradient(0, 0, W, 0);
    grad.addColorStop(0, 'rgba(255,230,180,0.0)');
    grad.addColorStop(0.5, `rgba(255,190,120,${0.08 + rnd() * 0.08})`);
    grad.addColorStop(1, 'rgba(255,230,180,0.0)');
    g.fillStyle = grad;
    g.fillRect(0, y0, W, ph);
    // broad soft streaks (cathedral grain) then fine lines
    for (let i = 0; i < 7; i++) {
      g.strokeStyle = rnd() < 0.55 ? '#3A1C0A' : '#D69A5C';
      g.globalAlpha = 0.05 + rnd() * 0.07;
      g.lineWidth = 5 + rnd() * 12;
      const yy = y0 + 6 + rnd() * (ph - 12);
      const k1 = 1 + Math.floor(rnd() * 2), ph1 = rnd() * 6.28, am = 3 + rnd() * 8;
      g.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const y = yy + am * Math.sin((2 * Math.PI * k1 * x) / W + ph1);
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    grainLines(g, rnd, W, y0 + 2, ph - 4, hiRes ? 80 : 44, '#2E1608', '#E8B27A');
    // fine pores
    g.fillStyle = '#6B3E1F';
    for (let i = 0; i < (hiRes ? 260 : 120); i++) {
      g.globalAlpha = 0.05 + rnd() * 0.1;
      g.fillRect(rnd() * W, y0 + 2 + rnd() * (ph - 4), 6 + rnd() * 18, 0.8);
    }
    g.globalAlpha = 1;
    // occasional knot: concentric ellipses
    if (rnd() < 0.5) {
      const kx = rnd() * W;
      const ky = y0 + ph * (0.3 + rnd() * 0.4);
      for (let k = 0; k < 6; k++) {
        g.strokeStyle = '#5A3318';
        g.globalAlpha = 0.07 + k * 0.012;
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(kx, ky, 10 + k * 8, 3 + k * 2.4, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    // butt joint
    if (rnd() < 0.75) {
      const jx = rnd() * W;
      g.fillStyle = 'rgba(70,38,16,0.35)';
      g.fillRect(jx, y0, 1.6, ph);
      g.fillStyle = 'rgba(255,230,190,0.18)';
      g.fillRect(jx + 1.6, y0, 1, ph);
    }
    // seam between planks
    g.fillStyle = 'rgba(70,38,16,0.42)';
    g.fillRect(0, y0, W, 2);
    g.fillStyle = 'rgba(255,232,196,0.2)';
    g.fillRect(0, y0 + 2, W, 1.5);
  }
  return finish(new CanvasTexture(c), true, aniso, repeat);
}

/** Neutral (near-white) walnut grain: tinted by the material colour so caps read as rich walnut. */
export function createWalnutTexture(aniso: number): CanvasTexture {
  const W = 512, H = 512;
  const { c, g } = makeCanvas(W, H);
  const rnd = mulberry32(23);
  g.fillStyle = '#E6DED6';
  g.fillRect(0, 0, W, H);
  grainLines(g, rnd, W, 0, H, 90, '#6E5E50', '#FFFFFF');
  return finish(new CanvasTexture(c), true, aniso);
}

/** 128x128 per-pixel grain, values 200-255 (grey), seeded. */
export function createSandGrainTexture(aniso: number): CanvasTexture {
  const S = 128;
  const { c, g } = makeCanvas(S, S);
  const img = g.createImageData(S, S);
  const rnd = mulberry32(11);
  for (let i = 0; i < S * S; i++) {
    const v = 200 + Math.floor(rnd() * 56);
    // slight warm/cool jitter keeps grains from reading as flat grey
    const w = Math.floor((rnd() - 0.5) * 8);
    img.data[i * 4] = Math.min(255, v + w);
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = Math.max(0, v - w);
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return finish(new CanvasTexture(c), true, aniso, [4, 4]);
}

/** 128x128 radial contact shadow: rgba(60,35,15,0.55) centre -> 0 at r = 64. */
export function createContactShadowTexture(): CanvasTexture {
  const S = 128;
  const { c, g } = makeCanvas(S, S);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(60,35,15,0.55)');
  grad.addColorStop(0.55, 'rgba(60,35,15,0.30)');
  grad.addColorStop(1, 'rgba(60,35,15,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return finish(new CanvasTexture(c), true, 1);
}

/**
 * Sky dome gradient (v: 0 = straight down, 0.5 = horizon, 1 = zenith). Compressed so the
 * palette (peach horizon -> pale cyan -> sky blue) is visible within the camera frame.
 */
export function createSkyTexture(): CanvasTexture {
  const H = 1024;
  const { c, g } = makeCanvas(4, H);
  const grad = g.createLinearGradient(0, 0, 0, H);
  const stop = (elevDeg: number, color: string): void => {
    const v = 0.5 + elevDeg / 180; // elevation -> v
    grad.addColorStop(Math.min(1, Math.max(0, 1 - v)), color);
  };
  stop(90, '#2F86D6');
  stop(30, '#4FA3E6');
  stop(14, '#86C3EE');
  stop(7, '#BFE0F2');
  stop(3, '#EEF0E4');
  stop(0.6, '#FFE7BE');
  stop(0, '#C9A57C');
  stop(-90, '#8A6445');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, H);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Blurred sunlit window: bright panes with soft mullions and a wide warm bloom (alpha, for a backdrop plane). */
export function createWindowGlowTexture(): CanvasTexture {
  const W = 1024, H = 512;
  const { c, g } = makeCanvas(W, H);
  const bloom = g.createRadialGradient(W / 2, H * 0.55, 20, W / 2, H * 0.55, W * 0.5);
  bloom.addColorStop(0, 'rgba(255,244,214,0.85)');
  bloom.addColorStop(0.4, 'rgba(255,232,190,0.35)');
  bloom.addColorStop(1, 'rgba(255,225,170,0)');
  g.fillStyle = bloom;
  g.fillRect(0, 0, W, H);
  g.filter = 'blur(10px)';
  g.fillStyle = 'rgba(255,252,240,0.95)';
  const x0 = 250, y0 = 70, pw = 240, ph = 150, gap = 22;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = x0 + i * (pw + gap), y = y0 + j * (ph + gap);
    g.beginPath();
    g.roundRect(x, y, pw, ph, 8);
    g.fill();
  }
  g.filter = 'none';
  return finish(new CanvasTexture(c), true, 1);
}

/** Soft round sprite for light motes. */
export function createMoteTexture(): CanvasTexture {
  const S = 64;
  const { c, g } = makeCanvas(S, S);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,244,214,1)');
  grad.addColorStop(0.35, 'rgba(255,230,170,0.55)');
  grad.addColorStop(1, 'rgba(255,220,150,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  return finish(new CanvasTexture(c), true, 1);
}
