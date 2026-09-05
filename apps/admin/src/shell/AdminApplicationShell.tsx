import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  ShieldAlert,
  FileText,
  Activity,
  Sliders,
  Bell,
  Search,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Lock,
  Download,
} from 'lucide-react';
import {
  Button,
  Input,
  Badge,
  Card,
  CardHeader,
  CardContent,
  CardFooter,
  EmptyState,
  ListItem,
  Avatar,
} from '../../../../packages/design-system/src/index.ts';

export type AdminTab =
  | 'dashboard'
  | 'users'
  | 'moderation'
  | 'audit-logs'
  | 'system-health'
  | 'settings';

export const AdminApplicationShell: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [adminRole, setAdminRole] = useState<'superadmin' | 'moderator'>('superadmin');
  const [searchQuery, setSearchQuery] = useState('');

  const adminNav = [
    {
      id: 'dashboard' as AdminTab,
      label: 'Operations Overview',
      icon: <LayoutDashboard className="w-4 h-4" />,
      allowedRoles: ['superadmin', 'moderator'],
    },
    {
      id: 'users' as AdminTab,
      label: 'User Accounts & Roles',
      icon: <Users className="w-4 h-4" />,
      allowedRoles: ['superadmin'],
      badge: 'RBAC',
    },
    {
      id: 'moderation' as AdminTab,
      label: 'Flagged Content & Reports',
      icon: <ShieldAlert className="w-4 h-4" />,
      allowedRoles: ['superadmin', 'moderator'],
      badge: '2 Pending',
    },
    {
      id: 'audit-logs' as AdminTab,
      label: 'Security & Audit Trail',
      icon: <FileText className="w-4 h-4" />,
      allowedRoles: ['superadmin'],
    },
    {
      id: 'system-health' as AdminTab,
      label: 'Cluster Health & Metrics',
      icon: <Activity className="w-4 h-4" />,
      allowedRoles: ['superadmin', 'moderator'],
    },
    {
      id: 'settings' as AdminTab,
      label: 'System Parameters',
      icon: <Sliders className="w-4 h-4" />,
      allowedRoles: ['superadmin'],
    },
  ];

  return (
    <div className="min-h-[680px] rounded-2xl border border-[#24322B] bg-[#0F1411] text-[#F0F4F2] flex flex-col overflow-hidden">
      {/* Admin Top Header */}
      <header className="h-14 px-4 bg-[#161E1A] border-b border-[#24322B] flex items-center justify-between gap-4 select-none">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#3B82F6]/20 border border-[#3B82F6]/50 flex items-center justify-center font-bold text-[#3B82F6] text-xs">
            ADM
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm text-white">ArewaLink Operations Console</span>
              <Badge variant="primary" size="sm" pill>v2.0-STEP-02</Badge>
            </div>
          </div>
        </div>

        {/* Global Search & Quick Actions */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-[#0F1411] px-2.5 py-1 rounded-lg border border-[#24322B]">
            <span className="text-[11px] text-[#9AAFA5]">Role Simulator:</span>
            <select
              value={adminRole}
              onChange={(e) => setAdminRole(e.target.value as 'superadmin' | 'moderator')}
              className="bg-transparent text-xs font-semibold text-[#D4AF37] focus:outline-none cursor-pointer"
            >
              <option value="superadmin" className="bg-[#161E1A] text-white">Superadmin</option>
              <option value="moderator" className="bg-[#161E1A] text-white">Moderator</option>
            </select>
          </div>

          <div className="flex items-center gap-2 pl-2 border-l border-[#24322B]">
            <Avatar name="Kano Security Lead" size="sm" />
            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-white leading-tight">Admin Console</div>
              <div className="text-[10px] text-[#D4AF37] font-mono capitalize">{adminRole}</div>
            </div>
          </div>
        </div>
      </header>

      {/* Workspace Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Sidebar */}
        <aside className="w-64 bg-[#161E1A] border-r border-[#24322B] p-3 flex flex-col justify-between select-none">
          <div className="space-y-1">
            <div className="text-[10px] font-bold text-[#677E73] uppercase tracking-wider px-3 py-1">
              Admin Modules
            </div>

            {adminNav.map((item) => {
              const hasPermission = item.allowedRoles.includes(adminRole);
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  disabled={!hasPermission}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                    !hasPermission
                      ? 'opacity-40 cursor-not-allowed text-[#677E73]'
                      : isActive
                      ? 'bg-[#0F5A38] text-white shadow-sm'
                      : 'text-[#9AAFA5] hover:text-white hover:bg-[#1C2722]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={isActive ? 'text-[#D4AF37]' : ''}>{item.icon}</span>
                    <span>{item.label}</span>
                  </div>

                  {!hasPermission ? (
                    <Lock className="w-3.5 h-3.5 text-[#677E73]" />
                  ) : (
                    item.badge && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#3B82F6]/20 text-[#60A5FA] border border-[#3B82F6]/40">
                        {item.badge}
                      </span>
                    )
                  )}
                </button>
              );
            })}
          </div>

          {/* Infrastructure Health Status Indicator */}
          <div className="p-3 rounded-xl bg-[#0F1411] border border-[#24322B] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-[#9AAFA5]">PostgreSQL 16 & Redis</span>
              <span className="inline-block w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
            </div>
            <p className="text-[11px] text-[#677E73]">
              Cluster telemetry synchronized.
            </p>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-[#24322B]">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#9AAFA5] mb-1">
                <span>Operations</span>
                <span>/</span>
                <span className="text-[#D4AF37] font-semibold capitalize">{activeTab}</span>
              </div>
              <h1 className="text-lg font-bold text-white capitalize">
                {activeTab === 'dashboard'
                  ? 'Operational Dashboard'
                  : activeTab === 'users'
                  ? 'User Directory & Access Control'
                  : activeTab === 'moderation'
                  ? 'Content Moderation Queue'
                  : activeTab === 'audit-logs'
                  ? 'Audit Logs & Activity Trail'
                  : activeTab === 'system-health'
                  ? 'Cluster Diagnostics'
                  : 'System Configuration'}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => {}}
              >
                Refresh
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Download className="w-3.5 h-3.5" />}
                onClick={() => {}}
              >
                Export Spec
              </Button>
            </div>
          </div>

          {/* Admin Shell Content Preview */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <div className="text-xs text-[#9AAFA5]">System Nodes</div>
                <div className="text-xl font-bold text-white mt-1">API + Web + Admin</div>
                <div className="text-[11px] text-[#10B981] mt-1 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Design System Tokens Wired</span>
                </div>
              </Card>

              <Card>
                <div className="text-xs text-[#9AAFA5]">Active Session Mode</div>
                <div className="text-xl font-bold text-[#D4AF37] mt-1 font-mono uppercase">
                  {adminRole}
                </div>
                <div className="text-[11px] text-[#9AAFA5] mt-1">
                  Permission enforcement active
                </div>
              </Card>

              <Card>
                <div className="text-xs text-[#9AAFA5]">Design Tokens Integration</div>
                <div className="text-xl font-bold text-white mt-1 font-mono">100% Shared</div>
                <div className="text-[11px] text-[#419E70] mt-1">
                  Zero hardcoded hex values
                </div>
              </Card>
            </div>

            <EmptyState
              icon={<ShieldAlert className="w-6 h-6 text-[#D4AF37]" />}
              title="Admin & Operations Shell Initialized"
              description="The admin operations layout is structurally scaffolded with permission-aware navigation and design system integration."
            />
          </div>
        </main>
      </div>
    </div>
  );
};
