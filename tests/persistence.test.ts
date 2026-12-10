import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createPersistenceRepositories } from "../src/infrastructure/persistence/supabase/repositories";

type Row = Record<string, unknown>;
const now = "2026-12-07T12:00:00.000Z";

class FakeQuery implements PromiseLike<{ data: unknown; error: null }> {
  private filters: Array<[string, unknown]> = [];
  private operation: "select" | "upsert" = "select";
  private body: Row | undefined;
  private single = false;

  constructor(private readonly store: Map<string, Row[]>, private readonly table: string) {}
  select(): this { return this; }
  eq(column: string, expected: unknown): this { this.filters.push([column, expected]); return this; }
  order(): this { return this; }
  in(column: string, expected: unknown[]): this { this.filters.push([column, expected]); return this; }
  maybeSingle(): this { this.single = true; return this; }
  upsert(row: Row): this { this.operation = "upsert"; this.body = row; return this; }

  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(
    onfulfilled?: ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve().then(() => {
      const rows = this.store.get(this.table) ?? [];
      if (this.operation === "upsert" && this.body) {
        const index = rows.findIndex((row) => row.id === this.body?.id);
        const saved = { ...(index >= 0 ? rows[index] : {}), ...this.body, created_at: index >= 0 ? rows[index].created_at : now, updated_at: now };
        if (index >= 0) rows[index] = saved;
        else rows.push(saved);
        this.store.set(this.table, rows);
      }
      const matches = rows.filter((row) => this.filters.every(([key, expected]) => Array.isArray(expected) ? expected.includes(row[key]) : row[key] === expected));
      return { data: this.single ? matches[0] ?? null : matches, error: null as null };
    }).then(onfulfilled ?? undefined, onrejected ?? undefined);
  }
}

function makeFakeClient(actorId: string) {
  const store = new Map<string, Row[]>();
  const client = {
    from: (table: string) => new FakeQuery(store, table),
    rpc: async (name: string, args: Row) => {
      if (name === "save_candidate_profile") {
        const profile = args.p_profile as Row;
        if (profile.ownerId !== actorId) return { data: null, error: new Error("owner mismatch") };
        const upsert = (table: string, rows: Row[]) => store.set(table, rows);
        upsert("candidate_profiles", [{ id: profile.id, owner_id: actorId, schema_version: 1, display_name: profile.displayName ?? null, created_at: profile.createdAt, updated_at: now }]);
        upsert("candidate_experiences", (profile.experiences as Row[]).map((item) => ({ ...item, candidate_id: profile.id, owner_id: actorId })));
        upsert("candidate_career_interests", (profile.careerInterests as Row[]).map((item) => ({ candidate_id: profile.id, owner_id: actorId, role_id: item.technologyRoleId, priority: item.priority })));
        upsert("candidate_experience_evidence", (profile.experiences as Row[]).flatMap((item) => (item.evidenceIds as string[]).map((evidenceId) => ({ candidate_id: profile.id, owner_id: actorId, experience_id: item.id, evidence_id: evidenceId }))));
        return { data: null, error: null };
      }
      if (name === "delete_candidate_data") {
        const profiles = store.get("candidate_profiles") ?? [];
        const owned = profiles.some((row) => row.id === args.p_candidate_id && row.owner_id === actorId);
        store.set("candidate_profiles", profiles.filter((row) => row.id !== args.p_candidate_id || row.owner_id !== actorId));
        return { data: owned, error: null };
      }
      return { data: null, error: new Error("Unexpected RPC") };
    },
  } as unknown as SupabaseClient;
  return { store, repositories: createPersistenceRepositories(client) };
}

test("profile repository creates, reads, and updates aggregate records through the atomic RPC", async () => {
  const ownerId = "owner-1";
  const { store, repositories } = makeFakeClient(ownerId);
  const profile = { id: "candidate-1", ownerId, schemaVersion: 1 as const, displayName: "Candidate", experiences: [{ id: "experience-1", title: "Sales Manager", evidenceIds: [] }], careerInterests: [{ technologyRoleId: "role-ai", priority: 1 }], createdAt: now, updatedAt: now };

  await repositories.profiles.saveOwned(ownerId, profile);
  assert.deepEqual(await repositories.profiles.findOwned(ownerId, profile.id), profile);
  await repositories.profiles.saveOwned(ownerId, { ...profile, displayName: "Updated candidate" });
  assert.equal((await repositories.profiles.findOwned(ownerId, profile.id))?.displayName, "Updated candidate");
  assert.equal(await repositories.profiles.findOwned("different-owner", profile.id), null);
  assert.equal(store.get("candidate_profiles")?.[0].owner_id, ownerId);
});

test("resume repository round-trips private metadata and candidate deletion uses one operation", async () => {
  const ownerId = "owner-1";
  const { repositories } = makeFakeClient(ownerId);
  const resume = { id: "resume-1", candidateId: "candidate-1", ownerId, title: "Resume", privateObjectKey: "candidate/resume.pdf", mediaType: "application/pdf" as const, createdAt: now, updatedAt: now };
  const profile = { id: resume.candidateId, ownerId, schemaVersion: 1 as const, experiences: [], careerInterests: [], createdAt: now, updatedAt: now };
  await repositories.profiles.saveOwned(ownerId, profile);
  await repositories.resumes.saveOwned(ownerId, resume);
  assert.deepEqual(await repositories.resumes.listOwned(ownerId, resume.candidateId), [resume]);
  assert.deepEqual(await repositories.resumes.listOwned("different-owner", resume.candidateId), []);
  assert.equal(await repositories.candidateData.deleteCandidateData(resume.candidateId), true);
  assert.equal(await repositories.profiles.findOwned(ownerId, profile.id), null);
});
