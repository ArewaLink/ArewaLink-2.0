export type CommunicationChannel = 'email' | 'sms';

export type CommunicationType =
  | 'account_verification'
  | 'login_verification'
  | 'password_reset'
  | 'security_notification'
  | 'transactional_account_message';

export type CommunicationDeliveryStatus =
  | 'pending'
  | 'processing'
  | 'sent'
  | 'delivered'
  | 'failed'
  | 'skipped'
  | 'unavailable'
  | 'expired';

export type OtpPurpose = 'account_verification' | 'login_verification' | 'password_reset' | 'security_confirmation';

export interface TransactionalCommunication {
  id: string;
  userId: string;
  channel: CommunicationChannel;
  type: CommunicationType;
  destination: string;
  subject?: string;
  body: string;
  templateId: string;
  templateVariables: Record<string, string>;
  status: CommunicationDeliveryStatus;
  provider?: string;
  providerReference?: string;
  idempotencyKey: string;
  failureCode?: string;
  failureReason?: string;
  createdAt: string;
  sentAt?: string;
  deliveredAt?: string;
}

export interface OtpChallenge {
  id: string;
  userId: string;
  purpose: OtpPurpose;
  channel: CommunicationChannel;
  destination: string;
  expiresAt: string;
  maxAttempts: number;
  attempts: number;
  consumedAt?: string;
  invalidatedAt?: string;
  communicationId: string;
  createdAt: string;
}

export interface RequestOtpDTO {
  purpose: OtpPurpose;
  channel: CommunicationChannel;
  destination: string;
  idempotencyKey?: string;
}

export interface VerifyOtpDTO {
  challengeId: string;
  code: string;
}

export interface CommunicationTemplate {
  id: string;
  type: CommunicationType;
  channel: CommunicationChannel;
  subject?: string;
  body: string;
  variables: string[];
}

export interface CommunicationProviderConfig {
  enabled: boolean;
  provider: string;
  endpoint?: string;
  sender?: string;
}

export interface CommunicationProviderResult {
  provider: string;
  status: CommunicationDeliveryStatus;
  providerReference?: string;
  failureCode?: string;
  failureReason?: string;
  sentAt?: string;
  deliveredAt?: string;
}

export interface OtpRequestResult {
  challenge: OtpChallenge;
  communication: TransactionalCommunication;
}

export interface OtpVerificationResult {
  verified: boolean;
  challengeId: string;
  reason?: 'INVALID_CODE' | 'EXPIRED' | 'TOO_MANY_ATTEMPTS' | 'ALREADY_USED' | 'NOT_FOUND';
  remainingAttempts: number;
}
