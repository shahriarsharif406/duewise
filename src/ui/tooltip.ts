import { h, clear } from './dom';

export interface Tooltip {
  show(lines: { title: string; rows: string[] }, x: number, y: number): void;
  hide(): void;
  el: HTMLElement;
}

export function createTooltip(): Tooltip {
  const el = h('div', { class: 'tooltip', role: 'presentation', 'aria-hidden': 'true' });
  document.body.appendChild(el);
  return {
    el,
    show(lines, x, y) {
      clear(el);
      el.appendChild(h('strong', null, lines.title));
      lines.rows.forEach((r) => el.appendChild(h('span', null, r)));
      el.classList.add('on');
      const w = el.offsetWidth;
      const left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2));
      el.style.left = `${left}px`;
      el.style.top = `${Math.max(8, y - el.offsetHeight - 10)}px`;
    },
    hide() {
      el.classList.remove('on');
    },
  };
}
