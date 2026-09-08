import { ApiErrorEnvelope, ApiResponseEnvelope, BusinessProfile, BusinessProfileInput, ProfileIdentityBundle, ProfileVerificationState, ProfessionalProfile, ProfessionalProfileInput, UserRole, VendorProfile, VendorProfileInput } from '../../../../../packages/shared-types/src/index.ts';
import { AuthGuard } from '../auth/auth.guard.ts';
import { ProfileIdentityService } from './profile.service.ts';

export class ProfileIdentityController {
  constructor(private service = new ProfileIdentityService()) {}
  private auth(header?: string) { const result = AuthGuard.authenticate(header); return result.authenticated && result.user ? result.user : undefined; }
  async getMine(header?: string): Promise<ApiResponseEnvelope<ProfileIdentityBundle> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.getOwnBundle(user.userId); }
  async getPublic(header: string | undefined, accountId: string): Promise<ApiResponseEnvelope<ProfileIdentityBundle> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.getPublicBundle(user.userId, accountId); }
  async professional(header: string | undefined, input: ProfessionalProfileInput): Promise<ApiResponseEnvelope<ProfessionalProfile> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.saveProfessional(user.userId, input); }
  async vendor(header: string | undefined, input: VendorProfileInput): Promise<ApiResponseEnvelope<VendorProfile> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.saveVendor(user.userId, input); }
  async business(header: string | undefined, input: BusinessProfileInput): Promise<ApiResponseEnvelope<BusinessProfile> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.saveBusiness(user.userId, input); }
  async verify(header: string | undefined, accountId: string, profileType: 'professional' | 'vendor' | 'business', state: ProfileVerificationState): Promise<ApiResponseEnvelope<{ state: ProfileVerificationState }> | ApiErrorEnvelope> { const user = this.auth(header); if (!user) return AuthGuard.forbiddenError(); return this.service.setVerification(accountId, profileType, state, user.role); }
}