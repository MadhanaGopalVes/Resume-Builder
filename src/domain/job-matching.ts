import type {
  ApprovedSkillAlias,
  AssessmentValidityPolicy,
  CandidateJobMatchContext,
  JobDescriptionDraft,
  JobDescriptionRequirement,
  JobRequirementImportance,
  JobRequirementKind,
  PreparationRecommendation,
  RequirementEvidenceReference,
  RequirementMatchResult,
  SkillDefinition,
} from "./contracts";
import { classifyCompetencyGap } from "./readiness";
import { parseJobDescriptionDraft } from "./validation";

type HeadingContext = { kind: JobRequirementKind; importance: JobRequirementImportance };
type TextLine = { text: string; start: number };

function normalizePhrase(value: string): string {
  return value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function headingContext(value: string): HeadingContext | null {
  const heading = normalizePhrase(value);
  if (!heading) return null;
  const importance: JobRequirementImportance = /\b(preferred|desired|nice to have)\b/.test(heading)
    ? "preferred"
    : /\b(required|must have|minimum|required qualifications)\b/.test(heading)
      ? "required"
      : "unspecified";
  let kind: JobRequirementKind = "unclassified";
  if (/\b(skills?|technologies|technology stack|technical stack)\b/.test(heading)) kind = "skill";
  else if (/\b(experience|employment|work history)\b/.test(heading)) kind = "experience";
  else if (/\b(education|academic|degree)\b/.test(heading)) kind = "education";
  else if (/\b(certifications?|licenses?)\b/.test(heading)) kind = "certification";
  else if (/\b(responsibilities|duties|what you will do|what you ll do)\b/.test(heading)) kind = "responsibility";
  else if (/\b(requirements?|qualifications?|what you bring)\b/.test(heading)) kind = "other";
  else if (importance !== "unspecified") kind = "other";
  return { kind, importance };
}

function isHeading(line: string): { value: string; recognized: boolean } | undefined {
  const value = line.trim().replace(/^#{1,6}\s*/, "").replace(/:$/, "").trim();
  const markdown = /^#{1,6}\s+/.test(line.trim());
  const colonLabel = /^[\p{L}][\p{L}\p{N} /&-]{0,60}:$/u.test(line.trim());
  const known = headingContext(value);
  if (markdown || colonLabel || known && /^(?:requirements?|qualifications?|skills?|education|experience|certifications?|responsibilities|preferred.*|required.*|nice to have.*|what you bring|what you will do)$/i.test(value)) {
    return { value, recognized: Boolean(known && (known.kind !== "unclassified" || known.importance !== "unspecified")) };
  }
  return undefined;
}

function approvedSkillFor(phrase: string, skills: SkillDefinition[], aliases: ApprovedSkillAlias[]): SkillDefinition | undefined {
  const normalized = normalizePhrase(phrase);
  const approved = skills.filter((skill) => skill.status === "approved");
  return approved.find((skill) => normalizePhrase(skill.name) === normalized)
    ?? aliases.filter((alias) => alias.status === "approved" && alias.sourceReference.trim() && alias.version > 0)
      .map((alias) => ({ alias, skill: approved.find((skill) => skill.id === alias.skillId) }))
      .find((item) => item.skill && normalizePhrase(item.alias.alias) === normalized)?.skill;
}

function splitList(line: TextLine): TextLine[] {
  const output: TextLine[] = [];
  const separator = /[,;]|\s+(?:and|or)\s+/gi;
  let from = 0;
  for (const match of line.text.matchAll(separator)) {
    const end = match.index ?? 0;
    const chunk = line.text.slice(from, end);
    const leading = chunk.length - chunk.trimStart().length;
    const text = chunk.trim();
    if (text) output.push({ text, start: line.start + from + leading });
    from = end + match[0].length;
  }
  const chunk = line.text.slice(from);
  const leading = chunk.length - chunk.trimStart().length;
  const text = chunk.trim().replace(/^(?:and|or)\s+/i, "").trim();
  if (text) output.push({ text, start: line.start + from + leading + (chunk.trim().match(/^(?:and|or)\s+/i)?.[0].length ?? 0) });
  return output.length ? output : [line];
}

export function createJobDescriptionDraft(input: {
  id: string;
  candidateId: string;
  sourceText: string;
  approvedSkills?: SkillDefinition[];
  approvedAliases?: ApprovedSkillAlias[];
  now?: string;
}): JobDescriptionDraft {
  const skills = input.approvedSkills ?? [];
  const aliases = input.approvedAliases ?? [];
  const requirements: JobDescriptionRequirement[] = [];
  let context: HeadingContext = { kind: "unclassified", importance: "unspecified" };
  let offset = 0;
  let title: string | undefined;
  let company: string | undefined;

  for (const raw of input.sourceText.split("\n")) {
    const lineStart = offset;
    offset += raw.length + 1;
    const line = raw.replace(/\r$/, "");
    const trimmed = line.trim();
    if (!trimmed) continue;

    const metadata = trimmed.match(/^(job\s*title|title|company)\s*:\s*(.+)$/i);
    if (metadata) {
      if (/company/i.test(metadata[1])) company = metadata[2].trim();
      else title = metadata[2].trim();
      continue;
    }

    const heading = isHeading(trimmed);
    if (heading) {
      const nextContext = headingContext(heading.value);
      if (nextContext) context = nextContext;
      else context = { kind: "unclassified", importance: "unspecified" };
      if (!heading.recognized) {
        const start = lineStart + line.indexOf(trimmed);
        requirements.push({ id: `requirement-${requirements.length + 1}`, phrase: trimmed, source: { start, end: start + trimmed.length }, kind: "unclassified", importance: "unspecified", mappingStatus: "unclassified", candidateReviewed: false });
      }
      continue;
    }

    let leading = line.length - line.trimStart().length;
    let text = line.trim();
    const bullet = text.match(/^(?:[-*•‣▪]\s+|\d+[.)]\s+)/);
    const isListItem = Boolean(bullet);
    if (bullet) {
      leading += bullet[0].length;
      text = text.slice(bullet[0].length);
      const whitespace = text.length - text.trimStart().length;
      leading += whitespace;
      text = text.trimStart();
    }

    let importance = context.importance;
    const explicitImportance = text.match(/^(required|preferred|must[- ]have|nice[- ]to[- ]have)\s*:\s*/i);
    if (explicitImportance) {
      importance = /preferred|nice/i.test(explicitImportance[1]) ? "preferred" : "required";
      leading += explicitImportance[0].length;
      text = text.slice(explicitImportance[0].length);
      const whitespace = text.length - text.trimStart().length;
      leading += whitespace;
      text = text.trimStart();
    }

    let explicitKind: JobRequirementKind | undefined;
    const typeLabel = text.match(/^(skills?|technologies|experience|education|certifications?|responsibilities)\s*:\s*/i);
    if (typeLabel) {
      const label = normalizePhrase(typeLabel[1]);
      explicitKind = label.startsWith("skill") || label === "technologies" ? "skill" : label.startsWith("experience") ? "experience" : label.startsWith("education") ? "education" : label.startsWith("certification") ? "certification" : "responsibility";
      leading += typeLabel[0].length;
      text = text.slice(typeLabel[0].length);
      const whitespace = text.length - text.trimStart().length;
      leading += whitespace;
      text = text.trimStart();
    }

    const bodyStart = line.indexOf(text, leading);
    const body: TextLine = { text, start: lineStart + Math.max(0, bodyStart) };
    const exactSkill = approvedSkillFor(text, skills, aliases);
    const kind = explicitKind ?? (context.kind !== "unclassified" ? context.kind : exactSkill ? "skill" : isListItem ? "unclassified" : "unclassified");
    const parts = kind === "skill" ? splitList(body) : [body];

    for (const part of parts) {
      const skill = kind === "skill" ? approvedSkillFor(part.text, skills, aliases) : undefined;
      const mappedSkillId = skill?.id;
      requirements.push({
        id: `requirement-${requirements.length + 1}`,
        phrase: part.text,
        source: { start: part.start, end: part.start + part.text.length },
        kind: skill ? "skill" : kind,
        importance,
        mappingStatus: mappedSkillId ? "mapped" : "unclassified",
        ...(mappedSkillId ? { mappedSkillId } : {}),
        candidateReviewed: false,
      });
    }
  }

  const now = input.now ?? new Date().toISOString();
  const draft = { id: input.id, candidateId: input.candidateId, ...(title ? { title } : {}), ...(company ? { company } : {}), sourceText: input.sourceText, requirements, createdAt: now, updatedAt: now };
  const approvedIds = new Set(skills.filter((item) => item.status === "approved").map((item) => item.id));
  const parsed = parseJobDescriptionDraft(draft, input.candidateId, approvedIds);
  if (!parsed.success) throw new Error(parsed.issues.map((issue) => `${issue.path}: ${issue.message}`).join(" "));
  return parsed.data;
}

export function reviewJobRequirement(input: {
  draft: JobDescriptionDraft;
  requirementId: string;
  correction: { kind?: JobRequirementKind; importance?: JobRequirementImportance; mappedSkillId?: string };
  approvedSkills: SkillDefinition[];
  now?: string;
}): JobDescriptionDraft {
  const exists = input.draft.requirements.some((item) => item.id === input.requirementId);
  if (!exists) throw new Error("Job description requirement was not found.");
  const approvedIds = new Set(input.approvedSkills.filter((item) => item.status === "approved").map((item) => item.id));
  if (input.correction.mappedSkillId && !approvedIds.has(input.correction.mappedSkillId)) throw new Error("Only approved skill catalogue entries can be mapped.");
  const requirements = input.draft.requirements.map((item) => {
    if (item.id !== input.requirementId) return item;
    const kind = input.correction.kind ?? item.kind;
    const mappedSkillId = kind === "skill" ? input.correction.mappedSkillId ?? (item.kind === "skill" ? item.mappedSkillId : undefined) : undefined;
    return {
      ...item,
      kind,
      importance: input.correction.importance ?? item.importance,
      mappingStatus: mappedSkillId ? (input.correction.mappedSkillId ? "candidate_corrected" as const : item.mappingStatus) : "unclassified" as const,
      ...(mappedSkillId ? { mappedSkillId } : { mappedSkillId: undefined }),
      candidateReviewed: true,
    };
  });
  const unmatched = { ...input.draft };
  delete unmatched.matchingResults;
  delete unmatched.preparationRecommendations;
  delete unmatched.matchedAt;
  delete unmatched.matchedCandidateRevision;
  const updated = { ...unmatched, requirements, updatedAt: input.now ?? new Date().toISOString() };
  const parsed = parseJobDescriptionDraft(updated, input.draft.candidateId, approvedIds);
  if (!parsed.success) throw new Error(parsed.issues.map((issue) => `${issue.path}: ${issue.message}`).join(" "));
  return parsed.data;
}

export function upsertJobDescriptionDraft(drafts: JobDescriptionDraft[], draft: JobDescriptionDraft): JobDescriptionDraft[] {
  return drafts.some((item) => item.id === draft.id) ? drafts.map((item) => item.id === draft.id ? draft : item) : [...drafts, draft];
}

export function removeJobDescriptionDraft(drafts: JobDescriptionDraft[], id: string): JobDescriptionDraft[] {
  return drafts.filter((item) => item.id !== id);
}

const words = (value: string) => ` ${normalizePhrase(value)} `;
const containsPhrase = (haystack: string, phrase: string) => Boolean(normalizePhrase(phrase)) && words(haystack).includes(words(phrase));

function policyFor(assessment: CandidateJobMatchContext["assessments"][number], policies: AssessmentValidityPolicy[]) {
  return policies.filter((policy) => policy.status === "approved" && policy.assessmentType === assessment.assessmentType
    && (!policy.rubricId || policy.rubricId === assessment.rubricId)
    && (policy.assessmentVersion === undefined || policy.assessmentVersion === assessment.assessmentVersion))
    .sort((a, b) => Number(Boolean(b.rubricId)) + Number(b.assessmentVersion !== undefined) - Number(Boolean(a.rubricId)) - Number(a.assessmentVersion !== undefined))[0];
}

function assessmentIsCurrent(assessment: CandidateJobMatchContext["assessments"][number], policies: AssessmentValidityPolicy[], now: number): boolean {
  const assessedAt = Date.parse(assessment.assessedAt);
  if (Number.isNaN(assessedAt) || assessedAt > now) return false;
  const policy = policyFor(assessment, policies);
  return !policy || now - assessedAt <= policy.validForDays * 24 * 60 * 60 * 1000;
}

function evidenceRef(sourceType: RequirementEvidenceReference["sourceType"], sourceId: string, label: string): RequirementEvidenceReference {
  return { sourceType, sourceId, label };
}

export function matchJobDescription(input: {
  draft: JobDescriptionDraft;
  context: CandidateJobMatchContext;
  approvedSkills: SkillDefinition[];
  approvedAliases?: ApprovedSkillAlias[];
  validityPolicies?: AssessmentValidityPolicy[];
  availableAssessmentSkillIds?: string[];
  now?: string;
}): { results: RequirementMatchResult[]; recommendations: PreparationRecommendation[]; matchedAt: string } {
  if (input.context.candidateId !== input.draft.candidateId) throw new Error("Candidate session does not match this job description.");
  const approvedSkills = input.approvedSkills.filter((skill) => skill.status === "approved");
  const approvedById = new Map(approvedSkills.map((skill) => [skill.id, skill]));
  const policies = input.validityPolicies ?? [];
  const now = Date.parse(input.now ?? new Date().toISOString());
  const selfReported = input.context.selfReportedSkills.filter((value) => value.trim());
  const results = input.draft.requirements.map((requirement): RequirementMatchResult => {
    if (requirement.kind === "skill") {
      const skill = requirement.mappedSkillId ? approvedById.get(requirement.mappedSkillId) : undefined;
      if (requirement.mappingStatus === "unclassified" && !skill) {
        const selfReport = selfReported.find((label) => normalizePhrase(label) === normalizePhrase(requirement.phrase));
        return selfReport
          ? { requirementId: requirement.id, classification: "self_reported", explanation: "This exact phrase matches a skill you self-reported; it has not been assessed or independently verified.", evidence: [evidenceRef("self_report", `onboarding:${requirement.id}`, selfReport)] }
          : { requirementId: requirement.id, classification: "unclassified", explanation: "No approved skill mapping is available for this requirement. Review its wording; it will not be treated as a skill gap.", evidence: [] };
      }
      if (!skill) return { requirementId: requirement.id, classification: "unclassified", explanation: "The mapped skill is not in the approved catalogue, so this requirement cannot be assessed.", evidence: [] };

      const skillId = skill.id;
      const evidence = input.context.evidence.filter((item) => item.candidateId === input.context.candidateId && item.skillId === skillId);
      const verifications = input.context.verifications.filter((item) => item.candidateId === input.context.candidateId && item.skillId === skillId
        && input.context.authorizedReviewerIds.includes(item.reviewerId)
        && item.evidenceIds.length > 0 && item.evidenceIds.every((id) => evidence.some((source) => source.id === id)));
      const validVerifiedEvidence = evidence.filter((item) => item.state === "verified" && item.verificationId && verifications.some((verification) => verification.id === item.verificationId));
      const assessments = input.context.assessments.filter((item) => item.candidateId === input.context.candidateId && item.skillId === skillId
        && item.assessmentType !== "self_assessment" && item.outcome !== "inconclusive" && assessmentIsCurrent(item, policies, now));
      const verifiedIds = new Set(validVerifiedEvidence.map((item) => item.id));
      const readiness = classifyCompetencyGap({
        skillId,
        requiredLevel: requirement.minimumLevel ?? "awareness",
        evidence: evidence.filter((item) => item.state !== "verified" || verifiedIds.has(item.id)),
        assessments,
        resumeEvidencePresent: false,
      });
      const observations = [
        ...validVerifiedEvidence.map((item) => ({ at: Date.parse(item.verifiedAt ?? item.recordedAt), type: "verification" as const, level: item.proficiency, id: item.verificationId!, label: "Authorized skill verification" })),
        ...evidence.filter((item) => item.state === "assessed" && item.proficiency).map((item) => ({ at: Date.parse(item.recordedAt), type: "skill_evidence" as const, level: item.proficiency, id: item.id, label: "Assessed skill evidence" })),
        ...assessments.map((item) => ({ at: Date.parse(item.assessedAt), type: "assessment" as const, outcome: item.outcome, level: item.proficiency, id: item.id, label: `${item.assessmentType} assessment` })),
      ].filter((item) => !Number.isNaN(item.at) && item.at <= now).sort((a, b) => b.at - a.at);
      const latest = observations[0];
      if (latest) {
        const ref = evidenceRef(latest.type, latest.id, latest.label);
        if (readiness.classification === "confirmed_gap") return { requirementId: requirement.id, classification: "confirmed_gap", explanation: `The latest applicable assessment or verification does not meet this ${skill.name} requirement. This is an evidence-based gap, not a hiring outcome.`, evidence: [ref] };
        if (requirement.minimumLevel && !latest.level) return { requirementId: requirement.id, classification: "assessment_needed", explanation: "The available result does not record a proficiency level needed to compare with this requirement.", evidence: [ref] };
        if (readiness.classification === "no_gap" || !requirement.minimumLevel && ("outcome" in latest && latest.outcome === "demonstrated" || latest.type === "verification")) return { requirementId: requirement.id, classification: "demonstrated", explanation: "An applicable assessment or authorized verification supports this skill requirement.", evidence: [ref] };
        if (requirement.minimumLevel) return { requirementId: requirement.id, classification: "confirmed_gap", explanation: `The latest assessed or verified level is below the stated ${requirement.minimumLevel} requirement.`, evidence: [ref] };
        return { requirementId: requirement.id, classification: "demonstrated", explanation: "An applicable assessment or authorized verification supports this skill requirement.", evidence: [ref] };
      }

      const projectEvidence = evidence.filter((item) => ["project", "work_experience", "coursework"].includes(item.sourceType) && item.state === "evidenced");
      const projects = input.context.projects.filter((project) => project.candidateId === input.context.candidateId && project.skillIds.includes(skillId));
      if (projectEvidence.length || projects.length) return {
        requirementId: requirement.id,
        classification: "evidence_available",
        explanation: "A project reference is available, but project descriptions alone do not establish assessed proficiency or independent verification.",
        evidence: [...projectEvidence.map((item) => evidenceRef("skill_evidence", item.id, "Project-linked skill evidence")), ...projects.map((item) => evidenceRef("project", item.id, item.title))],
      };
      const selfReport = selfReported.find((label) => normalizePhrase(label) === normalizePhrase(skill.name))
        ?? evidence.find((item) => item.sourceType === "self_report");
      const resumeClaims = input.context.resumeClaims.filter((claim) => claim.skillId === skillId || claim.claimType === "skill" && containsPhrase(claim.text, skill.name));
      if (selfReport || resumeClaims.length) return {
        requirementId: requirement.id,
        classification: "self_reported",
        explanation: "The candidate has self-reported or included this skill in a resume. A keyword or self-report does not establish proficiency.",
        evidence: [...(typeof selfReport === "string" ? [evidenceRef("self_report", `onboarding:${requirement.id}`, selfReport)] : selfReport ? [evidenceRef("skill_evidence", selfReport.id, "Candidate-reported skill")] : []), ...resumeClaims.map((claim) => evidenceRef("resume", claim.id, "Candidate-authored resume claim"))],
      };
      return { requirementId: requirement.id, classification: "assessment_needed", explanation: "The candidate information does not provide applicable assessment or project evidence for this skill. Its absence from a resume is not a confirmed gap.", evidence: [] };
    }

    const references: RequirementEvidenceReference[] = [];
    let relatedFacts: string[] = [];
    let supported = false;
    if (requirement.kind === "experience") {
      relatedFacts = input.context.experiences.flatMap((item) => [item.title, item.organization ?? "", item.industry ?? "", item.description ?? ""]);
      const duration = /\b\d+\+?\s*(?:years?|yrs?|months?)\b/i.test(requirement.phrase);
      supported = !duration && relatedFacts.some((fact) => containsPhrase(fact, requirement.phrase));
      input.context.experiences.forEach((item) => references.push(evidenceRef("experience", item.id, item.title)));
    } else if (requirement.kind === "education") {
      relatedFacts = input.context.education.flatMap((item) => [item.qualification ?? "", item.fieldOfStudy ?? "", item.institution ?? ""]);
      supported = relatedFacts.some((fact) => containsPhrase(fact, requirement.phrase));
      input.context.education.forEach((item) => references.push(evidenceRef("education", item.id, [item.qualification, item.fieldOfStudy].filter(Boolean).join(" · ") || "Candidate education information")));
    } else if (requirement.kind === "certification") {
      relatedFacts = input.context.certifications.flatMap((item) => [item.name, item.issuer ?? ""]);
      supported = relatedFacts.some((fact) => containsPhrase(fact, requirement.phrase));
      input.context.certifications.forEach((item) => references.push(evidenceRef("certification", item.id, item.name)));
    } else if (requirement.kind === "responsibility") {
      relatedFacts = [...input.context.experiences.map((item) => item.description ?? ""), ...input.context.projects.map((item) => item.description), ...input.context.resumeClaims.map((item) => item.text)];
      supported = relatedFacts.some((fact) => containsPhrase(fact, requirement.phrase));
      input.context.experiences.forEach((item) => references.push(evidenceRef("experience", item.id, item.title)));
      input.context.projects.forEach((item) => references.push(evidenceRef("project", item.id, item.title)));
      input.context.resumeClaims.forEach((item) => references.push(evidenceRef("resume", item.id, "Candidate-authored resume claim")));
    } else {
      return { requirementId: requirement.id, classification: "unclassified", explanation: "This text has not been mapped to a supported requirement type. Review it before drawing readiness conclusions.", evidence: [] };
    }

    if (supported) return { requirementId: requirement.id, classification: "supported_by_candidate_information", explanation: "The requirement wording appears in candidate-provided information. This is a profile match, not independent verification.", evidence: references };
    if (!relatedFacts.length) return { requirementId: requirement.id, classification: "information_not_available", explanation: "The session does not contain relevant candidate information to compare with this requirement.", evidence: [] };
    return { requirementId: requirement.id, classification: "candidate_clarification_needed", explanation: requirement.kind === "experience" && /\b\d+\+?\s*(?:years?|yrs?|months?)\b/i.test(requirement.phrase)
      ? "Candidate work dates or titles do not establish the requested duration. Ask the candidate to clarify; no duration was inferred."
      : "Related candidate information exists, but it does not directly establish this requirement. Ask the candidate to clarify; it is not treated as unmet.", evidence: references };
  });

  const recommendations: PreparationRecommendation[] = [];
  for (const result of results) {
    const requirement = input.draft.requirements.find((item) => item.id === result.requirementId)!;
    if (result.classification === "demonstrated" || result.classification === "supported_by_candidate_information") continue;
    if (result.classification === "unclassified") recommendations.push({ requirementId: result.requirementId, action: "review_requirement", description: "Review the source wording and classify it only when the meaning is clear." });
    else if (result.classification === "self_reported") recommendations.push({ requirementId: result.requirementId, action: "add_evidence", description: "Add a relevant project or approved assessment result if you have one; keep self-reported status clear." });
    else if (result.classification === "evidence_available") {
      const hasAssessment = Boolean(requirement.mappedSkillId && input.availableAssessmentSkillIds?.includes(requirement.mappedSkillId));
      recommendations.push({ requirementId: result.requirementId, action: hasAssessment ? "take_assessment" : "practice_and_reassess", description: hasAssessment ? "Take an applicable approved assessment to evaluate this project-backed skill." : "Use this project as practice evidence; no applicable approved assessment is available in the current catalogue." });
    } else if (result.classification === "assessment_needed") {
      const hasAssessment = Boolean(requirement.mappedSkillId && input.availableAssessmentSkillIds?.includes(requirement.mappedSkillId));
      recommendations.push({ requirementId: result.requirementId, action: hasAssessment ? "take_assessment" : "add_evidence", description: hasAssessment ? "Take the available approved assessment for this skill." : "Add an actual project or portfolio reference; no applicable approved assessment is available yet." });
    } else if (result.classification === "confirmed_gap") recommendations.push({ requirementId: result.requirementId, action: "practice_and_reassess", description: `Practice ${requirement.phrase} using your own learning plan, then reassess the skill.` });
    else recommendations.push({ requirementId: result.requirementId, action: "clarify_profile", description: "Review the candidate information and add only accurate details that address this requirement." });
  }
  return { results, recommendations, matchedAt: input.now ?? new Date().toISOString() };
}
