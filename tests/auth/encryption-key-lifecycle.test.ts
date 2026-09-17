import { AuthStore } from '../../apps/api/src/modules/auth/auth.store.ts';
import { AuthService } from '../../apps/api/src/modules/auth/auth.service.ts';
import { EncryptionService } from '../../apps/api/src/modules/encryption/encryption.service.ts';
import { DevicePlatform } from '../../packages/shared-types/src/index.ts';

export async function testEncryptionKeyLifecycle(): Promise<{ name: string; passed: boolean; error?: string }> {
  try {
    const store = AuthStore.getInstance();
    const auth = new AuthService(store);
    const deviceOne = await auth.login({ identifier: '+2348012345678', password: 'ArewaPass2026!', deviceId: 'step31_consume_device_one', platform: DevicePlatform.WEB });
    const deviceTwo = await auth.login({ identifier: '+2348012345678', password: 'ArewaPass2026!', deviceId: 'step31_consume_device_two', platform: DevicePlatform.ANDROID });
    if (!deviceOne.success || !deviceOne.data || !deviceTwo.success || !deviceTwo.data) throw new Error('Step 31 test login failed');
    const service = new EncryptionService(store);
    const key = (id: string) => ({ id, algorithm: 'x25519' as const, publicKey: `ephemeral-public-${id}`, fingerprint: `ephemeral-fingerprint-${id}` });
    const dto = {
      identityKey: { id: 'identity-1', algorithm: 'ed25519' as const, publicKey: 'ephemeral-identity-public', fingerprint: 'ephemeral-identity-fingerprint' },
      signedPreKey: { id: 'signed-1', algorithm: 'x25519' as const, publicKey: 'ephemeral-signed-public', fingerprint: 'ephemeral-signed-fingerprint', signature: 'ephemeral-signature' },
      oneTimePreKeys: [key('consumable'), key('revocable'), key('competing')],
    };
    const published = service.publishBundle(deviceOne.data.user.userId, deviceOne.data.session.id, deviceOne.data.session.deviceId, dto);
    if (!published.success || !published.data || published.data.status !== 'active' || published.data.version !== 1) throw new Error('Public key bundle was not published');
    if (JSON.stringify(published).match(/privateKey|private_key|secretKey|secret_key/i)) throw new Error('Private key field leaked into response');

    const consumed = service.consumeOneTimePreKey(deviceOne.data.user.userId, deviceOne.data.session.deviceId, 'consumable', deviceOne.data.session.id);
    if (!consumed.success || !consumed.data || consumed.data.status !== 'consumed' || consumed.data.publicKey !== 'ephemeral-public-consumable' || !consumed.data.consumedAt) throw new Error('Active one-time pre-key was not consumed correctly');
    if (Date.parse(consumed.data.consumedAt) > Date.now()) throw new Error('Consumed timestamp is not server-authoritative');
    const availableAfterConsume = service.getBundle(deviceOne.data.user.userId, deviceOne.data.session.deviceId);
    if (!availableAfterConsume.success || availableAfterConsume.data?.oneTimePreKeys.some(preKey => preKey.id === 'consumable')) throw new Error('Consumed key was returned as available');
    const secondConsume = service.consumeOneTimePreKey(deviceOne.data.user.userId, deviceOne.data.session.deviceId, 'consumable', deviceOne.data.session.id);
    if (secondConsume.success) throw new Error('Consumed key was accepted twice');

    const revoked = service.revokeOneTimePreKey(deviceOne.data.user.userId, deviceOne.data.session.deviceId, 'revocable', deviceOne.data.session.id);
    if (!revoked.success || !revoked.data?.revoked) throw new Error('One-time pre-key revocation failed');
    const consumeRevoked = service.consumeOneTimePreKey(deviceOne.data.user.userId, deviceOne.data.session.deviceId, 'revocable', deviceOne.data.session.id);
    if (consumeRevoked.success) throw new Error('Revoked key was consumed');
    if (service.consumeOneTimePreKey(deviceOne.data.user.userId, deviceOne.data.session.deviceId, 'unknown', deviceOne.data.session.id).success) throw new Error('Unknown key was consumed');
    if (service.consumeOneTimePreKey('wrong-account', deviceOne.data.session.deviceId, 'competing', deviceOne.data.session.id).success) throw new Error('Wrong account consumed a key');
    if (service.consumeOneTimePreKey(deviceOne.data.user.userId, 'wrong-device', 'competing', deviceOne.data.session.id).success) throw new Error('Wrong device consumed a key');
    if (service.consumeOneTimePreKey(deviceOne.data.user.userId, deviceTwo.data.session.deviceId, 'competing', deviceOne.data.session.id).success) throw new Error('Wrong session/device combination consumed a key');

    const firstCompeting = service.consumeOneTimePreKey(deviceOne.data.user.userId, deviceOne.data.session.deviceId, 'competing', deviceOne.data.session.id);
    const secondCompeting = service.consumeOneTimePreKey(deviceOne.data.user.userId, deviceOne.data.session.deviceId, 'competing', deviceOne.data.session.id);
    if (!firstCompeting.success || secondCompeting.success) throw new Error('Competing consumption attempts both succeeded');

    const deviceTwoBundle = service.publishBundle(deviceTwo.data.user.userId, deviceTwo.data.session.id, deviceTwo.data.session.deviceId, { ...dto, identityKey: { ...dto.identityKey, id: 'identity-device-two' }, oneTimePreKeys: [key('device-two')] });
    if (!deviceTwoBundle.success || !deviceTwoBundle.data || deviceTwoBundle.data.version !== 1) throw new Error('Second device bundle was not isolated');
    const deviceTwoConsumed = service.consumeOneTimePreKey(deviceTwo.data.user.userId, deviceTwo.data.session.deviceId, 'device-two', deviceTwo.data.session.id);
    if (!deviceTwoConsumed.success) throw new Error('Device key lifecycle consumption failed');
    const deviceOneBundle = service.getBundle(deviceOne.data.user.userId, deviceOne.data.session.deviceId);
    if (!deviceOneBundle.success || deviceOneBundle.data?.oneTimePreKeys.some(preKey => preKey.id === 'device-two')) throw new Error('Device key lifecycles are not isolated');
    if (deviceTwoConsumed.data?.status !== 'consumed' || deviceTwoBundle.data.identityKey.id !== 'identity-device-two' || deviceTwoBundle.data.signedPreKey.id !== 'signed-1') throw new Error('Identity or signed pre-key lifecycle changed unexpectedly');

    return { name: 'Step 31 Public Device Key Lifecycle', passed: true };
  } catch (err: any) {
    return { name: 'Step 31 Public Device Key Lifecycle', passed: false, error: err.message };
  }
}
