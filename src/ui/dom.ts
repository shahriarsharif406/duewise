export type Child = Node | string | number | null | undefined | false | Child[];

type Attrs = Record<string, unknown> | null | undefined;

function append(el: Node, c: Child): void {
  if (c === null || c === undefined || c === false) return;
  if (Array.isArray(c)) c.forEach((x) => append(el, x));
  else if (c instanceof Node) el.appendChild(c);
  else el.appendChild(document.createTextNode(String(c)));
}

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Attrs, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k === 'value') (el as unknown as HTMLInputElement).value = String(v);
      else if (k === 'checked') (el as unknown as HTMLInputElement).checked = Boolean(v);
      else if (k === 'html') el.innerHTML = String(v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  children.forEach((c) => append(el, c));
  return el;
}

export function qs<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(sel);
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
}

let live: HTMLElement | null = null;
/** Polite screen-reader announcement (visually hidden). */
export function announce(msg: string): void {
  if (!live) {
    live = h('div', { class: 'sr-only', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    document.body.appendChild(live);
  }
  live.textContent = '';
  const l = live;
  setTimeout(() => (l.textContent = msg), 30);
}

/** Subscribe to a store slice: re-run render only when the selected values change. */
export function bind<S>(
  sub: (fn: (s: S) => void) => () => void,
  get: () => S,
  select: (s: S) => unknown[],
  render: (s: S) => void,
): () => void {
  let prev = select(get());
  render(get());
  return sub((s) => {
    const next = select(s);
    if (next.length === prev.length && next.every((v, i) => v === prev[i])) return;
    prev = next;
    render(s);
  });
}

export function isMobile(): boolean {
  return window.matchMedia('(max-width: 640px)').matches;
}
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
