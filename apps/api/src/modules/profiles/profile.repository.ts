import { BusinessProfile, ProfessionalProfile, VendorProfile } from '../../../../../packages/shared-types/src/index.ts';

export interface ProfileIdentityRepository {
  getProfessional(accountId: string): Promise<ProfessionalProfile | undefined>;
  saveProfessional(profile: ProfessionalProfile): Promise<ProfessionalProfile>;
  getVendor(accountId: string): Promise<VendorProfile | undefined>;
  saveVendor(profile: VendorProfile): Promise<VendorProfile>;
  getBusiness(accountId: string): Promise<BusinessProfile | undefined>;
  saveBusiness(profile: BusinessProfile): Promise<BusinessProfile>;
}

export class InMemoryProfileIdentityRepository implements ProfileIdentityRepository {
  private professional = new Map<string, ProfessionalProfile>();
  private vendor = new Map<string, VendorProfile>();
  private business = new Map<string, BusinessProfile>();
  async getProfessional(accountId: string) { const value = this.professional.get(accountId); return value ? structuredClone(value) : undefined; }
  async saveProfessional(profile: ProfessionalProfile) { this.professional.set(profile.accountId, structuredClone(profile)); return structuredClone(profile); }
  async getVendor(accountId: string) { const value = this.vendor.get(accountId); return value ? structuredClone(value) : undefined; }
  async saveVendor(profile: VendorProfile) { this.vendor.set(profile.accountId, structuredClone(profile)); return structuredClone(profile); }
  async getBusiness(accountId: string) { const value = this.business.get(accountId); return value ? structuredClone(value) : undefined; }
  async saveBusiness(profile: BusinessProfile) { this.business.set(profile.accountId, structuredClone(profile)); return structuredClone(profile); }
}