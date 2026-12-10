import type { AssessmentAttempt, AssessmentQuestion, AssessmentResponse, AssessmentTemplate, EvaluationRecord, PracticalSubmission, ProficiencyLevel, SkillAssessment, SkillEvidence, SkillVerification } from "./contracts";
import { parseSkillAssessment, parseSkillEvidence } from "./validation";

export interface AssessmentContentRepository {
  findApproved(roleId?: string, skillIds?: string[]): Promise<AssessmentTemplate[]>;
}

export function validateAssessmentTemplate(template: AssessmentTemplate): boolean {
  if (!template.id.trim() || template.version < 1 || template.scoringVersion < 1 || template.questions.length + template.practicalTasks.length === 0 || template.status === "approved" && (!template.reviewedBy?.trim() || !template.reviewedAt || !Number.isFinite(Date.parse(template.reviewedAt)))) return false;
  if (new Set(template.questions.map((item) => item.id)).size !== template.questions.length || new Set(template.practicalTasks.map((item) => item.id)).size !== template.practicalTasks.length) return false;
  if (template.questions.some((question) => question.version < 1 || !question.prompt.trim() || !question.skillIds.length || question.maxPoints <= 0 || question.skillIds.some((id) => !template.skillIds.includes(id)))) return false;
  if (template.practicalTasks.some((task) => task.version < 1 || !task.instructions.trim() || !task.skillIds.length || task.skillIds.some((id) => !template.skillIds.includes(id)))) return false;
  for (const question of template.questions) {
    if (question.type !== "scenario" && (!question.choices?.length || !question.correctChoiceIds?.length || question.correctChoiceIds.some((id) => !question.choices?.some((choice) => choice.id === id)))) return false;
    if (question.type === "single_choice" && question.correctChoiceIds?.length !== 1) return false;
    if (question.partialCredit && (question.type !== "multi_select" || !question.partialCredit.enabled || question.partialCredit.pointsPerCorrectChoice < 0 || question.partialCredit.incorrectChoicePenalty < 0)) return false;
    if (question.type === "scenario" && !question.scenarioRubric?.criteria.length) return false;
  }
  const ranges = Object.values(template.proficiencyThresholds ?? {}).filter((range): range is { minimum: number; maximum: number } => Boolean(range)).sort((a, b) => a.minimum - b.minimum);
  return ranges.every((range, index) => range.minimum >= 0 && range.maximum <= 100 && range.minimum <= range.maximum && (index === 0 || ranges[index - 1].maximum < range.minimum));
}

export function isEligibleAssessment(template: AssessmentTemplate, roleId?: string): boolean {
  return template.status === "approved" && (!roleId || template.technologyRoleIds.includes(roleId));
}

export function selectAssessments(templates: AssessmentTemplate[], roleId?: string, skillIds: string[] = []): AssessmentTemplate[] {
  return templates.filter((item) => isEligibleAssessment(item, roleId) && (!skillIds.length || item.skillIds.some((skill) => skillIds.includes(skill))));
}

export function getAttemptCompletion(template: AssessmentTemplate, responses: AssessmentResponse[], submissions: PracticalSubmission[]): { complete: boolean; missingRequiredQuestionIds: string[]; missingRequiredTaskIds: string[] } {
  const answered = new Set(responses.filter((response) => Boolean(response.text?.trim() || response.selectedChoiceIds?.length)).map((response) => `${response.questionId}:${response.questionVersion}`));
  const submitted = new Set(submissions.map((item) => item.taskId));
  const missingRequiredQuestionIds = template.questions.filter((question) => question.required && !answered.has(`${question.id}:${question.version}`)).map((question) => question.id);
  const missingRequiredTaskIds = template.practicalTasks.filter((task) => task.required && !submitted.has(task.id)).map((task) => task.id);
  return { complete: !missingRequiredQuestionIds.length && !missingRequiredTaskIds.length, missingRequiredQuestionIds, missingRequiredTaskIds };
}

export function submitAttempt(template: AssessmentTemplate, attempt: AssessmentAttempt, responses: AssessmentResponse[], submissions: PracticalSubmission[], submittedAt: string): AssessmentAttempt {
  const completion = getAttemptCompletion(template, responses, submissions);
  return { ...attempt, state: completion.complete ? "submitted" : "incomplete", submittedAt, responseIds: responses.map((item) => item.id), submissionIds: submissions.map((item) => item.id) };
}

function scoreQuestion(question: AssessmentQuestion, response: AssessmentResponse): number | undefined {
  const selected = [...new Set(response.selectedChoiceIds ?? [])].sort();
  if (question.type === "scenario" || !selected.length) return undefined;
  const correct = [...new Set(question.correctChoiceIds ?? [])].sort();
  if (!correct.length || selected.some((id) => !question.choices?.some((choice) => choice.id === id))) return undefined;
  if (question.type === "single_choice" || !question.partialCredit?.enabled) return selected.join("|") === correct.join("|") ? question.maxPoints : 0;
  const selectedCorrect = selected.filter((id) => correct.includes(id)).length;
  const selectedWrong = selected.length - selectedCorrect;
  return Math.max(0, Math.min(question.maxPoints, selectedCorrect * question.partialCredit.pointsPerCorrectChoice - selectedWrong * question.partialCredit.incorrectChoicePenalty));
}

export function evaluateAttempt(template: AssessmentTemplate, attempt: AssessmentAttempt, responses: AssessmentResponse[], submissions: PracticalSubmission[], evaluatedAt: string): EvaluationRecord {
  if (!validateAssessmentTemplate(template) || template.status !== "approved" || attempt.templateId !== template.id || attempt.templateVersion !== template.version || attempt.scoringVersion !== template.scoringVersion) throw new Error("Attempt content version does not match an approved assessment version.");
  if (responses.some((response) => !template.questions.some((question) => question.id === response.questionId && question.version === response.questionVersion)) || new Set(responses.map((response) => `${response.questionId}:${response.questionVersion}`)).size !== responses.length) throw new Error("Responses must match unique question versions in this assessment.");
  if (responses.some((response) => {
    const question = template.questions.find((item) => item.id === response.questionId && item.version === response.questionVersion);
    return question?.type !== "scenario" && (response.selectedChoiceIds ?? []).some((id) => !question?.choices?.some((choice) => choice.id === id));
  })) throw new Error("Responses contain a choice outside the approved question version.");
  const completion = getAttemptCompletion(template, responses, submissions);
  if (!completion.complete) throw new Error("Required assessment items are unanswered or tasks are not submitted.");
  const responseMap = new Map(responses.map((item) => [`${item.questionId}:${item.questionVersion}`, item]));
  const itemResults = template.questions.map((question) => {
    const response = responseMap.get(`${question.id}:${question.version}`);
    if (!response) return { questionId: question.id, questionVersion: question.version, maxPoints: question.maxPoints, status: "unanswered" as const };
    const score = scoreQuestion(question, response);
    return score === undefined
      ? { questionId: question.id, questionVersion: question.version, maxPoints: question.maxPoints, status: "pending_review" as const }
      : { questionId: question.id, questionVersion: question.version, maxPoints: question.maxPoints, score, status: "scored" as const };
  });
  const pending = itemResults.some((item) => item.status === "pending_review") || template.practicalTasks.length > 0;
  return { id: `${attempt.id}:evaluation`, attemptId: attempt.id, evaluator: pending ? "rubric_reviewer" : "deterministic_key", status: pending ? "pending_review" : "complete", scoringVersion: template.scoringVersion, evaluatedAt: pending ? undefined : evaluatedAt, itemResults };
}

export function deriveSkillAssessments(input: { candidateId: string; attemptId: string; template: AssessmentTemplate; evaluation: EvaluationRecord; assessedAt: string }): SkillAssessment[] {
  const bySkill = new Map<string, { score: number; max: number; count: number }>();
  const pendingSkills = new Set(input.evaluation.itemResults.filter((item) => item.status === "pending_review").flatMap((item) => input.template.questions.find((question) => question.id === item.questionId && question.version === item.questionVersion)?.skillIds ?? []));
  for (const item of input.evaluation.itemResults) {
    if (item.status !== "scored" || item.score === undefined) continue;
    const question = input.template.questions.find((candidate) => candidate.id === item.questionId && candidate.version === item.questionVersion);
    if (!question) throw new Error("Evaluation references unknown question content.");
    for (const skillId of question.skillIds) {
      const total = bySkill.get(skillId) ?? { score: 0, max: 0, count: 0 };
      total.score += item.score; total.max += item.maxPoints; total.count += 1; bySkill.set(skillId, total);
    }
  }
  return [...bySkill].filter(([skillId]) => !pendingSkills.has(skillId)).map(([skillId, score]) => {
    const percent = score.max ? (score.score / score.max) * 100 : undefined;
    const thresholds = input.template.proficiencyThresholds;
    const proficiency = percent === undefined ? undefined : (Object.entries(thresholds ?? {})
      .filter(([, range]) => range && percent >= range.minimum && percent <= range.maximum)
      .map(([level]) => level)[0] as ProficiencyLevel | undefined);
    const configured = Boolean(thresholds && Object.keys(thresholds).length);
    const result: SkillAssessment = {
      id: `${input.attemptId}:${skillId}`, candidateId: input.candidateId, skillId, assessmentType: "assignment",
      outcome: proficiency ? "demonstrated" : configured ? "not_yet_demonstrated" : "inconclusive",
      evidenceIds: [], assessedAt: input.assessedAt, attemptId: input.attemptId,
      assessmentVersion: input.template.version, scoringVersion: input.template.scoringVersion,
      ...(proficiency ? { proficiency } : {}),
    };
    const validated = parseSkillAssessment(result);
    if (!validated.success) throw new Error("Derived skill result failed validation.");
    return validated.data;
  });
}

export function appendRetake(history: AssessmentAttempt[], next: AssessmentAttempt): AssessmentAttempt[] {
  if (history.some((item) => item.id === next.id)) throw new Error("Attempt identifiers must be unique; retakes are new attempts.");
  return [...history, next];
}

export function associateEvidence(input: { evidence: SkillEvidence; candidateId: string; allowedSourceIds: string[] }): SkillEvidence {
  const parsed = parseSkillEvidence(input.evidence);
  if (!parsed.success || parsed.data.candidateId !== input.candidateId) throw new Error("Evidence candidate or shape is invalid.");
  if (parsed.data.sourceType !== "self_report" && !input.allowedSourceIds.includes(parsed.data.sourceId ?? "")) throw new Error("Evidence source is not part of this candidate's records.");
  return parsed.data;
}

export function acceptCandidateEvidence(evidence: SkillEvidence, candidateId: string, allowedSourceIds: string[]): SkillEvidence {
  if (evidence.state !== "unverified" && evidence.state !== "evidenced" || evidence.verifiedBy || evidence.verificationId || evidence.verifiedAt) throw new Error("Candidate input cannot promote evidence to assessed or verified.");
  return associateEvidence({ evidence, candidateId, allowedSourceIds });
}

export function verifySkillEvidence(input: { verification: SkillVerification; candidateId: string; authorizedReviewerIds: string[]; evidence: SkillEvidence[] }): SkillVerification {
  const item = input.verification;
  if (item.candidateId !== input.candidateId || item.reviewerId === item.candidateId || !input.authorizedReviewerIds.includes(item.reviewerId) || !item.reviewerId.trim() || !item.basis.trim() || !Number.isFinite(Date.parse(item.verifiedAt)) || !item.evidenceIds.length) throw new Error("Verification requires an authorized reviewer, timestamp, evidence, and basis.");
  if (input.evidence.some((record) => record.candidateId !== item.candidateId || record.skillId !== item.skillId || !item.evidenceIds.includes(record.id))) throw new Error("Verification evidence does not match the candidate skill.");
  return item;
}
