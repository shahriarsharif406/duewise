export type DayNum = number;
export type DateOrder = 'DMY' | 'MDY';
export type Confidence = 'none' | 'insufficient' | 'low' | 'ok';
export type RiskBand = 'low' | 'medium' | 'high' | 'overdue';
export type Basis = 'client' | 'pooled' | 'beyond';
export type Tone = 'friendly' | 'neutral' | 'firm';
export type StageId = 'headsUp' | 'dueDay' | 'polite' | 'firm' | 'final';
export type FieldKey = 'invoiceId' | 'client' | 'contact' | 'email' | 'amount' | 'currency' | 'issued' | 'due' | 'paid';

export interface Invoice {
  id: string;
  client: string;
  clientKey: string;
  contact?: string;
  email?: string;
  amount: number;
  currency: string;
  issued: DayNum;
  due: DayNum;
  paid?: DayNum;
  line: number;
}

export interface ImportIssue {
  line: number;
  field?: FieldKey;
  message: string;
  action: 'skipped' | 'adjusted' | 'note';
}

export interface ParseResult {
  invoices: Invoice[];
  issues: ImportIssue[];
  mapping: Partial<Record<FieldKey, number>>;
  headers: string[];
  delimiter: ',' | ';' | '\t';
  dateOrder: DateOrder;
  dateOrderAmbiguous: boolean;
  totalRows: number;
  fatal?: string;
}

export interface ClientStats {
  key: string;
  name: string;
  currencies: string[];
  primaryCurrency: string;
  nPaid: number;
  nOpen: number;
  nOverdue: number;
  confidence: Confidence;
  daysToPay: number[];
  daysLate: number[];
  medianDaysToPay: number | null;
  p25DaysToPay: number | null;
  p75DaysToPay: number | null;
  p90DaysToPay: number | null;
  madDaysToPay: number | null;
  medianDaysLate: number | null;
  onTimeRate: number | null;
  paidTotal: Record<string, number>;
  openTotal: Record<string, number>;
  openShare: number;
}

export interface OpenAssessment {
  invoice: Invoice;
  ageDays: number;
  daysPastDue: number;
  risk: number;
  band: RiskBand;
  basis: Basis;
  riskEvidence: { clientN: number; clientLate: number; pooledN: number; pooledLate: number };
  expectedP50: DayNum;
  expectedP90: DayNum;
  futureIssue: boolean;
}

export interface ForecastWeek {
  start: DayNum;
  likelyIn: number;
  cautiousIn: number;
  expenses: number;
  likelyBalance: number;
  cautiousBalance: number;
}
export interface Forecast {
  currency: string;
  weeks: ForecastWeek[];
  startingCash: number;
  weeklyExpenses: number;
  beyondLikely: number;
  beyondCautious: number;
  firstNegativeLikely: number | null;
  firstNegativeCautious: number | null;
  minLikely: number;
  minCautious: number;
}

export interface LadderStep {
  stage: StageId;
  sendDate: DayNum;
  status: 'past' | 'current' | 'upcoming';
  subject: string;
  body: string;
}
export interface MessageLadder {
  invoiceId: string;
  tone: Tone;
  currentStage: StageId | null;
  steps: LadderStep[];
  mailtoHref(step: LadderStep): string;
}

export interface Settings {
  senderName: string;
  paymentInstructions: string;
  locale: string;
  tone: Tone;
  dateOrderOverride: 'auto' | DateOrder;
  defaultTermsDays: number;
  todayOverride: string | null;
  forecastCurrency: string | null;
  startingCash: number;
  weeklyExpenses: number;
  scene3d: boolean;
}

export interface Analysis {
  today: DayNum;
  clients: ClientStats[];
  pooledDaysLate: number[];
  pooledDaysToPay: number[];
  open: OpenAssessment[];
  currencies: string[];
  forecast: Forecast | null;
}

export const LOCALES = ['en-US', 'en-GB', 'de-DE', 'fr-FR', 'es-ES', 'pt-BR', 'ja-JP'] as const;
