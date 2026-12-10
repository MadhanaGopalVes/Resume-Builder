# Architecture

## Current foundation

The application is a Next.js App Router project using React, TypeScript, Tailwind CSS, and project-owned CSS tokens. Domain contracts and a server-side persistence adapter are implemented. Candidate onboarding, assessment, resume builder, and job matcher routes use a root-level in-memory workspace; it clears on refresh and is not backed by the unverified database adapter.

## Intended boundaries

- **Web application:** route and UI layer; do not bind product rules to a hosting vendor.
- **Career domain:** candidate evidence, skills, roles, course recommendations, and readiness rules live in application/domain logic and remain deterministic where correctness requires it.
- **Persistence:** PostgreSQL is the initial provider. The versioned Supabase migration and server-only adapter implement provider-neutral repository ports through explicit mapping; canonical domain types do not depend on the SDK.
- **File storage:** a storage boundary owns private upload, read, and delete operations. Resume binaries stay in private object storage, never in database rows.
- **Identity and authorization:** isolate identity-provider integration; enforce ownership on the server and at the storage/database policy layer.
- **AI:** call through a server-side provider boundary. AI output may assist or explain, but must not invent candidate facts or decide official course eligibility.
- **Background work:** durable, idempotent jobs run in an independently deployable worker; inference remains private and bounded.
- **Configuration:** provider choice is environment configuration. Secrets do not belong in source control or browser bundles.
- **Resume authoring:** `ResumeDraft` and integrity rules are provider-neutral domain values. The current browser workspace keeps drafts in memory only. `ResumeRecord` remains a separate persisted-file metadata contract for a later approved milestone.

These are migration seams, not prebuilt abstractions. Add an adapter when its integration milestone is approved. Initial Postgres-to-MongoDB migration requires data mapping, export/import, validation, ownership reconciliation, migration tests, and rollback; it is not a configuration-only change.

## Source layout

```text
src/app/          Next.js routes, layouts, and global design tokens
src/components/   Shared interface components, added with their first use
src/lib/          Small shared utilities, added when required
src/domain/       Provider-neutral contracts, validation, rules, and repository ports
src/infrastructure/persistence/supabase/  Server-side PostgreSQL adapter and row mapping
supabase/         Local project configuration, versioned migrations, and pgTAP tests
docs/             Architecture, development, and provider decisions
```

## Current infrastructure decisions

The local Supabase project is configured but its runtime has not been started in this Windows environment because no Docker-compatible runtime is available. No hosted database, authentication workflow, object storage, worker service, AI provider, or production host is provisioned. Vercel Hobby is not presumed eligible for commercial use. Review `hosting-compatibility.md` before selecting deployment infrastructure.
