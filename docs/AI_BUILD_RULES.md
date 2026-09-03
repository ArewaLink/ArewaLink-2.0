# ArewaLink 2.0 — AI Development Rules

These rules are mandatory for all AI-assisted engineering operations, code generation, and refactoring on the ArewaLink 2.0 ecosystem.

---

## The 20 Mandatory Rules

1. **Read relevant documentation before changing code**: Always inspect master specifications and package READMEs before altering functionality or adding files.
2. **Inspect existing code before creating replacements**: Never duplicate classes, types, utilities, or components. Check what exists in `packages/` first.
3. **Do not duplicate functionality**: Keep single sources of truth for business logic, validation schemas, and design tokens.
4. **Do not silently change architecture**: Adhere strictly to the monorepo boundaries (apps vs. packages, domain isolation).
5. **Do not remove working functionality without approval**: Preserve working components, tests, and API contracts.
6. **Do not invent APIs**: All endpoint routes, payload contracts, and HTTP status codes must follow `docs/API_SPECIFICATION.md`.
7. **Do not invent credentials**: Never fabricate mock secrets, fake passwords, fake API keys, or pretend credentials.
8. **Do not invent test results**: Never state tests pass without running them and verifying execution exit codes and outputs.
9. **Do not claim deployment**: Mark features as "Implemented" or "Foundation Ready" based only on verifiable codebase artifacts.
10. **Do not claim production readiness without evidence**: Follow the lifecycle: DESIGN → ARCHITECTURE → IMPLEMENT → TEST → VERIFY → INTEGRATE → DOCUMENT → NEXT MODULE.
11. **Explain important architectural changes**: When proposing structural adjustments, justify the reasoning based on scale, security, or maintainability.
12. **Keep changes focused**: Modify only what is required by the active step prompt. Do not jump ahead into unrequested future phases.
13. **Run appropriate tests after modifications**: Execute linters, type checks, and test suites after file updates.
14. **Report failures honestly**: Explicitly state compiler warnings, type mismatches, or test failures.
15. **Never hide compiler/build errors**: Surface root causes directly and fix them methodically.
16. **Never use fake production data as evidence**: Use structured, explicit development fixtures.
17. **Prefer maintainability over unnecessarily clever code**: Write clean, self-documenting TypeScript and Dart with explicit typing.
18. **Keep security and privacy requirements in every feature**: Enforce authorization checks, input sanitization, and least privilege access.
19. **Follow the ArewaLink Design System**: Adhere to centralized design tokens for color (`#0F5A38` Arewa Green, `#D4AF37` Sahara Gold), typography (Plus Jakarta Sans), spacing, and accessibility.
20. **Ask for clarification when an architectural requirement is genuinely ambiguous**: Do not make silent assumptions on critical security, database, or calling architectures.

---

## Status Classification Standard
In all progress reports, the status MUST be designated using only:
- `FOUNDATION COMPLETE`
- `FOUNDATION COMPLETE WITH FOLLOW-UP`
- `FOUNDATION BLOCKED`

Do NOT use terms like "production ready", "fully complete", or "certified" during intermediate lifecycle stages.
