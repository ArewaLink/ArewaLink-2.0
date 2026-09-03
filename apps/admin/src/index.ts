/**
 * ArewaLink 2.0 Admin / Operations Console Foundation
 */

export interface AdminModuleConfig {
  enableAuditLogs: boolean;
  enableUserModeration: boolean;
  enableMetrics: boolean;
}

export const adminConfig: AdminModuleConfig = {
  enableAuditLogs: true,
  enableUserModeration: true,
  enableMetrics: true,
};
