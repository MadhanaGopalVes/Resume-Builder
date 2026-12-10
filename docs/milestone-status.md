# Milestone status

## Milestone 1 — Project and Repository Foundation: closed

- Next.js foundation completed.
- Lint, typecheck, and production build passed in the recorded foundation verification.
- Basic browser checks passed at 1440px, 768px, and 390px in the recorded verification.
- Graphify code mapping completed; Ponytail, Graphify, ECC, and Karpathy Guidelines were inspected and used as reported in the verification.
- Git staging remains blocked by the Codex environment (`.git/index.lock: Permission denied`) and is deferred as an operational issue. No commit or push was made.
- No Milestone 2 functionality was implemented prematurely.

## Milestone 2 — Domain Contracts and Content Model

Domain contracts, validation, deterministic readiness/course rules, repository ports, governance documentation, and focused tests are implemented. Verification results are included in the change review for this milestone. No provider adapters, identity flows, database schema, resume workflows, AI integration, or deployment were introduced.

## Milestone 3 — Persistence Foundation: implementation complete; PostgreSQL runtime verification deferred

The Supabase PostgreSQL migration, repository adapter, RLS policies, RPC functions, and synthetic tests are implemented. No actual PostgreSQL migration execution occurred; RLS isolation has not been verified against a live database; transactional RPC functions have not been runtime tested; repository integration tests used an in-memory client double; and no production database has been provisioned. These are mandatory release gates before handling real candidate data.

## Milestone 4 — Candidate Onboarding and Career Transition Planner: accepted for prototype progression

The candidate-facing onboarding flow and deterministic pathway are implemented. Until approved role catalogue records are available, the workflow collects a candidate-selected target role and presents general next steps; it does not invent role requirements or official courses.

## Milestone 5 — Skill Assessment and Evidence Intelligence: implemented for prototype progression

Provider-neutral versioned assessment contracts, deterministic scoring/evidence rules, a session-only candidate route, and synthetic tests are implemented. The production assessment catalogue remains empty. PostgreSQL runtime verification is still deferred and remains a release gate before real candidate data is stored.

## Milestone 6 — Resume Builder and Integrity Checker: implemented for prototype progression

Resume drafting is session-only in a root in-memory workspace shared with onboarding. Editable claims keep source references and author provenance. Deterministic integrity findings prompt review and do not block candidate-approved browser print/PDF. No imported resume parsing, generation AI, or database persistence is part of this milestone. PostgreSQL runtime verification from Milestone 3 remains a release gate before real candidate data is stored.

## Milestone 7 — Job Description Matching and Readiness Intelligence: complete

Conservative source-linked requirement extraction, candidate review, deterministic provenance-aware matching, preparation actions, and multiple session-only job descriptions are implemented. Domain tests, lint, typecheck, production build, and basic browser checks passed. No approved production skill or role catalogue is populated, so unmapped requirements remain unclassified. No course, AI, persistence, or scraping functionality is part of this milestone. PostgreSQL runtime verification from Milestone 3 remains a release gate before real candidate data is stored.
