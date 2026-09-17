import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { LocationService } from '../../apps/api/src/modules/location/location.service.ts';
import { RealtimeService } from '../../apps/api/src/modules/realtime/realtime.service.ts';
import { CryptoService } from '../../apps/api/src/modules/auth/crypto.service.ts';
import { DevicePlatform, UserRole } from '../../packages/shared-types/src/index.ts';

export async function testLiveLocation(): Promise<{ name: string; passed: boolean; error?: string }> {
  const name = 'Step 21: Live location authorization, lifecycle, latest point and realtime';
  try {
    const store = AuthStore.getInstance();
    store.resetForTesting();
    const realtime = RealtimeService.getInstance();
    realtime.resetForTesting();
    const service = new LocationService(store, realtime);
    const ownerId = 'a1111111-1111-4111-8111-111111111111';
    const memberId = 'a2222222-2222-4222-8222-222222222222';
    const otherMemberId = 'a3333333-3333-4333-8333-333333333333';
    const outsiderId = 'a6666666-6666-4666-8666-666666666666';
    const group = store.createGroupConversation(ownerId, { title: 'Location Test Group', memberUserIds: [memberId, otherMemberId] });
    if (!group.conversation) throw new Error('Group fixture failed');
    const invalid = service.start(ownerId, { conversationId: group.conversation.id, initialLocation: { latitude: 91, longitude: 0 } });
    if (invalid.success) throw new Error('Invalid latitude was accepted');
    const started = service.start(ownerId, { conversationId: group.conversation.id, durationMinutes: 999, initialLocation: { latitude: 9.1, longitude: 7.4, accuracy: 10 } });
    if (!started.success || !started.session) throw new Error('Authorized location start failed');
    const session = started.session;
    if (new Date(session.expiresAt).getTime() - new Date(session.startedAt).getTime() > 120 * 60000 + 1000) throw new Error('Duration was not bounded');
    if (session.latestLocation?.recordedAt === 'client-time') throw new Error('Client timestamp was trusted');
    if (service.get(session.id, outsiderId).success) throw new Error('Non-member viewed live location');
    if (!service.get(session.id, memberId).success) throw new Error('Authorized member could not view location');
    const tooFast = service.update(ownerId, { sessionId: session.id, location: { latitude: 9.2, longitude: 7.5 } });
    if (tooFast.success) throw new Error('Excessive update frequency was accepted');
    (store as any).liveLocationLastUpdateAt.set(session.id, Date.now() - 5001);
    const updated = service.update(ownerId, { sessionId: session.id, location: { latitude: 9.2, longitude: 7.5 } });
    if (!updated.success || updated.session?.latestLocation?.latitude !== 9.2) throw new Error('Latest location was not authoritative');
    const ownerSession = `location-test-${Date.now()}-owner`;
    const memberSession = `${ownerSession}-member`;
    const otherMemberSession = `${ownerSession}-other`;
    const now = new Date().toISOString();
    for (const [id, userId, deviceId] of [[ownerSession, ownerId, 'location-owner'], [memberSession, memberId, 'location-member'], [otherMemberSession, otherMemberId, 'location-other']] as const) {
      store.createSession({ id, userId, deviceId, deviceName: 'Location Test', platform: DevicePlatform.WEB, ipAddress: '127.0.0.1', refreshTokenHash: id, isRevoked: false, isActive: true, lastActiveAt: now, createdAt: now, expiresAt: new Date(Date.now() + 3600000).toISOString() });
      const token = CryptoService.generateToken({ sub: userId, sessionId: id, role: UserRole.USER, deviceId, tokenType: 'access' });
      realtime.handleConnection(deviceId, `Bearer ${token}`);
    }
    if (!realtime.subscribeToLiveLocation('location-owner', session.id).success || !realtime.subscribeToLiveLocation('location-member', session.id).success || !realtime.subscribeToLiveLocation('location-other', session.id).success) throw new Error('Authorized realtime subscription failed');
    let memberUpdates = 0;
    let otherMemberUpdates = 0;
    realtime.on('socket:location-member:location:updated', () => { memberUpdates += 1; });
    realtime.on('socket:location-other:location:updated', () => { otherMemberUpdates += 1; });
    (store as any).liveLocationLastUpdateAt.set(session.id, Date.now() - 5001);
    if (!service.update(ownerId, { sessionId: session.id, location: { latitude: 9.3, longitude: 7.6 } }).success || memberUpdates !== 1 || otherMemberUpdates !== 1) throw new Error('Authorized subscribers did not receive the update');
    store.leaveGroup(group.conversation.id, memberId);
    (store as any).liveLocationLastUpdateAt.set(session.id, Date.now() - 5001);
    const afterRemoval = service.update(ownerId, { sessionId: session.id, location: { latitude: 9.4, longitude: 7.7 } });
    if (!afterRemoval.success || memberUpdates !== 1 || Number(otherMemberUpdates) !== 2) throw new Error('Membership removal was not enforced per subscriber');
    if (!service.end(ownerId, session.id).success) throw new Error('First location session could not end');
    if (!store.addGroupMembers(group.conversation.id, ownerId, [memberId]).success) throw new Error('Member could not rejoin test group');
    const blockedSession = service.start(ownerId, { conversationId: group.conversation.id, initialLocation: { latitude: 9, longitude: 7 } });
    if (!blockedSession.session) throw new Error('Blocked-transition session could not start');
    if (!realtime.subscribeToLiveLocation('location-member', blockedSession.session.id).success || !realtime.subscribeToLiveLocation('location-other', blockedSession.session.id).success) throw new Error('Second authorized subscriptions failed');
    (store as any).liveLocationLastUpdateAt.set(blockedSession.session.id, Date.now() - 5001);
    if (!service.update(ownerId, { sessionId: blockedSession.session.id, location: { latitude: 9.1, longitude: 7.1 } }).success) throw new Error('Second session update failed');
    const memberUpdatesBeforeBlock = memberUpdates;
    store.blockUser(ownerId, memberId);
    (store as any).liveLocationLastUpdateAt.set(blockedSession.session.id, Date.now() - 5001);
    const afterBlock = service.update(ownerId, { sessionId: blockedSession.session.id, location: { latitude: 9.2, longitude: 7.2 } });
    if (!afterBlock.success || memberUpdates !== memberUpdatesBeforeBlock || Number(otherMemberUpdates) !== 4) throw new Error('Blocking was not enforced per subscriber');
    const internal = (store as any).liveLocationSessions.get(blockedSession.session.id);
    internal.expiresAt = new Date(Date.now() - 1).toISOString();
    service.expire();
    if (service.update(ownerId, { sessionId: blockedSession.session.id, location: { latitude: 9.3, longitude: 7.3 } }).success) throw new Error('Expired session accepted update');
    for (const deviceId of ['location-owner', 'location-member', 'location-other']) realtime.handleDisconnect(deviceId);
    return { name, passed: true };
  } catch (error: any) {
    return { name, passed: false, error: error?.message || String(error) };
  }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/live-location.test.ts')) testLiveLocation().then((result) => { console.log(result); if (!result.passed) process.exitCode = 1; });
