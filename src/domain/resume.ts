import type { CandidateCertification, CandidateEducation, CandidateExperience, CandidateProject, ResumeDraft, ResumeIntegrityFinding, ResumeLayout, ResumeSection, SkillAssessment, SkillEvidence, SkillVerification } from "./contracts";

export type ResumeIntegritySources = {
  candidateId: string;
  experiences?: CandidateExperience[];
  education?: CandidateEducation[];
  certifications?: CandidateCertification[];
  projects?: CandidateProject[];
  evidence?: SkillEvidence[];
  assessments?: SkillAssessment[];
  verifications?: SkillVerification[];
  now?: string;
};

const sectionTitles: Record<ResumeSection["kind"], string> = {
  contact: "Contact details", headline: "Professional headline", summary: "Summary", education: "Education", experience: "Experience", skills: "Technical skills", projects: "Projects", certifications: "Certifications", achievements: "Achievements", additional: "Additional information",
};

export function createResumeSections(layout: ResumeLayout): ResumeSection[] {
  const kinds: ResumeSection["kind"][] = layout === "fresher"
    ? ["contact", "headline", "education", "skills", "projects", "experience", "certifications", "achievements", "additional"]
    : layout === "experienced"
      ? ["contact", "headline", "summary", "experience", "skills", "projects", "education", "certifications", "achievements", "additional"]
      : ["contact", "headline", "summary", "experience", "skills", "projects", "education", "certifications", "achievements", "additional"];
  return kinds.map((kind, order) => ({ id: `section-${kind}`, kind, title: sectionTitles[kind], order, visible: ["contact", "headline", "education"].includes(kind), claims: [] }));
}

export function addResumeSection(sections: ResumeSection[], kind: ResumeSection["kind"]): ResumeSection[] {
  if (sections.some((section) => section.kind === kind)) return sections;
  return [...sections, { id: `section-${kind}-${sections.length}`, kind, title: sectionTitles[kind], order: sections.length, visible: true, claims: [] }];
}

export function removeResumeSection(sections: ResumeSection[], sectionId: string): ResumeSection[] {
  return sections.filter((section) => section.id !== sectionId).map((section, order) => ({ ...section, order }));
}

export function reorderResumeSection(sections: ResumeSection[], sectionId: string, direction: -1 | 1): ResumeSection[] {
  const ordered = [...sections].sort((a, b) => a.order - b.order);
  const index = ordered.findIndex((section) => section.id === sectionId);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= ordered.length) return ordered;
  [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
  return ordered.map((section, order) => ({ ...section, order }));
}

function monthNumber(date: { year?: number; month?: number } | undefined): number | undefined {
  return date?.year === undefined ? undefined : date.year * 12 + (date.month ?? 1);
}

function normalized(text: string): string {
  return text.toLocaleLowerCase().replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
}

export function analyzeResumeIntegrity(draft: ResumeDraft, sources: ResumeIntegritySources): ResumeIntegrityFinding[] {
  if (draft.candidateId !== sources.candidateId) return [];
  const findings: ResumeIntegrityFinding[] = [];
  const add = (sectionId: string, claimId: string | undefined, category: ResumeIntegrityFinding["category"], severity: ResumeIntegrityFinding["severity"], explanation: string, recommendedAction: string) => {
    const key = `${category}:${sectionId}:${claimId ?? "section"}`;
    if (findings.some((item) => item.id === key)) return;
    findings.push({ id: key, candidateId: draft.candidateId, category, severity, explanation, affectedSectionId: sectionId, ...(claimId ? { affectedClaimId: claimId } : {}), recommendedAction, reviewState: "open" });
  };
  const claims = draft.sections.flatMap((section) => section.claims.map((claim) => ({ section, claim })));
  const seen = new Map<string, { sectionId: string; claimId: string }>();
  const now = Date.parse(sources.now ?? new Date().toISOString());
  const oneYear = 365 * 24 * 60 * 60 * 1000;
  const experiencesById = new Map((sources.experiences ?? []).map((item) => [item.id, item]));
  const projectsById = new Map((sources.projects ?? []).map((item) => [item.id, item]));
  const evidenceById = new Map((sources.evidence ?? []).filter((item) => item.candidateId === sources.candidateId).map((item) => [item.id, item]));

  for (const { section, claim } of claims) {
    const textKey = normalized(claim.text);
    if (textKey) {
      const prior = seen.get(textKey);
      if (prior) add(section.id, claim.id, "repeated_content", "review", "This text exactly repeats another resume claim after case, whitespace, and ending punctuation are normalized.", "Keep the version that best fits, or rewrite one claim with distinct information.");
      else seen.set(textKey, { sectionId: section.id, claimId: claim.id });
    }
    if (claim.startDate && claim.endDate && monthNumber(claim.startDate) !== undefined && monthNumber(claim.endDate) !== undefined && monthNumber(claim.endDate)! < monthNumber(claim.startDate)!) {
      add(section.id, claim.id, "invalid_dates", "warning", "The end date precedes the start date.", "Check the month and year; partial month/year dates are supported.");
    }
    if (claim.claimType === "skill") {
      const referenced = claim.sourceReferences.map((ref) => ref.sourceType === "skill_evidence" ? evidenceById.get(ref.sourceId) : undefined).filter((item): item is SkillEvidence => Boolean(item));
      const established = referenced.some((item) => item.skillId === claim.skillId && item.sourceType !== "self_report" && ["evidenced", "assessed", "verified"].includes(item.state));
      const verified = claim.sourceReferences.some((ref) => ref.sourceType === "verification" && sources.verifications?.some((item) => item.id === ref.sourceId && item.candidateId === sources.candidateId && item.skillId === claim.skillId));
      if (!established && !verified) add(section.id, claim.id, "unsupported_skill", "review", "The referenced information does not establish this technical skill. Self-reported interests alone do not demonstrate proficiency; this finding does not mean the claim is false.", "Add relevant project, assessed, or verified evidence, or keep the skill clearly labeled as self-reported.");
      const assessments = (sources.assessments ?? []).filter((item) => item.candidateId === sources.candidateId && item.skillId === claim.skillId && now - Date.parse(item.assessedAt) <= oneYear && now >= Date.parse(item.assessedAt));
      const latest = assessments.sort((a, b) => Date.parse(b.assessedAt) - Date.parse(a.assessedAt))[0];
      if (latest && latest.outcome !== "demonstrated") add(section.id, claim.id, "assessment_consistency", "information", latest.outcome === "inconclusive" ? "A recent assessment for this skill was inconclusive; it does not establish or disprove the resume claim." : "A recent assessment did not yet demonstrate this skill; it does not establish that the resume claim is false.", "Review the claim and assessment context, or add newer supporting evidence.");
    }
    if ((claim.claimType === "numerical_achievement" || /\b\d+(?:\.\d+)?\s*(?:%|percent|x|million|billion|k\b|users?|customers?|revenue|sales|hours?|days?)\b/i.test(claim.text)) && !claim.sourceReferences.length) {
      add(section.id, claim.id, "unsupported_number", "review", "This claim contains a measurable result without a linked source reference.", "Add a source or clarify that the number is an estimate; do not add a number unless it is accurate.");
    }
    const experienceRef = claim.sourceReferences.find((ref) => ref.sourceType === "experience");
    if (claim.claimType === "experience") {
      const source = experienceRef ? experiencesById.get(experienceRef.sourceId) : undefined;
      if (!source || source.title.trim().length < 3 || !source.organization && !source.description || claim.text.trim().length < 45 && !source?.organization && !source?.description) add(section.id, claim.id, "missing_details", "information", "This experience has limited context to help a reader understand the work.", "Add accurate organization or context, responsibilities, dates, or a concise description.");
    }
    const projectRef = claim.sourceReferences.find((ref) => ref.sourceType === "project");
    if (claim.claimType === "project" && projectRef) {
      const project = projectsById.get(projectRef.sourceId);
      if (!project || project.description.trim().length < 20) add(section.id, claim.id, "project_gaps", "information", "This project has little supporting detail available in the session source records.", "Describe what you personally built or contributed, the tools used, and the outcome when known.");
    }
    if (claim.claimType === "experience" && /\b(responsible for|worked on|helped with|various tasks|duties included)\b/i.test(claim.text)) {
      add(section.id, claim.id, "vague_description", "information", "This description uses a broad phrase that may not explain the work clearly.", "Consider naming a specific responsibility or contribution without adding unsupported outcomes.");
    }
    if (claim.authorship === "profile_derived" && claim.sourceReferences.length === 0) add(section.id, claim.id, "missing_support", "review", "This profile-derived claim has no linked profile source.", "Link the source information or rewrite it as a candidate-authored statement.");
  }

  const experiences = sources.experiences ?? [];
  for (let i = 0; i < experiences.length; i++) for (let j = i + 1; j < experiences.length; j++) {
    const first = experiences[i], second = experiences[j];
    const firstStart = monthNumber(first.startDate), secondStart = monthNumber(second.startDate);
    const firstEnd = first.isCurrent ? Number.POSITIVE_INFINITY : monthNumber(first.endDate);
    const secondEnd = second.isCurrent ? Number.POSITIVE_INFINITY : monthNumber(second.endDate);
    if (firstStart !== undefined && secondStart !== undefined && firstEnd !== undefined && secondEnd !== undefined && firstStart <= secondEnd && secondStart <= firstEnd) {
      const section = draft.sections.find((item) => item.claims.some((claim) => claim.sourceReferences.some((ref) => ref.sourceType === "experience" && [first.id, second.id].includes(ref.sourceId))));
      if (section) add(section.id, undefined, "potential_overlap", "review", `The recorded date ranges for “${first.title}” and “${second.title}” overlap. This can be valid, for example for concurrent work, and needs clarification.`, "Confirm the dates and whether the roles were concurrent; overlapping roles are not automatically rejected.");
    }
  }
  const experienceClaims = claims.filter(({ claim }) => claim.claimType === "experience");
  for (let i = 0; i < experienceClaims.length; i++) for (let j = i + 1; j < experienceClaims.length; j++) {
    const first = experienceClaims[i], second = experienceClaims[j];
    const firstStart = monthNumber(first.claim.startDate), secondStart = monthNumber(second.claim.startDate);
    const firstEnd = first.claim.isCurrent ? Number.POSITIVE_INFINITY : monthNumber(first.claim.endDate);
    const secondEnd = second.claim.isCurrent ? Number.POSITIVE_INFINITY : monthNumber(second.claim.endDate);
    if (firstStart !== undefined && secondStart !== undefined && firstEnd !== undefined && secondEnd !== undefined && firstStart <= secondEnd && secondStart <= firstEnd) {
      add(first.section.id, first.claim.id, "potential_overlap", "review", `The date ranges for “${first.claim.text}” and “${second.claim.text}” overlap. This can be valid, for example for concurrent work, and needs clarification.`, "Confirm the dates and whether the roles were concurrent; overlapping roles are not automatically rejected.");
    }
  }
  return findings;
}

export function setFindingReviewState(findings: ResumeIntegrityFinding[], findingId: string, reviewState: ResumeIntegrityFinding["reviewState"]): ResumeIntegrityFinding[] {
  return findings.map((finding) => finding.id === findingId ? { ...finding, reviewState } : finding);
}
