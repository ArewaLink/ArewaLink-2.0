import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import { RiskEvaluation, RiskEvent, RiskRepository, RiskReviewUpdate } from '../../../../../packages/shared-types/src/fraud.ts';

const parseEvaluation = (row: any): RiskEvaluation => ({
  id: row.id,
  userId: row.user_id,
  transactionId: row.transaction_id,
  correlationId: row.correlation_id,
  score: row.score,
  level: row.level,
  decision: row.decision,
  signals: row.signals || [],
  reason: row.reason,
  reviewStatus: row.review_status,
  reviewOutcome: row.review_outcome || undefined,
  reviewerId: row.reviewer_id || undefined,
  reviewReason: row.review_reason || undefined,
  reviewedAt: row.reviewed_at || undefined,
  evaluatedAt: row.evaluated_at,
});

const parseEvent = (row: any): RiskEvent => ({
  id: row.id,
  evaluationId: row.evaluation_id,
  userId: row.user_id,
  transactionId: row.transaction_id,
  eventType: row.event_type,
  decision: row.decision,
  metadata: row.metadata || {},
  occurredAt: row.occurred_at,
});

export class PostgresRiskRepository implements RiskRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async saveEvaluation(evaluation: RiskEvaluation, idempotencyKey?: string): Promise<RiskEvaluation> {
    const result = await this.pool.query(
      `INSERT INTO fraud_risk_evaluations (id,user_id,transaction_id,correlation_id,idempotency_key,score,level,decision,signals,reason,review_status,review_outcome,evaluated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (user_id, idempotency_key) DO UPDATE SET id = fraud_risk_evaluations.id
       RETURNING *`,
      [evaluation.id, evaluation.userId, evaluation.transactionId, evaluation.correlationId, idempotencyKey || null, evaluation.score, evaluation.level, evaluation.decision, JSON.stringify(evaluation.signals), evaluation.reason, evaluation.reviewStatus, evaluation.reviewOutcome || null, evaluation.evaluatedAt],
    );
    return parseEvaluation(result.rows[0]);
  }

  async getEvaluation(userId: string, evaluationId: string) {
    const result = await this.pool.query('SELECT * FROM fraud_risk_evaluations WHERE user_id=$1 AND id=$2', [userId, evaluationId]);
    return result.rows[0] ? parseEvaluation(result.rows[0]) : undefined;
  }

  async getEvaluationByRequest(userId: string, transactionId: string, idempotencyKey: string) {
    const result = await this.pool.query('SELECT * FROM fraud_risk_evaluations WHERE user_id=$1 AND transaction_id=$2 AND idempotency_key=$3', [userId, transactionId, idempotencyKey]);
    return result.rows[0] ? parseEvaluation(result.rows[0]) : undefined;
  }

  async listEvaluations(userId: string, transactionId?: string) {
    const result = await this.pool.query('SELECT * FROM fraud_risk_evaluations WHERE user_id=$1 AND ($2::uuid IS NULL OR transaction_id=$2) ORDER BY evaluated_at DESC', [userId, transactionId || null]);
    return result.rows.map(parseEvaluation);
  }

  async addEvent(event: RiskEvent) {
    const result = await this.pool.query('INSERT INTO fraud_risk_events (id,evaluation_id,user_id,transaction_id,event_type,decision,metadata,occurred_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (evaluation_id,event_type) DO UPDATE SET metadata=fraud_risk_events.metadata RETURNING *', [event.id, event.evaluationId, event.userId, event.transactionId, event.eventType, event.decision, JSON.stringify(event.metadata), event.occurredAt]);
    return parseEvent(result.rows[0]);
  }

  async listEvents(userId: string, transactionId?: string) {
    const result = await this.pool.query('SELECT * FROM fraud_risk_events WHERE user_id=$1 AND ($2::uuid IS NULL OR transaction_id=$2) ORDER BY occurred_at DESC', [userId, transactionId || null]);
    return result.rows.map(parseEvent);
  }

  async updateReview(userId: string, evaluationId: string, update: RiskReviewUpdate, reviewerId: string, reviewedAt: string) {
    const result = await this.pool.query('UPDATE fraud_risk_evaluations SET review_status=$1,review_outcome=$2,reviewer_id=$3,review_reason=$4,reviewed_at=$5 WHERE user_id=$6 AND id=$7 RETURNING *', [update.status, update.outcome || null, reviewerId, update.reason || null, reviewedAt, userId, evaluationId]);
    if (!result.rows[0]) throw new Error('RISK_EVALUATION_NOT_FOUND');
    return parseEvaluation(result.rows[0]);
  }
}

export class InMemoryRiskRepository implements RiskRepository {
  private evaluations = new Map<string, RiskEvaluation>();
  private idempotency = new Map<string, string>();
  private events: RiskEvent[] = [];

  async saveEvaluation(evaluation: RiskEvaluation, idempotencyKey?: string) {
    if (idempotencyKey) {
      const existingId = this.idempotency.get(`${evaluation.userId}:${idempotencyKey}`);
      if (existingId) return structuredClone(this.evaluations.get(existingId)!);
      this.idempotency.set(`${evaluation.userId}:${idempotencyKey}`, evaluation.id);
    }
    this.evaluations.set(evaluation.id, structuredClone(evaluation));
    return structuredClone(evaluation);
  }
  async getEvaluation(userId: string, evaluationId: string) { const value = this.evaluations.get(evaluationId); return value?.userId === userId ? structuredClone(value) : undefined; }
  async getEvaluationByRequest(userId: string, transactionId: string, idempotencyKey: string) { const id = this.idempotency.get(`${userId}:${idempotencyKey}`); const value = id ? this.evaluations.get(id) : undefined; return value?.transactionId === transactionId ? structuredClone(value) : undefined; }
  async listEvaluations(userId: string, transactionId?: string) { return [...this.evaluations.values()].filter((value) => value.userId === userId && (!transactionId || value.transactionId === transactionId)).map((value) => structuredClone(value)); }
  async addEvent(event: RiskEvent) { const existing = this.events.find((item) => item.evaluationId === event.evaluationId && item.eventType === event.eventType); if (existing) return structuredClone(existing); this.events.push(structuredClone(event)); return structuredClone(event); }
  async listEvents(userId: string, transactionId?: string) { return this.events.filter((event) => event.userId === userId && (!transactionId || event.transactionId === transactionId)).map((event) => structuredClone(event)); }
  async updateReview(userId: string, evaluationId: string, update: RiskReviewUpdate, reviewerId: string, reviewedAt: string) { const value = this.evaluations.get(evaluationId); if (!value || value.userId !== userId) throw new Error('RISK_EVALUATION_NOT_FOUND'); const updated = { ...value, reviewStatus: update.status, reviewOutcome: update.outcome, reviewerId, reviewReason: update.reason, reviewedAt }; this.evaluations.set(evaluationId, updated); return structuredClone(updated); }
}
