import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import { InteractiveMessageRepository } from './interactive.repository.ts';
import { MessageMention, Poll } from '../../../../../packages/shared-types/src/index.ts';

export class PostgresInteractiveMessageRepository implements InteractiveMessageRepository {
  constructor(private pool: Pool = getDatabasePool()) {}

  async persistPoll(poll: Poll, mentions: MessageMention[] = []): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`INSERT INTO polls(id, message_id, creator_id, question, allows_multiple, status, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (message_id) DO UPDATE SET question = EXCLUDED.question, updated_at = CURRENT_TIMESTAMP`, [poll.id, poll.messageId, poll.creatorId, poll.question, poll.allowsMultiple, poll.status, poll.expiresAt || null]);
      for (const option of poll.options) await client.query(`INSERT INTO poll_options(id, poll_id, option_text, position) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO NOTHING`, [option.id, poll.id, option.text, option.position]);
      for (const mention of mentions) await client.query(`INSERT INTO message_mentions(message_id, mentioned_account_id, start_position, mention_length) VALUES ($1, $2, $3, $4) ON CONFLICT (message_id, mentioned_account_id) DO NOTHING`, [mention.messageId, mention.accountId, mention.start || null, mention.length || null]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }

  async persistVote(pollId: string, accountId: string, optionIds: string[]): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM poll_votes WHERE poll_id = $1 AND account_id = $2', [pollId, accountId]);
      for (const optionId of optionIds) await client.query(`INSERT INTO poll_votes(poll_id, option_id, account_id) SELECT $1, $2, $3 WHERE EXISTS (SELECT 1 FROM poll_options WHERE id = $2 AND poll_id = $1)`, [pollId, optionId, accountId]);
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
  }
}
