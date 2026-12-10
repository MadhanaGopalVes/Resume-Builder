import assert from "node:assert/strict";
import test from "node:test";
import type { CandidateJobMatchContext, JobDescriptionDraft, SkillDefinition } from "../src/domain/contracts";
import { createJobDescriptionDraft, matchJobDescription, removeJobDescriptionDraft, reviewJobRequirement, upsertJobDescriptionDraft } from "../src/domain/job-matching";
import { parseJobDescriptionDraft } from "../src/domain/validation";

const now = "2026-12-08T00:00:00.000Z";
const python: SkillDefinition = { id: "skill-python", name: "Python", description: "Synthetic approved skill", category: "programming", status: "approved", sourceReference: "synthetic fixture", authoredBy: "test", reviewedBy: "test", reviewedAt: now, version: 1 };
const skills = [python];
const context = (overrides: Partial<CandidateJobMatchContext> = {}): CandidateJobMatchContext => ({
  candidateId: "candidate-session",
  selfReportedSkills: [],
  evidence: [],
  assessments: [],
  verifications: [],
  authorizedReviewerIds: [],
  projects: [],
  resumeClaims: [],
  experiences: [],
  education: [],
  certifications: [],
  ...overrides,
});
type DraftOptions = Omit<Parameters<typeof createJobDescriptionDraft>[0], "id" | "candidateId" | "sourceText" | "now">;
function draftFor(sourceText: string, overrides: DraftOptions = {}) {
  return createJobDescriptionDraft({ ...overrides, id: "jd-one", candidateId: "candidate-session", sourceText, now });
}
function mappedRequirement(minimumLevel?: "awareness" | "working" | "proficient" | "advanced"): JobDescriptionDraft {
  const draft = draftFor("Required Skills:\n- Python", { approvedSkills: skills });
  return { ...draft, requirements: draft.requirements.map((item) => ({ ...item, ...(minimumLevel ? { minimumLevel } : {}) })) };
}

test("extracts supported headings and list items with exact source positions and importance", () => {
  const source = "Job Title: Data Engineer\r\nCompany: Example Corp\r\n\r\nRequired Skills:\r\n- Python\r\nPreferred Skills:\r\n1. SQL\r\nEducation:\r\n- Bachelor's degree in Analytics";
  const draft = draftFor(source, { approvedSkills: [python, { ...python, id: "skill-sql", name: "SQL" }] });
  assert.equal(draft.title, "Data Engineer");
  assert.equal(draft.company, "Example Corp");
  assert.deepEqual(draft.requirements.map(({ phrase, kind, importance }) => [phrase, kind, importance]), [
    ["Python", "skill", "required"], ["SQL", "skill", "preferred"], ["Bachelor's degree in Analytics", "education", "unspecified"],
  ]);
  for (const item of draft.requirements) assert.equal(source.slice(item.source.start, item.source.end), item.phrase);
});

test("unmapped skill text and unknown sections remain visible and unclassified", () => {
  const source = "Must Have:\n- Python\n\nTeam Description:\n- Collaborate across teams";
  const draft = draftFor(source);
  assert.deepEqual(draft.requirements.map((item) => [item.phrase, item.kind, item.importance]), [
    ["Python", "other", "required"], ["Team Description:", "unclassified", "unspecified"], ["Collaborate across teams", "unclassified", "unspecified"],
  ]);
  assert.ok(draft.requirements.every((item) => !item.mappedSkillId));
});

test("approved exact skill names and supplied approved aliases map; no other synonyms are assumed", () => {
  const exact = draftFor("Skills:\n- Python", { approvedSkills: skills });
  assert.equal(exact.requirements[0]?.mappedSkillId, python.id);
  const alias = draftFor("Skills:\n- py", { approvedSkills: skills, approvedAliases: [{ alias: "py", skillId: python.id, status: "approved", sourceReference: "synthetic reviewed alias", version: 1 }] });
  assert.equal(alias.requirements[0]?.mappedSkillId, python.id);
  const noAlias = draftFor("Skills:\n- py", { approvedSkills: skills });
  assert.equal(noAlias.requirements[0]?.mappingStatus, "unclassified");
});

test("candidate review corrects requirement kind and importance without mutating catalog or allowing unknown skill ids", () => {
  const draft = draftFor("- Python");
  const reviewed = reviewJobRequirement({ draft, requirementId: "requirement-1", correction: { kind: "skill", importance: "required", mappedSkillId: python.id }, approvedSkills: skills, now });
  assert.equal(reviewed.requirements[0]?.mappingStatus, "candidate_corrected");
  assert.equal(reviewed.requirements[0]?.mappedSkillId, python.id);
  assert.throws(() => reviewJobRequirement({ draft, requirementId: "requirement-1", correction: { kind: "skill", mappedSkillId: "invented-id" }, approvedSkills: skills, now }), /approved skill catalogue/);
  assert.equal(skills[0]?.name, "Python");
});

test("session draft validation rejects changed source offsets and another candidate's draft", () => {
  const draft = draftFor("Skills:\n- Python");
  assert.equal(parseJobDescriptionDraft(draft, "candidate-session").success, true);
  const changed = { ...draft, requirements: draft.requirements.map((item) => ({ ...item, phrase: "Java" })) };
  assert.equal(parseJobDescriptionDraft(changed).success, false);
  assert.equal(parseJobDescriptionDraft(draft, "other-session").success, false);
});

test("session input validation bounds pasted descriptions", () => {
  assert.throws(() => draftFor("x".repeat(50_001)), /50,000 characters maximum/);
});

test("exact self-report and resume keywords never establish demonstrated skill", () => {
  const draft = mappedRequirement();
  const self = matchJobDescription({ draft, context: context({ selfReportedSkills: ["Python"] }), approvedSkills: skills, now });
  assert.equal(self.results[0]?.classification, "self_reported");
  const resume = matchJobDescription({ draft, context: context({ resumeClaims: [{ id: "claim-python", text: "Python", claimType: "skill", authorship: "candidate_authored", sourceReferences: [], skillId: python.id }] }), approvedSkills: skills, now });
  assert.equal(resume.results[0]?.classification, "self_reported");
  assert.equal(resume.recommendations[0]?.action, "add_evidence");
});

test("project evidence remains evidence available, not demonstrated or verified", () => {
  const result = matchJobDescription({
    draft: mappedRequirement(), approvedSkills: skills,
    context: context({ projects: [{ id: "project-one", candidateId: "candidate-session", ownerId: "session", title: "Portfolio project", description: "Synthetic project", skillIds: [python.id], evidenceIds: [], createdAt: now }] }), now,
  });
  assert.equal(result.results[0]?.classification, "evidence_available");
  assert.equal(result.recommendations[0]?.action, "practice_and_reassess");
});

test("only applicable assessments establish demonstrated skills or confirmed gaps", () => {
  const draft = mappedRequirement("proficient");
  const base = { id: "assessment-one", candidateId: "candidate-session", skillId: python.id, assessmentType: "assignment" as const, evidenceIds: [], assessedAt: now };
  const positive = matchJobDescription({ draft, context: context({ assessments: [{ ...base, outcome: "demonstrated", proficiency: "advanced" }] }), approvedSkills: skills, now });
  assert.equal(positive.results[0]?.classification, "demonstrated");
  const insufficient = matchJobDescription({ draft, context: context({ assessments: [{ ...base, outcome: "demonstrated", proficiency: "working" }] }), approvedSkills: skills, now });
  assert.equal(insufficient.results[0]?.classification, "confirmed_gap");
  const negative = matchJobDescription({ draft, context: context({ assessments: [{ ...base, outcome: "not_yet_demonstrated" }] }), approvedSkills: skills, now });
  assert.equal(negative.results[0]?.classification, "confirmed_gap");
  const inconclusive = matchJobDescription({ draft, context: context({ assessments: [{ ...base, outcome: "inconclusive" }] }), approvedSkills: skills, now });
  assert.equal(inconclusive.results[0]?.classification, "assessment_needed");
  const unanswered = matchJobDescription({ draft, context: context(), approvedSkills: skills, now });
  assert.equal(unanswered.results[0]?.classification, "assessment_needed");
});

test("assessment validity only expires results under an approved matching policy", () => {
  const draft = mappedRequirement();
  const old = { id: "old-assessment", candidateId: "candidate-session", skillId: python.id, assessmentType: "assignment" as const, outcome: "demonstrated" as const, proficiency: "proficient" as const, evidenceIds: [], assessedAt: "2025-01-01T00:00:00.000Z", rubricId: "rubric-1", assessmentVersion: 2 };
  assert.equal(matchJobDescription({ draft, context: context({ assessments: [old] }), approvedSkills: skills, now }).results[0]?.classification, "demonstrated");
  const policy = { id: "policy-1", assessmentType: "assignment" as const, rubricId: "rubric-1", assessmentVersion: 2, validForDays: 90, status: "approved" as const, version: 1 };
  const expired = matchJobDescription({ draft, context: context({ assessments: [old] }), approvedSkills: skills, validityPolicies: [policy], now });
  assert.equal(expired.results[0]?.classification, "assessment_needed");
});

test("verification requires an authorized reviewer and linked candidate evidence", () => {
  const draft = mappedRequirement();
  const evidence = { id: "evidence-one", candidateId: "candidate-session", skillId: python.id, sourceType: "project" as const, sourceId: "project-one", state: "verified" as const, proficiency: "proficient" as const, verificationId: "verification-one", verifiedBy: "reviewer-1", verifiedAt: now, recordedAt: now };
  const verification = { id: "verification-one", candidateId: "candidate-session", skillId: python.id, evidenceIds: [evidence.id], reviewerId: "reviewer-1", verifiedAt: now, basis: "Synthetic review" };
  const verified = matchJobDescription({ draft, approvedSkills: skills, context: context({ evidence: [evidence], verifications: [verification], authorizedReviewerIds: ["reviewer-1"] }), now });
  assert.equal(verified.results[0]?.classification, "demonstrated");
  const unauthorized = matchJobDescription({ draft, approvedSkills: skills, context: context({ evidence: [evidence], verifications: [verification] }), now });
  assert.equal(unauthorized.results[0]?.classification, "assessment_needed");
});

test("education, certification, experience and responsibility results use candidate facts without inferring duration", () => {
  const draft = draftFor("Education:\n- Bachelor of Science\nCertifications:\n- AWS Certificate\nExperience:\n- 5+ years leading teams\nResponsibilities:\n- Build reliable workflows");
  const experience = { id: "experience-one", title: "Sales Manager", description: "Led a team", evidenceIds: [] };
  const result = matchJobDescription({ draft, approvedSkills: [], context: context({ experiences: [experience], education: [{ id: "education-one", candidateId: "candidate-session", qualification: "Bachelor of Science" }], certifications: [{ id: "cert-one", candidateId: "candidate-session", name: "AWS Certificate" }] }), now });
  assert.deepEqual(result.results.map((item) => item.classification), ["supported_by_candidate_information", "supported_by_candidate_information", "candidate_clarification_needed", "candidate_clarification_needed"]);
  assert.match(result.results[2]?.explanation ?? "", /no duration was inferred/);
  assert.ok(result.recommendations.every((item) => item.action !== "take_assessment"));
});

test("unclassified requirement and no-course boundary produce only review actions", () => {
  const draft = draftFor("Unknown Section:\n- Some unspecified item");
  const result = matchJobDescription({ draft, context: context(), approvedSkills: [], now });
  assert.ok(result.results.every((item) => item.classification === "unclassified"));
  assert.ok(result.recommendations.every((item) => item.action === "review_requirement"));
  assert.ok(!("courses" in result));
});

test("multiple job descriptions can be independently updated and cleared", () => {
  const first = draftFor("Skills:\n- Python");
  const second = createJobDescriptionDraft({ id: "jd-two", candidateId: "candidate-session", sourceText: "Education:\n- Degree", now });
  const both = upsertJobDescriptionDraft([first], second);
  assert.equal(both.length, 2);
  const updated = upsertJobDescriptionDraft(both, { ...first, title: "Edited title" });
  assert.equal(updated.length, 2);
  assert.equal(updated.find((item) => item.id === first.id)?.title, "Edited title");
  assert.deepEqual(removeJobDescriptionDraft(updated, first.id).map((item) => item.id), [second.id]);
});
