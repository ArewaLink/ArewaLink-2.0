import { FinancialTransaction } from './payment.ts';

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum RiskDecision {
  ALLOW = 'allow',
  REVIEW = 'review',
  HOLD = 'hold',
  REJECT = 'reject',
}

export enum RiskSignalCode {
  TRANSACTION_VELOCITY = 'transaction_velocity',
  REPEATED_FAILURES = 'repeated_failures',
  DUPLICATE_ATTEMPT = 'duplicate_attempt',
  AMOUNT_ANOMALY = 'amount_anomaly',
  REFUND_ACTIVITY = 'refund_activity',
}

export type RiskSignalSeverity = 'low' | 'medium' | 'high' | 'critical';
export type RiskReviewStatus = 'not_required' | 'open' | 'in_review' | 'resolved' | 'rejected';
export type RiskReviewOutcome = 'approved' | 'rejected' | 'released' | 'cancelled';

export interface RiskThresholds {
  mediumScore: number;
  highScore: number;
  criticalScore: number;
  velocityWindowMs: number;
  velocityLimit: number;
  failureWindowMs: number;
  failureLimit: number;
  refundWindowMs: number;
  refundLimit: number;
  amountAnomalyMinor: bigint;
}

export interface RiskEvaluationRequest {
  userId: string;
  transactionId: string;
  correlationId?: string;
  idempotencyKey?: string;
  now?: string;
}

export interface RiskSignal {
  code: RiskSignalCode;
  severity: RiskSignalSeverity;
  scoreContribution: number;
  reason: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface RiskEvaluation {
  id: string;
  userId: string;
  transactionId: string;
  correlationId: string;
  score: number;
  level: RiskLevel;
  decision: RiskDecision;
  signals: RiskSignal[];
  reason: string;
  reviewStatus: RiskReviewStatus;
  reviewOutcome?: RiskReviewOutcome;
  reviewerId?: string;
  reviewReason?: string;
  reviewedAt?: string;
  evaluatedAt: string;
}

export interface RiskEvent {
  id: string;
  evaluationId: string;
  userId: string;
  transactionId: string;
  eventType: 'evaluated' | 'signal_triggered' | 'review_required' | 'review_resolved' | 'decision_changed';
  decision: RiskDecision;
  metadata: Record<string, string | number | boolean>;
  occurredAt: string;
}

export interface RiskReviewUpdate {
  status: Extract<RiskReviewStatus, 'in_review' | 'resolved' | 'rejected'>;
  outcome?: RiskReviewOutcome;
  reason?: string;
}

export interface RiskRepository {
  saveEvaluation(evaluation: RiskEvaluation, idempotencyKey?: string): Promise<RiskEvaluation>;
  getEvaluation(userId: string, evaluationId: string): Promise<RiskEvaluation | undefined>;
  getEvaluationByRequest(userId: string, transactionId: string, idempotencyKey: string): Promise<RiskEvaluation | undefined>;
  listEvaluations(userId: string, transactionId?: string): Promise<RiskEvaluation[]>;
  addEvent(event: RiskEvent): Promise<RiskEvent>;
  listEvents(userId: string, transactionId?: string): Promise<RiskEvent[]>;
  updateReview(userId: string, evaluationId: string, update: RiskReviewUpdate, reviewerId: string, reviewedAt: string): Promise<RiskEvaluation>;
}

export interface RiskContext {
  transaction: FinancialTransaction;
  recentTransactions: FinancialTransaction[];
  refundCount: number;
  now: Date;
}
