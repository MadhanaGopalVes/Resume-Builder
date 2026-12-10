import type { SkillEvidence, TechnologyRole } from "./contracts";
import { classifyCompetencyGap } from "./readiness";

export function buildCareerPathway(input: {
  targetRole: string;
  approvedRole?: TechnologyRole;
  evidence: SkillEvidence[];
  resumeSkillIds?: string[];
}) {
  if (!input.approvedRole || input.approvedRole.status !== "approved") {
    return { targetRole: input.targetRole, catalogAvailable: false, steps: ["Review the approved role requirements when catalogue content is available.", "Assess technical skills against those requirements.", "Plan practice and reassess readiness."], gaps: [] };
  }
  const gaps = input.approvedRole.requiredCompetencies.map((competency) => classifyCompetencyGap({
    skillId: competency.skillId,
    requiredLevel: competency.minimumLevel,
    evidence: input.evidence,
    resumeEvidencePresent: input.resumeSkillIds?.includes(competency.skillId) ?? false,
  }));
  return {
    targetRole: input.approvedRole.name,
    catalogAvailable: true,
    steps: ["Compare your background with the approved role competencies.", "Assess skills that do not yet have assessment evidence.", "Build evidence through relevant projects and learning.", "Reassess readiness as evidence changes."],
    gaps,
  };
}
