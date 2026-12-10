# Persistence foundation

## Runtime boundary

The initial adapter is Supabase PostgreSQL. Domain contracts and repository ports stay provider-neutral; `src/infrastructure/persistence/supabase` contains the SDK client, explicit row mappers, repository implementation, and versioned export validation. The client factory is server-only and accepts a verified user access token. Candidate operations use the publishable key plus that token; they never use a service-role key. Do not pass database clients or credentials into browser components.

## Schema and ownership

The versioned migration creates global, reviewed catalogue records (`technology_roles`, `skills`, `knowledge_content`, `courses`) with immutable version rows and normalized mappings. Candidate-owned records include profiles, experiences, career interests, resume metadata, projects, job descriptions, assessments, skill evidence, learning progress, and readiness snapshots. Composite foreign keys bind child rows and evidence references to the same candidate and owner. Resume bytes are not stored in PostgreSQL; `private_object_key` is only a future private-storage reference.

All candidate-owned tables enable and force RLS. Each has separate authenticated select, insert, update, and delete policies scoped to `owner_id = auth.uid()`. Writes that can create candidate records use `auth.uid()` as the row owner and verify any supplied owner identity. Catalog tables are read-only to authenticated users and expose only approved content; course rows additionally require availability. Anonymous access is revoked. Candidate deletion is one `delete_candidate_data(candidate_id)` operation. Database cascades remove owned rows but foreign keys prevent the deletion from cascading into global catalogue data. Deleting private external files requires a later, separately designed orchestration flow.

Skill evidence uses typed nullable source foreign keys (`resume_id`, `experience_id`, `project_id`, `assessment_id`, `learning_progress_id`) plus a check constraint tying the active key to the domain `sourceType`. Self-reported evidence has no source record. This prevents cross-owner and dangling source links at the database boundary.

## Atomic writes

Supabase JS calls are independent requests. Aggregate profile, project, assessment, job-description, learning-progress, and readiness writes therefore use narrowly scoped PostgreSQL RPC functions. Each function is `SECURITY INVOKER`, runs as one PostgreSQL transaction, checks `auth.uid()`, uses a fixed empty `search_path`, and remains subject to the caller's RLS policies. Separate RPC/client calls do not form a shared transaction. Candidate completion and verified evidence remain restricted until an approved verification workflow exists.

## Schema evolution and portability

Apply only ordered SQL files under `supabase/migrations/`. Review each migration for forward changes and a practical rollback/recovery procedure before applying it to a hosted database. Prefer additive changes, preserve old catalogue versions, and add explicit domain schema-version conversions when contract shape changes. Do not edit an already-applied migration to change production state.

The version-1 export is a provider-neutral JSON shape. It omits database owner identifiers and contains metadata and private storage keys, never binary files. Import validation requires the destination owner from a verified identity context, validates domain records, candidate consistency, evidence source links, and the catalog reference manifest. It is validation/serialization only: database-backed export/import orchestration and external file transfer are not implemented in this milestone. Future provider migration must explicitly map, validate, reconcile ownership, and test records; it is not a connection-string switch.

## Local verification

Run `npm run db:start`, `npm run db:lint`, `npm run db:test`, then `npm run db:stop`. pgTAP fixtures are synthetic and use two identities to test RLS. Run Node tests for domain and export/mapping checks with `npm run test:domain`. Do not report database migration or RLS tests as passing unless the local PostgreSQL stack ran successfully.
