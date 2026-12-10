import type { CandidateProfile, CandidateProject, CourseRecord, JobDescription, KnowledgeContent, LearningProgress, ReadinessSnapshot, ResumeRecord, SkillAssessment, SkillDefinition, SkillEvidence, TechnologyRole } from "../../../domain/contracts";
import { parseCandidateProfile, parseCandidateProject, parseCourseRecord, parseJobDescription, parseKnowledgeContent, parseLearningProgress, parseReadinessSnapshot, parseResumeRecord, parseSkillAssessment, parseSkillDefinition, parseSkillEvidence, parseTechnologyRole } from "../../../domain/validation";

export type DbRow = Record<string, unknown>;

export function asRow(value: unknown): DbRow {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Unexpected database row shape.");
  return value as DbRow;
}

export function asRows(value: unknown): DbRow[] {
  if (!Array.isArray(value)) throw new Error("Unexpected database result shape.");
  return value.map(asRow);
}

function validated<T>(value: unknown, parse: (input: unknown) => { success: true; data: T } | { success: false; issues: unknown[] }): T {
  const result = parse(value);
  if (!result.success) throw new Error("Persisted record failed domain validation.");
  return result.data;
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function toProfileRpc(profile: CandidateProfile): CandidateProfile {
  return validated(profile, parseCandidateProfile);
}

export function fromCandidateProfileRows(profileInput: unknown, experiencesInput: unknown, interestsInput: unknown, experienceEvidenceInput: unknown): CandidateProfile {
  const profile = asRow(profileInput);
  const evidenceByExperience = new Map<string, string[]>();
  for (const row of asRows(experienceEvidenceInput)) {
    const key = String(row.experience_id);
    evidenceByExperience.set(key, [...(evidenceByExperience.get(key) ?? []), String(row.evidence_id)]);
  }
  const value: CandidateProfile = {
    id: String(profile.id), ownerId: String(profile.owner_id), schemaVersion: 1,
    ...(optionalString(profile.display_name) ? { displayName: String(profile.display_name) } : {}),
    experiences: asRows(experiencesInput).map((row) => ({
      id: String(row.id), title: String(row.title), ...(optionalString(row.organization) ? { organization: String(row.organization) } : {}),
      ...(optionalString(row.industry) ? { industry: String(row.industry) } : {}), ...(optionalString(row.description) ? { description: String(row.description) } : {}),
      evidenceIds: evidenceByExperience.get(String(row.id)) ?? [],
    })),
    careerInterests: asRows(interestsInput).map((row) => ({ technologyRoleId: String(row.role_id), priority: Number(row.priority) })),
    createdAt: String(profile.created_at), updatedAt: String(profile.updated_at),
  };
  return validated(value, parseCandidateProfile);
}

export function toSkillEvidenceRow(ownerId: string, evidence: SkillEvidence): DbRow {
  const valid = validated(evidence, parseSkillEvidence);
  const sourceColumns: Record<SkillEvidence["sourceType"], string> = {
    self_report: "", resume: "resume_id", work_experience: "experience_id", project: "project_id", assessment: "assessment_id", coursework: "learning_progress_id",
  };
  const row: DbRow = {
    id: valid.id, candidate_id: valid.candidateId, owner_id: ownerId, skill_id: valid.skillId, source_type: valid.sourceType,
    resume_id: null, experience_id: null, project_id: null, assessment_id: null, learning_progress_id: null,
    state: valid.state, proficiency: valid.proficiency ?? null, verified_by: valid.verifiedBy ?? null, recorded_at: valid.recordedAt,
  };
  const sourceColumn = sourceColumns[valid.sourceType];
  if (sourceColumn) row[sourceColumn] = valid.sourceId;
  return row;
}

export function fromSkillEvidenceRow(input: unknown): SkillEvidence {
  const row = asRow(input);
  const sourceColumn: Record<Exclude<SkillEvidence["sourceType"], "self_report">, string> = {
    resume: "resume_id", work_experience: "experience_id", project: "project_id", assessment: "assessment_id", coursework: "learning_progress_id",
  };
  const sourceType = String(row.source_type) as SkillEvidence["sourceType"];
  const sourceId = sourceType === "self_report" ? undefined : String(row[sourceColumn[sourceType as Exclude<SkillEvidence["sourceType"], "self_report">]]);
  return validated({
    id: String(row.id), candidateId: String(row.candidate_id), skillId: String(row.skill_id), sourceType, ...(sourceId ? { sourceId } : {}),
    state: row.state, ...(optionalString(row.proficiency) ? { proficiency: row.proficiency } : {}),
    ...(optionalString(row.verified_by) ? { verifiedBy: row.verified_by } : {}), recordedAt: String(row.recorded_at),
  }, parseSkillEvidence);
}

export function toResumeRow(resume: ResumeRecord): DbRow {
  const valid = validated(resume, parseResumeRecord);
  return { id: valid.id, candidate_id: valid.candidateId, owner_id: valid.ownerId, title: valid.title, private_object_key: valid.privateObjectKey, media_type: valid.mediaType };
}

export function fromResumeRow(input: unknown): ResumeRecord {
  const row = asRow(input);
  return validated({ id: row.id, candidateId: row.candidate_id, ownerId: row.owner_id, title: row.title, privateObjectKey: row.private_object_key, mediaType: row.media_type, createdAt: row.created_at, updatedAt: row.updated_at }, parseResumeRecord);
}

export function fromJobDescriptionRows(descriptionInput: unknown, competencyInput: unknown): JobDescription {
  const row = asRow(descriptionInput);
  return validated({
    id: row.id, candidateId: row.candidate_id, ownerId: row.owner_id, title: row.title,
    ...(optionalString(row.company) ? { company: row.company } : {}), ...(optionalString(row.target_role_id) ? { targetTechnologyRoleId: row.target_role_id } : {}),
    requiredCompetencies: asRows(competencyInput).map((item) => ({ skillId: String(item.skill_id), minimumLevel: item.minimum_level, importance: item.importance })),
    ...(optionalString(row.source_text) ? { sourceText: row.source_text } : {}), createdAt: row.created_at,
  }, parseJobDescription);
}

export function fromCandidateProjectRows(projectInput: unknown, skillInput: unknown, evidenceInput: unknown): CandidateProject {
  const row = asRow(projectInput);
  return validated({
    id: row.id, candidateId: row.candidate_id, ownerId: row.owner_id, title: row.title, description: row.description,
    skillIds: asRows(skillInput).map((item) => String(item.skill_id)), evidenceIds: asRows(evidenceInput).map((item) => String(item.evidence_id)),
    ...(optionalString(row.course_id) ? { courseId: row.course_id } : {}), createdAt: row.created_at,
  }, parseCandidateProject);
}

export function fromLearningProgressRows(progressInput: unknown, milestoneInput: unknown, evidenceInput: unknown): LearningProgress {
  const row = asRow(progressInput);
  const evidenceByMilestone = new Map<string, string[]>();
  for (const item of asRows(evidenceInput)) {
    const key = String(item.milestone_id);
    evidenceByMilestone.set(key, [...(evidenceByMilestone.get(key) ?? []), String(item.evidence_id)]);
  }
  return validated({
    id: row.id, candidateId: row.candidate_id, courseId: row.course_id, courseVersion: row.course_version, status: row.status,
    milestones: asRows(milestoneInput).map((item) => ({ id: String(item.id), completedAt: String(item.completed_at), evidenceIds: evidenceByMilestone.get(String(item.id)) ?? [] })),
    createdAt: row.created_at, updatedAt: row.updated_at,
  }, parseLearningProgress);
}

export function fromReadinessSnapshotRows(snapshotInput: unknown, gapInput: unknown): ReadinessSnapshot {
  const row = asRow(snapshotInput);
  return validated({
    id: row.id, candidateId: row.candidate_id,
    ...(optionalString(row.target_role_id) ? { targetTechnologyRoleId: row.target_role_id } : {}),
    ...(optionalString(row.job_description_id) ? { jobDescriptionId: row.job_description_id } : {}),
    catalogRevision: row.catalog_revision, assessedAt: row.assessed_at,
    gaps: asRows(gapInput).map((item) => ({
      skillId: String(item.skill_id), requiredLevel: item.required_level, classification: item.classification,
      resumeEvidencePresent: item.resume_evidence_present, ...(optionalString(item.current_level) ? { currentLevel: item.current_level } : {}),
    })),
  }, parseReadinessSnapshot);
}

export function toAssessmentRpc(assessment: SkillAssessment): SkillAssessment {
  return validated(assessment, parseSkillAssessment);
}

export function fromTechnologyRoleRows(identityInput: unknown, versionInput: unknown, competencyInput: unknown): TechnologyRole {
  const identity = asRow(identityInput);
  const version = asRow(versionInput);
  return validated({
    id: identity.id, name: version.name, description: version.description,
    requiredCompetencies: asRows(competencyInput).map((item) => ({ skillId: String(item.skill_id), minimumLevel: item.minimum_level, importance: item.importance })),
    status: version.status, sourceReference: version.source_reference, authoredBy: version.authored_by,
    ...(optionalString(version.reviewed_by) ? { reviewedBy: version.reviewed_by } : {}), ...(optionalString(version.reviewed_at) ? { reviewedAt: version.reviewed_at } : {}), version: Number(version.version),
  }, parseTechnologyRole);
}

export function fromSkillDefinitionRows(identityInput: unknown, versionInput: unknown): SkillDefinition {
  const identity = asRow(identityInput);
  const version = asRow(versionInput);
  return validated({
    id: identity.id, name: version.name, description: version.description, category: version.category,
    status: version.status, sourceReference: version.source_reference, authoredBy: version.authored_by,
    ...(optionalString(version.reviewed_by) ? { reviewedBy: version.reviewed_by } : {}), ...(optionalString(version.reviewed_at) ? { reviewedAt: version.reviewed_at } : {}), version: Number(version.version),
  }, parseSkillDefinition);
}

export function fromKnowledgeContentRows(identityInput: unknown, versionInput: unknown, roleInput: unknown, skillInput: unknown): KnowledgeContent {
  const identity = asRow(identityInput);
  const version = asRow(versionInput);
  return validated({
    id: identity.id, kind: version.kind, title: version.title, description: version.description, content: version.content,
    technologyRoleIds: asRows(roleInput).map((item) => String(item.role_id)), skillIds: asRows(skillInput).map((item) => String(item.skill_id)),
    status: version.status, version: Number(version.version), sourceReference: version.source_reference, authoredBy: version.authored_by,
    ...(optionalString(version.reviewed_by) ? { reviewedBy: version.reviewed_by } : {}), ...(optionalString(version.reviewed_at) ? { reviewedAt: version.reviewed_at } : {}),
  }, parseKnowledgeContent);
}

export type CourseRows = {
  modules: unknown[]; outcomes: unknown[]; outcomeSkills: unknown[]; moduleOutcomes: unknown[]; skills: unknown[];
  skillModules: unknown[]; prerequisites: unknown[]; projects: unknown[]; projectOutcomes: unknown[];
  roleMappings: unknown[]; roleMappingSkills: unknown[];
};

export function fromCourseRows(versionInput: unknown, rows: CourseRows): CourseRecord {
  const version = asRow(versionInput);
  const courseId = String(version.course_id);
  const courseVersion = Number(version.version);
  const belongs = (row: DbRow) => String(row.course_id) === courseId && Number(row.course_version) === courseVersion;
  const modules = asRows(rows.modules).filter(belongs);
  const outcomes = asRows(rows.outcomes).filter(belongs);
  const projects = asRows(rows.projects).filter(belongs);
  const roleMappings = asRows(rows.roleMappings).filter(belongs);
  const outcomeSkills = asRows(rows.outcomeSkills).filter(belongs);
  const moduleOutcomes = asRows(rows.moduleOutcomes).filter(belongs);
  const projectOutcomes = asRows(rows.projectOutcomes).filter(belongs);
  const skills = asRows(rows.skills).filter(belongs);
  const skillModules = asRows(rows.skillModules).filter(belongs);
  const prerequisites = asRows(rows.prerequisites).filter(belongs);
  const mappingSkills = asRows(rows.roleMappingSkills).filter(belongs);
  const value: CourseRecord = {
    id: courseId, name: String(version.name), description: String(version.description), officialPageUrl: String(version.official_page_url),
    status: version.status as CourseRecord["status"], available: Boolean(version.available), sourceReference: String(version.source_reference),
    authoredBy: String(version.authored_by), ...(optionalString(version.reviewed_by) ? { reviewedBy: String(version.reviewed_by) } : {}),
    ...(optionalString(version.reviewed_at) ? { reviewedAt: String(version.reviewed_at) } : {}),
    targetLearnerLevel: version.target_learner_level as CourseRecord["targetLearnerLevel"],
    prerequisites: prerequisites.map((item) => ({ skillId: String(item.skill_id), minimumLevel: item.minimum_level as CourseRecord["targetLearnerLevel"] })),
    modules: modules.map((module) => ({ id: String(module.id), title: String(module.title), learningOutcomeIds: moduleOutcomes.filter((join) => join.module_id === module.id).map((join) => String(join.outcome_id)) })),
    learningOutcomes: outcomes.map((outcome) => ({
      id: String(outcome.id), description: String(outcome.description), proficiency: outcome.proficiency as CourseRecord["targetLearnerLevel"],
      skillIds: outcomeSkills.filter((join) => join.outcome_id === outcome.id).map((join) => String(join.skill_id)),
    })),
    skillsTaught: skills.map((skill) => ({ skillId: String(skill.skill_id), proficiency: skill.proficiency as CourseRecord["targetLearnerLevel"], moduleIds: skillModules.filter((join) => join.skill_id === skill.skill_id).map((join) => String(join.module_id)) })),
    practicalProjects: projects.map((project) => ({ id: String(project.id), description: String(project.description), outcomeIds: projectOutcomes.filter((join) => join.project_id === project.id).map((join) => String(join.outcome_id)) })),
    assessmentMethods: Array.isArray(version.assessment_methods) ? version.assessment_methods.map(String) : [],
    roleMappings: roleMappings.map((mapping) => ({
      technologyRoleId: String(mapping.role_id), skillIds: mappingSkills.filter((join) => join.role_id === mapping.role_id).map((join) => String(join.skill_id)),
      approvedBy: String(mapping.approved_by), approvedAt: String(mapping.approved_at),
    })), version: courseVersion,
  };
  return validated(value, parseCourseRecord);
}
