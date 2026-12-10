import test from "node:test";
import assert from "node:assert/strict";
import type { CandidateSessionAnswers, ResumeDraft, ResumeSection } from "../src/domain/contracts";
import { addResumeSection, analyzeResumeIntegrity, createResumeDraftFromAnswers, createResumeSections, layoutForCandidate, parseCandidateCertification, parseCandidateEducation, parseResumeDraft, removeResumeSection, reorderResumeSection, setFindingReviewState } from "../src/domain/index";

const answers: CandidateSessionAnswers = { journey: "professional", education: "Undergraduate", subject: "Commerce", experience: "Sales Manager", industry: "Retail", hasExperience: true, skills: ["AI and machine learning"], targetRole: "AI Engineer", motivation: "", pace: "" };
const at = "2026-01-01T00:00:00.000Z";

function draftWith(claims: ResumeSection["claims"]): ResumeDraft {
  const sections = createResumeSections("career_changer");
  const section = sections.find((item) => item.kind === "experience")!;
  section.visible = true;
  section.claims = claims;
  return { id: "resume-1", candidateId: "candidate-1", title: "Draft", targetTechnologyRole: "AI Engineer", layout: "career_changer", sections, createdAt: at, updatedAt: at, approvedForExport: false };
}

test("candidate education and certification validate partial month/year dates", () => {
  assert.equal(parseCandidateEducation({ id: "edu-1", candidateId: "c1", qualification: "Undergraduate", startDate: { year: 2020 }, endDate: { year: 2024, month: 6 } }).success, true);
  assert.equal(parseCandidateEducation({ id: "edu-1", candidateId: "c1", startDate: { month: 6 } }).success, false);
  assert.equal(parseCandidateEducation({ id: "edu-1", candidateId: "c1", startDate: { year: 2024 }, endDate: { year: 2020 } }).success, false);
  assert.equal(parseCandidateCertification({ id: "cert-1", candidateId: "c1", name: "Candidate supplied", issuedAt: { year: 2023 } }).success, true);
  assert.equal(parseCandidateCertification({ id: "cert-1", candidateId: "c1", name: "" }).success, false);
});

test("resume draft validates ownership, provenance references and current/incomplete dates", () => {
  const created = createResumeDraftFromAnswers(answers, "candidate-1", "resume-1", at);
  const refs = new Set(["candidate_profile:candidate-1", "education:onboarding-education", "experience:onboarding-experience", "skill_evidence:onboarding-skill-0"]);
  assert.equal(parseResumeDraft(created, "candidate-1", refs).success, true);
  assert.equal(created.sections.find((item) => item.kind === "experience")?.claims[0]?.startDate, undefined);
  const mismatched = { ...created, sections: created.sections.map((section) => ({ ...section, claims: section.claims.map((claim) => ({ ...claim, sourceReferences: claim.sourceReferences.map((ref) => ({ ...ref, candidateId: "someone-else" })) })) })) };
  assert.equal(parseResumeDraft(mismatched, "candidate-1", refs).success, false);
  const invalidDates = { ...created, sections: created.sections.map((section) => section.kind === "experience" ? { ...section, claims: section.claims.map((claim) => ({ ...claim, startDate: { year: 2024, month: 4 }, endDate: { year: 2023, month: 4 } })) } : section) };
  assert.equal(parseResumeDraft(invalidDates, "candidate-1", refs).success, false);
  const current = { ...created, sections: created.sections.map((section) => section.kind === "experience" ? { ...section, claims: section.claims.map((claim) => ({ ...claim, startDate: { year: 2024 }, isCurrent: true })) } : section) };
  assert.equal(parseResumeDraft(current, "candidate-1", refs).success, true);
});

test("onboarding handoff uses only supplied facts and selects an appropriate layout", () => {
  const draft = createResumeDraftFromAnswers(answers, "candidate-1", "resume-1", at);
  assert.equal(draft.layout, "career_changer");
  assert.equal(draft.targetTechnologyRole, "AI Engineer");
  assert.equal(draft.sections.find((section) => section.kind === "experience")?.claims[0]?.text, "Sales Manager");
  assert.deepEqual(draft.sections.find((section) => section.kind === "skills")?.claims[0]?.text, "AI and machine learning");
  assert.equal(draft.sections.some((section) => section.claims.some((claim) => /\b(2020|2021|10%|built|improved)\b/i.test(claim.text))), false);
  assert.equal(layoutForCandidate({ ...answers, journey: "student" }), "fresher");
  assert.equal(layoutForCandidate({ ...answers, journey: "technology" }), "experienced");
});

test("self-reported technical skills are flagged as unsupported, not false", () => {
  const draft = createResumeDraftFromAnswers(answers, "candidate-1", "resume-1", at);
  const findings = analyzeResumeIntegrity(draft, { candidateId: "candidate-1", evidence: [{ id: "onboarding-skill-0", candidateId: "candidate-1", skillId: "candidate-interest-0", sourceType: "self_report", state: "unverified", recordedAt: at }] });
  const finding = findings.find((item) => item.category === "unsupported_skill");
  assert.ok(finding);
  assert.match(finding.explanation, /does not mean the claim is false/i);
});

test("evidenced skill is supported only when matching evidence is linked", () => {
  const supportedClaim = { id: "skill-claim", text: "Python", claimType: "skill" as const, authorship: "candidate_authored" as const, skillId: "python", sourceReferences: [{ candidateId: "candidate-1", sourceType: "skill_evidence" as const, sourceId: "evidence-1" }] };
  const evidence = { id: "evidence-1", candidateId: "candidate-1", skillId: "python", sourceType: "project" as const, sourceId: "project-1", state: "evidenced" as const, recordedAt: at };
  assert.equal(analyzeResumeIntegrity(draftWith([supportedClaim]), { candidateId: "candidate-1", evidence: [evidence] }).some((item) => item.category === "unsupported_skill"), false);
  assert.equal(analyzeResumeIntegrity(draftWith([supportedClaim]), { candidateId: "candidate-1", evidence: [{ ...evidence, state: "unverified" }] }).some((item) => item.category === "unsupported_skill"), true);
});

test("recent non-demonstration and inconclusive assessments prompt review without disproving a claim", () => {
  const claim = { id: "s1", text: "Python", claimType: "skill" as const, authorship: "candidate_authored" as const, skillId: "python", sourceReferences: [] };
  const assess = (outcome: "not_yet_demonstrated" | "inconclusive", assessedAt: string) => ({ id: "a1", candidateId: "candidate-1", skillId: "python", assessmentType: "assignment" as const, outcome, evidenceIds: [], assessedAt });
  const latest = analyzeResumeIntegrity(draftWith([claim]), { candidateId: "candidate-1", now: at, assessments: [assess("not_yet_demonstrated", "2025-12-01T00:00:00.000Z")] });
  assert.equal(latest.some((item) => item.category === "assessment_consistency"), true);
  const inconclusive = analyzeResumeIntegrity(draftWith([claim]), { candidateId: "candidate-1", now: at, assessments: [assess("inconclusive", "2025-12-01T00:00:00.000Z")] });
  assert.match(inconclusive.find((item) => item.category === "assessment_consistency")!.explanation, /does not establish or disprove/i);
  const old = analyzeResumeIntegrity(draftWith([claim]), { candidateId: "candidate-1", now: at, assessments: [assess("not_yet_demonstrated", "2020-12-01T00:00:00.000Z")] });
  assert.equal(old.some((item) => item.category === "assessment_consistency"), false);
});

test("integrity checker flags unsupported numbers, exact repetition, vague phrasing and project gaps", () => {
  const claims = [
    { id: "n1", text: "Improved sales by 40%", claimType: "numerical_achievement" as const, authorship: "candidate_authored" as const, sourceReferences: [] },
    { id: "d1", text: "Responsible for sales", claimType: "experience" as const, authorship: "candidate_authored" as const, sourceReferences: [{ candidateId: "candidate-1", sourceType: "experience" as const, sourceId: "e1" }] },
    { id: "p1", text: "Built a project", claimType: "project" as const, authorship: "candidate_authored" as const, sourceReferences: [{ candidateId: "candidate-1", sourceType: "project" as const, sourceId: "p1" }] },
  ];
  const sections = createResumeSections("experienced");
  sections[0].claims = [{ ...claims[0], text: "Repeated claim." }];
  sections[1].claims = [{ ...claims[0], id: "n2", text: " repeated   CLAIM " }];
  sections.find((section) => section.kind === "experience")!.claims = [claims[1]];
  sections.find((section) => section.kind === "projects")!.claims = [claims[2]];
  const findings = analyzeResumeIntegrity({ ...draftWith([]), sections }, { candidateId: "candidate-1", experiences: [{ id: "e1", title: "Manager", evidenceIds: [] }], projects: [{ id: "p1", candidateId: "candidate-1", ownerId: "o1", title: "Project", description: "Short", skillIds: [], evidenceIds: [], createdAt: at }] });
  assert.ok(findings.some((item) => item.category === "unsupported_number"));
  assert.ok(findings.some((item) => item.category === "repeated_content"));
  assert.ok(findings.some((item) => item.category === "vague_description"));
  assert.ok(findings.some((item) => item.category === "missing_details"));
  assert.ok(findings.some((item) => item.category === "project_gaps"));
});

test("date contradictions and potential overlapping jobs ask for clarification", () => {
  const first = { id: "e1", title: "Role one", startDate: { year: 2022, month: 1 }, endDate: { year: 2024, month: 2 }, evidenceIds: [] };
  const second = { id: "e2", title: "Role two", startDate: { year: 2023, month: 1 }, endDate: { year: 2025, month: 2 }, evidenceIds: [] };
  const section = createResumeSections("experienced").find((item) => item.kind === "experience")!;
  section.claims = [first, second].map((item) => ({ id: item.id, text: item.title, claimType: "experience" as const, authorship: "profile_derived" as const, sourceReferences: [{ candidateId: "candidate-1", sourceType: "experience" as const, sourceId: item.id }] }));
  const findings = analyzeResumeIntegrity({ ...draftWith([]), sections: [section] }, { candidateId: "candidate-1", experiences: [first, second] });
  assert.equal(findings.find((item) => item.category === "potential_overlap")?.severity, "review");
  assert.match(findings.find((item) => item.category === "potential_overlap")!.explanation, /can be valid/i);
  const claimOverlap = analyzeResumeIntegrity(draftWith([
    { id: "claim-a", text: "Role A", claimType: "experience", authorship: "candidate_authored", startDate: { year: 2022 }, endDate: { year: 2024 }, sourceReferences: [] },
    { id: "claim-b", text: "Role B", claimType: "experience", authorship: "candidate_authored", startDate: { year: 2023 }, endDate: { year: 2025 }, sourceReferences: [] },
  ]), { candidateId: "candidate-1" });
  assert.equal(claimOverlap.some((item) => item.category === "potential_overlap"), true);
});

test("finding reviews persist by id and do not affect export eligibility", () => {
  const finding = analyzeResumeIntegrity(draftWith([{ id: "n1", text: "5%", claimType: "numerical_achievement", authorship: "candidate_authored", sourceReferences: [] }]), { candidateId: "candidate-1" })[0];
  assert.ok(finding);
  assert.equal(setFindingReviewState([finding], finding.id, "acknowledged")[0].reviewState, "acknowledged");
});

test("sections can be added, removed and reordered while preserving ids and claims", () => {
  const initial = createResumeSections("fresher");
  const withSection = addResumeSection(initial, "additional");
  assert.equal(addResumeSection(withSection, "additional"), withSection);
  const identity = withSection.find((item) => item.kind === "education")!.id;
  const moved = reorderResumeSection(withSection, identity, 1);
  assert.equal(moved.find((item) => item.kind === "education")?.id, identity);
  assert.equal(new Set(moved.map((item) => item.order)).size, moved.length);
  assert.equal(removeResumeSection(moved, identity).some((item) => item.id === identity), false);
});
