export type TabType =
  | 'components'
  | 'auth-identity'
  | 'alert-center'
  | 'web-shell'
  | 'mobile-shell'
  | 'admin-shell'
  | 'design-system'
  | 'ecosystem'
  | 'contracts'
  | 'database'
  | 'verification'
  | 'documentation';

export interface EcosystemModuleInfo {
  id: string;
  name: string;
  category: 'App' | 'Package' | 'Data/Infra' | 'Documentation';
  path: string;
  tech: string;
  status: 'FOUNDATION IMPLEMENTED' | 'STEP 02 IMPLEMENTED' | 'PLANNED ARCHITECTURE';
  description: string;
  deliverables: string[];
}
