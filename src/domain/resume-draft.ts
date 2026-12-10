import type { CandidateSessionAnswers, ResumeDraft, ResumeLayout, ResumeSection, SkillAssessment } from "./contracts";
import { createResumeSections } from "./resume";

export function layoutForCandidate(answers: CandidateSessionAnswers): ResumeLayout {
  if (answers.journey === "student" || answers.journey === "graduate") return "fresher";
  if (answers.journey === "technology") return "experienced";
  if (answers.journey === "professional" || answers.journey === "changing" || answers.hasExperience) return "career_changer";
  return "fresher";
}

export function createResumeDraftFromAnswers(answers: CandidateSessionAnswers, candidateId: string, id: string, now: string): ResumeDraft {
  const layout = layoutForCandidate(answers);
  const sections = createResumeSections(layout);
  const ref = (sourceType: "candidate_profile" | "education" | "experience" | "skill_evidence", sourceId: string) => ({ candidateId, sourceType, sourceId });
  const addClaims = (kind: ResumeSection["kind"], claims: ResumeSection["claims"]) => {
    const section = sections.find((item) => item.kind === kind);
    if (section && claims.length) { section.visible = true; section.claims = claims; }
  };
  const careerText = answers.targetRole.trim();
  addClaims("headline", careerText ? [{ id: "claim-career-direction", text: `Exploring a transition into ${careerText}`, claimType: "general", authorship: "profile_derived", sourceReferences: [ref("candidate_profile", candidateId)] }] : []);
  addClaims("education", answers.education || answers.subject ? [{ id: "claim-education", text: [answers.education, answers.subject].filter(Boolean).join(" · "), claimType: "qualification", authorship: "profile_derived", sourceReferences: [ref("education", "onboarding-education")] }] : []);
  addClaims("experience", answers.hasExperience && answers.experience.trim() ? [{ id: "claim-experience", text: answers.experience.trim(), claimType: "experience", authorship: "profile_derived", sourceReferences: [ref("experience", "onboarding-experience")] }] : []);
  const selfReportedSkills = answers.skills.filter((skill) => skill !== "I am not sure yet");
  addClaims("skills", selfReportedSkills.map((skill, index) => ({ id: `claim-skill-${index}`, text: skill, claimType: "skill" as const, authorship: "profile_derived" as const, skillId: `candidate-interest-${index}`, sourceReferences: [ref("skill_evidence", `onboarding-skill-${index}`)] })));
  return { id, candidateId, title: "My resume draft", ...(careerText ? { targetTechnologyRole: careerText } : {}), layout, sections, createdAt: now, updatedAt: now, approvedForExport: false };
}

export function assessSkillClaimState(assessments: SkillAssessment[], candidateId: string, skillId: string): "demonstrated" | "not_yet_demonstrated" | "inconclusive" | "unknown" {
  const latest = assessments.filter((item) => item.candidateId === candidateId && item.skillId === skillId).sort((a, b) => Date.parse(b.assessedAt) - Date.parse(a.assessedAt))[0];
  return latest?.outcome ?? "unknown";
}
