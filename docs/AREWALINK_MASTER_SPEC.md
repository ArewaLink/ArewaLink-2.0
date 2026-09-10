# ArewaLink 2.0 — Master Specification

## 1. Product Overview
**ArewaLink 2.0** is a modern communication, messaging, and community collaboration platform designed with a strong Northern Nigerian / Arewa cultural identity, while adhering to global standards for high-performance messaging, enterprise-grade security, and intuitive UX.

---

## 2. Core Functional Pillars

The complete 71-step sequence, dependencies, statuses, governance rules,
and authorization policy are defined in the [canonical master roadmap](AREWALINK_MASTER_ROADMAP.md).
The current implementation checkpoint is `a448156fb3bb73f92582ed6d2a967fdd77da58f6` on `main`. Steps 01–13 remain the original verified documentation checkpoint. Later steps have implementation evidence recorded in the master roadmap, but are not marked completed without full roadmap verification evidence.

The repository also contains an additional technical foundation milestone,
**Payments, Funding & Financial Transaction Foundation**, implemented at the
current checkpoint with migration `036_payments_funding_financial_transactions.sql`.
It supports future financial and billing work, especially canonical Step 51,
**Payments, Billing & Revenue Reconciliation**, but it is not canonical Step 42
and does not complete Step 51.

The foundational pillars below retain their technical descriptions while
reflecting the current implementation checkpoint:

| Pillar | Status | Target Platform | Description |
|---|---|---|---|
| **Identity & Authentication** | ✅ Verified (Step 03) | Mobile, Web, Admin | Phone/Email auth, salted PBKDF2-SHA512, JWT/Refresh token rotation |
| **User Profiles & Contacts** | ✅ Verified (Steps 04 & 05) | Mobile, Web, Admin | Profiles, privacy levels, relationship state machine, discovery, blocking |
| **Direct 1-to-1 Messaging** | ✅ Verified (Step 06) | Mobile, Web | Unique pair conversations, idempotent messaging, cursor pagination |
| **Group Communication** | ✅ Verified (Step 09) | Mobile, Web | Group creation, member roles (Owner, Admin, Member) |
| **Realtime Engine** | ✅ Verified (Step 07) | Mobile, Web, API | WebSocket gateway, room authorization, multi-device presence, typing indicators, delivery receipts |
| **Rich Attachments & Media Pipeline** | ✅ Verified (Step 08) | Mobile, Web, API | Images, video, audio, documents, secure upload pipeline, magic bytes validation, anti-IDOR isolation |
| **Calling & WebRTC** | ✅ Verified (Step 12 foundation) | Mobile, Web | P2P and TURN-routed audio/video calling infrastructure |
| **Status / Stories** | ✅ Verified (Step 13 foundation) | Mobile, Web, API | Privacy-aware ephemeral content, lifecycle, views, reactions, and replies |
| **Admin & Operations** | Foundation Configured | Admin Web Console | User moderation, audit trails, server metrics |
| **Design System** | ✅ Verified (Steps 01 & 02) | Mobile, Web, Admin | Centralized Arewa Green & Sahara Gold token suite |

---

## 3. Cultural & Aesthetic Identity
- **Primary Color:** Arewa Heritage Green (`#0F5A38`) representing growth, vitality, and Northern Nigerian heritage.
- **Accent Color:** Sahara Gold (`#D4AF37`) representing warmth, dignity, and excellence.
- **Neutral Foundation:** High-contrast Sand/Slate neutrals supporting both deep dark mode and crisp light mode.
- **Typography:** Refined modern geometric humanist typography (Plus Jakarta Sans).

---

## 4. Lifecycle Verification Status
- **Current Implementation Checkpoint:** `a448156fb3bb73f92582ed6d2a967fdd77da58f6` on `main`.
- **Original Verified Documentation Checkpoint:** `d0160b0` / `86d7ab8`, covering Steps 01–13.
- **Current Canonical Step 42:** Monetization, Premium & Subscription Foundation — PLANNED / NOT YET IMPLEMENTED.
- **Current Canonical Step 51:** Payments, Billing & Revenue Reconciliation — PLANNED / NOT YET IMPLEMENTED.
- **Payments Foundation Milestone:** Implemented as a technical prerequisite for future Step 51 work; not a replacement for canonical Step 42.
- **Next Authorized Canonical Product Step:** STEP 42 — Monetization, Premium & Subscription Foundation.
- **Verification Rule:** No feature will be marked complete without explicit unit, integration, and type-check test passes. Production readiness also requires the applicable infrastructure, security, performance, documentation, and release checks defined by the canonical roadmap.

