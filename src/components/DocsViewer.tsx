import React, { useState } from 'react';
import { BookOpen, FileText, CheckCircle2 } from 'lucide-react';

export const DocsViewer: React.FC = () => {
  const [activeDoc, setActiveDoc] = useState<string>('AI_BUILD_RULES');

  const docs: Record<string, { title: string; filename: string; content: string }> = {
    AI_BUILD_RULES: {
      title: 'AI Build Rules',
      filename: 'docs/AI_BUILD_RULES.md',
      content: `### Mandatory AI Build Rules (20 Principles)

1. Read relevant documentation before changing code.
2. Inspect existing code before creating replacements.
3. Do not duplicate functionality.
4. Do not silently change architecture.
5. Do not remove working functionality without approval.
6. Do not invent APIs.
7. Do not invent credentials.
8. Do not invent test results.
9. Do not claim deployment.
10. Do not claim production readiness without evidence.
11. Explain important architectural changes.
12. Keep changes focused.
13. Run appropriate tests after modifications.
14. Report failures honestly.
15. Never hide compiler/build errors.
16. Never use fake production data as evidence.
17. Prefer maintainability over unnecessarily clever code.
18. Keep security and privacy requirements in every feature.
19. Follow the ArewaLink Design System.
20. Ask for clarification when an architectural requirement is genuinely ambiguous.

**Lifecycle Standard:**
DESIGN → ARCHITECTURE → IMPLEMENT → TEST → VERIFY → INTEGRATE → DOCUMENT → NEXT MODULE.`,
    },
    AREWALINK_MASTER_SPEC: {
      title: 'Master Specification',
      filename: 'docs/AREWALINK_MASTER_SPEC.md',
      content: `### Product Identity & Ecosystem
- **Product Name:** ArewaLink
- **Version:** ArewaLink 2.0
- **Category:** Modern communication & messaging platform uniting Northern Nigerian Arewa heritage with global UX standards.

### Roadmap Pillars:
- Accounts, Profiles, Contacts
- 1-to-1 & Group messaging
- WebSocket Realtime & Presence
- Media & Voice Notes
- WebRTC Audio/Video Calling
- Admin & Operations Moderation`,
    },
    ARCHITECTURE: {
      title: 'System Architecture',
      filename: 'docs/ARCHITECTURE.md',
      content: `### Monorepo Structure
- **apps/mobile:** Flutter iOS/Android application.
- **apps/web:** React 19 web application.
- **apps/admin:** Admin & operations dashboard.
- **apps/api:** NestJS backend service.
- **packages/design-system:** Shared design tokens.
- **packages/shared-types:** Domain models & events.
- **packages/config:** Environment schemas & constants.
- **packages/api-client:** Typed SDK client.
- **database:** PostgreSQL 16+ schemas & migrations.
- **infrastructure:** Redis & Docker Compose services.`,
    },
    DESIGN_SYSTEM: {
      title: 'Design System',
      filename: 'docs/DESIGN_SYSTEM.md',
      content: `### Color Tokens:
- **Primary:** Arewa Green (#0F5A38)
- **Accent:** Sahara Gold (#D4AF37)
- **Surfaces:** Dark (#0F1411, #161E1A) & Light (#F8FAF9, #FFFFFF)

### Typography:
- Display/UI: Plus Jakarta Sans
- Monospace/IDs: JetBrains Mono`,
    },
    DATABASE: {
      title: 'Database Specification',
      filename: 'docs/DATABASE.md',
      content: `### PostgreSQL 16+ Tables:
- \`users\`: Authoritative user identities & hashed credentials
- \`conversations\`: Direct, group, and channel threads
- \`conversation_members\`: Roles, permissions, unread cursors
- \`messages\`: Durable text & rich message payloads
- \`audit_logs\`: Immutable administrative activity records`,
    },
    API_SPECIFICATION: {
      title: 'API Specification',
      filename: 'docs/API_SPECIFICATION.md',
      content: `### REST Envelope Standard:
- Base: \`/api/v1\`
- Success Envelope: \`{ success: true, statusCode: 200, data: T, meta: { timestamp, requestId } }\`
- Error Envelope: \`{ success: false, statusCode: 400, error: { code, message, details }, meta }\``,
    },
    REALTIME_SPECIFICATION: {
      title: 'Realtime Specification',
      filename: 'docs/REALTIME_SPECIFICATION.md',
      content: `### WebSocket Events:
- \`message:received\` / \`message:send\`
- \`presence:update\` / \`presence:subscribe\`
- \`typing:indicator\` / \`typing:start\`
- \`call:signal\` (WebRTC SDP/ICE exchange)`,
    },
    SECURITY: {
      title: 'Security Specification',
      filename: 'docs/SECURITY.md',
      content: `### Defense-in-Depth:
- Zero-trust JWT verification (15m TTL)
- Refresh token family rotation (7d TTL)
- Argon2id / Bcrypt password hashing (12 salt rounds)
- Sliding-window rate limiting & CORS whitelisting`,
    },
    TESTING: {
      title: 'Testing Strategy',
      filename: 'docs/TESTING.md',
      content: `### Verification Policy:
- Static analysis (\`npm run lint\`)
- Unit and contract tests (\`npm test\`)
- Integration and NestJS module tests
- No feature marked complete without executed verification evidence.`,
    },
    DEPLOYMENT: {
      title: 'Deployment & Infra',
      filename: 'docs/DEPLOYMENT.md',
      content: `### Cloud Environment Strategy:
- Multi-stage containerized deployments
- Managed PostgreSQL (Cloud SQL) & Redis (Memorystore)
- Cloud Run / Kubernetes execution tier`,
    },
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {/* Sidebar List */}
      <div className="space-y-1.5 p-4 rounded-xl bg-[#161E1A] border border-[#24322B]">
        <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-3 flex items-center gap-1.5">
          <BookOpen className="w-4 h-4 text-[#D4AF37]" />
          Foundational Specs
        </h3>
        {Object.entries(docs).map(([key, doc]) => (
          <button
            key={key}
            id={`doc-btn-${key}`}
            onClick={() => setActiveDoc(key)}
            className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-medium text-left transition-all ${
              activeDoc === key
                ? 'bg-[#0F5A38] text-white shadow'
                : 'text-[#9AAFA5] hover:text-white hover:bg-[#0F1411]'
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{doc.title}</span>
          </button>
        ))}
      </div>

      {/* Doc Viewer Content */}
      <div className="md:col-span-2 p-6 rounded-xl bg-[#161E1A] border border-[#24322B] space-y-4">
        <div className="flex justify-between items-center border-b border-[#24322B] pb-3">
          <div>
            <h2 className="text-base font-bold text-white">
              {docs[activeDoc]?.title}
            </h2>
            <code className="text-xs font-mono text-[#9AAFA5]">
              {docs[activeDoc]?.filename}
            </code>
          </div>
          <span className="text-[10px] font-mono text-[#419E70] bg-[#0F5A38]/30 px-2 py-1 rounded border border-[#0F5A38]/50">
            FOUNDATION SPEC
          </span>
        </div>

        <div className="bg-[#0F1411] p-4 rounded-lg border border-[#24322B] font-sans text-xs text-[#F0F4F2] leading-relaxed whitespace-pre-line space-y-2">
          {docs[activeDoc]?.content}
        </div>
      </div>
    </div>
  );
};
