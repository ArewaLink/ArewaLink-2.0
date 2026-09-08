import { Pool } from 'pg';
import { getDatabasePool } from '../database/database.provider.ts';
import { InteractiveMessageRepository } from './interactive.repository.ts';
import { MessageMention, Poll, SavedMessage, Message, DisappearingMessageDuration, SyncEvent } from '../../../../../packages/shared-types/src/index.ts';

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

  async persistPin(conversationId: string, messageId: string, accountId: string, pinnedAt?: string): Promise<void> {
    await this.pool.query(`INSERT INTO pinned_messages(conversation_id, message_id, pinned_by, pinned_at) VALUES ($1, $2, $3, COALESCE($4, CURRENT_TIMESTAMP)) ON CONFLICT (message_id) DO UPDATE SET pinned_by = EXCLUDED.pinned_by, pinned_at = EXCLUDED.pinned_at`, [conversationId, messageId, accountId, pinnedAt || null]);
  }

  async removePin(conversationId: string, messageId: string): Promise<void> {
    await this.pool.query('DELETE FROM pinned_messages WHERE conversation_id = $1 AND message_id = $2', [conversationId, messageId]);
  }

  async persistSavedMessage(saved: SavedMessage): Promise<void> {
    await this.pool.query(`INSERT INTO saved_messages(id, account_id, message_id, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT (account_id, message_id) DO NOTHING`, [saved.id, saved.accountId, saved.messageId, saved.createdAt]);
  }

  async removeSavedMessage(accountId: string, messageId: string): Promise<void> {
    await this.pool.query('DELETE FROM saved_messages WHERE account_id = $1 AND message_id = $2', [accountId, messageId]);
  }

  async persistEdit(message: Message): Promise<void> {
    await this.pool.query('UPDATE messages SET content = $1, edited_at = $2, updated_at = $2 WHERE id = $3 AND conversation_id = $4 AND is_deleted = false', [message.content, message.editedAt || null, message.id, message.conversationId]);
  }

  async persistDeletion(message: Message): Promise<void> {
    await this.pool.query('UPDATE messages SET is_deleted = true, deleted_at = $1, deleted_by = $2, deleted_for = $3, updated_at = $1 WHERE id = $4 AND conversation_id = $5', [message.deletedAt || null, message.deletedBy || null, message.deletedFor || [], message.id, message.conversationId]);
  }

  async persistDisappearingPolicy(conversationId: string, duration: DisappearingMessageDuration, accountId: string, configuredAt: string): Promise<void> {
    await this.pool.query('UPDATE conversations SET disappearing_duration_seconds = $1, disappearing_configured_by = $2, disappearing_configured_at = $3, updated_at = $3 WHERE id = $4', [duration, accountId, configuredAt, conversationId]);
  }

  async persistMessageExpiry(messageId: string, expiresAt: string): Promise<void> {
    await this.pool.query('UPDATE messages SET expires_at = $1, updated_at = $1 WHERE id = $2', [expiresAt, messageId]);
  }

  async persistSyncEvent(event: SyncEvent): Promise<void> {
    await this.pool.query(`INSERT INTO message_sync_events(sequence, event_id, event_type, conversation_id, entity_id, actor_id, target_account_id, created_at, payload) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (sequence) DO NOTHING`, [event.sequence, event.eventId, event.eventType, event.conversationId || null, event.entityId, event.actorId, event.targetAccountId || null, event.createdAt, event.payload]);
  }
}
