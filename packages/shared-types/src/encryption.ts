export type DeviceKeyAlgorithm = 'x25519' | 'ed25519';
export type DeviceKeyBundleStatus = 'active' | 'revoked';
export type OneTimePreKeyStatus = 'active' | 'consumed' | 'revoked';

export interface PublicDeviceKey {
  id: string;
  algorithm: DeviceKeyAlgorithm;
  publicKey: string;
  fingerprint: string;
}

export interface SignedPreKey extends PublicDeviceKey {
  signature: string;
  expiresAt?: string;
}

export interface OneTimePreKey extends PublicDeviceKey {
  status: OneTimePreKeyStatus;
  consumedAt?: string;
}

export interface DeviceKeyBundle {
  id: string;
  userId: string;
  deviceId: string;
  sessionId: string;
  identityKey: PublicDeviceKey;
  signedPreKey: SignedPreKey;
  oneTimePreKeys: OneTimePreKey[];
  version: number;
  status: DeviceKeyBundleStatus;
  createdAt: string;
  updatedAt: string;
  revokedAt?: string;
}

export interface PublishDeviceKeyBundleDto {
  identityKey: PublicDeviceKey;
  signedPreKey: SignedPreKey;
  oneTimePreKeys: PublicDeviceKey[];
}

export interface DeviceKeyBundleSummary {
  bundleId: string;
  userId: string;
  deviceId: string;
  version: number;
  status: DeviceKeyBundleStatus;
  oneTimePreKeyCount: number;
  createdAt: string;
  updatedAt: string;
  revokedAt?: string;
}