import React from 'react';
import { EcosystemModuleInfo } from '../types/console.ts';
import { Smartphone, Globe, Shield, Server, Box, Database, HardDrive, FileText, CheckCircle2, ArrowRight } from 'lucide-react';

export const EcosystemOverview: React.FC = () => {
  const modules: EcosystemModuleInfo[] = [
    {
      id: 'app-mobile',
      name: 'Mobile Application',
      category: 'App',
      path: 'apps/mobile',
      tech: 'Flutter 3.2+ (Dart)',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Cross-platform mobile client architecture with theme mirroring and modular structure.',
      deliverables: ['pubspec.yaml configured', 'Theme & Color Tokens in Dart', 'Core feature folder hierarchy'],
    },
    {
      id: 'app-web',
      name: 'Web Application',
      category: 'App',
      path: 'apps/web',
      tech: 'React 19 / TypeScript / Vite',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Modern production web application providing user interface, messaging, and console views.',
      deliverables: ['Design tokens integration', 'Architectural telemetry dashboard', 'Live token inspection'],
    },
    {
      id: 'app-admin',
      name: 'Admin / Operations Center',
      category: 'App',
      path: 'apps/admin',
      tech: 'React / TypeScript',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Operational back-office console for moderation, audit logs, and cluster telemetry.',
      deliverables: ['Admin module contract', 'Audit & moderation configuration', 'Security authorization boundaries'],
    },
    {
      id: 'app-api',
      name: 'NestJS Backend API',
      category: 'App',
      path: 'apps/api',
      tech: 'NestJS / Express / Node.js',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Enterprise backend foundation structured across modular domains with strict typing.',
      deliverables: ['HealthModule controller', 'Auth, Users, Conversations modules', 'Strict DTO response envelopes'],
    },
    {
      id: 'pkg-design-system',
      name: '@arewalink/design-system',
      category: 'Package',
      path: 'packages/design-system',
      tech: 'TypeScript / Tailwind CSS',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Centralized Arewa Green (#0F5A38) & Sahara Gold (#D4AF37) tokens and typography scales.',
      deliverables: ['Color spectrum tokens', 'Plus Jakarta Sans typography scale', 'Spacing, radius, elevations'],
    },
    {
      id: 'pkg-shared-types',
      name: '@arewalink/shared-types',
      category: 'Package',
      path: 'packages/shared-types',
      tech: 'TypeScript',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Zero-dependency shared contracts for domain models, enums, API envelopes, and events.',
      deliverables: ['User, Conversation, Message interfaces', 'Realtime WebSocket event payloads', 'Enum types'],
    },
    {
      id: 'pkg-config',
      name: '@arewalink/config',
      category: 'Package',
      path: 'packages/config',
      tech: 'TypeScript',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Centralized environment validation rules, system constants, and pagination limits.',
      deliverables: ['App constants definition', 'Environment validator schema', 'Port and host boundaries'],
    },
    {
      id: 'pkg-api-client',
      name: '@arewalink/api-client',
      category: 'Package',
      path: 'packages/api-client',
      tech: 'TypeScript SDK',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Typed, promise-based API Client SDK interface for web, admin, and test harnesses.',
      deliverables: ['ArewaLinkApiClient class', 'Standard envelope unwrapping', 'Auth header injection'],
    },
    {
      id: 'data-postgres',
      name: 'PostgreSQL Relational Schema',
      category: 'Data/Infra',
      path: 'database/',
      tech: 'PostgreSQL 16+',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Version-controlled database migrations with explicit foreign keys and UUID primary keys.',
      deliverables: ['schema.sql baseline', '001_initial_schema.sql', 'Users, conversations, messages, audit_logs'],
    },
    {
      id: 'infra-redis',
      name: 'Redis & Container Orchestration',
      category: 'Data/Infra',
      path: 'infrastructure/',
      tech: 'Redis 7+ / Docker Compose',
      status: 'FOUNDATION IMPLEMENTED',
      description: 'Ephemeral presence, typing indicators, rate limiting cache, and local service compose.',
      deliverables: ['docker-compose.yml', 'Redis service healthcheck', 'PostgreSQL container setup'],
    },
  ];

  const getCategoryIcon = (category: EcosystemModuleInfo['category']) => {
    switch (category) {
      case 'App':
        return <Globe className="w-4 h-4 text-[#D4AF37]" />;
      case 'Package':
        return <Box className="w-4 h-4 text-[#419E70]" />;
      case 'Data/Infra':
        return <Database className="w-4 h-4 text-[#3B82F6]" />;
      case 'Documentation':
        return <FileText className="w-4 h-4 text-[#9AAFA5]" />;
    }
  };

  return (
    <div className="space-y-8">
      {/* Overview Banner */}
      <div className="bg-gradient-to-r from-[#161E1A] to-[#1C2722] p-6 rounded-xl border border-[#24322B] shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              ArewaLink 2.0 Monorepo Architecture
            </h2>
            <p className="text-sm text-[#9AAFA5] max-w-2xl">
              Clean, decoupled monorepo foundation organizing cross-platform clients, NestJS modular backend services, PostgreSQL database schemas, and shared design tokens.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 text-xs font-semibold rounded-full bg-[#0F5A38]/30 text-[#419E70] border border-[#0F5A38]/60">
              10/10 Core Artifacts Initialized
            </span>
          </div>
        </div>
      </div>

      {/* Architecture Visual Diagram */}
      <div className="bg-[#161E1A] p-6 rounded-xl border border-[#24322B]">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider mb-4 flex items-center gap-2">
          <Server className="w-4 h-4 text-[#D4AF37]" />
          Monorepo Boundary Flow
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-center">
          <div className="p-4 rounded-lg bg-[#0F1411] border border-[#24322B]">
            <Smartphone className="w-6 h-6 mx-auto mb-2 text-[#419E70]" />
            <div className="text-xs font-bold text-white">apps/mobile</div>
            <div className="text-[11px] text-[#9AAFA5]">Flutter (iOS & Android)</div>
          </div>
          <div className="p-4 rounded-lg bg-[#0F1411] border border-[#24322B]">
            <Globe className="w-6 h-6 mx-auto mb-2 text-[#419E70]" />
            <div className="text-xs font-bold text-white">apps/web</div>
            <div className="text-[11px] text-[#9AAFA5]">React 19 Web App</div>
          </div>
          <div className="p-4 rounded-lg bg-[#0F1411] border border-[#24322B]">
            <Shield className="w-6 h-6 mx-auto mb-2 text-[#419E70]" />
            <div className="text-xs font-bold text-white">apps/admin</div>
            <div className="text-[11px] text-[#9AAFA5]">Admin Console</div>
          </div>
          <div className="p-4 rounded-lg bg-[#0F1411] border border-[#0F5A38]">
            <Server className="w-6 h-6 mx-auto mb-2 text-[#D4AF37]" />
            <div className="text-xs font-bold text-[#D4AF37]">apps/api</div>
            <div className="text-[11px] text-[#9AAFA5]">NestJS API Gateway</div>
          </div>
        </div>
      </div>

      {/* Module Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {modules.map((mod) => (
          <div
            key={mod.id}
            id={mod.id}
            className="p-5 rounded-xl bg-[#161E1A] border border-[#24322B] hover:border-[#0F5A38]/60 transition-all space-y-3"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-lg bg-[#0F1411] border border-[#24322B]">
                  {getCategoryIcon(mod.category)}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">{mod.name}</h4>
                  <code className="text-[11px] font-mono text-[#9AAFA5]">{mod.path}</code>
                </div>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-[#0F5A38]/30 text-[#419E70] border border-[#0F5A38]/50">
                {mod.status}
              </span>
            </div>

            <p className="text-xs text-[#9AAFA5] leading-relaxed">
              {mod.description}
            </p>

            <div className="pt-2 border-t border-[#24322B]/60 space-y-1">
              <span className="text-[10px] font-semibold text-[#677E73] uppercase tracking-wider block">
                Foundational Deliverables:
              </span>
              <ul className="space-y-0.5">
                {mod.deliverables.map((item, idx) => (
                  <li key={idx} className="text-xs text-[#F0F4F2] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
