import type { SupabaseClient } from "@supabase/supabase-js";
import type { CandidateDataDeletionRepository, CandidateEvidenceRepository, CandidateProfileRepository, CandidateProjectRepository, CourseCatalogRepository, JobDescriptionRepository, KnowledgeContentRepository, LearningProgressRepository, ReadinessRepository, ResumeRepository, SkillTaxonomyRepository, TechnologyRoleRepository } from "../../../domain/repositories";
import { parseCandidateProfile, parseCandidateProject, parseCourseRecord, parseJobDescription, parseLearningProgress, parseReadinessSnapshot, parseResumeRecord, parseSkillAssessment, parseSkillEvidence } from "../../../domain/validation";
import { createHash } from "node:crypto";
import { asRow, asRows, fromCandidateProfileRows, fromCandidateProjectRows, fromCourseRows, fromJobDescriptionRows, fromKnowledgeContentRows, fromLearningProgressRows, fromReadinessSnapshotRows, fromResumeRow, fromSkillEvidenceRow, fromSkillDefinitionRows, fromTechnologyRoleRows, toAssessmentRpc, toProfileRpc, toResumeRow, toSkillEvidenceRow } from "./mappers";

type Client = SupabaseClient;
type QueryResult = { data: unknown; error: unknown | null };

async function value(query: PromiseLike<QueryResult>, message: string): Promise<unknown> {
  const response = await query;
  if (response.error) throw new Error(message);
  return response.data;
}

function grouped(rows: DbRow[], keyName: string, valueName: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const row of rows) {
    const key = String(row[keyName]);
    result.set(key, [...(result.get(key) ?? []), String(row[valueName])]);
  }
  return result;
}

function dbRow(value: unknown): DbRow {
  return asRow(value);
}

type DbRow = Record<string, unknown>;

export type PersistenceRepositories = {
  profiles: CandidateProfileRepository;
  evidence: CandidateEvidenceRepository;
  projects: CandidateProjectRepository;
  resumes: ResumeRepository;
  jobDescriptions: JobDescriptionRepository;
  courseCatalog: CourseCatalogRepository;
  technologyRoles: TechnologyRoleRepository;
  skillTaxonomy: SkillTaxonomyRepository;
  knowledgeContent: KnowledgeContentRepository;
  learningProgress: LearningProgressRepository;
  readiness: ReadinessRepository;
  candidateData: CandidateDataDeletionRepository;
};

export function createPersistenceRepositories(client: Client): PersistenceRepositories {
  const candidateProfiles: CandidateProfileRepository = {
    async findOwned(ownerId, candidateId) {
      const profile = await value(client.from("candidate_profiles").select("*").eq("id", candidateId).eq("owner_id", ownerId).maybeSingle(), "Could not read candidate profile.");
      if (profile === null) return null;
      const [experiences, interests, evidence] = await Promise.all([
        value(client.from("candidate_experiences").select("*").eq("candidate_id", candidateId).eq("owner_id", ownerId), "Could not read candidate experience."),
        value(client.from("candidate_career_interests").select("*").eq("candidate_id", candidateId).eq("owner_id", ownerId), "Could not read career interests."),
        value(client.from("candidate_experience_evidence").select("*").eq("candidate_id", candidateId).eq("owner_id", ownerId), "Could not read experience evidence links."),
      ]);
      return fromCandidateProfileRows(profile, experiences, interests, evidence);
    },
    async saveOwned(ownerId, profile) {
      const valid = parseCandidateProfile(profile);
      if (!valid.success || valid.data.ownerId !== ownerId) throw new Error("Candidate profile validation failed.");
      await value(client.rpc("save_candidate_profile", { p_profile: toProfileRpc(valid.data) }), "Could not save candidate profile.");
    },
  };

  const candidateEvidence: CandidateEvidenceRepository = {
    async listOwned(ownerId, candidateId) {
      const [evidenceRows, assessmentRows, links] = await Promise.all([
        value(client.from("skill_evidence").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).order("recorded_at", { ascending: false }), "Could not read skill evidence."),
        value(client.from("skill_assessments").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).order("assessed_at", { ascending: false }), "Could not read skill assessments."),
        value(client.from("skill_assessment_evidence").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId), "Could not read assessment evidence links."),
      ]);
      const evidenceIdsByAssessment = grouped(asRows(links), "assessment_id", "evidence_id");
      const evidence = asRows(evidenceRows).map(fromSkillEvidenceRow);
      const assessments = asRows(assessmentRows).map((row) => {
        const parsed = parseSkillAssessment({
          id: row.id, candidateId: row.candidate_id, skillId: row.skill_id, assessmentType: row.assessment_type,
          ...(row.rubric_id ? { rubricId: row.rubric_id } : {}), outcome: row.outcome,
          ...(row.proficiency ? { proficiency: row.proficiency } : {}), evidenceIds: evidenceIdsByAssessment.get(String(row.id)) ?? [], assessedAt: row.assessed_at,
        });
        if (!parsed.success) throw new Error("Persisted assessment failed domain validation.");
        return parsed.data;
      });
      return { evidence, assessments };
    },
    async saveEvidence(ownerId, evidence) {
      const valid = parseSkillEvidence(evidence);
      if (!valid.success || ["assessed", "verified"].includes(valid.data.state)) throw new Error("Only unverified or evidenced candidate claims can be saved here.");
      await value(client.from("skill_evidence").upsert(toSkillEvidenceRow(ownerId, valid.data), { onConflict: "id" }), "Could not save skill evidence.");
    },
    async saveAssessment(ownerId, assessment) {
      const valid = toAssessmentRpc(assessment);
      if (valid.assessmentType !== "self_assessment") throw new Error("Only self-assessments can be saved in this milestone.");
      await value(client.rpc("save_skill_assessment", { p_assessment: valid }), "Could not save self-assessment.");
    },
  };

  const candidateProjects: CandidateProjectRepository = {
    async listOwned(ownerId, candidateId) {
      const projectRows = asRows(await value(client.from("candidate_projects").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).order("created_at", { ascending: false }), "Could not read candidate projects."));
      if (!projectRows.length) return [];
      const ids = projectRows.map((row) => String(row.id));
      const [skills, evidence] = await Promise.all([
        value(client.from("candidate_project_skills").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).in("project_id", ids), "Could not read project skills."),
        value(client.from("candidate_project_evidence").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).in("project_id", ids), "Could not read project evidence."),
      ]);
      const skillRows = asRows(skills);
      const evidenceRows = asRows(evidence);
      return projectRows.map((row) => fromCandidateProjectRows(row, skillRows.filter((item) => item.project_id === row.id), evidenceRows.filter((item) => item.project_id === row.id)));
    },
    async saveOwned(ownerId, project) {
      const valid = parseCandidateProject(project);
      if (!valid.success || valid.data.ownerId !== ownerId) throw new Error("Candidate project validation failed.");
      await value(client.rpc("save_candidate_project", { p_project: valid.data }), "Could not save candidate project.");
    },
  };

  const resumes: ResumeRepository = {
    async listOwned(ownerId, candidateId) {
      return asRows(await value(client.from("resumes").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).order("created_at", { ascending: false }), "Could not read resume metadata.")).map(fromResumeRow);
    },
    async saveOwned(ownerId, resume) {
      const valid = parseResumeRecord(resume);
      if (!valid.success || valid.data.ownerId !== ownerId) throw new Error("Resume metadata validation failed.");
      await value(client.from("resumes").upsert(toResumeRow(valid.data), { onConflict: "id" }), "Could not save resume metadata.");
    },
  };

  const jobDescriptions: JobDescriptionRepository = {
    async listOwned(ownerId, candidateId) {
      const records = asRows(await value(client.from("job_descriptions").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).order("created_at", { ascending: false }), "Could not read job descriptions."));
      if (!records.length) return [];
      const competencies = asRows(await value(client.from("job_description_competencies").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).in("job_description_id", records.map((row) => String(row.id))), "Could not read job description competencies."));
      return records.map((row) => fromJobDescriptionRows(row, competencies.filter((item) => item.job_description_id === row.id)));
    },
    async saveOwned(ownerId, description) {
      const valid = parseJobDescription(description);
      if (!valid.success || valid.data.ownerId !== ownerId) throw new Error("Job description validation failed.");
      await value(client.rpc("save_job_description", { p_description: valid.data }), "Could not save job description.");
    },
  };

  const courseCatalog: CourseCatalogRepository = {
    async findApprovedAvailable() {
      const versions = asRows(await value(client.from("course_versions").select("*").eq("status", "approved").eq("available", true), "Could not read approved course catalog."));
      if (!versions.length) return [];
      const courseIds = [...new Set(versions.map((row) => String(row.course_id)))];
      const names = ["course_modules", "course_learning_outcomes", "course_outcome_skills", "course_module_outcomes", "course_skills", "course_skill_modules", "course_prerequisites", "course_projects", "course_project_outcomes", "course_role_mappings", "course_role_mapping_skills"];
      const children = await Promise.all(names.map((name) => value(client.from(name).select("*").in("course_id", courseIds), "Could not read course curriculum.")));
      const byTable = Object.fromEntries(names.map((name, index) => [name, asRows(children[index])]));
      return versions.map((version) => {
        const course = fromCourseRows(version, {
        modules: byTable.course_modules, outcomes: byTable.course_learning_outcomes, outcomeSkills: byTable.course_outcome_skills,
        moduleOutcomes: byTable.course_module_outcomes, skills: byTable.course_skills, skillModules: byTable.course_skill_modules,
        prerequisites: byTable.course_prerequisites, projects: byTable.course_projects, projectOutcomes: byTable.course_project_outcomes,
        roleMappings: byTable.course_role_mappings, roleMappingSkills: byTable.course_role_mapping_skills,
        });
        const valid = parseCourseRecord(course);
        if (!valid.success) throw new Error("Persisted course failed domain validation.");
        return valid.data;
      });
    },
    async findCatalogRevision() {
      const [roles, skills, courses, content] = await Promise.all([
        value(client.from("technology_role_versions").select("role_id,version").eq("status", "approved"), "Could not read role catalog revision."),
        value(client.from("skill_versions").select("skill_id,version").eq("status", "approved"), "Could not read skill catalog revision."),
        value(client.from("course_versions").select("course_id,version").eq("status", "approved").eq("available", true), "Could not read course catalog revision."),
        value(client.from("knowledge_content_versions").select("content_id,version").eq("status", "approved"), "Could not read knowledge catalog revision."),
      ]);
      const input = [roles, skills, courses, content].map((rows) => asRows(rows).map((row) => Object.values(row).join(":")).sort());
      return createHash("sha256").update(JSON.stringify(input) ?? "").digest("hex");
    },
  };

  const technologyRoles: TechnologyRoleRepository = {
    async findApprovedById(roleId) {
      const version = await value(client.from("technology_role_versions").select("*").eq("role_id", roleId).eq("status", "approved").order("version", { ascending: false }).limit(1).maybeSingle(), "Could not read technology role.");
      if (!version) return null;
      const [identity, competencies] = await Promise.all([
        value(client.from("technology_roles").select("*").eq("id", roleId).maybeSingle(), "Could not read technology role identity."),
        value(client.from("technology_role_competencies").select("*").eq("role_id", roleId).eq("role_version", Number(dbRow(version).version)), "Could not read role competencies."),
      ]);
      return identity ? fromTechnologyRoleRows(identity, version, competencies) : null;
    },
  };

  const skillTaxonomy: SkillTaxonomyRepository = {
    async findApprovedByIds(skillIds) {
      if (!skillIds.length) return [];
      const [identities, versions] = await Promise.all([
        value(client.from("skills").select("*").in("id", skillIds), "Could not read skill identities."),
        value(client.from("skill_versions").select("*").in("skill_id", skillIds).eq("status", "approved"), "Could not read approved skill definitions."),
      ]);
      const identityById = new Map(asRows(identities).map((row) => [String(row.id), row]));
      return asRows(versions).filter((row) => identityById.has(String(row.skill_id))).map((row) => fromSkillDefinitionRows(identityById.get(String(row.skill_id)), row));
    },
    async findTaxonomyRevision() {
      const [roles, skills] = await Promise.all([
        value(client.from("technology_role_versions").select("role_id,version").eq("status", "approved"), "Could not read role taxonomy revision."),
        value(client.from("skill_versions").select("skill_id,version").eq("status", "approved"), "Could not read skill taxonomy revision."),
      ]);
      return createHash("sha256").update(JSON.stringify([roles, skills]) ?? "").digest("hex");
    },
  };

  const knowledgeContent: KnowledgeContentRepository = {
    async findApproved(kind) {
      let query = client.from("knowledge_content_versions").select("*").eq("status", "approved");
      if (kind) query = query.eq("kind", kind);
      const versions = asRows(await value(query, "Could not read approved knowledge content."));
      if (!versions.length) return [];
      const ids = [...new Set(versions.map((row) => String(row.content_id)))];
      const [identities, roleLinks, skillLinks] = await Promise.all([
        value(client.from("knowledge_content").select("*").in("id", ids), "Could not read content identities."),
        value(client.from("knowledge_content_roles").select("*").in("content_id", ids), "Could not read content role mappings."),
        value(client.from("knowledge_content_skills").select("*").in("content_id", ids), "Could not read content skill mappings."),
      ]);
      const identityById = new Map(asRows(identities).map((row) => [String(row.id), row]));
      return versions.filter((version) => identityById.has(String(version.content_id))).map((version) => fromKnowledgeContentRows(
        identityById.get(String(version.content_id)), version,
        asRows(roleLinks).filter((row) => row.content_id === version.content_id && row.content_version === version.version),
        asRows(skillLinks).filter((row) => row.content_id === version.content_id && row.content_version === version.version),
      ));
    },
    async findContentRevision() {
      const versions = await value(client.from("knowledge_content_versions").select("content_id,version").eq("status", "approved"), "Could not read content revision.");
      return createHash("sha256").update(JSON.stringify(asRows(versions).map((row) => `${row.content_id}:${row.version}`).sort()) ?? "").digest("hex");
    },
  };

  const learningProgress: LearningProgressRepository = {
    async listOwned(ownerId, candidateId) {
      const progress = asRows(await value(client.from("learning_progress").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).order("updated_at", { ascending: false }), "Could not read learning progress."));
      if (!progress.length) return [];
      const ids = progress.map((row) => String(row.id));
      const [milestones, evidence] = await Promise.all([
        value(client.from("learning_milestones").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).in("progress_id", ids), "Could not read learning milestones."),
        value(client.from("learning_milestone_evidence").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).in("progress_id", ids), "Could not read milestone evidence."),
      ]);
      return progress.map((row) => parseLearningProgress(fromLearningProgressRows(row, asRows(milestones).filter((item) => item.progress_id === row.id), asRows(evidence).filter((item) => item.progress_id === row.id))).success
        ? fromLearningProgressRows(row, asRows(milestones).filter((item) => item.progress_id === row.id), asRows(evidence).filter((item) => item.progress_id === row.id))
        : (() => { throw new Error("Persisted learning progress failed domain validation."); })());
    },
    async saveOwned(ownerId, progress) {
      const valid = parseLearningProgress(progress);
      if (!valid.success || valid.data.status === "completed") throw new Error("Only interested or in-progress records can be written before a completion verification flow exists.");
      await value(client.rpc("save_learning_progress", { p_progress: valid.data }), "Could not save learning progress.");
    },
  };

  const readiness: ReadinessRepository = {
    async listOwned(ownerId, candidateId) {
      const snapshots = asRows(await value(client.from("readiness_snapshots").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).order("assessed_at", { ascending: false }), "Could not read readiness snapshots."));
      if (!snapshots.length) return [];
      const gaps = asRows(await value(client.from("readiness_snapshot_gaps").select("*").eq("owner_id", ownerId).eq("candidate_id", candidateId).in("snapshot_id", snapshots.map((row) => String(row.id))), "Could not read readiness gaps."));
      return snapshots.map((row) => fromReadinessSnapshotRows(row, gaps.filter((gap) => gap.snapshot_id === row.id)));
    },
    async saveOwned(ownerId, snapshot) {
      const valid = parseReadinessSnapshot(snapshot);
      if (!valid.success) throw new Error("Readiness snapshot validation failed.");
      await value(client.rpc("save_readiness_snapshot", { p_snapshot: valid.data }), "Could not save readiness snapshot.");
    },
  };

  const candidateDataDeletion: CandidateDataDeletionRepository = {
    async deleteCandidateData(candidateId) {
      const removed = await value(client.rpc("delete_candidate_data", { p_candidate_id: candidateId }), "Could not delete candidate data.");
      return removed === true;
    },
  };

  return {
    profiles: candidateProfiles, evidence: candidateEvidence, projects: candidateProjects, resumes, jobDescriptions,
    courseCatalog, technologyRoles, skillTaxonomy, knowledgeContent, learningProgress, readiness, candidateData: candidateDataDeletion,
  };
}
