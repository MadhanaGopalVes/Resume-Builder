import assert from "node:assert/strict";
import test from "node:test";
import type { CourseRecord, SkillEvidence } from "../src/domain/contracts";
import { classifyCompetencyGap, recommendCourses } from "../src/domain/readiness";
import { buildCareerPathway } from "../src/domain/onboarding";
import { parseCandidateProfile, parseCandidateProject, parseCourseRecord, parseKnowledgeContent, parseSkillEvidence, parseTechnologyRole } from "../src/domain/validation";
import { createCandidateDataExport, parseCandidateDataExport } from "../src/infrastructure/persistence/supabase/export";
import { fromCourseRows, fromResumeRow, fromSkillEvidenceRow, toResumeRow, toSkillEvidenceRow } from "../src/infrastructure/persistence/supabase/mappers";

const at = "2026-12-07T12:00:00.000Z";
const evidence = (overrides: Partial<SkillEvidence>): SkillEvidence => ({ id: "e1", candidateId: "c1", skillId: "python", sourceType: "project", state: "assessed", proficiency: "working", recordedAt: at, ...overrides });

test("resume omission is not treated as a confirmed skill gap", () => {
  assert.equal(classifyCompetencyGap({ skillId: "python", requiredLevel: "proficient", evidence: [], resumeEvidencePresent: false }).classification, "assessment_needed");
  assert.equal(classifyCompetencyGap({ skillId: "python", requiredLevel: "proficient", evidence: [evidence({ state: "evidenced", proficiency: undefined })], resumeEvidencePresent: false }).classification, "resume_evidence_missing");
  assert.equal(classifyCompetencyGap({ skillId: "python", requiredLevel: "proficient", evidence: [evidence({})], resumeEvidencePresent: false }).classification, "confirmed_gap");
  assert.equal(classifyCompetencyGap({ skillId: "python", requiredLevel: "proficient", evidence: [], assessments: [{ id: "a1", candidateId: "c1", skillId: "python", assessmentType: "assignment", outcome: "not_yet_demonstrated", evidenceIds: [], assessedAt: at }], resumeEvidencePresent: false }).classification, "confirmed_gap");
});

test("career transition planner keeps unapproved role content and unanswered skills unclassified", () => {
  const pathway = buildCareerPathway({ targetRole: "AI Engineer", evidence: [] });
  assert.equal(pathway.catalogAvailable, false);
  assert.equal(pathway.targetRole, "AI Engineer");
  assert.deepEqual(pathway.gaps, []);
  assert.ok(pathway.steps.length > 0);
});

test("course recommendation needs approved role mapping, confirmed gap and satisfied prerequisite", () => {
  const course: CourseRecord = { id: "course-1", name: "Catalog course", description: "Approved record", officialPageUrl: "https://example.org/course", status: "approved", available: true, sourceReference: "approved catalog", authoredBy: "owner", reviewedBy: "reviewer", reviewedAt: at, targetLearnerLevel: "working", prerequisites: [{ skillId: "git", minimumLevel: "working" }], modules: [{ id: "m1", title: "Module", learningOutcomeIds: ["o1"] }], learningOutcomes: [{ id: "o1", description: "Outcome", skillIds: ["python"], proficiency: "working" }], skillsTaught: [{ skillId: "python", proficiency: "working", moduleIds: ["m1"] }], practicalProjects: [{ id: "p1", description: "Project", outcomeIds: ["o1"] }], assessmentMethods: ["assignment"], roleMappings: [{ technologyRoleId: "role-ai", skillIds: ["python"], approvedBy: "reviewer", approvedAt: at }], version: 1 };
  const gap = { skillId: "python", requiredLevel: "proficient" as const, classification: "confirmed_gap" as const, resumeEvidencePresent: false };
  const base = { technologyRoleId: "role-ai", gaps: [gap], catalog: [course], skillEvidence: [evidence({ skillId: "git", state: "assessed", proficiency: "working" })] };
  assert.equal(parseCourseRecord(course).success, true);
  const recommendation = recommendCourses(base);
  const mapped = fromCourseRows({ course_id: course.id, version: course.version, name: course.name, description: course.description, official_page_url: course.officialPageUrl, status: course.status, available: course.available, source_reference: course.sourceReference, authored_by: course.authoredBy, reviewed_by: course.reviewedBy, reviewed_at: course.reviewedAt, target_learner_level: course.targetLearnerLevel, assessment_methods: course.assessmentMethods }, {
    modules: [{ id: "m1", course_id: course.id, course_version: 1, title: "Module" }],
    outcomes: [{ id: "o1", course_id: course.id, course_version: 1, description: "Outcome", proficiency: "working" }],
    outcomeSkills: [{ outcome_id: "o1", course_id: course.id, course_version: 1, skill_id: "python" }],
    moduleOutcomes: [{ module_id: "m1", outcome_id: "o1", course_id: course.id, course_version: 1 }],
    skills: [{ course_id: course.id, course_version: 1, skill_id: "python", proficiency: "working" }],
    skillModules: [{ course_id: course.id, course_version: 1, skill_id: "python", module_id: "m1" }],
    prerequisites: [{ course_id: course.id, course_version: 1, skill_id: "git", minimum_level: "working" }],
    projects: [{ id: "p1", course_id: course.id, course_version: 1, description: "Project" }],
    projectOutcomes: [{ project_id: "p1", outcome_id: "o1", course_id: course.id, course_version: 1 }],
    roleMappings: [{ course_id: course.id, course_version: 1, role_id: "role-ai", approved_by: "reviewer", approved_at: at }],
    roleMappingSkills: [{ course_id: course.id, course_version: 1, role_id: "role-ai", skill_id: "python" }],
  });
  assert.deepEqual(mapped, course);
  assert.equal(recommendation.recommendations[0]?.officialPageUrl, course.officialPageUrl);
  assert.equal(recommendation.recommendations[0]?.ctaLabel, "Explore Wrench Wise Course");
  assert.deepEqual(recommendCourses({ ...base, skillEvidence: [] }).recommendations, []);
  assert.deepEqual(recommendCourses({ ...base, catalog: [{ ...course, status: "draft" }] }).recommendations, []);
  assert.equal(recommendCourses({ ...base, gaps: [{ ...gap, classification: "assessment_needed" }] }).noDirectCourseAvailable, true);
});

test("persistence mappers preserve domain records and typed skill evidence sources", () => {
  const projectEvidence = evidence({ sourceType: "project", state: "evidenced", proficiency: undefined, sourceId: "project-1" });
  delete projectEvidence.proficiency;
  const evidenceRow = toSkillEvidenceRow("owner-1", projectEvidence);
  assert.equal(evidenceRow.project_id, "project-1");
  assert.equal(evidenceRow.resume_id, null);
  assert.deepEqual(fromSkillEvidenceRow(evidenceRow), projectEvidence);
  const resume = { id: "resume-1", candidateId: "c1", ownerId: "owner-1", title: "Resume", privateObjectKey: "private/c1/resume.pdf", mediaType: "application/pdf" as const, createdAt: at, updatedAt: at };
  const row = toResumeRow(resume);
  assert.deepEqual(fromResumeRow({ ...row, created_at: at, updated_at: at }), resume);
});

test("candidate export is versioned, strips source owner ids, and validates source references", () => {
  const profile = { id: "candidate-1", ownerId: "owner-1", schemaVersion: 1 as const, experiences: [{ id: "experience-1", title: "Sales Manager", evidenceIds: ["e1"] }], careerInterests: [], createdAt: at, updatedAt: at };
  const project = { id: "project-1", candidateId: profile.id, ownerId: profile.ownerId, title: "Project", description: "Synthetic evidence", skillIds: ["skill-1"], evidenceIds: ["e1"], createdAt: at };
  const evidenceRecord = evidence({ candidateId: profile.id, skillId: "skill-1", sourceType: "project", sourceId: project.id, state: "evidenced", proficiency: undefined });
  const exported = createCandidateDataExport({ profile, resumes: [], jobDescriptions: [], projects: [project], skillEvidence: [evidenceRecord], assessments: [], learningProgress: [], readinessSnapshots: [], exportedAt: at });
  assert.equal("ownerId" in exported.profile, false);
  assert.equal(parseCandidateDataExport(exported, "new-owner").profile.ownerId, "new-owner");
  assert.throws(() => parseCandidateDataExport({ ...exported, projects: [] }, "new-owner"), /source record/);
  assert.throws(() => parseCandidateDataExport({ ...exported, version: 2 }, "new-owner"), /Unsupported/);
});

test("runtime contracts reject invalid domain records", () => {
  assert.equal(parseCandidateProfile({ id: "c1", ownerId: "u1", schemaVersion: 2, experiences: [], careerInterests: [], createdAt: at, updatedAt: at }).success, false);
  assert.equal(parseTechnologyRole({ id: "r", name: "role", description: "desc", status: "approved", sourceReference: "catalog", authoredBy: "author", reviewedBy: "reviewer", reviewedAt: at, version: 1, requiredCompetencies: [{ skillId: "x", minimumLevel: "expert", importance: "required" }] }).success, false);
  assert.equal(parseSkillEvidence({ id: "e", candidateId: "c", skillId: "s", sourceType: "self_report", state: "verified", recordedAt: at }).success, false);
  assert.equal(parseSkillEvidence({ id: "e", candidateId: "c", skillId: "s", sourceType: "project", state: "evidenced", sourceId: "p1", recordedAt: at }).success, true);
  assert.equal(parseSkillEvidence({ id: "e", candidateId: "c", skillId: "s", sourceType: "project", state: "evidenced", recordedAt: at }).success, false);
  assert.equal(parseCourseRecord({ id: "x", name: "x", description: "x", officialPageUrl: "http://example.org", status: "approved", available: true, targetLearnerLevel: "working", prerequisites: [], modules: [], learningOutcomes: [], skillsTaught: [], practicalProjects: [], assessmentMethods: [], roleMappings: [], version: 1 }).success, false);
  assert.equal(parseCandidateProject({ id: "p", candidateId: "c", ownerId: "u", title: "Project", description: "Evidence", skillIds: ["python"], evidenceIds: [], createdAt: at }).success, true);
  assert.equal(parseKnowledgeContent({ id: "k", kind: "interview_question", title: "Question", description: "Prompt", technologyRoleIds: ["role"], skillIds: ["python"], content: "Question text", status: "approved", version: 1, sourceReference: "internal review", authoredBy: "author" }).success, false);
});
