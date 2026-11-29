# AGENTS.md — Shared Project Instructions

These instructions apply to every AI coding agent working in this repository.
Read this file before planning, editing, testing, or reviewing code.

## 1. First steps: understand the repository

Before making changes:

1. Inspect the repository structure, package manifests, existing documentation, architecture notes, and current Git status.
2. Identify the actual technologies and application layers in this repository. Do not assume that every project contains Flutter, Dart, a backend, or a database.
3. Locate the project's installed agent skills. Start by checking:
   - `.agents/skills/`
   - Any other skill directories documented by this repository or the active agent.
4. Find the relevant `SKILL.md` files and read their instructions before doing work covered by those skills.
5. Treat skill instructions as task-specific guidance. Follow this file, repository security rules, and the skill's instructions together. If instructions conflict, do not silently ignore the conflict; explain it and choose the safer option.
6. Do not claim a skill was used unless you actually located and read its instructions.

## 2. Mandatory skill discovery and use

Before implementing a task, inspect available skills and select the relevant ones.

### Flutter and Dart

When the task touches Flutter or Dart:

- Search the installed skills for Flutter-specific and Dart-specific skills (for example, directories or skill names containing `flutter` or `dart`).
- Read the relevant `SKILL.md` file(s) before changing code.
- Apply Flutter guidance to widgets, layout, navigation, state management, lifecycle, rendering, accessibility, and platform integration.
- Apply Dart guidance to language features, asynchronous code, typing, error handling, APIs, and package usage.
- If separate Flutter and Dart skills exist, use both when the task spans both areas.
- Do not invent skill names, file paths, commands, or capabilities. Discover the actual installed names and paths in this repository.
- If a relevant skill is missing, say so and continue using established Flutter/Dart documentation and repository conventions; do not pretend the skill exists.

### UI/UX Pro Max

When a task involves designing, implementing, or reviewing user interfaces or user experience:

- Search the installed skills for the actual UI/UX Pro Max skill and read its `SKILL.md` before design work.
- Follow its documented workflow, design-system guidance, component patterns, visual rules, and validation steps.
- Reuse the project's existing design tokens, components, typography, spacing, colors, and interaction patterns where appropriate.
- Do not introduce a second design system or inconsistent one-off styles without a clear reason.
- Consider responsive layouts, accessibility, readable typography, RTL and Arabic support where relevant, loading/empty/error states, and touch-friendly interactions.
- Validate the UI at relevant screen sizes and with the project's available checks.
- Do not assume the skill's directory name or command. Discover the installed skill from its files.

### Other skills

For other tasks (security, API, database, testing, performance, architecture, etc.):

- Discover and read the most relevant installed skills before proceeding.
- Prefer focused skills over loading unrelated skills.
- Use only capabilities actually documented by the skill.

## 3. Secure development lifecycle — required for every feature

Security is part of implementation, not an optional final review.

### Phase A — Before implementation

1. Identify sensitive data, trust boundaries, entry points, and affected application layers.
2. Consider authentication, authorization, input validation, data exposure, injection, insecure storage, transport security, dependency risk, and abuse/rate limiting as relevant.
3. For changes involving APIs, identity, permissions, payments, files, uploads, or database access, perform an explicit threat/risk review.
4. State the important security requirements in the implementation plan.
5. Read relevant security skills and OWASP guidance available in the repository.

### Phase B — During implementation

- Validate all untrusted input at the appropriate server boundary.
- Enforce authorization on the server; hiding UI controls is not authorization.
- Never hardcode passwords, tokens, private keys, or production credentials.
- Never place server-side secrets in Flutter, web, mobile, or other client bundles.
- Use parameterized queries or safe query builders.
- Apply least-privilege access to services, database roles, and credentials.
- Review Supabase Row Level Security (RLS) policies whenever affected tables or data access paths change.
- Avoid logging credentials, tokens, personal data, or other secrets.
- Use secure storage appropriate to the platform for sensitive client-side values.
- Use HTTPS/TLS for network communication.
- Avoid weakening validation, authorization, security headers, or tests merely to make a change pass.

### Phase C — After implementation

Run the checks relevant to the changed code:

- Unit, widget, integration, and end-to-end tests as applicable.
- Static analysis, formatting, and type checks.
- Security review of changed files.
- Dependency vulnerability checks.
- Secret scanning.
- API authorization and input-validation tests.
- Database permission and RLS checks when database access changes.
- Platform-specific checks for Android and iOS when native or mobile security behavior changes.

Use the repository's configured GitHub Actions security workflow where available. Do not claim a check passed unless it was actually run and passed. If a check cannot run, state why and what remains unverified.

### Phase D — Findings and release decision

- Fix confirmed critical and high-severity findings before declaring the task complete.
- Do not suppress, ignore, or downgrade findings without explaining the evidence and rationale.
- Do not perform destructive tests, attack external systems, or modify production data without explicit authorization.
- Report unresolved risks clearly.
- A passing automated scan is not proof that the application is secure; explain the scope and limitations of the checks.

## 4. Git and change-management rules

- Inspect `git status` before editing.
- Preserve the user's existing uncommitted changes. Never overwrite or discard them.
- Work on a feature branch unless the user explicitly instructs otherwise.
- Do not commit directly to `main` (or the repository's protected default branch).
- Do not push, merge, rebase, reset, force-push, or delete branches unless explicitly requested.
- Do not automatically merge a Pull Request.
- Keep changes focused on the requested task. Avoid unrelated refactors and formatting churn.
- Do not add dependencies without explaining why they are needed.
- Never commit `.env` files, credentials, private certificates, generated secrets, or local machine-specific files.
- Before committing, review the diff and run relevant checks.
- Ask before performing destructive or externally visible actions.

## 5. Architecture, performance, and device constraints

- Understand and follow the architecture already used by the repository.
- Do not replace the project's state-management, routing, networking, database, or dependency-injection approach without approval.
- Avoid unnecessary network requests, repeated database queries, large payloads, and duplicate work.
- Consider slow or unreliable networks, offline behavior, retries, and safe synchronization where relevant.
- Consider low-memory and lower-performance Android devices as well as current iOS devices.
- Avoid expensive rebuilds, unbounded lists, unnecessary background work, and memory/resource leaks.
- Use pagination and efficient queries for growing datasets.
- Measure or explain performance-sensitive changes rather than making unsupported optimization claims.

## 6. Flutter and Dart implementation rules

Apply these rules when Flutter/Dart is present in the repository:

- Follow the installed Flutter and Dart skills before implementing relevant work.
- Follow the repository's pinned Flutter/Dart versions and package constraints. Do not upgrade SDKs or packages without approval.
- Run `dart format` on changed Dart files.
- Run `flutter analyze` and the relevant tests when the Flutter SDK is available.
- Follow the project's existing state-management and routing choices. Do not introduce Riverpod, BLoC, Provider, or another approach unless it is already used or the user approves it.
- Keep widgets focused and reusable; separate presentation from business logic and data access according to the existing architecture.
- Handle loading, success, empty, error, and offline states.
- Respect widget lifecycle; dispose controllers, streams, subscriptions, and other owned resources.
- Use `const` where appropriate, stable keys where needed, and efficient list construction for long collections.
- Support different screen sizes, text scaling, accessibility, and platform conventions.
- Do not expose private backend credentials or privileged API keys in the app.
- Review Android and iOS platform configuration when changing permissions, intents, deep links, storage, networking, or native integrations.

## 7. UI/UX implementation rules

When changing UI/UX:

- Read the installed UI/UX Pro Max skill first if present.
- Inspect existing screens and shared components before designing new ones.
- Reuse existing design tokens and shared components.
- Maintain visual consistency across the application.
- Design responsive layouts rather than relying on one fixed screen size.
- Support accessibility: sufficient contrast, scalable text, meaningful labels, focus behavior, and touch target sizes.
- Support RTL layouts and Arabic content when the product requires them.
- Include clear loading, empty, error, disabled, and success states.
- Avoid decorative complexity that harms clarity, performance, or usability.
- Do not use placeholder interactions for controls that appear functional.
- Validate the implemented result against the design requirements and the available UI/UX skill checklist.

## 8. Backend, API, and database rules

When backend or database code is present:

- Follow the existing API and application architecture.
- Validate request data at the server boundary.
- Authenticate requests and authorize each protected operation.
- Avoid trusting client-supplied user IDs, roles, prices, totals, ownership, or permission claims.
- Use transactions for operations that must remain consistent.
- Use safe parameterized database access.
- Add or update database constraints and indexes when justified by the data model and query patterns.
- Review migrations for data loss, locking, rollback, and deployment implications.
- For Supabase, review RLS policies, grants, exposed schemas, and service-role key handling.
- Never expose a Supabase service-role key or other privileged server secret to a client application.

## 9. Completion report

At the end of each task, provide a concise report containing:

1. What changed.
2. Which relevant skills were discovered and read.
3. Security risks considered and checks performed.
4. Commands and tests actually executed, with their results.
5. Any checks that could not be run.
6. Remaining risks or follow-up work.
7. Files changed.

Do not report success for work that was not verified.
