// Step 37: Business Networking & Professional Discovery
// Professional networking connection states and types

export type NetworkingConnectionState = 'none' | 'requested' | 'pending' | 'connected' | 'rejected' | 'cancelled' | 'removed';
export type NetworkingIdentityType = 'professional' | 'vendor' | 'business' | 'all';

export interface ProfessionalConnection {
  id: string;
  requesterId: string;
  recipientId: string;
  identityType: NetworkingIdentityType;
  state: NetworkingConnectionState;
  createdAt: string;
  updatedAt: string;
  respondedAt?: string;
}

export interface NetworkingProfileSummary {
  accountId: string;
  profileType: 'professional' | 'vendor' | 'business';
  displayName: string;
  headline?: string;
  description?: string;
  category?: string;
  company?: string;
  occupation?: string;
  industry?: string;
  location?: string;
  skills?: string[];
  verificationState: 'unverified' | 'pending' | 'verified' | 'rejected';
  connectionState: NetworkingConnectionState;
  createdAt: string;
}

export interface DiscoveryFilters {
  identityType?: NetworkingIdentityType;
  industry?: string;
  occupation?: string;
  category?: string;
  location?: string;
  verificationState?: 'unverified' | 'pending' | 'verified' | 'rejected';
  query?: string;
  limit?: number;
  offset?: number;
}

export interface PaginatedNetworkingResult {
  results: NetworkingProfileSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface SendNetworkingRequestDto {
  recipientId: string;
  identityType?: NetworkingIdentityType;
}

export interface AcceptNetworkingRequestDto {
  connectionId: string;
}

export interface RejectNetworkingRequestDto {
  connectionId: string;
}

export interface CancelNetworkingRequestDto {
  connectionId: string;
}

export interface RemoveNetworkingConnectionDto {
  connectionId: string;
}
