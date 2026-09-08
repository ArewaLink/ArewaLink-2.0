import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { EncryptionService } from '../../apps/api/src/modules/encryption/encryption.service.ts';
import { InMemorySecurityRepository } from '../../apps/api/src/modules/security/security.repository.ts';
import { RecoveryTokenDeliveryPort, SecurityService } from '../../apps/api/src/modules/security/security.service.ts';
import { DevicePlatform } from '../../packages/shared-types/src/index.ts';

class CapturingRecoveryDelivery implements RecoveryTokenDeliveryPort {
  token = '';
  async deliver(_request: any, token: string): Promise<boolean> { this.token = token; return true; }
}

export async function testDeviceTrustSessionSecurityAndRecovery(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const auth = new AuthService(store);
    const first = await auth.login({ identifier: '+2348012345678', password: 'ArewaPass2026!', deviceId: 'step32_device_a', deviceName: 'Step 32 Web', platform: DevicePlatform.WEB });
    const second = await auth.login({ identifier: '+2348012345678', password: 'ArewaPass2026!', deviceId: 'step32_device_b', deviceName: 'Step 32 Mobile', platform: DevicePlatform.ANDROID });
    if (!first.success || !first.data || !second.success || !second.data) throw new Error('Step 32 login setup failed');

    const delivery = new CapturingRecoveryDelivery();
    const repository = new InMemorySecurityRepository();
    const security = SecurityService.getInstance(store).constructorForTesting(store, repository, delivery);
    const userId = first.data.user.userId;
    await security.registerDevice(userId, first.data.session.deviceId, first.data.session.deviceName, first.data.session.platform, first.data.session.id);
    await security.registerDevice(userId, second.data.session.deviceId, second.data.session.deviceName, second.data.session.platform, second.data.session.id);

    const devices = await security.listDevices(userId);
    if (!devices.data || devices.data.length !== 2 || devices.data.some(device => device.trustState !== 'pending')) throw new Error('Devices did not start pending');
    const trusted = await security.setTrust(userId, first.data.session.deviceId, 'trusted', first.data.session.id);
    if (!trusted.success || trusted.data?.trustState !== 'trusted') throw new Error('Trust transition failed');
    const events = await security.listEvents(userId);
    if (!events.data?.some(event => event.type === 'DEVICE_REGISTERED') || !events.data.some(event => event.type === 'DEVICE_TRUSTED')) throw new Error('Security events were not recorded');

    const crypto = new EncryptionService(store);
    const bundle = crypto.publishBundle(userId, first.data.session.id, first.data.session.deviceId, {
      identityKey: { id: 'step32-identity', algorithm: 'ed25519', publicKey: 'ephemeral-public', fingerprint: 'ephemeral-fingerprint' },
      signedPreKey: { id: 'step32-signed', algorithm: 'x25519', publicKey: 'ephemeral-signed', fingerprint: 'ephemeral-signed-fingerprint', signature: 'ephemeral-signature' },
      oneTimePreKeys: [{ id: 'step32-one-time', algorithm: 'x25519', publicKey: 'ephemeral-one-time', fingerprint: 'ephemeral-one-time-fingerprint' }],
    });
    if (!bundle.success || !bundle.data) throw new Error('Step 31 bundle setup failed');
    const revoked = await security.revokeDevice(userId, first.data.session.deviceId, second.data.session.id);
    if (!revoked.success || revoked.data?.revokedSessions !== 1) throw new Error('Device revocation did not revoke only its sessions');
    if (crypto.getBundle(userId, first.data.session.deviceId).success) throw new Error('Revoked device crypto identity remained discoverable');
    if ((await security.listDevices(userId)).data?.find(device => device.deviceId === second.data.session.deviceId)?.trustState === 'revoked') throw new Error('Unrelated device was revoked');
    if (store.findSessionById(second.data.session.id)?.isRevoked) throw new Error('Unrelated device session was revoked');

    const recovery = await security.startRecovery('+2348012345678');
    if (!recovery.success || !recovery.data || !delivery.token || JSON.stringify(recovery).includes(delivery.token)) throw new Error('Recovery token crossed the API boundary');
    const completed = await security.completeRecovery(recovery.data.request.id, delivery.token);
    if (!completed.success || completed.data?.state !== 'completed') throw new Error('Recovery completion failed');
    if (store.getUserActiveSessions(userId).length !== 0) throw new Error('Recovery did not invalidate active sessions');
    const replay = await security.completeRecovery(recovery.data.request.id, delivery.token);
    if (replay.success) throw new Error('Recovery token was reusable');

    const secondRecovery = await security.startRecovery('+2348012345678');
    if (!secondRecovery.success || !secondRecovery.data) throw new Error('Second recovery request failed');
    const thirdRecovery = await security.startRecovery('+2348012345678');
    if (!thirdRecovery.success || !thirdRecovery.data || !(await security.revokeRecovery(userId, thirdRecovery.data.request.id)).success) throw new Error('Recovery revocation failed');
    await repository.createRecovery({ id: 'expired-step32-request', userId, state: 'verification_pending', createdAt: '2020-01-01T00:00:00.000Z', expiresAt: '2020-01-01T00:01:00.000Z' }, 'expired-token-hash');
    if (await security.expireRecoveries() !== 1) throw new Error('Expired recovery request did not transition to expired');

    const safeEvents = await security.listEvents(userId);
    if (safeEvents.data?.some(event => Object.keys(event.metadata).some(key => /token|secret|password|private/i.test(key)))) throw new Error('Security event metadata contains secrets');
    return { name: 'Step 32 Device Trust, Session Security & Account Recovery', passed: true };
  } catch (err: any) {
    return { name: 'Step 32 Device Trust, Session Security & Account Recovery', passed: false, error: err.message };
  }
}
