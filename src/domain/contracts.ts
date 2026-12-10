export const proficiencyLevels = ["awareness", "working", "proficient", "advanced"] as const;
export type ProficiencyLevel = (typeof proficiencyLevels)[number];

export const skillEvidenceStates = ["unverified", "evidenced", "assessed", "verified"] as const;
export type SkillEvidenceState = (typeof skillEvidenceStates)[number];

export type TechnologyRole = {
  id: string;
  name: string;
  description: string;
  requiredCompetencies: Array<{ skillId: string; minimumLevel: ProficiencyLevel; importance: "required" | "preferred" }>;
  status: "draft" | "in_review" | "approved" | "retired";
  sourceReference: string;
  authoredBy: string;
  reviewedBy?: string;
  reviewedAt?: string;
  version: number;
};

export type SkillDefinition = {
  id: string;
  name: string;
  description: string;
  category: string;
  status: "draft" | "in_review" | "approved" | "retired";
  sourceReference: string;
  authoredBy: string;
  reviewedBy?: string;
  reviewedAt?: string;
  version: number;
};

export type CandidateExperience = {
  id: string;
  title: string;
  organization?: string;
  industry?: string;
  description?: string;
  startDate?: { year?: number; month?: number };
  endDate?: { year?: number; month?: number };
  isCurrent?: boolean;
  evidenceIds: string[];
};

export type CandidateEducation = { id: string; institution?: string; qualification?: string; fieldOfStudy?: string; startDate?: { year?: number; month?: number }; endDate?: { year?: number; month?: number }; candidateId: string };
export type CandidateCertification = { id: string; name: string; issuer?: string; issuedAt?: { year?: number; month?: number }; candidateId: string; sourceReference?: string };

export type CandidateProject = {
  id: string;
  candidateId: string;
  ownerId: string;
  title: string;
  description: string;
  skillIds: string[];
  evidenceIds: string[];
  courseId?: string;
  createdAt: string;
};

export type CandidateProfile = {
  id: string;
  ownerId: string;
  schemaVersion: 1;
  displayName?: string;
  experiences: CandidateExperience[];
  careerInterests: Array<{ technologyRoleId: string; priority: number }>;
  createdAt: string;
  updatedAt: string;
};

export type SkillEvidence = {
  id: string;
  candidateId: string;
  skillId: string;
  sourceType: "self_report" | "resume" | "work_experience" | "project" | "assessment" | "coursework";
  sourceId?: string;
  state: SkillEvidenceState;
  proficiency?: ProficiencyLevel;
  verifiedBy?: string;
  verificationId?: string;
  verifiedAt?: string;
  recordedAt: string;
};

export type SkillAssessment = {
  id: string;
  candidateId: string;
  skillId: string;
  assessmentType: "self_assessment" | "assignment" | "review";
  rubricId?: string;
  outcome: "not_yet_demonstrated" | "demonstrated" | "inconclusive";
  proficiency?: ProficiencyLevel;
  evidenceIds: string[];
  assessedAt: string;
  attemptId?: string;
  assessmentVersion?: number;
  scoringVersion?: number;
};

export type AssessmentState = "draft" | "in_review" | "approved" | "retired";
export type AssessmentQuestion = {
  id: string;
  version: number;
  type: "single_choice" | "multi_select" | "scenario";
  prompt: string;
  skillIds: string[];
  required: boolean;
  maxPoints: number;
  choices?: Array<{ id: string; label: string }>;
  correctChoiceIds?: string[];
  partialCredit?: { enabled: true; pointsPerCorrectChoice: number; incorrectChoicePenalty: number };
  scenarioRubric?: { version: number; criteria: Array<{ id: string; description: string; maxPoints: number }> };
};
export type PracticalTask = { id: string; version: number; instructions: string; skillIds: string[]; required: boolean; estimatedMinutes?: number; evaluationRubricVersion?: number };
export type AssessmentSection = { id: string; title: string; skillIds: string[]; questionIds: string[]; taskIds: string[] };
export type AssessmentTemplate = {
  id: string; version: number; status: AssessmentState; title: string; description: string;
  type: "knowledge" | "practical" | "portfolio" | "mixed"; estimatedMinutes?: number;
  scoringVersion: number; skillIds: string[]; technologyRoleIds: string[];
  sections: AssessmentSection[]; questions: AssessmentQuestion[]; practicalTasks: PracticalTask[];
  proficiencyThresholds?: Partial<Record<ProficiencyLevel, { minimum: number; maximum: number }>>;
  authoredBy: string; reviewedBy?: string; reviewedAt?: string;
};
export type AssessmentAttempt = {
  id: string; candidateId: string; templateId: string; templateVersion: number; scoringVersion: number;
  state: "in_progress" | "submitted" | "completed" | "incomplete";
  startedAt: string; submittedAt?: string; completedAt?: string; responseIds: string[]; submissionIds: string[];
};
export type AssessmentResponse = { id: string; attemptId: string; questionId: string; questionVersion: number; answeredAt?: string; selectedChoiceIds?: string[]; text?: string };
export type PracticalSubmission = { id: string; attemptId: string; taskId: string; taskVersion: number; submittedAt: string; text?: string; code?: string; portfolioReference?: string };
export type EvaluationRecord = {
  id: string; attemptId: string; evaluator: "deterministic_key" | "rubric_reviewer"; status: "complete" | "pending_review" | "inconclusive";
  scoringVersion: number; evaluatedAt?: string; reviewerId?: string; itemResults: Array<{ questionId: string; questionVersion: number; score?: number; maxPoints: number; status: "scored" | "pending_review" | "unanswered" }>;
};
export type SkillVerification = { id: string; candidateId: string; skillId: string; evidenceIds: string[]; reviewerId: string; verifiedAt: string; basis: string };

export type KnowledgeContent = {
  id: string;
  kind: "resume_pattern" | "interview_question" | "technical_assignment" | "assessment_rubric";
  title: string;
  description: string;
  technologyRoleIds: string[];
  skillIds: string[];
  content: string;
  status: "draft" | "in_review" | "approved" | "retired";
  version: number;
  sourceReference: string;
  authoredBy: string;
  reviewedBy?: string;
  reviewedAt?: string;
};

export type ResumeRecord = {
  id: string;
  candidateId: string;
  ownerId: string;
  title: string;
  privateObjectKey: string;
  mediaType: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  createdAt: string;
  updatedAt: string;
};

export type ResumeLayout = "fresher" | "experienced" | "career_changer";
export type ResumeSectionKind = "contact" | "headline" | "summary" | "education" | "experience" | "skills" | "projects" | "certifications" | "achievements" | "additional";
export type ResumeSourceReference = { candidateId: string; sourceType: "candidate_profile" | "education" | "experience" | "project" | "skill_evidence" | "assessment" | "verification" | "certification"; sourceId: string };
export type ResumeClaim = {
  id: string;
  text: string;
  claimType: "general" | "skill" | "numerical_achievement" | "experience" | "project" | "qualification";
  authorship: "candidate_authored" | "profile_derived";
  sourceReferences: ResumeSourceReference[];
  skillId?: string;
  startDate?: { year?: number; month?: number };
  endDate?: { year?: number; month?: number };
  isCurrent?: boolean;
};
export type ResumeSection = { id: string; kind: ResumeSectionKind; title: string; order: number; visible: boolean; claims: ResumeClaim[] };
export type ResumeDraft = { id: string; candidateId: string; title: string; targetTechnologyRole?: string; layout: ResumeLayout; sections: ResumeSection[]; createdAt: string; updatedAt: string; approvedForExport: boolean };
export type ResumeIntegrityCategory = "unsupported_skill" | "missing_support" | "invalid_dates" | "potential_overlap" | "missing_details" | "unsupported_number" | "repeated_content" | "vague_description" | "project_gaps" | "assessment_consistency";
export type ResumeIntegrityFinding = { id: string; candidateId: string; category: ResumeIntegrityCategory; severity: "information" | "review" | "warning"; explanation: string; affectedSectionId: string; affectedClaimId?: string; recommendedAction: string; reviewState: "open" | "reviewed" | "acknowledged" };

export type CandidateSessionAnswers = {
  journey: string; education: string; subject: string; experience: string; industry: string;
  hasExperience: boolean; skills: string[]; targetRole: string; motivation: string; pace: string;
};

export type JobDescription = {
  id: string;
  candidateId: string;
  ownerId: string;
  title: string;
  company?: string;
  targetTechnologyRoleId?: string;
  requiredCompetencies: TechnologyRole["requiredCompetencies"];
  sourceText?: string;
  createdAt: string;
};

export type JobRequirementKind = "skill" | "experience" | "education" | "certification" | "responsibility" | "other" | "unclassified";
export type JobRequirementImportance = "required" | "preferred" | "unspecified";
export type JobRequirementMappingStatus = "mapped" | "candidate_corrected" | "unclassified";
export type SourceTextReference = { start: number; end: number };
export type JobDescriptionRequirement = {
  id: string;
  phrase: string;
  source: SourceTextReference;
  kind: JobRequirementKind;
  importance: JobRequirementImportance;
  mappingStatus: JobRequirementMappingStatus;
  mappedSkillId?: string;
  minimumLevel?: ProficiencyLevel;
  candidateReviewed: boolean;
};
export type JobDescriptionDraft = {
  id: string;
  candidateId: string;
  title?: string;
  company?: string;
  sourceText: string;
  requirements: JobDescriptionRequirement[];
  createdAt: string;
  updatedAt: string;
  matchingResults?: RequirementMatchResult[];
  preparationRecommendations?: PreparationRecommendation[];
  matchedAt?: string;
  matchedCandidateRevision?: number;
};
export type ApprovedSkillAlias = { alias: string; skillId: string; status: "approved"; sourceReference: string; version: number };
export type AssessmentValidityPolicy = {
  id: string;
  assessmentType: "assignment" | "review";
  rubricId?: string;
  assessmentVersion?: number;
  validForDays: number;
  status: "approved";
  version: number;
};
export type JobSkillClassification = "demonstrated" | "self_reported" | "evidence_available" | "assessment_needed" | "confirmed_gap" | "unclassified";
export type JobProfileClassification = "supported_by_candidate_information" | "candidate_clarification_needed" | "information_not_available" | "unclassified";
export type RequirementEvidenceReference = {
  sourceType: "self_report" | "skill_evidence" | "assessment" | "verification" | "project" | "resume" | "experience" | "education" | "certification";
  sourceId: string;
  label: string;
};
export type RequirementMatchResult = {
  requirementId: string;
  classification: JobSkillClassification | JobProfileClassification;
  explanation: string;
  evidence: RequirementEvidenceReference[];
};
export type PreparationRecommendation = {
  requirementId: string;
  action: "take_assessment" | "add_evidence" | "improve_resume_detail" | "practice_and_reassess" | "review_requirement" | "clarify_profile";
  description: string;
};
export type CandidateJobMatchContext = {
  candidateId: string;
  selfReportedSkills: string[];
  evidence: SkillEvidence[];
  assessments: SkillAssessment[];
  verifications: SkillVerification[];
  authorizedReviewerIds: string[];
  projects: CandidateProject[];
  resumeClaims: ResumeClaim[];
  experiences: CandidateExperience[];
  education: CandidateEducation[];
  certifications: CandidateCertification[];
};

export type CompetencyGap = {
  skillId: string;
  requiredLevel: ProficiencyLevel;
  classification: "confirmed_gap" | "assessment_needed" | "resume_evidence_missing" | "no_gap";
  resumeEvidencePresent: boolean;
  currentLevel?: ProficiencyLevel;
};

export type CourseRecord = {
  id: string;
  name: string;
  description: string;
  officialPageUrl: string;
  status: "draft" | "in_review" | "approved" | "retired";
  available: boolean;
  sourceReference: string;
  authoredBy: string;
  reviewedBy?: string;
  reviewedAt?: string;
  targetLearnerLevel: ProficiencyLevel;
  prerequisites: Array<{ skillId: string; minimumLevel: ProficiencyLevel }>;
  modules: Array<{ id: string; title: string; learningOutcomeIds: string[] }>;
  learningOutcomes: Array<{ id: string; description: string; skillIds: string[]; proficiency: ProficiencyLevel }>;
  skillsTaught: Array<{ skillId: string; proficiency: ProficiencyLevel; moduleIds: string[] }>;
  practicalProjects: Array<{ id: string; description: string; outcomeIds: string[] }>;
  assessmentMethods: string[];
  roleMappings: Array<{ technologyRoleId: string; skillIds: string[]; approvedBy: string; approvedAt: string }>;
  version: number;
};

export type CourseRecommendation = {
  courseId: string;
  courseVersion: number;
  name: string;
  whyRecommended: string;
  coveredSkillIds: string[];
  moduleTitles: string[];
  learningOutcomes: string[];
  practicalProjects: string[];
  officialPageUrl: string;
  ctaLabel: "Explore Wrench Wise Course";
};

export type LearningProgress = {
  id: string;
  candidateId: string;
  courseId: string;
  courseVersion: number;
  status: "interested" | "in_progress" | "completed";
  milestones: Array<{ id: string; completedAt: string; evidenceIds: string[] }>;
  createdAt: string;
  updatedAt: string;
};

export type ReadinessSnapshot = {
  id: string;
  candidateId: string;
  targetTechnologyRoleId?: string;
  jobDescriptionId?: string;
  catalogRevision: string;
  assessedAt: string;
  gaps: CompetencyGap[];
};

export type DomainEntity = CandidateProfile | CandidateProject | SkillDefinition | TechnologyRole | SkillEvidence | SkillAssessment | KnowledgeContent | ResumeRecord | JobDescription | CourseRecord | LearningProgress | ReadinessSnapshot;
