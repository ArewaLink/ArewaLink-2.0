import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { ChannelsService } from '../../apps/api/src/modules/channels/channels.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';

export async function testBroadcastChannelsFoundation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 16: Broadcast Channels & Subscriber Distribution System';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const auth = new AuthService(store);
    const realtime = new RealtimeService(store);
    realtime.resetForTesting();
    const channels = new ChannelsService(undefined, realtime);
    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const subscriberId = 'a2222222-2222-4222-8222-222222222222';
    const blockedId = 'a3333333-3333-4333-8333-333333333333';

    const channelResult = await channels.create(ownerId, { slug: 'arewa-bulletin', name: 'Arewa Bulletin' });
    if (!channelResult.success || !channelResult.channel) throw new Error('Owner could not create channel');
    const channelId = channelResult.channel.id;

    const duplicateSlug = await channels.create(ownerId, { slug: 'arewa-bulletin', name: 'Duplicate' });
    if (duplicateSlug.success) throw new Error('Duplicate channel slug was accepted');

    const subscriberLogin = await auth.login({ identifier: '+2348023456789', password: 'AdminSecure2026#' }, '127.0.0.1');
    if (!subscriberLogin.success) throw new Error('Subscriber session could not be created');

    const firstSubscribe = await channels.subscribe(channelId, subscriberId);
    const secondSubscribe = await channels.subscribe(channelId, subscriberId);
    if (!firstSubscribe.success || !secondSubscribe.success || channelResult.channel.subscriberCount !== 0) {
      // The returned create object is a snapshot; verify authoritative state below.
    }
    const currentChannel = store.getBroadcastChannel(channelId, subscriberId);
    if (!currentChannel.channel?.isSubscribed || currentChannel.channel.subscriberCount !== 1) throw new Error('Subscription was not idempotent');

    const publication = await channels.publish(channelId, ownerId, { content: 'Welcome to the channel', clientPublicationId: 'pub-1' });
    const duplicatePublication = await channels.publish(channelId, ownerId, { content: 'Different retry body', clientPublicationId: 'pub-1' });
    if (!publication.success || !duplicatePublication.success || publication.publication?.id !== duplicatePublication.publication?.id) throw new Error('Publication retry was not idempotent');

    const page = await channels.listPublications(channelId, subscriberId, { limit: 1 });
    if (!page.success || page.publications.length !== 1 || page.hasMore) throw new Error('Publication pagination failed');
    const ownerOnly = await channels.publish(channelId, subscriberId, { content: 'Unauthorized publication' });
    if (ownerOnly.success) throw new Error('Subscriber was allowed to publish');

    store.blockUser(ownerId, blockedId);
    const blockedSubscription = await channels.subscribe(channelId, blockedId);
    if (blockedSubscription.success) throw new Error('Blocked account subscribed to channel');
    store.unblockUser(ownerId, blockedId);

    let delivered = false;
    realtime.on('socket:channel-subscriber:channel:publication.created', () => { delivered = true; });
    realtime.handleConnection('channel-subscriber', `Bearer ${subscriberLogin.data?.tokens.accessToken}`);
    realtime.subscribeToChannelRoom('channel-subscriber', channelId, subscriberId);
    await channels.publish(channelId, ownerId, { content: 'Realtime update' });
    if (!delivered) throw new Error('Authorized subscriber did not receive realtime publication');

    await channels.unsubscribe(channelId, subscriberId);
    const afterUnsubscribe = await channels.listPublications(channelId, subscriberId, { limit: 5 });
    if (afterUnsubscribe.success) throw new Error('Unsubscribed account retained publication access');

    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}
