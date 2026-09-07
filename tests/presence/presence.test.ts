import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { InMemoryPresenceRepository } from '../../apps/api/src/modules/realtime/presence.repository.ts';
import { PrivacyVisibility, PresenceStatus } from '../../packages/shared-types/src/index.ts';

export async function testPresenceHardening(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 15: Presence, Last Seen & Realtime Activity Hardening';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const auth = new AuthService(store);
    const persisted = new InMemoryPresenceRepository();
    const realtime = new RealtimeService(store, persisted);
    realtime.resetForTesting();

    const aminaId = 'a1111111-1111-4111-8111-111111111111';
    const abubakarId = 'a2222222-2222-4222-8222-222222222222';
    const intruderId = 'a3333333-3333-4333-8333-333333333333';
    const login = await auth.login({ identifier: '+2348012345678', password: 'ArewaPass2026!' }, '127.0.0.1');
    const peerLogin = await auth.login({ identifier: '+2348023456789', password: 'AdminSecure2026#' }, '127.0.0.1');
    if (!login.success || !login.data?.tokens || !peerLogin.success || !peerLogin.data?.tokens) throw new Error('Could not create test sessions');

    const events: any[] = [];
    realtime.on('presence:change', (event) => events.push(event));
    const socketOne = realtime.handleConnection('step15-phone', `Bearer ${login.data.tokens.accessToken}`);
    if (!socketOne.success || realtime.getUserPresence(aminaId).status !== PresenceStatus.ONLINE) throw new Error('First-device online transition failed');
    const socketTwo = realtime.handleConnection('step15-web', `Bearer ${login.data.tokens.accessToken}`);
    if (!socketTwo.success || events.filter((event) => event.userId === aminaId && event.status === PresenceStatus.ONLINE).length !== 1) throw new Error('Second device duplicated online transition');

    const heartbeat = realtime.handleHeartbeat('step15-phone', {
      sessionId: login.data.session!.id,
      deviceId: login.data.session!.deviceId,
    }, Date.now() + 6000);
    if (!heartbeat.accepted || heartbeat.serverTime === login.data.session!.lastActiveAt) throw new Error('Authenticated heartbeat failed');
    const limited = realtime.handleHeartbeat('step15-phone', {
      sessionId: login.data.session!.id,
      deviceId: login.data.session!.deviceId,
    }, Date.now() + 6500);
    if (limited.accepted || limited.reason !== 'rate_limited') throw new Error('Heartbeat rate limit failed');

    const unauthorized = realtime.handleHeartbeat('step15-phone', {
      sessionId: 'invalid-session',
      deviceId: login.data.session!.deviceId,
    }, Date.now() + 12000);
    if (unauthorized.accepted || unauthorized.reason !== 'session_invalid') throw new Error('Invalid heartbeat session accepted');

    const subscription = realtime.subscribeToPresence('step15-web', abubakarId);
    if (!subscription.success) throw new Error('Authorized presence subscription failed');
    store.blockUser(abubakarId, aminaId);
    const blockedSubscription = realtime.subscribeToPresence('step15-web', abubakarId);
    if (blockedSubscription.success) throw new Error('Blocked presence subscription was accepted');
    store.unblockUser(abubakarId, aminaId);

    realtime.handleDisconnect('step15-phone');
    if (realtime.getUserPresence(aminaId).status !== PresenceStatus.ONLINE) throw new Error('One remaining device was marked offline');
    const stale = realtime.expireStaleConnections(Date.now() + 120000);
    if (!stale.includes('step15-web') || realtime.getUserPresence(aminaId).status !== PresenceStatus.OFFLINE) throw new Error('Stale connection expiry failed');
    if (!persisted.getLastSeen(aminaId)) throw new Error('Durable last-seen adapter was not updated');

    store.updatePrivacySettings(aminaId, { onlineStatusVisibility: PrivacyVisibility.NOBODY });
    const hidden = realtime.getUserPresence(aminaId, abubakarId);
    if (hidden.status !== PresenceStatus.OFFLINE || hidden.lastSeenAt !== null) throw new Error('Presence privacy projection failed');

    void intruderId;
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}
