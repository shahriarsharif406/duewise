import type { DayNum, Invoice, LadderStep, MessageLadder, Settings, StageId, Tone } from '../types';
import { fmtDate, fmtDays, fmtMoney } from './format';

export const STAGES: StageId[] = ['headsUp', 'dueDay', 'polite', 'firm', 'final'];
export const STAGE_OFFSET: Record<StageId, number> = { headsUp: -1, dueDay: 0, polite: 3, firm: 10, final: 21 };
export const STAGE_LABEL: Record<StageId, string> = {
  headsUp: 'Heads-up',
  dueDay: 'Due day',
  polite: 'Polite nudge',
  firm: 'Firm follow-up',
  final: 'Final reminder',
};

export function currentStage(o: number): StageId | null {
  if (o < -3) return null;
  if (o < 0) return 'headsUp';
  if (o === 0) return 'dueDay';
  if (o <= 7) return 'polite';
  if (o <= 21) return 'firm';
  return 'final';
}

const GREETING: Record<Tone, string> = { friendly: 'Hi', neutral: 'Hello', firm: 'Dear' };
const CLOSING: Record<Tone, string> = { friendly: 'Thanks so much,', neutral: 'Kind regards,', firm: 'Regards,' };

export const CORE: Record<StageId, Record<Tone, string>> = {
  headsUp: {
    friendly: "Just a quick heads-up that invoice {id} for {amount} is due on {dueDate}. If it's already scheduled, thank you — please ignore this note.",
    neutral: 'This is a reminder that invoice {id} for {amount} is due on {dueDate}.',
    firm: 'Invoice {id} for {amount} is due on {dueDate}. Please make sure payment is scheduled by that date.',
  },
  dueDay: {
    friendly: "Invoice {id} for {amount} is due today ({dueDate}). If you've already sent it, thank you!",
    neutral: 'Invoice {id} for {amount} is due today, {dueDate}. Please let me know once payment has been sent.',
    firm: 'Invoice {id} for {amount} is due today, {dueDate}. Please process payment today.',
  },
  polite: {
    friendly: "I noticed invoice {id} for {amount} (due {dueDate}) is still open — it's now {daysOverdue} past due. Could you check on it when you get a chance?",
    neutral: 'Invoice {id} for {amount} was due on {dueDate} and is now {daysOverdue} overdue. Could you confirm when payment will be made?',
    firm: 'Invoice {id} for {amount} was due on {dueDate} and remains unpaid, {daysOverdue} overdue. Please confirm a payment date.',
  },
  firm: {
    friendly: "Following up again on invoice {id} for {amount}, which is now {daysOverdue} overdue (due {dueDate}). If something is holding it up, such as a missing PO number or billing detail, tell me and I'll sort it out quickly.",
    neutral: 'Invoice {id} for {amount} is now {daysOverdue} overdue (due {dueDate}). Please arrange payment or let me know if there is an issue with the invoice.',
    firm: 'Invoice {id} for {amount} is {daysOverdue} overdue (due {dueDate}). Please arrange payment by {replyBy}, or reply with the reason for the delay.',
  },
  final: {
    friendly: "This is my last reminder about invoice {id} for {amount}, now {daysOverdue} overdue (due {dueDate}). I'd really appreciate payment or a reply with a payment date by {replyBy}.",
    neutral: 'Final reminder: invoice {id} for {amount} is {daysOverdue} overdue (due {dueDate}). Please pay or reply with a confirmed payment date by {replyBy}.',
    firm: 'Final notice: invoice {id} for {amount} has been outstanding for {daysOverdue} past its due date of {dueDate}. Please pay in full or confirm a payment date in writing by {replyBy}.',
  },
};

export const SUBJECT: Record<StageId, string> = {
  headsUp: 'Reminder: invoice {id} due {dueDate}',
  dueDay: 'Invoice {id} due today',
  polite: 'Invoice {id} is {daysOverdue} overdue',
  firm: 'Second reminder: invoice {id} is {daysOverdue} overdue',
  final: 'Final reminder: invoice {id} ({amount})',
};

function fill(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? `{${k}}`);
}

export function mailtoHref(email: string | undefined, step: LadderStep): string {
  return 'mailto:' + encodeURIComponent(email ?? '') + '?subject=' + encodeURIComponent(step.subject) + '&body=' + encodeURIComponent(step.body);
}

export function buildLadder(
  inv: Invoice,
  tone: Tone,
  settings: Pick<Settings, 'senderName' | 'paymentInstructions' | 'locale'>,
  today: DayNum,
): MessageLadder {
  const cur = currentStage(today - inv.due);
  const curIdx = cur ? STAGES.indexOf(cur) : -1;
  const name = inv.contact ? inv.contact : `${inv.client} team`;
  const pay = settings.paymentInstructions.trim();
  const steps: LadderStep[] = STAGES.map((stage, i) => {
    const sendDate = inv.due + STAGE_OFFSET[stage];
    const status: LadderStep['status'] = cur === null ? 'upcoming' : i === curIdx ? 'current' : i < curIdx ? 'past' : 'upcoming';
    const asOf = status === 'current' ? today : sendDate;
    const vars: Record<string, string> = {
      id: inv.id,
      amount: fmtMoney(inv.amount, inv.currency, settings.locale),
      dueDate: fmtDate(inv.due, settings.locale),
      daysOverdue: fmtDays(Math.max(0, asOf - inv.due)),
      replyBy: fmtDate(asOf + 5, settings.locale),
    };
    const body =
      GREETING[tone] + ' ' + name + ',\n\n' + fill(CORE[stage][tone], vars) +
      (pay ? '\n\nPayment details: ' + pay : '') +
      '\n\n' + CLOSING[tone] + '\n' + settings.senderName;
    return { stage, sendDate, status, subject: fill(SUBJECT[stage], vars), body };
  });
  return { invoiceId: inv.id, tone, currentStage: cur, steps, mailtoHref: (step) => mailtoHref(inv.email, step) };
}
