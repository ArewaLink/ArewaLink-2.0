# ArewaLink 2.0

> A modern communication and messaging platform designed with a strong Northern Nigerian / Arewa identity while maintaining a professional, globally understandable user experience.

---

## 1. Ecosystem Overview
ArewaLink 2.0 is built on a clean, scalable monorepo architecture uniting cross-platform mobile clients, web applications, operational consoles, and high-performance backend microservices.

### Monorepo Structure:
```
AREWALINK/
├── apps/
│   ├── mobile/         # Flutter Mobile application (iOS & Android)
│   ├── web/            # Modern React Web application
│   ├── admin/          # Admin / Operations Center
│   └── api/            # NestJS & Node.js backend services
├── packages/
│   ├── design-system/  # Centralized Arewa Green & Sahara Gold design tokens
│   ├── shared-types/   # Shared TypeScript domain models, DTOs & event types
│   ├── api-client/     # Typed client SDK interfaces & HTTP client
│   └── config/         # Environment schemas & system constants
├── database/           # PostgreSQL migrations, relational schemas & seeds
├── infrastructure/     # Docker Compose, Redis configuration & orchestration
├── docs/               # Architecture, Security, Realtime, API & AI Build specifications
└── README.md
```

---

## 2. Core Technologies
- **Mobile:** Flutter (Dart)
- **Web & Admin:** React 19, TypeScript, Tailwind CSS, Vite
- **Backend:** NestJS / Express, TypeScript
- **Database:** PostgreSQL 16+
- **Cache & Realtime State:** Redis 7+
- **Realtime Transport:** WebSockets / Socket.IO

---

## 3. Getting Started

### Prerequisites
- Node.js >= 20.0.0
- npm >= 10.0.0
- Docker & Docker Compose (for local DB & Redis)
- Flutter SDK >= 3.2.0 (for mobile client)

### Setup Instructions
1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
3. Start local infrastructure services (PostgreSQL & Redis):
   ```bash
   docker compose -f infrastructure/docker-compose.yml up -d
   ```
4. Run the web application / developer console:
   ```bash
   npm run dev
   ```

---

## 4. Key Development & Verification Commands
- **Static Analysis & Type Check:** `npm run lint`
- **Production Build:** `npm run build`
- **Test Execution:** `npm test` (or `node --test` / `npm run test:foundation`)

---

## 5. Documentation Suite
For comprehensive architectural specifications, refer to the `docs/` directory:
- [Master Specification](docs/AREWALINK_MASTER_SPEC.md)
- [Canonical Master Roadmap](docs/AREWALINK_MASTER_ROADMAP.md)
- [Global Search Specification](docs/SEARCH_SPECIFICATION.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Design System & Tokens](docs/DESIGN_SYSTEM.md)
- [Database Specification](docs/DATABASE.md)
- [REST API Specification](docs/API_SPECIFICATION.md)
- [Realtime WebSocket Specification](docs/REALTIME_SPECIFICATION.md)
- [Security Specification](docs/SECURITY.md)
- [Testing Strategy](docs/TESTING.md)
- [Deployment & Infrastructure](docs/DEPLOYMENT.md)
- [AI Build Rules](docs/AI_BUILD_RULES.md)

---

## 6. Current Step Status
- **Verified Checkpoint:** `b5c451e` on `main` (Step 45 implementation)
- **Current Implementation:** STEPS 01–44 — COMPLETED / VERIFIED; STEP 45 — IMPLEMENTED / VERIFICATION EVIDENCE NEEDS REVIEW
- **Next Roadmap Step:** STEP 46 — Notification Intelligence & Preference Optimization — NOT STARTED
- **Roadmap Authority:** [AREWALINK_MASTER_ROADMAP.md](docs/AREWALINK_MASTER_ROADMAP.md)
- **Corrective Infrastructure:** Browser/server boundary repair commits are not roadmap steps.
