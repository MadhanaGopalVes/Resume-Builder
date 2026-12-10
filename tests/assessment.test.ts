import assert from "node:assert/strict";
import test from "node:test";
import type { AssessmentAttempt, AssessmentResponse, AssessmentTemplate, SkillEvidence } from "../src/domain/contracts";
import { acceptCandidateEvidence, appendRetake, associateEvidence, deriveSkillAssessments, evaluateAttempt, getAttemptCompletion, isEligibleAssessment, selectAssessments, submitAttempt, validateAssessmentTemplate, verifySkillEvidence } from "../src/domain/assessment";
import { classifyCompetencyGap } from "../src/domain/readiness";

const at = "2026-12-07T12:00:00.000Z";
const template: AssessmentTemplate = {
  id: "synthetic-template", version: 2, status: "approved", title: "Synthetic test only", description: "Fixture never loaded by the app.",
  type: "knowledge", estimatedMinutes: 10, scoringVersion: 3, skillIds: ["skill-a", "skill-b"], technologyRoleIds: ["role-a"], authoredBy: "test-author", reviewedBy: "test-reviewer", reviewedAt: at,
  sections: [], practicalTasks: [], proficiencyThresholds: { awareness: { minimum: 1, maximum: 49 }, working: { minimum: 50, maximum: 79 }, proficient: { minimum: 80, maximum: 100 } },
  questions: [
    { id: "q-one", version: 4, type: "single_choice", prompt: "Synthetic objective item", skillIds: ["skill-a"], required: true, maxPoints: 10, choices: [{ id: "a", label: "A" }, { id: "b", label: "B" }], correctChoiceIds: ["a"] },
    { id: "q-two", version: 1, type: "multi_select", prompt: "Synthetic multi-select", skillIds: ["skill-b"], required: false, maxPoints: 10, choices: [{ id: "x", label: "X" }, { id: "y", label: "Y" }, { id: "z", label: "Z" }], correctChoiceIds: ["x", "y"], partialCredit: { enabled: true, pointsPerCorrectChoice: 5, incorrectChoicePenalty: 2 } },
  ],
};
const attempt: AssessmentAttempt = { id: "attempt-one", candidateId: "candidate-one", templateId: template.id, templateVersion: 2, scoringVersion: 3, state: "submitted", startedAt: at, submittedAt: at, responseIds: [], submissionIds: [] };
const response = (questionId: string, questionVersion: number, selectedChoiceIds: string[]): AssessmentResponse => ({ id: `response-${questionId}`, attemptId: attempt.id, questionId, questionVersion, selectedChoiceIds, answeredAt: at });

test("only approved versioned assessment content is selectable", () => {
  assert.equal(validateAssessmentTemplate(template), true);
  assert.equal(isEligibleAssessment({ ...template, status: "draft" }, "role-a"), false);
  assert.deepEqual(selectAssessments([template, { ...template, id: "draft", status: "draft" }], "role-a", ["skill-a"]).map((item) => item.id), [template.id]);
  assert.deepEqual(selectAssessments([template], "other-role"), []);
  assert.deepEqual(selectAssessments([], "role-a"), []);
  assert.equal(validateAssessmentTemplate({ ...template, proficiencyThresholds: { working: { minimum: 40, maximum: 70 }, proficient: { minimum: 60, maximum: 90 } } }), false);
});

test("correct and incorrect objective answers score deterministically per skill", () => {
  const correct = evaluateAttempt(template, attempt, [response("q-one", 4, ["a"])], [], at);
  assert.equal(correct.itemResults[0].score, 10);
  const wrong = evaluateAttempt(template, attempt, [response("q-one", 4, ["b"])], [], at);
  assert.equal(wrong.itemResults[0].score, 0);
  const [notDemonstrated] = deriveSkillAssessments({ candidateId: attempt.candidateId, attemptId: attempt.id, template, evaluation: wrong, assessedAt: at });
  assert.equal(notDemonstrated.outcome, "not_yet_demonstrated");
  const results = deriveSkillAssessments({ candidateId: attempt.candidateId, attemptId: attempt.id, template, evaluation: correct, assessedAt: at });
  assert.deepEqual(results.map((item) => [item.skillId, item.outcome, item.proficiency]), [["skill-a", "demonstrated", "proficient"]]);
  assert.equal("overallScore" in correct, false);
});

test("multi-select partial credit requires its explicit rubric and is bounded", () => {
  const scored = evaluateAttempt(template, attempt, [response("q-one", 4, ["a"]), response("q-two", 1, ["x", "z"])], [], at);
  assert.equal(scored.itemResults[1].score, 3);
  const exact = { ...template, questions: template.questions.map((question) => question.id === "q-two" ? { ...question, partialCredit: undefined } : question) };
  const exactScored = evaluateAttempt(exact, { ...attempt, scoringVersion: exact.scoringVersion }, [response("q-one", 4, ["a"]), response("q-two", 1, ["x", "z"])], [], at);
  assert.equal(exactScored.itemResults[1].score, 0);
});

test("required unanswered items block submission; unanswered optional items are excluded", () => {
  assert.throws(() => evaluateAttempt(template, attempt, [], [], at), /unanswered/);
  assert.equal(submitAttempt(template, attempt, [], [], at).state, "incomplete");
  assert.equal(submitAttempt(template, attempt, [response("q-one", 4, ["a"])], [], at).state, "submitted");
  const completion = getAttemptCompletion(template, [response("q-one", 4, ["a"])], []);
  assert.equal(completion.complete, true);
  const scored = evaluateAttempt(template, attempt, [response("q-one", 4, ["a"])], [], at);
  assert.equal(scored.itemResults[1].status, "unanswered");
  assert.deepEqual(deriveSkillAssessments({ candidateId: "candidate-one", attemptId: attempt.id, template, evaluation: scored, assessedAt: at }).map((item) => item.skillId), ["skill-a"]);
});

test("missing thresholds yield an inconclusive skill result and never a readiness gap", () => {
  const noThresholds = { ...template, proficiencyThresholds: undefined };
  const evaluated = evaluateAttempt(noThresholds, { ...attempt, scoringVersion: noThresholds.scoringVersion }, [response("q-one", 4, ["a"])], [], at);
  const [result] = deriveSkillAssessments({ candidateId: "candidate-one", attemptId: attempt.id, template: noThresholds, evaluation: evaluated, assessedAt: at });
  assert.equal(result.outcome, "inconclusive");
  assert.equal(result.proficiency, undefined);
  assert.equal(classifyCompetencyGap({ skillId: "skill-a", requiredLevel: "working", evidence: [], assessments: [result], resumeEvidencePresent: false }).classification, "assessment_needed");
});

test("scenario responses remain pending review, and their skills receive no premature result", () => {
  const scenario = { ...template, questions: [{ id: "scenario", version: 1, type: "scenario" as const, prompt: "Synthetic subjective prompt", skillIds: ["skill-a"], required: true, maxPoints: 5, scenarioRubric: { version: 1, criteria: [{ id: "criterion", description: "Test rubric criterion", maxPoints: 5 }] } }] };
  const scenarioResponse: AssessmentResponse = { id: "r", attemptId: attempt.id, questionId: "scenario", questionVersion: 1, text: "candidate response", answeredAt: at };
  const evaluated = evaluateAttempt(scenario, { ...attempt, scoringVersion: scenario.scoringVersion }, [scenarioResponse], [], at);
  assert.equal(evaluated.status, "pending_review");
  assert.deepEqual(deriveSkillAssessments({ candidateId: "candidate-one", attemptId: attempt.id, template: scenario, evaluation: evaluated, assessedAt: at }), []);
});

test("content versions are pinned and retakes append without overwriting history", () => {
  assert.throws(() => evaluateAttempt({ ...template, version: 3 }, attempt, [response("q-one", 4, ["a"])], [], at), /version/);
  assert.throws(() => evaluateAttempt(template, attempt, [response("q-one", 99, ["a"])], [], at), /Responses must match/);
  const retake = { ...attempt, id: "attempt-two", startedAt: "2026-12-08T12:00:00.000Z" };
  const history = appendRetake([attempt], retake);
  assert.deepEqual(history.map((item) => item.id), [attempt.id, retake.id]);
  assert.throws(() => appendRetake(history, retake), /unique/);
});

test("evidence provenance is candidate-scoped and verification requires an authorized independent reviewer", () => {
  const evidence: SkillEvidence = { id: "evidence-1", candidateId: "candidate-one", skillId: "skill-a", sourceType: "project", sourceId: "project-1", state: "evidenced", recordedAt: at };
  assert.equal(acceptCandidateEvidence(evidence, "candidate-one", ["project-1"]).state, "evidenced");
  assert.throws(() => acceptCandidateEvidence({ ...evidence, state: "assessed", proficiency: "advanced" }, "candidate-one", ["project-1"]), /cannot promote/);
  assert.equal(associateEvidence({ evidence, candidateId: "candidate-one", allowedSourceIds: ["project-1"] }).state, "evidenced");
  assert.throws(() => associateEvidence({ evidence, candidateId: "candidate-one", allowedSourceIds: ["other-project"] }), /source/);
  const verification = { id: "verification-1", candidateId: "candidate-one", skillId: "skill-a", evidenceIds: [evidence.id], reviewerId: "reviewer-1", verifiedAt: at, basis: "Reviewed synthetic evidence" };
  assert.equal(verifySkillEvidence({ verification, candidateId: "candidate-one", authorizedReviewerIds: ["reviewer-1"], evidence: [evidence] }), verification);
  assert.throws(() => verifySkillEvidence({ verification: { ...verification, reviewerId: "candidate-one" }, candidateId: "candidate-one", authorizedReviewerIds: ["reviewer-1"], evidence: [evidence] }), /authorized/);
  assert.throws(() => verifySkillEvidence({ verification: { ...verification, basis: "" }, candidateId: "candidate-one", authorizedReviewerIds: ["reviewer-1"], evidence: [evidence] }), /authorized/);
});
