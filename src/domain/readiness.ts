import type { CompetencyGap, CourseRecord, ProficiencyLevel, SkillAssessment, SkillEvidence } from "./contracts";

const levelRank: Record<ProficiencyLevel, number> = { awareness: 1, working: 2, proficient: 3, advanced: 4 };

export function classifyCompetencyGap(input: {
  skillId: string;
  requiredLevel: ProficiencyLevel;
  evidence: SkillEvidence[];
  assessments?: SkillAssessment[];
  resumeEvidencePresent: boolean;
}): CompetencyGap {
  const skillEvidence = input.evidence.filter((item) => item.skillId === input.skillId);
  const formalAssessments = (input.assessments ?? []).filter((item) => item.skillId === input.skillId && item.assessmentType !== "self_assessment" && item.outcome !== "inconclusive");
  const observations = [
    ...skillEvidence.filter((item) => (item.state === "assessed" || item.state === "verified") && item.proficiency)
      .map((item) => ({ at: item.recordedAt, proficiency: item.proficiency, demonstrated: true })),
    ...formalAssessments.map((item) => ({ at: item.assessedAt, proficiency: item.proficiency, demonstrated: item.outcome === "demonstrated" })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const latest = observations[0];
  const best = latest?.demonstrated ? latest.proficiency : undefined;
  let classification: CompetencyGap["classification"];
  if (latest && !latest.demonstrated) classification = "confirmed_gap";
  else if (best && levelRank[best] < levelRank[input.requiredLevel]) classification = "confirmed_gap";
  else if (best) classification = "no_gap";
  else if (skillEvidence.length && !input.resumeEvidencePresent && skillEvidence.some((item) => item.sourceType === "resume" || item.state === "evidenced")) classification = "resume_evidence_missing";
  else classification = "assessment_needed";
  return { skillId: input.skillId, requiredLevel: input.requiredLevel, classification, resumeEvidencePresent: input.resumeEvidencePresent, ...(best ? { currentLevel: best } : {}) };
}

export function recommendCourses(input: {
  technologyRoleId: string;
  gaps: CompetencyGap[];
  catalog: CourseRecord[];
  skillEvidence: SkillEvidence[];
  assessments?: SkillAssessment[];
}): { recommendations: Array<{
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
}>; uncoveredSkillIds: string[]; noDirectCourseAvailable: boolean } {
  const gaps = input.gaps.filter((gap) => gap.classification === "confirmed_gap");
  const recommendations = input.catalog.flatMap((course) => {
    if (course.status !== "approved" || !course.available) return [];
    const mapping = course.roleMappings.find((item) => item.technologyRoleId === input.technologyRoleId);
    if (!mapping) return [];
    const prerequisitesMet = course.prerequisites.every((prerequisite) => {
      const evidenceLevels = input.skillEvidence.filter((item) => item.skillId === prerequisite.skillId && (item.state === "assessed" || item.state === "verified") && item.proficiency)
        .map((item) => ({ at: item.recordedAt, demonstrated: true, level: item.proficiency }));
      const assessmentLevels = (input.assessments ?? []).filter((item) => item.skillId === prerequisite.skillId && item.assessmentType !== "self_assessment")
        .map((item) => ({ at: item.assessedAt, demonstrated: item.outcome === "demonstrated", level: item.proficiency }));
      const latest = [...evidenceLevels, ...assessmentLevels].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
      return Boolean(latest?.demonstrated && latest.level && levelRank[latest.level] >= levelRank[prerequisite.minimumLevel]);
    });
    if (!prerequisitesMet) return [];
    const coveredSkillIds = [...new Set(mapping.skillIds.filter((id) => gaps.some((gap) => gap.skillId === id) && course.skillsTaught.some((skill) => skill.skillId === id)))];
    if (!coveredSkillIds.length) return [];
    const modules = course.modules.filter((module) => course.skillsTaught.some((skill) => coveredSkillIds.includes(skill.skillId) && skill.moduleIds.includes(module.id)));
    const outcomeIds = [...new Set(modules.flatMap((module) => module.learningOutcomeIds))];
    return [{
      courseId: course.id,
      courseVersion: course.version,
      name: course.name,
      whyRecommended: `This approved course explicitly maps to ${coveredSkillIds.length} confirmed skill gap${coveredSkillIds.length === 1 ? "" : "s"} for the selected technology role.`,
      coveredSkillIds,
      moduleTitles: modules.map((module) => module.title),
      learningOutcomes: course.learningOutcomes.filter((outcome) => outcomeIds.includes(outcome.id)).map((outcome) => outcome.description),
      practicalProjects: course.practicalProjects.filter((project) => project.outcomeIds.some((id) => outcomeIds.includes(id))).map((project) => project.description),
      officialPageUrl: course.officialPageUrl,
      ctaLabel: "Explore Wrench Wise Course" as const,
    }];
  }).sort((a, b) => b.coveredSkillIds.length - a.coveredSkillIds.length || a.name.localeCompare(b.name));
  const covered = new Set(recommendations.flatMap((item) => item.coveredSkillIds));
  const uncoveredSkillIds = gaps.map((gap) => gap.skillId).filter((id) => !covered.has(id));
  return { recommendations, uncoveredSkillIds, noDirectCourseAvailable: recommendations.length === 0 };
}
