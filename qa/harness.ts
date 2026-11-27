import { mountScene, type SceneClient } from '../src/scene/scene3d';
import { Color } from 'three';

const q = new URLSearchParams(location.search); if (q.get('mobile') === '1' || q.get('dock') === '0') document.getElementById('dock')!.remove();
const n = Number(q.get('n') ?? 6);
const reduced = q.get('reduced') === '1';
const host = document.getElementById('host')!;
if (q.get('mobile') === '1') host.classList.add('mobile');
const tip = document.getElementById('tip')!;

const sand = (t: number) => '#' + new Color('#E9B949').lerp(new Color('#F0643C'), t).getHexString();
const all: SceneClient[] = [
  { key: 'north', name: 'Northwind Studio', sandColor: sand(0), openShare: 0.22, openCount: 2, overdueCount: 0, confidence: 'ok', medianDaysToPay: 29 },
  { key: 'atlas', name: 'Atlas Logistics', sandColor: sand(0.9), openShare: 0.55, openCount: 3, overdueCount: 2, confidence: 'ok', medianDaysToPay: 48 },
  { key: 'bright', name: 'Brightline Health', sandColor: sand(0.35), openShare: 0.3, openCount: 1, overdueCount: 1, confidence: 'ok', medianDaysToPay: 14 },
  { key: 'kestrel', name: 'Kestrel & Finch', sandColor: sand(0.6), openShare: 0.75, openCount: 5, overdueCount: 3, confidence: 'ok', medianDaysToPay: 38 },
  { key: 'lumen', name: 'Lumen Apps', sandColor: sand(0.25), openShare: 0.4, openCount: 2, overdueCount: 0, confidence: 'low', medianDaysToPay: 17 },
  { key: 'pine', name: 'Pinecone Media', sandColor: sand(0.15), openShare: 0.5, openCount: 1, overdueCount: 1, confidence: 'insufficient', medianDaysToPay: 24 },
  { key: 'zen', name: 'Zenith Foods International', sandColor: sand(0.1), openShare: 0, openCount: 0, overdueCount: 0, confidence: 'none', medianDaysToPay: null },
  { key: 'orbit', name: 'Orbit Labs', sandColor: sand(0.5), openShare: 0.9, openCount: 4, overdueCount: 0, confidence: 'ok', medianDaysToPay: 30 },
];
(async () => {
  const h = await mountScene(host, all.slice(0, n), {
    reducedMotion: reduced,
    adaptiveQuality: false,
    debugIntroTime: q.has('introAt') ? Number(q.get('introAt')) : undefined,
    onHover(k, x, y) { tip.style.display = k ? 'block' : 'none'; tip.textContent = k ?? ''; tip.style.left = x + 'px'; tip.style.top = (y - 30) + 'px'; },
    onSelect(k) { (window as any).__selected = k; },
  });
  (window as any).__scene = h;
  (window as any).__ready = true;
  const hl = q.get('hl'); if (hl) h.highlight(hl);
  const d = Number(q.get('drawer') ?? 0); if (d) h.setDrawerOffset(d);
})();
