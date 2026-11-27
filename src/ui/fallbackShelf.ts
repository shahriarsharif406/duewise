import type { Analysis } from '../types';
import { h, clear } from './dom';
import { coinStackSvg } from './icons';
import { buildSceneClients } from './sceneClients';
import { clientAria } from './text';

export interface Shelf {
  el: HTMLElement;
  update(an: Analysis): void;
  highlight(key: string | null): void;
  dispose(): void;
}

/** Static 2D "lite" view: flat coin stacks on a wooden shelf. */
export function createShelf(host: HTMLElement, an: Analysis, onSelect: (key: string, el: HTMLElement) => void, onHover: (key: string | null) => void): Shelf {
  const el = h('div', { class: 'shelf' });
  host.appendChild(el);
  let current: string | null = null;

  function render(a: Analysis) {
    clear(el);
    const row = h('div', { class: 'shelf-row' });
    const list = buildSceneClients(a);
    list.forEach((c) => {
      const cs = a.clients.find((x) => x.key === c.key)!;
      const label = c.name.length > 18 ? c.name.slice(0, 17) + '…' : c.name;
      const btn = h('button', {
        type: 'button',
        class: 'shelf-item',
        'data-key': c.key,
        'aria-label': clientAria(cs),
        onClick: (e: Event) => onSelect(c.key, e.currentTarget as HTMLElement),
        onMouseenter: () => onHover(c.key),
        onMouseleave: () => onHover(null),
        onFocus: () => onHover(c.key),
        onBlur: () => onHover(null),
        html: coinStackSvg({ sand: c.sandColor, openShare: c.openShare, openCount: c.openCount, overdueCount: c.overdueCount, confidence: c.confidence }),
      });
      btn.appendChild(h('span', { class: 'shelf-label', 'aria-hidden': 'true' }, label));
      row.appendChild(btn);
    });
    el.appendChild(row);
    el.appendChild(h('div', { class: 'shelf-board', 'aria-hidden': 'true' }));
    el.appendChild(h('p', { class: 'shelf-note' }, 'Lite view. Silver under glass means too little data. Coral coins mean a late payer.'));
    apply();
  }
  function apply() {
    el.querySelectorAll<HTMLElement>('.shelf-item').forEach((b) => b.classList.toggle('is-hl', b.dataset.key === current));
  }
  render(an);
  return {
    el,
    update: render,
    highlight(key) {
      current = key;
      apply();
    },
    dispose() {
      el.remove();
    },
  };
}
