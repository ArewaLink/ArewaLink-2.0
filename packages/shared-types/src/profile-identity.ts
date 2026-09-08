export type ProfileVisibility = 'public' | 'contacts' | 'private';
export type ProfileVerificationState = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface ProfessionalProfile {
  id: string;
  accountId: string;
  headline?: string;
  occupation?: string;
  company?: string;
  skills: string[];
  professionalBio?: string;
  industry?: string;
  experienceSummary?: string;
  educationSummary?: string;
  visibility: ProfileVisibility;
  verificationState: ProfileVerificationState;
  createdAt: string;
  updatedAt: string;
}

export interface VendorProfile {
  id: string;
  accountId: string;
  displayName: string;
  description?: string;
  category?: string;
  serviceArea?: string;
  publicContact?: string;
  visibility: ProfileVisibility;
  verificationState: ProfileVerificationState;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessProfile {
  id: string;
  accountId: string;
  businessName: string;
  legalName?: string;
  description?: string;
  industry?: string;
  location?: string;
  website?: string;
  publicContact?: string;
  organizationType?: string;
  visibility: ProfileVisibility;
  verificationState: ProfileVerificationState;
  createdAt: string;
  updatedAt: string;
}

export interface ProfileCompletion {
  personal: number;
  professional: number;
  vendor: number;
  business: number;
}

export interface ProfileIdentityBundle {
  professional?: ProfessionalProfile;
  vendor?: VendorProfile;
  business?: BusinessProfile;
  completion: ProfileCompletion;
}

export interface ProfessionalProfileInput {
  headline?: string;
  occupation?: string;
  company?: string;
  skills?: string[];
  professionalBio?: string;
  industry?: string;
  experienceSummary?: string;
  educationSummary?: string;
  visibility?: ProfileVisibility;
}

export interface VendorProfileInput {
  displayName: string;
  description?: string;
  category?: string;
  serviceArea?: string;
  publicContact?: string;
  visibility?: ProfileVisibility;
}

export interface BusinessProfileInput {
  businessName: string;
  legalName?: string;
  description?: string;
  industry?: string;
  location?: string;
  website?: string;
  publicContact?: string;
  organizationType?: string;
  visibility?: ProfileVisibility;
}