# Development guide

## Requirements

- Node.js 20.9 or newer
- npm

## Commands

```powershell
npm ci
npm run dev
npm run lint
npm run typecheck
npm run build
npm run db:start
npm run db:lint
npm run db:test
npm run db:stop
```

## Local Supabase

Install Docker Desktop or another Docker-compatible runtime, then run the database commands above from the repository root. Local Supabase uses only the committed `supabase/config.jsonc` and versioned migrations. There is no seed data. `db:test` runs pgTAP tests using synthetic identities and records only. Never link a paid or hosted project from this foundation workflow.

The database adapter is server-only and requires `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and a verified user access token supplied by a future authentication integration. Do not add these values to a client bundle or commit secrets. The service-role/secret key is not used for candidate CRUD. Set `SUPABASE_HOME` to a writable local directory if the CLI cannot write its default user profile configuration.

Generate database types after applying local migrations with `npx supabase gen types typescript --local --schema public`; keep generated types in the Supabase adapter and regenerate them when migrations change.

## Engineering notes

- Read the applicable current Next.js guide under `node_modules/next/dist/docs/` before using framework APIs; this project uses Next.js 16.
- Keep application secrets in untracked environment files or the chosen hosting secret store. Never expose server credentials through `NEXT_PUBLIC_*` variables.
- Product milestones require focused tests for business logic and verification of server-side ownership checks before handling personal documents.
- Do not provision services, download models, or deploy without the relevant approval.
- Follow the project constraints in the root `AGENTS.md`.

## GitHub connectivity

Connect the local repository after the owner provides or creates the private GitHub repository and completes authentication. Add a remote using its credential-free HTTPS or SSH URL; never embed a token in the remote URL. Push only after confirming the account and target repository.
