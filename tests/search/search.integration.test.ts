import { checkDatabaseConnection, closeDatabasePool, getDatabasePool } from '../../apps/api/src/modules/database/database.provider.ts';
import { PostgresSearchRepository } from '../../apps/api/src/modules/search/postgres-search.repository.ts';

async function run() {
    const health = await checkDatabaseConnection();
    if (!health.connected || health.database !== 'arewalink_v2_db') {
        throw new Error(health.error || 'PostgreSQL database verification failed');
    }

    const client = await getDatabasePool().connect();
    try {
        await client.query('BEGIN');
        const callerId = '14000000-0000-4000-8000-000000000001';
        const peerId = '14000000-0000-4000-8000-000000000002';
        const blockedId = '14000000-0000-4000-8000-000000000003';
        const conversationId = '14000000-0000-4000-8000-000000000010';
        const visibleMessageId = '14000000-0000-4000-8000-000000000020';
        const deletedMessageId = '14000000-0000-4000-8000-000000000021';

        for (const [id, handle, phone] of [
            [callerId, 'step14_caller', '+2347000000001'],
            [peerId, 'step14_search_peer', '+2347000000002'],
            [blockedId, 'step14_blocked_peer', '+2347000000003'],
        ]) {
            await client.query(
                `INSERT INTO accounts (id, phone_number, handle, password_hash, password_salt)
                 VALUES ($1, $2, $3, $4, $5)`,
                [id, phone, handle, 'integration-test-only', 'integration-test-only']
            );
            await client.query(
                `INSERT INTO profiles (user_id, full_name, privacy_settings)
                 VALUES ($1, $2, $3::jsonb)`,
                [id, handle.replaceAll('_', ' '), JSON.stringify({ phoneNumberVisibility: 'nobody', lastSeenVisibility: 'nobody', onlineStatusVisibility: 'nobody', readReceiptsEnabled: true })]
            );
        }
        await client.query(
            `INSERT INTO user_blocks (blocker_id, blocked_id) VALUES ($1, $2)`,
            [callerId, blockedId]
        );
        await client.query(
            `INSERT INTO conversations (id, type, title, created_by, direct_key)
             VALUES ($1, 'direct', 'Step 14 Search Conversation', $2, $3)`,
            [conversationId, callerId, `direct:${callerId}:${peerId}`]
        );
        for (const userId of [callerId, peerId]) {
            await client.query(
                `INSERT INTO conversation_members (conversation_id, user_id, role, status)
                 VALUES ($1, $2, 'member', 'active')`,
                [conversationId, userId]
            );
        }
        await client.query(
            `INSERT INTO messages (id, conversation_id, sender_id, content, is_deleted)
             VALUES ($1, $2, $3, $4, false), ($5, $2, $3, $6, true)`,
            [visibleMessageId, conversationId, peerId, 'Step fourteen visible database search message', deletedMessageId, 'Step fourteen deleted database search message']
        );

        const repository = new PostgresSearchRepository(client);
        const users = await repository.search(callerId, { query: 'step14', scope: 'users', limit: 5, offset: 0 });
        const conversations = await repository.search(callerId, { query: 'step 14', scope: 'conversations', limit: 5, offset: 0 });
        const messages = await repository.search(callerId, { query: 'visible database search', scope: 'messages', limit: 1, offset: 0 });
        const deleted = await repository.search(callerId, { query: 'deleted database search', scope: 'messages', limit: 5, offset: 0 });

        if (!users.results.some((result) => result.kind === 'user' && result.user.userId === peerId) || users.results.some((result) => result.kind === 'user' && result.user.userId === blockedId)) {
            throw new Error('User visibility or block filtering assertion failed');
        }
        if (!conversations.results.some((result) => result.kind === 'conversation' && result.conversation.id === conversationId)) {
            throw new Error('Conversation membership assertion failed');
        }
        if (messages.results.length !== 1 || messages.results[0].kind !== 'message' || messages.results[0].message.id !== visibleMessageId || messages.hasMore) {
            throw new Error('Message pagination assertion failed');
        }
        if (deleted.results.length !== 0) {
            throw new Error('Deleted message exclusion assertion failed');
        }

        console.log('PASS: PostgreSQL connection, arewalink_v2_db identity, scoped search authorization, block filtering, message pagination, and deleted-message exclusion verified.');
    } finally {
        await client.query('ROLLBACK');
        client.release();
    }
    await closeDatabasePool();
}

run().catch(async (error) => {
    console.error(`FAIL: ${error?.message || String(error)}`);
    await closeDatabasePool();
    process.exitCode = 1;
});