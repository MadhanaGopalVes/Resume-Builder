import type { CandidateProfile, CandidateProject, JobDescription, LearningProgress, ReadinessSnapshot, ResumeRecord, SkillAssessment, SkillEvidence } from "../../../domain/contracts";
import { parseCandidateProfile, parseCandidateProject, parseJobDescription, parseLearningProgress, parseReadinessSnapshot, parseResumeRecord, parseSkillAssessment, parseSkillEvidence } from "../../../domain/validation";

export type CandidateDataExportV1 = {
  format: "wrenchwise-candidate-data";
  version: 1;
  exportedAt: string;
  profile: Omit<CandidateProfile, "ownerId">;
  resumes: Array<Omit<ResumeRecord, "ownerId">>;
  jobDescriptions: Array<Omit<JobDescription, "ownerId">>;
  projects: Array<Omit<CandidateProject, "ownerId">>;
  skillEvidence: SkillEvidence[];
  assessments: SkillAssessment[];
  learningProgress: LearningProgress[];
  readinessSnapshots: ReadinessSnapshot[];
  catalogReferences: { technologyRoleIds: string[]; skillIds: string[]; courses: Array<{ courseId: string; version: number | null }> };
};

export type CandidateImportData = Omit<CandidateDataExportV1, "profile" | "resumes" | "jobDescriptions" | "projects"> & {
  profile: CandidateProfile;
  resumes: ResumeRecord[];
  jobDescriptions: JobDescription[];
  projects: CandidateProject[];
};

export function createCandidateDataExport(input: {
  profile: CandidateProfile;
  resumes: ResumeRecord[];
  jobDescriptions: JobDescription[];
  projects: CandidateProject[];
  skillEvidence: SkillEvidence[];
  assessments: SkillAssessment[];
  learningProgress: LearningProgress[];
  readinessSnapshots: ReadinessSnapshot[];
  exportedAt: string;
}): CandidateDataExportV1 {
  const { ownerId, ...profile } = input.profile;
  const result: CandidateDataExportV1 = {
    format: "wrenchwise-candidate-data", version: 1, exportedAt: input.exportedAt, profile,
    resumes: input.resumes.map((record) => withoutOwner(record)),
    jobDescriptions: input.jobDescriptions.map((record) => withoutOwner(record)),
    projects: input.projects.map((record) => withoutOwner(record)),
    skillEvidence: input.skillEvidence, assessments: input.assessments, learningProgress: input.learningProgress, readinessSnapshots: input.readinessSnapshots,
    catalogReferences: referenceSet(input),
  };
  parseCandidateDataExport(result, ownerId);
  return result;
}

function withoutOwner<T extends { ownerId: string }>(record: T): Omit<T, "ownerId"> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => key !== "ownerId")) as Omit<T, "ownerId">;
}

export function parseCandidateDataExport(input: unknown, verifiedOwnerId: string): CandidateImportData {
  if (!isRecord(input) || input.format !== "wrenchwise-candidate-data" || input.version !== 1 || !isTimestamp(input.exportedAt) || !isRecord(input.profile)) {
    throw new Error("Unsupported or malformed candidate data export.");
  }
  if (!verifiedOwnerId.trim()) throw new Error("Verified owner identity is required for import.");

  const profile = parseCandidateProfile({ ...input.profile, ownerId: verifiedOwnerId });
  if (!profile.success) throw new Error("Exported candidate profile failed validation.");
  const candidateId = profile.data.id;
  const resumes = parseArray(input.resumes, (item) => isRecord(item) ? parseResumeRecord({ ...item, ownerId: verifiedOwnerId }) : { success: false, issues: [] }, "resumes");
  const jobDescriptions = parseArray(input.jobDescriptions, (item) => isRecord(item) ? parseJobDescription({ ...item, ownerId: verifiedOwnerId }) : { success: false, issues: [] }, "jobDescriptions");
  const projects = parseArray(input.projects, (item) => isRecord(item) ? parseCandidateProject({ ...item, ownerId: verifiedOwnerId }) : { success: false, issues: [] }, "projects");
  const skillEvidence = parseArray(input.skillEvidence, parseSkillEvidence, "skillEvidence");
  const assessments = parseArray(input.assessments, parseSkillAssessment, "assessments");
  const learningProgress = parseArray(input.learningProgress, parseLearningProgress, "learningProgress");
  const readinessSnapshots = parseArray(input.readinessSnapshots, parseReadinessSnapshot, "readinessSnapshots");

  const allCandidateIds = [
    ...resumes.map((item) => item.candidateId), ...jobDescriptions.map((item) => item.candidateId), ...projects.map((item) => item.candidateId),
    ...skillEvidence.map((item) => item.candidateId), ...assessments.map((item) => item.candidateId), ...learningProgress.map((item) => item.candidateId),
    ...readinessSnapshots.map((item) => item.candidateId),
  ];
  if (allCandidateIds.some((id) => id !== candidateId)) throw new Error("Export contains records from more than one candidate.");

  const references = referenceSet({ profile: profile.data, resumes, jobDescriptions, projects, skillEvidence, assessments, learningProgress, readinessSnapshots });
  validateEvidenceLinks(profile.data, resumes, projects, skillEvidence, assessments, learningProgress);
  if (!sameReferences(input.catalogReferences, references)) throw new Error("Catalog reference manifest does not match the exported records.");

  return { ...input, profile: profile.data, resumes, jobDescriptions, projects, skillEvidence, assessments, learningProgress, readinessSnapshots, catalogReferences: references } as CandidateImportData;
}

function parseArray<T>(input: unknown, parse: (value: unknown) => { success: true; data: T } | { success: false; issues: unknown[] }, name: string): T[] {
  if (!Array.isArray(input)) throw new Error(`Export field ${name} must be an array.`);
  return input.map((item) => {
    const result = parse(item);
    if (!result.success) throw new Error(`Export field ${name} contains an invalid record.`);
    return result.data;
  });
}

function referenceSet(input: {
  profile: CandidateProfile;
  resumes: ResumeRecord[];
  jobDescriptions: JobDescription[];
  projects: CandidateProject[];
  skillEvidence: SkillEvidence[];
  assessments: SkillAssessment[];
  learningProgress: LearningProgress[];
  readinessSnapshots: ReadinessSnapshot[];
}): CandidateDataExportV1["catalogReferences"] {
  const technologyRoleIds = new Set(input.profile.careerInterests.map((item) => item.technologyRoleId));
  const skillIds = new Set<string>();
  const courses = new Map<string, number | null>();
  for (const item of input.jobDescriptions) {
    if (item.targetTechnologyRoleId) technologyRoleIds.add(item.targetTechnologyRoleId);
    item.requiredCompetencies.forEach((competency) => skillIds.add(competency.skillId));
  }
  input.projects.forEach((project) => { project.skillIds.forEach((id) => skillIds.add(id)); });
  input.skillEvidence.forEach((item) => skillIds.add(item.skillId));
  input.assessments.forEach((item) => skillIds.add(item.skillId));
  input.readinessSnapshots.forEach((snapshot) => {
    if (snapshot.targetTechnologyRoleId) technologyRoleIds.add(snapshot.targetTechnologyRoleId);
    snapshot.gaps.forEach((gap) => skillIds.add(gap.skillId));
  });
  input.projects.forEach((project) => { if (project.courseId) courses.set(project.courseId, null); });
  input.learningProgress.forEach((progress) => courses.set(progress.courseId, progress.courseVersion));
  return {
    technologyRoleIds: [...technologyRoleIds].sort(), skillIds: [...skillIds].sort(),
    courses: [...courses].map(([courseId, version]) => ({ courseId, version })).sort((a, b) => a.courseId.localeCompare(b.courseId)),
  };
}

function validateEvidenceLinks(profile: CandidateProfile, resumes: ResumeRecord[], projects: CandidateProject[], evidence: SkillEvidence[], assessments: SkillAssessment[], progress: LearningProgress[]): void {
  const sourceIds = {
    resume: new Set(resumes.map((item) => item.id)),
    work_experience: new Set(profile.experiences.map((item) => item.id)),
    project: new Set(projects.map((item) => item.id)),
    assessment: new Set(assessments.map((item) => item.id)),
    coursework: new Set(progress.map((item) => item.id)),
  };
  for (const item of evidence) {
    if (item.sourceType !== "self_report" && !sourceIds[item.sourceType].has(item.sourceId ?? "")) throw new Error("Skill evidence points to a missing source record.");
  }
  const evidenceIds = new Set(evidence.map((item) => item.id));
  const verifyEvidenceIds = (ids: string[]) => { if (ids.some((id) => !evidenceIds.has(id))) throw new Error("Export references missing skill evidence."); };
  profile.experiences.forEach((item) => verifyEvidenceIds(item.evidenceIds));
  projects.forEach((item) => verifyEvidenceIds(item.evidenceIds));
  assessments.forEach((item) => verifyEvidenceIds(item.evidenceIds));
  progress.forEach((item) => item.milestones.forEach((milestone) => verifyEvidenceIds(milestone.evidenceIds)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
}

function sameReferences(value: unknown, expected: CandidateDataExportV1["catalogReferences"]): boolean {
  if (!isRecord(value) || !Array.isArray(value.technologyRoleIds) || !Array.isArray(value.skillIds) || !Array.isArray(value.courses)) return false;
  return JSON.stringify(value.technologyRoleIds) === JSON.stringify(expected.technologyRoleIds)
    && JSON.stringify(value.skillIds) === JSON.stringify(expected.skillIds)
    && JSON.stringify(value.courses) === JSON.stringify(expected.courses);
}
