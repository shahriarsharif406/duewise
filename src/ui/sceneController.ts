import { store } from '../store';
import { toast } from './toast';
import { createShelf, type Shelf } from './fallbackShelf';
import { buildSceneClients } from './sceneClients';
import { createTooltip, type Tooltip } from './tooltip';
import { openClient } from '../actions';
import { shouldUseLite } from '../scene/capability';
import { fmtMoney, fmtNum } from '../engine/format';
import { CONF_LABEL } from './text';
import { isMobile, prefersReducedMotion } from './dom';
import type { Analysis } from '../types';

// Minimal structural type of the lazy module's handle (see spec 8.1).
interface Handle {
  update(c: ReturnType<typeof buildSceneClients>): void;
  highlight(key: string | null): void;
  setDrawerOffset(px: number): void;
  dispose(): void;
}

export interface SceneController {
  dispose(): void;
}

/** Owns the scene host: lazy 3D when possible, otherwise the lite shelf. */
export function createSceneController(host: HTMLElement): SceneController {
  const mount = document.createElement('div');
  mount.className = 'scene-mount';
  host.appendChild(mount);
  const tip: Tooltip = createTooltip();
  let handle: Handle | null = null;
  let shelf: Shelf | null = null;
  let token = 0;
  let wantMode: 'lite' | '3d' | null = null;
  let disposed = false;

  const tipFor = (key: string, an: Analysis, x: number, y: number) => {
    const c = an.clients.find((k) => k.key === key);
    if (!c) return;
    const loc = store.get().settings.locale;
    const open = c.openTotal[c.primaryCurrency] ?? 0;
    tip.show(
      {
        title: c.name,
        rows: [
          c.medianDaysToPay === null ? 'No paid invoices yet' : `Pays in ~${fmtNum(c.medianDaysToPay)} days (n=${c.nPaid})`,
          CONF_LABEL[c.confidence],
          open > 0 ? `Open ${fmtMoney(open, c.primaryCurrency, loc)}` : 'Nothing open',
        ],
      },
      x,
      y,
    );
  };

  function drawerOffset(): number {
    const d = store.get().drawer;
    return d && !isMobile() ? 380 : 0;
  }

  function showShelf(an: Analysis) {
    shelf?.dispose();
    shelf = createShelf(
      mount,
      an,
      (key, el) => {
        tip.hide();
        openClient(key, el);
      },
      (key) => {
        store.set({ highlight: key });
        if (isMobile()) return;
        if (key) {
          const el = mount.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
          if (el) {
            const r = el.getBoundingClientRect();
            const a = store.get().analysis;
            if (a) tipFor(key, a, r.left + r.width / 2, r.top);
          }
        } else tip.hide();
      },
    );
    shelf.highlight(store.get().highlight);
    store.set({ sceneMode: 'lite' });
  }

  function teardown() {
    token++;
    handle?.dispose();
    handle = null;
    shelf?.dispose();
    shelf = null;
    tip.hide();
    wantMode = null;
  }

  async function start() {
    const s = store.get();
    const an = s.analysis;
    if (!an || disposed) return;
    const lite = shouldUseLite(s.settings);
    if (lite) {
      wantMode = 'lite';
      showShelf(an);
      return;
    }
    wantMode = '3d';
    const my = ++token;
    store.set({ sceneMode: 'loading' });
    try {
      const mod = await import('../scene/scene3d');
      if (my !== token || disposed) return;
      const h = (await mod.mountScene(mount, buildSceneClients(an), {
        reducedMotion: prefersReducedMotion(),
        onHover: (key: string | null, x: number, y: number) => {
          const cur = store.get();
          if (key && cur.analysis) tipFor(key, cur.analysis, x, y);
          else tip.hide();
        },
        onSelect: (key: string) => openClient(key, document.activeElement as HTMLElement | null),
      })) as Handle;
      if (my !== token || disposed) {
        h.dispose();
        return;
      }
      handle = h;
      handle.setDrawerOffset(drawerOffset());
      handle.highlight(store.get().highlight);
      store.set({ sceneMode: '3d' });
    } catch (err) {
      if (my !== token) return;
      console.warn('3D scene failed', err);
      toast('3D unavailable — showing lite view.');
      const cur = store.get().analysis;
      if (cur) showShelf(cur);
    }
  }

  const unsub = store.subscribe((s, prev) => {
    if (disposed) return;
    if (s.analysis !== prev.analysis && s.analysis) {
      if (handle) handle.update(buildSceneClients(s.analysis));
      else if (shelf) shelf.update(s.analysis);
    }
    if (s.highlight !== prev.highlight) {
      handle?.highlight(s.highlight);
      shelf?.highlight(s.highlight);
      if (!s.highlight && !handle) tip.hide();
    }
    if (s.drawer !== prev.drawer && handle) handle.setDrawerOffset(drawerOffset());
    if (s.settings.scene3d !== prev.settings.scene3d) {
      teardown();
      void start();
    }
  });
  const onResize = () => handle?.setDrawerOffset(drawerOffset());
  window.addEventListener('resize', onResize);
  void start();

  return {
    dispose() {
      disposed = true;
      unsub();
      window.removeEventListener('resize', onResize);
      teardown();
      tip.el.remove();
      mount.remove();
      store.set({ sceneMode: 'idle' });
    },
  };
}
