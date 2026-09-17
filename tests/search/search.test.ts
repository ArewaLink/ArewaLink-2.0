import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { SearchService } from '../../apps/api/src/modules/search/search.service.ts';
import { SearchController } from '../../apps/api/src/modules/search/search.controller.ts';
import { MessageType } from '../../packages/shared-types/src/index.ts';

export async function testGlobalSearchFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
    const name = 'Step 14: Global Search & Discovery authorization, privacy and pagination';
    try {
        const store = AuthStore.getInstance();
        store.resetForTesting();
        const service = new SearchService(store);
        const ownerId = 'a1111111-1111-4111-8111-111111111111';
        const memberId = 'a2222222-2222-4222-8222-222222222222';
        const outsiderId = 'a3333333-3333-4333-8333-333333333333';

        const userResults = await service.search(memberId, { query: 'amina', scope: 'users' });
        if (!userResults.success || !userResults.data?.results.some((result) => result.kind === 'user')) {
            return { name, passed: false, error: 'Expected privacy-aware user search result' };
        }

        store.blockUser(ownerId, outsiderId);
        const blockedResults = await service.search(outsiderId, { query: 'amina', scope: 'users' });
        if (!blockedResults.success || blockedResults.data?.results.some((result) => result.kind === 'user' && result.user.userId === ownerId)) {
            return { name, passed: false, error: 'Blocked user was discoverable through search' };
        }
        store.unblockUser(ownerId, outsiderId);

        const conversationResult = store.getOrCreateDirectConversation(ownerId, memberId);
        if (!conversationResult.success || !conversationResult.conversation) {
            return { name, passed: false, error: 'Could not create search test conversation' };
        }
        const firstMessage = store.sendMessage(conversationResult.conversation.id, ownerId, {
            type: MessageType.TEXT,
            content: 'Searchable northern market update',
        });
        const secondMessage = store.sendMessage(conversationResult.conversation.id, ownerId, {
            type: MessageType.TEXT,
            content: 'Another searchable update',
        });
        if (!firstMessage.success || !secondMessage.success || !firstMessage.message || !secondMessage.message) {
            return { name, passed: false, error: 'Could not create searchable messages' };
        }

        const authorizedMessages = await service.search(memberId, { query: 'searchable', scope: 'messages', limit: 1 });
        if (!authorizedMessages.success || authorizedMessages.data?.results.length !== 1 || !authorizedMessages.data.hasMore) {
            return { name, passed: false, error: 'Authorized message search pagination failed' };
        }

        const unauthorizedMessages = await service.search(outsiderId, { query: 'searchable', scope: 'messages' });
        if (!unauthorizedMessages.success || unauthorizedMessages.data?.results.length !== 0) {
            return { name, passed: false, error: 'Unauthorized conversation messages were searchable' };
        }

        store.deleteMessage(conversationResult.conversation.id, firstMessage.message.id, ownerId, 'everyone');
        const afterDelete = await service.search(memberId, { query: 'northern', scope: 'messages' });
        if (!afterDelete.success || afterDelete.data?.results.length !== 0) {
            return { name, passed: false, error: 'Deleted message remained in search results' };
        }

        const invalidQuery = await service.search(ownerId, { query: 'x' });
        if (invalidQuery.success) {
            return { name, passed: false, error: 'Invalid short query was not rejected' };
        }
        if (invalidQuery.success) throw new Error('Invalid query unexpectedly succeeded');
        if (!('statusCode' in invalidQuery) || invalidQuery.statusCode !== 400) {
            return { name, passed: false, error: 'Invalid short query was not rejected' };
        }

        const controller = new SearchController(service);
        const unauthenticated = await controller.search(undefined, 'amina');
        if (unauthenticated.success) {
            return { name, passed: false, error: 'Unauthenticated search request was accepted' };
        }

        return { name, passed: true };
    } catch (error: any) {
        return { name, passed: false, error: error?.message || String(error) };
    }
}
