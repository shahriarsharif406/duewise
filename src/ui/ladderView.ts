import type { OpenAssessment, Settings, Tone } from '../types';
import { buildLadder, STAGE_LABEL } from '../engine/messages';
import { fmtDate } from '../engine/format';
import { copyText } from '../actions';
import { h, clear } from './dom';

const tones: { id: Tone; label: string }[] = [
  { id: 'friendly', label: 'Friendly' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'firm', label: 'Firm' },
];
const toneMemory = new Map<string, Tone>();

export function ladderView(a: OpenAssessment, settings: Settings, today: number): HTMLElement {
  const root = h('div', { class: 'ladder' });
  const inv = a.invoice;
  if (a.futureIssue) {
    root.appendChild(h('p', { class: 'note note-amber' }, 'Not issued yet. Follow-up messages are available once the invoice is issued.'));
    return root;
  }
  let tone: Tone = toneMemory.get(inv.id) ?? settings.tone;

  function render(focusTone = false) {
    clear(root);
    const ladder = buildLadder(inv, tone, settings, today);
    const group = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Message tone' });
    tones.forEach((t, i) => {
      const checked = t.id === tone;
      const btn = h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(checked), tabindex: checked ? '0' : '-1', 'data-tone': t.id,
        class: 'seg-btn' + (checked ? ' on' : ''),
        onClick: () => pick(t.id),
        onKeydown: (e: KeyboardEvent) => {
          let n = -1;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % tones.length;
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i + tones.length - 1) % tones.length;
          if (n >= 0) {
            e.preventDefault();
            pick(tones[n].id);
          }
        },
      }, t.label);
      group.appendChild(btn);
    });
    root.appendChild(h('div', { class: 'tone-row' }, h('span', { class: 'lbl' }, 'Tone'), group));
    if (!inv.email) root.appendChild(h('p', { class: 'muted small' }, 'No email in CSV — opens a blank draft.'));
    ladder.steps.forEach((s, i) => {
      const tag = s.status === 'current' ? 'Send now' : s.status === 'past' ? 'Earlier step' : `Planned ${fmtDate(s.sendDate, settings.locale)}`;
      const subj = h('input', { type: 'text', readonly: true, value: s.subject, 'aria-label': `Subject, ${STAGE_LABEL[s.stage]}` });
      const bodyEl = h('textarea', { readonly: true, rows: '8', 'aria-label': `Message, ${STAGE_LABEL[s.stage]}` });
      bodyEl.value = s.body;
      const d = h('details', { class: `step step-${s.status}`, open: s.status === 'current' },
        h('summary', null,
          h('span', { class: 'step-n' }, String(i + 1)),
          h('span', { class: 'step-name' }, STAGE_LABEL[s.stage]),
          h('span', { class: `pill step-tag tag-${s.status}` }, tag),
        ),
        h('div', { class: 'step-body' },
          subj,
          bodyEl,
          h('div', { class: 'step-actions' },
            h('button', { type: 'button', class: 'btn btn-small btn-amber', onClick: () => copyText(s.subject + '\n\n' + s.body) }, 'Copy'),
            h('a', { class: 'btn btn-small btn-light', href: ladder.mailtoHref(s) }, 'Open in email'),
          ),
        ),
      );
      root.appendChild(d);
    });
    if (focusTone) root.querySelector<HTMLElement>('.seg-btn.on')?.focus();
  }
  function pick(t: Tone) {
    tone = t;
    toneMemory.set(inv.id, t);
    render(true);
  }
  render();
  return root;
}
