# ArewaLink 2.0 — Testing Foundation Strategy

## 1. Testing Pyramid & Principles
Every component in the ArewaLink ecosystem undergoes rigorous, automated validation.

```
          / \
         / E2E \       (Playwright / Cypress)
        /-------\
       / Integration \  (Supertest, Database & Redis Test Containers)
      /---------------\
     /   Unit & Types   \ (Jest / Vitest / Dart Test / TS Compiler)
    /---------------------\
```

---

## 2. Test Execution Categories

### 1. Static Analysis & Type Checking
- `npm run lint` — Validates TypeScript types and syntax across all packages and apps without emitting artifacts.

### 2. Unit & Contract Tests
- Validates DTO validation schemas, utility formatters, and design tokens consistency.

### 3. Integration & API Tests
- Validates NestJS controllers, guards, and services using mock providers and test database transactions.

### 4. Step 04 Profile & Privacy Test Suite
- `tests/profile/profile.test.ts` — Profile retrieval, update, name/bio validation, and 404 handling.
- `tests/profile/privacy.test.ts` — Privacy settings retrieval, update, invalid enum validation, and read receipts toggle.
- `tests/profile/settings.test.ts` — Account preferences, theme preference, language preference, and notification parameters.
- `tests/profile/session-management.test.ts` — Active session listing, single session revocation, and multi-session revocation.
- `tests/profile/account-lifecycle.test.ts` — Password change validation, account deactivation, and account deletion confirmation with 30-day grace period.

### 5. Step 06 Conversation & One-to-One Messaging Test Suite
- `tests/conversations/conversations.test.ts` — Direct conversation creation, deterministic pair uniqueness (`A<->B` returns identical conv ID regardless of who initiates), self-conversation rejection, non-participant IDOR blocking, and blocked contact shielding.
- `tests/conversations/messages.test.ts` — Text message validation (empty text rejection, >4000 char rejection), non-participant message prevention, idempotency deduplication with `clientMessageId`, message history retrieval, cursor pagination, and blocked user sending rejection.
- `tests/conversations/realtime.test.ts` — Authenticated socket connection, authorized room subscription (`conversation:<id>`), unauthorized room subscription rejection (`403`), and typing indicator authorization.

### 6. Step 09 Group Conversations & Member Management Test Suite
- `tests/conversations/groups.test.ts` — 14 comprehensive test assertions:
  1. Group creation with owner assignment and initial member inclusion.
  2. Owner can promote member to admin.
  3. Non-owner admin or member cannot promote to admin (403 Forbidden).
  4. Owner can demote admin to member.
  5. Owner cannot be demoted or removed.
  6. Admin can remove standard member from group.
  7. Regular member cannot remove another member (403 Forbidden).
  8. Admin cannot remove another admin.
  9. Non-member cannot be removed (404/validation).
  10. Members can voluntarily leave group.
  11. Owner cannot leave group without transferring ownership or disbanding.
  12. Owner can transfer ownership to another active member.
  13. `onlyAdminsCanPost` setting enforcement (rejects non-admin messages with 403).
  14. Owner can disband group (prevents further messages from all participants).

### 7. Verification Policy & Environment Configuration Strategy
- Features are NEVER marked complete based on mock assumptions or generated file existence alone.
- All step reports must document exact test commands, execution timestamps, and pass/fail outputs.
- In offline development mode where external cloud infrastructure (PostgreSQL/Redis) is pending configuration, in-memory validation suites verify all business logic, while database migrations are documented and tested for migration-readiness. Portion status: `VERIFIED IN IN-MEMORY TEST SUITE; LIVE DATABASE INTEGRATION PENDING ENVIRONMENT CONFIGURATION`.

