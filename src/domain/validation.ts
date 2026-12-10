import type { CandidateCertification, CandidateEducation, CandidateProfile, CandidateProject, CourseRecord, JobDescription, JobDescriptionDraft, KnowledgeContent, LearningProgress, ReadinessSnapshot, ResumeDraft, ResumeRecord, SkillAssessment, SkillDefinition, SkillEvidence, TechnologyRole } from "./contracts";

export type ValidationIssue = { path: string; message: string };
export type ValidationResult<T> = { success: true; data: T } | { success: false; issues: ValidationIssue[] };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function string(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function timestamp(value: unknown): value is string {
  return string(value) && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
}

function partialDate(value: unknown): boolean {
  if (value === undefined) return true;
  if (!record(value)) return false;
  const { year, month } = value;
  return (year === undefined || Number.isInteger(year) && (year as number) >= 1900 && (year as number) <= 2200)
    && (month === undefined || Number.isInteger(month) && (month as number) >= 1 && (month as number) <= 12)
    && (month === undefined || year !== undefined);
}

function dateOrderValid(start: unknown, end: unknown): boolean {
  if (!record(start) || !record(end) || !Number.isInteger(start.year) || !Number.isInteger(end.year)) return true;
  const startMonth = (start.year as number) * 12 + (typeof start.month === "number" ? start.month : 1);
  const endMonth = (end.year as number) * 12 + (typeof end.month === "number" ? end.month : 12);
  return endMonth >= startMonth;
}

function stringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(string);
}

function isLevel(value: unknown): boolean {
  return levels.includes(String(value));
}

function result<T>(value: unknown, checks: Array<[boolean, string, string]>, accept: (value: Record<string, unknown>) => T): ValidationResult<T> {
  if (!record(value)) return { success: false, issues: [{ path: "$", message: "Expected an object." }] };
  const issues = checks.filter(([valid]) => !valid).map(([, path, message]) => ({ path, message }));
  return issues.length ? { success: false, issues } : { success: true, data: accept(value) };
}

const levels = ["awareness", "working", "proficient", "advanced"];

function competencies(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => record(item) && string(item.skillId) && isLevel(item.minimumLevel) && ["required", "preferred"].includes(String(item.importance)));
}

function hasFields<T>(input: unknown, checks: Array<[boolean, string, string]>, accept: (value: Record<string, unknown>) => T): ValidationResult<T> {
  return result(input, checks, accept);
}

export function parseSkillDefinition(input: unknown): ValidationResult<SkillDefinition> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required skill id."], [string(value.name), "name", "Required skill name."],
    [string(value.description), "description", "Required description."], [string(value.category), "category", "Required category."],
    [["draft", "in_review", "approved", "retired"].includes(String(value.status)), "status", "Unsupported catalog status."],
    [string(value.sourceReference), "sourceReference", "Content provenance is required."], [string(value.authoredBy), "authoredBy", "Author identity is required."],
    [value.status !== "approved" || (string(value.reviewedBy) && timestamp(value.reviewedAt)), "reviewedBy", "Approved skills require reviewer identity and review time."],
    [Number.isInteger(value.version) && (value.version as number) > 0, "version", "Version must be a positive integer."],
  ], (parsed) => parsed as unknown as SkillDefinition);
}

export function parseCandidateProject(input: unknown): ValidationResult<CandidateProject> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required project id."], [string(value.candidateId), "candidateId", "Required candidate id."], [string(value.ownerId), "ownerId", "Required owner id."],
    [string(value.title), "title", "Required title."], [string(value.description), "description", "Required description."],
    [stringArray(value.skillIds), "skillIds", "Skill ids must be text values."], [stringArray(value.evidenceIds), "evidenceIds", "Evidence ids must be text values."],
    [value.courseId === undefined || string(value.courseId), "courseId", "Course id must be text."], [timestamp(value.createdAt), "createdAt", "Expected ISO timestamp."],
  ], (parsed) => parsed as unknown as CandidateProject);
}

export function parseKnowledgeContent(input: unknown): ValidationResult<KnowledgeContent> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required content id."],
    [["resume_pattern", "interview_question", "technical_assignment", "assessment_rubric"].includes(String(value.kind)), "kind", "Unsupported content kind."],
    [string(value.title), "title", "Required title."], [string(value.description), "description", "Required description."], [string(value.content), "content", "Required content."],
    [stringArray(value.technologyRoleIds), "technologyRoleIds", "Technology role ids must be text values."], [stringArray(value.skillIds), "skillIds", "Skill ids must be text values."],
    [["draft", "in_review", "approved", "retired"].includes(String(value.status)), "status", "Unsupported content status."],
    [Number.isInteger(value.version) && (value.version as number) > 0, "version", "Version must be a positive integer."],
    [string(value.sourceReference), "sourceReference", "Content provenance is required."], [string(value.authoredBy), "authoredBy", "Author identity is required."],
    [value.status !== "approved" || (string(value.reviewedBy) && timestamp(value.reviewedAt)), "reviewedBy", "Approved content requires reviewer identity and review time."],
  ], (parsed) => parsed as unknown as KnowledgeContent);
}

export function parseCandidateProfile(input: unknown): ValidationResult<CandidateProfile> {
  const value = record(input) ? input : {};
  return result(input, [
    [string(value.id), "id", "Required non-empty id."],
    [string(value.ownerId), "ownerId", "Required owner id."],
    [value.schemaVersion === 1, "schemaVersion", "Unsupported schema version."],
    [Array.isArray(value.experiences) && value.experiences.every((experience) => record(experience) && string(experience.id) && string(experience.title) && (experience.organization === undefined || typeof experience.organization === "string") && (experience.industry === undefined || typeof experience.industry === "string") && (experience.description === undefined || typeof experience.description === "string") && stringArray(experience.evidenceIds) && partialDate(experience.startDate) && partialDate(experience.endDate) && (experience.isCurrent === undefined || typeof experience.isCurrent === "boolean") && !(experience.isCurrent === true && experience.endDate !== undefined) && dateOrderValid(experience.startDate, experience.endDate)), "experiences", "Each experience requires an id, title, evidence ids, valid partial dates, and current-status details."],
    [Array.isArray(value.careerInterests) && value.careerInterests.every((interest) => record(interest) && string(interest.technologyRoleId) && Number.isInteger(interest.priority) && (interest.priority as number) > 0), "careerInterests", "Interests must reference technology role ids with positive integer priority."],
    [value.displayName === undefined || typeof value.displayName === "string", "displayName", "Display name must be text."],
    [timestamp(value.createdAt), "createdAt", "Expected ISO timestamp."],
    [timestamp(value.updatedAt), "updatedAt", "Expected ISO timestamp."],
  ], (value) => value as unknown as CandidateProfile);
}

export function parseCandidateEducation(input: unknown): ValidationResult<CandidateEducation> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required education id."], [string(value.candidateId), "candidateId", "Required candidate id."],
    [value.institution === undefined || typeof value.institution === "string", "institution", "Institution must be text."],
    [value.qualification === undefined || typeof value.qualification === "string", "qualification", "Qualification must be text."],
    [value.fieldOfStudy === undefined || typeof value.fieldOfStudy === "string", "fieldOfStudy", "Field of study must be text."],
    [string(value.institution) || string(value.qualification) || string(value.fieldOfStudy), "qualification", "Provide at least an institution, qualification, or field of study."],
    [partialDate(value.startDate) && partialDate(value.endDate) && dateOrderValid(value.startDate, value.endDate), "startDate", "Education dates must be valid month/year dates in chronological order."],
  ], (parsed) => parsed as unknown as CandidateEducation);
}

export function parseCandidateCertification(input: unknown): ValidationResult<CandidateCertification> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required certification id."], [string(value.candidateId), "candidateId", "Required candidate id."],
    [string(value.name), "name", "Required certification name."], [value.issuer === undefined || typeof value.issuer === "string", "issuer", "Issuer must be text."],
    [partialDate(value.issuedAt), "issuedAt", "Issue date must be a valid month/year date."], [value.sourceReference === undefined || string(value.sourceReference), "sourceReference", "Source reference must be non-empty text."],
  ], (parsed) => parsed as unknown as CandidateCertification);
}

export function parseTechnologyRole(input: unknown): ValidationResult<TechnologyRole> {
  const value = record(input) ? input : {};
  return result(input, [
    [string(value.id), "id", "Required role id."], [string(value.name), "name", "Required role name."], [string(value.description), "description", "Required description."],
    [["draft", "in_review", "approved", "retired"].includes(String(value.status)), "status", "Unsupported catalog status."],
    [string(value.sourceReference), "sourceReference", "Content provenance is required."], [string(value.authoredBy), "authoredBy", "Author identity is required."],
    [value.status !== "approved" || (string(value.reviewedBy) && timestamp(value.reviewedAt)), "reviewedBy", "Approved roles require reviewer identity and review time."],
    [Number.isInteger(value.version) && (value.version as number) > 0, "version", "Version must be a positive integer."],
    [competencies(value.requiredCompetencies), "requiredCompetencies", "Each competency requires a skill id, level, and importance."],
  ], (parsed) => parsed as unknown as TechnologyRole);
}

export function parseSkillEvidence(input: unknown): ValidationResult<SkillEvidence> {
  const value = record(input) ? input : {};
  return result(input, [
    [string(value.id), "id", "Required evidence id."],
    [string(value.candidateId), "candidateId", "Required candidate id."],
    [string(value.skillId), "skillId", "Required skill id."],
    [["self_report", "resume", "work_experience", "project", "assessment", "coursework"].includes(String(value.sourceType)), "sourceType", "Unsupported evidence source."],
    [value.sourceType === "self_report" ? value.sourceId === undefined : string(value.sourceId), "sourceId", "Non-self-report evidence must identify its source; self-reports must not name one."],
    [["unverified", "evidenced", "assessed", "verified"].includes(String(value.state)), "state", "Unsupported evidence state."],
    [value.proficiency === undefined || isLevel(value.proficiency), "proficiency", "Unsupported proficiency level."],
    [value.state !== "assessed" || isLevel(value.proficiency), "proficiency", "Assessed evidence requires a proficiency level."],
    [value.state !== "verified" || string(value.verifiedBy), "verifiedBy", "Verified evidence requires reviewer identity."],
    [value.state !== "verified" || (string(value.verificationId) && timestamp(value.verifiedAt)), "verificationId", "Verified evidence requires a verification record and timestamp."],
    [value.state === "verified" || (value.verificationId === undefined && value.verifiedAt === undefined), "verificationId", "Unverified evidence cannot carry verification metadata."],
    [timestamp(value.recordedAt), "recordedAt", "Expected ISO timestamp."],
  ], (recordValue) => recordValue as unknown as SkillEvidence);
}

export function parseCourseRecord(input: unknown): ValidationResult<CourseRecord> {
  const value = record(input) ? input : {};
  return result(input, [
    [string(value.id), "id", "Required course id."],
    [string(value.name), "name", "Required course name."],
    [string(value.description), "description", "Required description."],
    [typeof value.officialPageUrl === "string" && (() => { try { return new URL(value.officialPageUrl).protocol === "https:"; } catch { return false; } })(), "officialPageUrl", "Official course page must be an HTTPS URL."],
    [["draft", "in_review", "approved", "retired"].includes(String(value.status)), "status", "Unsupported catalog status."],
    [typeof value.available === "boolean", "available", "Availability must be explicit."],
    [string(value.sourceReference), "sourceReference", "Content provenance is required."], [string(value.authoredBy), "authoredBy", "Author identity is required."],
    [value.status !== "approved" || (string(value.reviewedBy) && timestamp(value.reviewedAt)), "reviewedBy", "Approved courses require reviewer identity and review time."],
    [isLevel(value.targetLearnerLevel), "targetLearnerLevel", "Unsupported learner level."],
    [Array.isArray(value.prerequisites) && value.prerequisites.every((item) => record(item) && string(item.skillId) && isLevel(item.minimumLevel)), "prerequisites", "Each prerequisite requires a skill id and minimum level."],
    [Array.isArray(value.modules) && value.modules.every((item) => record(item) && string(item.id) && string(item.title) && stringArray(item.learningOutcomeIds)), "modules", "Each module requires an id, title, and learning outcome ids."],
    [Array.isArray(value.learningOutcomes) && value.learningOutcomes.every((item) => record(item) && string(item.id) && string(item.description) && stringArray(item.skillIds) && isLevel(item.proficiency)), "learningOutcomes", "Each outcome requires an id, description, skills, and proficiency."],
    [Array.isArray(value.skillsTaught) && value.skillsTaught.every((item) => record(item) && string(item.skillId) && isLevel(item.proficiency) && stringArray(item.moduleIds)), "skillsTaught", "Each taught skill requires a level and module mapping."],
    [Array.isArray(value.practicalProjects) && value.practicalProjects.every((item) => record(item) && string(item.id) && string(item.description) && stringArray(item.outcomeIds)), "practicalProjects", "Each project requires an id, description, and outcome mapping."],
    [stringArray(value.assessmentMethods), "assessmentMethods", "Assessment methods must be text values."],
    [Array.isArray(value.roleMappings) && value.roleMappings.every((item) => record(item) && string(item.technologyRoleId) && stringArray(item.skillIds) && item.skillIds.length > 0 && string(item.approvedBy) && timestamp(item.approvedAt)), "roleMappings", "Each role mapping requires technology role, skills, approver, and approval time."],
    [Number.isInteger(value.version) && (value.version as number) > 0, "version", "Version must be a positive integer."],
  ], (recordValue) => recordValue as unknown as CourseRecord);
}

export function parseSkillAssessment(input: unknown): ValidationResult<SkillAssessment> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required assessment id."], [string(value.candidateId), "candidateId", "Required candidate id."], [string(value.skillId), "skillId", "Required skill id."],
    [["self_assessment", "assignment", "review"].includes(String(value.assessmentType)), "assessmentType", "Unsupported assessment type."],
    [["not_yet_demonstrated", "demonstrated", "inconclusive"].includes(String(value.outcome)), "outcome", "Unsupported assessment outcome."],
    [value.proficiency === undefined || isLevel(value.proficiency), "proficiency", "Unsupported proficiency."],
    [value.outcome !== "demonstrated" || isLevel(value.proficiency), "proficiency", "Demonstrated outcome requires a proficiency level."],
    [value.outcome === "demonstrated" || value.proficiency === undefined, "proficiency", "Only a demonstrated result may carry a proficiency claim."],
    [stringArray(value.evidenceIds), "evidenceIds", "Evidence ids must be text values."], [timestamp(value.assessedAt), "assessedAt", "Expected ISO timestamp."],
  ], (parsed) => parsed as unknown as SkillAssessment);
}

export function parseResumeRecord(input: unknown): ValidationResult<ResumeRecord> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required resume id."], [string(value.candidateId), "candidateId", "Required candidate id."], [string(value.ownerId), "ownerId", "Required owner id."],
    [string(value.title), "title", "Required title."], [string(value.privateObjectKey) && !/^https?:\/\//i.test(String(value.privateObjectKey)), "privateObjectKey", "Expected a private object key, not a URL."],
    [["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(String(value.mediaType)), "mediaType", "Unsupported resume media type."],
    [timestamp(value.createdAt), "createdAt", "Expected ISO timestamp."], [timestamp(value.updatedAt), "updatedAt", "Expected ISO timestamp."],
  ], (parsed) => parsed as unknown as ResumeRecord);
}

export function parseResumeDraft(input: unknown, candidateId?: string, allowedSourceReferences?: ReadonlySet<string>): ValidationResult<ResumeDraft> {
  const value = record(input) ? input : {};
  const allowedKinds = ["contact", "headline", "summary", "education", "experience", "skills", "projects", "certifications", "achievements", "additional"];
  const layouts = ["fresher", "experienced", "career_changer"];
  const claimTypes = ["general", "skill", "numerical_achievement", "experience", "project", "qualification"];
  const authorship = ["candidate_authored", "profile_derived"];
  const sourceKinds = ["candidate_profile", "education", "experience", "project", "skill_evidence", "assessment", "verification", "certification"];
  const refsValid = (() => {
    if (!Array.isArray(value.sections)) return false;
    for (const section of value.sections) {
      if (!record(section) || !Array.isArray(section.claims)) return false;
      for (const claim of section.claims) {
        if (!record(claim) || !Array.isArray(claim.sourceReferences)) return false;
        for (const ref of claim.sourceReferences) {
          if (!record(ref) || !string(ref.candidateId) || ref.candidateId !== value.candidateId || !sourceKinds.includes(String(ref.sourceType)) || !string(ref.sourceId)) return false;
          if (allowedSourceReferences && !allowedSourceReferences.has(`${ref.sourceType}:${ref.sourceId}`)) return false;
        }
      }
    }
    return true;
  })();
  return hasFields(input, [
    [string(value.id), "id", "Required resume draft id."], [string(value.candidateId) && (!candidateId || value.candidateId === candidateId), "candidateId", "Resume draft candidate does not match the active candidate."],
    [string(value.title), "title", "Resume title is required."], [value.targetTechnologyRole === undefined || typeof value.targetTechnologyRole === "string", "targetTechnologyRole", "Target role must be text."],
    [layouts.includes(String(value.layout)), "layout", "Unsupported resume layout."],
    [Array.isArray(value.sections) && value.sections.every((section) => record(section) && string(section.id) && allowedKinds.includes(String(section.kind)) && string(section.title) && Number.isInteger(section.order) && (section.order as number) >= 0 && typeof section.visible === "boolean" && Array.isArray(section.claims) && section.claims.every((claim) => record(claim) && string(claim.id) && typeof claim.text === "string" && claimTypes.includes(String(claim.claimType)) && authorship.includes(String(claim.authorship)) && Array.isArray(claim.sourceReferences) && claim.sourceReferences.every((ref) => record(ref) && string(ref.candidateId) && string(ref.sourceType) && string(ref.sourceId)) && (claim.skillId === undefined || string(claim.skillId)) && partialDate(claim.startDate) && partialDate(claim.endDate) && (claim.isCurrent === undefined || typeof claim.isCurrent === "boolean") && !(claim.isCurrent === true && claim.endDate !== undefined) && dateOrderValid(claim.startDate, claim.endDate))), "sections", "Resume sections or claims contain invalid fields or dates."],
    [Array.isArray(value.sections) && new Set(value.sections.map((section) => record(section) ? section.order : null)).size === value.sections.length && new Set(value.sections.map((section) => record(section) ? section.id : null)).size === value.sections.length && new Set(value.sections.flatMap((section) => record(section) && Array.isArray(section.claims) ? section.claims.map((claim) => record(claim) ? claim.id : null) : [])).size === value.sections.reduce((count, section) => count + (record(section) && Array.isArray(section.claims) ? section.claims.length : 0), 0), "sections.order", "Section order, section ids, and claim ids must be unique; order values must be non-negative."],
    [refsValid, "sections.claims.sourceReferences", "Source references must belong to this candidate and available source records."],
    [timestamp(value.createdAt) && timestamp(value.updatedAt), "updatedAt", "Expected ISO timestamps."], [typeof value.approvedForExport === "boolean", "approvedForExport", "Candidate export approval must be explicit."],
  ], (parsed) => parsed as unknown as ResumeDraft);
}

export function parseJobDescription(input: unknown): ValidationResult<JobDescription> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required job description id."], [string(value.candidateId), "candidateId", "Required candidate id."], [string(value.ownerId), "ownerId", "Required owner id."],
    [string(value.title), "title", "Required title."], [value.company === undefined || typeof value.company === "string", "company", "Company must be text."],
    [value.targetTechnologyRoleId === undefined || string(value.targetTechnologyRoleId), "targetTechnologyRoleId", "Role reference must be text."],
    [competencies(value.requiredCompetencies), "requiredCompetencies", "Each competency requires a skill id, level, and importance."],
    [value.sourceText === undefined || typeof value.sourceText === "string", "sourceText", "Source text must be text."], [timestamp(value.createdAt), "createdAt", "Expected ISO timestamp."],
  ], (parsed) => parsed as unknown as JobDescription);
}

export function parseJobDescriptionDraft(input: unknown, candidateId?: string, approvedSkillIds?: ReadonlySet<string>): ValidationResult<JobDescriptionDraft> {
  const value = record(input) ? input : {};
  const kinds = ["skill", "experience", "education", "certification", "responsibility", "other", "unclassified"];
  const importance = ["required", "preferred", "unspecified"];
  const mapping = ["mapped", "candidate_corrected", "unclassified"];
  const requirementsValid = Array.isArray(value.requirements) && value.requirements.every((item) => {
    if (!record(item) || !string(item.id) || !string(item.phrase) || !record(item.source)) return false;
    const { start, end } = item.source;
    const sourceValid = Number.isInteger(start) && Number.isInteger(end) && (start as number) >= 0 && (end as number) > (start as number)
      && typeof value.sourceText === "string" && (end as number) <= value.sourceText.length && value.sourceText.slice(start as number, end as number) === item.phrase;
    const kindValid = kinds.includes(String(item.kind));
    const mappingValid = mapping.includes(String(item.mappingStatus));
    const skillId = item.mappedSkillId;
    const hasMappedSkill = typeof skillId === "string" && skillId.trim().length > 0;
    const skillMappingValid = hasMappedSkill
      ? item.kind === "skill" && item.mappingStatus !== "unclassified" && (!approvedSkillIds || approvedSkillIds.has(skillId as string))
      : item.mappingStatus === "unclassified";
    return sourceValid && kindValid && importance.includes(String(item.importance)) && mappingValid && skillMappingValid
      && (item.minimumLevel === undefined || isLevel(item.minimumLevel)) && typeof item.candidateReviewed === "boolean";
  });
  return hasFields(input, [
    [string(value.id), "id", "Required session job description id."],
    [string(value.candidateId) && (!candidateId || value.candidateId === candidateId), "candidateId", "Job description belongs to a different candidate session."],
    [value.title === undefined || typeof value.title === "string", "title", "Title must be text."],
    [value.company === undefined || typeof value.company === "string", "company", "Company must be text."],
    [typeof value.sourceText === "string" && value.sourceText.trim().length > 0 && value.sourceText.length <= 50_000, "sourceText", "Paste job description text (50,000 characters maximum)."],
    [requirementsValid && new Set((value.requirements as Array<Record<string, unknown>>).map((item) => item.id)).size === (value.requirements as unknown[]).length, "requirements", "Requirements need unique ids and source spans that match the unchanged source text."],
    [timestamp(value.createdAt) && timestamp(value.updatedAt), "updatedAt", "Expected ISO timestamps."],
    [value.matchingResults === undefined || Array.isArray(value.matchingResults) && value.matchingResults.every((item) => record(item) && string(item.requirementId) && (value.requirements as Array<Record<string, unknown>>).some((requirement) => requirement.id === item.requirementId) && string(item.explanation) && Array.isArray(item.evidence)), "matchingResults", "Matching results must reference an existing requirement."],
    [value.preparationRecommendations === undefined || Array.isArray(value.preparationRecommendations) && value.preparationRecommendations.every((item) => record(item) && string(item.requirementId) && (value.requirements as Array<Record<string, unknown>>).some((requirement) => requirement.id === item.requirementId) && string(item.description)), "preparationRecommendations", "Recommendations must reference an existing requirement."],
    [value.matchedAt === undefined || timestamp(value.matchedAt), "matchedAt", "Expected ISO timestamp."],
    [value.matchedCandidateRevision === undefined || Number.isInteger(value.matchedCandidateRevision) && (value.matchedCandidateRevision as number) >= 0, "matchedCandidateRevision", "Candidate revision must be a non-negative integer."],
  ], (parsed) => parsed as unknown as JobDescriptionDraft);
}

export function parseLearningProgress(input: unknown): ValidationResult<LearningProgress> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required progress id."], [string(value.candidateId), "candidateId", "Required candidate id."], [string(value.courseId), "courseId", "Required course id."],
    [Number.isInteger(value.courseVersion) && (value.courseVersion as number) > 0, "courseVersion", "Course version must be positive."],
    [["interested", "in_progress", "completed"].includes(String(value.status)), "status", "Unsupported learning status."],
    [Array.isArray(value.milestones) && value.milestones.every((item) => record(item) && string(item.id) && timestamp(item.completedAt) && stringArray(item.evidenceIds)) && (value.status !== "completed" || value.milestones.length > 0), "milestones", "Milestones require id, completion time, and evidence ids; completed progress requires a recorded milestone."],
    [timestamp(value.createdAt), "createdAt", "Expected ISO timestamp."], [timestamp(value.updatedAt), "updatedAt", "Expected ISO timestamp."],
  ], (parsed) => parsed as unknown as LearningProgress);
}

export function parseReadinessSnapshot(input: unknown): ValidationResult<ReadinessSnapshot> {
  const value = record(input) ? input : {};
  return hasFields(input, [
    [string(value.id), "id", "Required snapshot id."], [string(value.candidateId), "candidateId", "Required candidate id."],
    [value.targetTechnologyRoleId === undefined || string(value.targetTechnologyRoleId), "targetTechnologyRoleId", "Role reference must be text."],
    [value.jobDescriptionId === undefined || string(value.jobDescriptionId), "jobDescriptionId", "Job description reference must be text."],
    [string(value.targetTechnologyRoleId) || string(value.jobDescriptionId), "targetTechnologyRoleId", "A readiness snapshot requires a target role or job description."],
    [string(value.catalogRevision), "catalogRevision", "Required catalog revision."], [timestamp(value.assessedAt), "assessedAt", "Expected ISO timestamp."],
    [Array.isArray(value.gaps) && value.gaps.every((gap) => record(gap) && string(gap.skillId) && isLevel(gap.requiredLevel) && ["confirmed_gap", "assessment_needed", "resume_evidence_missing", "no_gap"].includes(String(gap.classification)) && typeof gap.resumeEvidencePresent === "boolean" && (gap.currentLevel === undefined || isLevel(gap.currentLevel))), "gaps", "Invalid competency gap."],
  ], (parsed) => parsed as unknown as ReadinessSnapshot);
}
