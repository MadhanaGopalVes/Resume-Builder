import type { CandidateProfile, CandidateProject, CourseRecord, JobDescription, KnowledgeContent, LearningProgress, ReadinessSnapshot, ResumeRecord, SkillAssessment, SkillDefinition, SkillEvidence, TechnologyRole } from "./contracts";

// Ports use canonical ids and plain domain values; adapters must enforce owner scoping server-side.
export interface CandidateProfileRepository {
  findOwned(ownerId: string, candidateId: string): Promise<CandidateProfile | null>;
  saveOwned(ownerId: string, profile: CandidateProfile): Promise<void>;
}

export interface CandidateEvidenceRepository {
  listOwned(ownerId: string, candidateId: string): Promise<{ evidence: SkillEvidence[]; assessments: SkillAssessment[] }>;
  saveEvidence(ownerId: string, evidence: SkillEvidence): Promise<void>;
  saveAssessment(ownerId: string, assessment: SkillAssessment): Promise<void>;
}

export interface CandidateProjectRepository {
  listOwned(ownerId: string, candidateId: string): Promise<CandidateProject[]>;
  saveOwned(ownerId: string, project: CandidateProject): Promise<void>;
}

export interface ResumeRepository {
  listOwned(ownerId: string, candidateId: string): Promise<ResumeRecord[]>;
  saveOwned(ownerId: string, resume: ResumeRecord): Promise<void>;
}

export interface JobDescriptionRepository {
  listOwned(ownerId: string, candidateId: string): Promise<JobDescription[]>;
  saveOwned(ownerId: string, description: JobDescription): Promise<void>;
}

export interface CourseCatalogRepository {
  findApprovedAvailable(): Promise<CourseRecord[]>;
  findCatalogRevision(): Promise<string>;
}

export interface TechnologyRoleRepository {
  findApprovedById(roleId: string): Promise<TechnologyRole | null>;
}

export interface SkillTaxonomyRepository {
  findApprovedByIds(skillIds: string[]): Promise<SkillDefinition[]>;
  findTaxonomyRevision(): Promise<string>;
}

export interface KnowledgeContentRepository {
  findApproved(kind?: KnowledgeContent["kind"]): Promise<KnowledgeContent[]>;
  findContentRevision(): Promise<string>;
}

export interface LearningProgressRepository {
  listOwned(ownerId: string, candidateId: string): Promise<LearningProgress[]>;
  saveOwned(ownerId: string, progress: LearningProgress): Promise<void>;
}

export interface ReadinessRepository {
  listOwned(ownerId: string, candidateId: string): Promise<ReadinessSnapshot[]>;
  saveOwned(ownerId: string, snapshot: ReadinessSnapshot): Promise<void>;
}

export interface CandidateDataDeletionRepository {
  deleteCandidateData(candidateId: string): Promise<boolean>;
}
