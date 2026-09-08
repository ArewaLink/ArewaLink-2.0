export interface UsernameAvailability {
  available: boolean;
  normalized: string;
  reason?: 'AVAILABLE' | 'USERNAME_TAKEN' | 'RESERVED_USERNAME' | 'INVALID_USERNAME';
}

export interface UsernameProfile {
  userId: string;
  username: string;
  normalized: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
  statusMessage?: string;
  isVerified?: boolean;
}

export interface QRDiscoveryPayload {
  scheme: 'arewalink';
  username: string;
  normalized: string;
  raw: string;
}

export interface ContactMatchCandidate {
  phoneNumber: string;
  fullName?: string;
}

export interface ContactMatchResult {
  hasMatch: boolean;
  matches: UsernameProfile[];
  ignoredCount: number;
}

export interface DiscoveryResult {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  bio?: string;
  statusMessage?: string;
  isVerified?: boolean;
  relationshipStatus?: string;
}
