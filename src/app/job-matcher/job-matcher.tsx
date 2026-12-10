"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import type { CandidateJobMatchContext, JobDescriptionDraft, JobRequirementImportance, JobRequirementKind } from "../../domain/contracts";
import { createJobDescriptionDraft, matchJobDescription, reviewJobRequirement } from "../../domain/job-matching";
import { useCandidateWorkspace } from "../workspace-provider";

const approvedSkills: [] = [];
const kinds: JobRequirementKind[] = ["skill", "experience", "education", "certification", "responsibility", "other", "unclassified"];
const importanceOptions: JobRequirementImportance[] = ["required", "preferred", "unspecified"];
const kindLabel: Record<JobRequirementKind, string> = { skill: "Technology skill", experience: "Experience", education: "Education", certification: "Certification", responsibility: "Responsibility", other: "Other", unclassified: "Needs review" };
const classificationLabel: Record<string, string> = {
  demonstrated: "Demonstrated",
  self_reported: "Self-reported",
  evidence_available: "Evidence available",
  assessment_needed: "Assessment needed",
  confirmed_gap: "Confirmed skill gap",
  unclassified: "Unclassified",
  supported_by_candidate_information: "Supported by your information",
  candidate_clarification_needed: "Clarification needed",
  information_not_available: "Information not available",
};

function clearResults(draft: JobDescriptionDraft): JobDescriptionDraft {
  const updated = { ...draft };
  delete updated.matchingResults;
  delete updated.preparationRecommendations;
  delete updated.matchedAt;
  delete updated.matchedCandidateRevision;
  return updated;
}

export default function JobMatcher() {
  const { workspace, saveJobDescription, removeJobDescription } = useCandidateWorkspace();
  const [sourceText, setSourceText] = useState("");
  const [activeId, setActiveId] = useState<string | null>(workspace.jobDescriptions[0]?.id ?? null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeDraft = workspace.jobDescriptions.find((draft) => draft.id === activeId) ?? workspace.jobDescriptions[0] ?? null;

  const createDraft = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!sourceText.trim()) {
      setError("Paste a job description before continuing.");
      return;
    }
    if (sourceText.length > 50_000) {
      setError("This job description is longer than the 50,000-character session limit. Shorten it and try again.");
      return;
    }
    try {
      const draft = createJobDescriptionDraft({ id: crypto.randomUUID(), candidateId: workspace.candidateId, sourceText, now: new Date().toISOString(), approvedSkills });
      saveJobDescription(draft);
      setActiveId(draft.id);
      setSourceText("");
      setError("");
      setNotice("Job description added to this session. Review each extracted line before matching.");
    } catch {
      setError("We could not read this text. Check the pasted content and try again.");
    }
  };

  const updateRequirement = (requirementId: string, correction: { kind?: JobRequirementKind; importance?: JobRequirementImportance }) => {
    if (!activeDraft) return;
    const updated = reviewJobRequirement({ draft: activeDraft, requirementId, correction, approvedSkills, now: new Date().toISOString() });
    saveJobDescription(updated);
  };

  const updateMetadata = (field: "title" | "company", value: string) => {
    if (!activeDraft) return;
    const updated = clearResults(activeDraft);
    saveJobDescription({ ...updated, [field]: value, updatedAt: new Date().toISOString() });
  };

  const runMatch = () => {
    if (!activeDraft) return;
    const answers = workspace.answers;
    const context: CandidateJobMatchContext = {
      candidateId: workspace.candidateId,
      selfReportedSkills: (answers?.skills ?? []).filter((item) => item !== "I am not sure yet"),
      evidence: [],
      assessments: workspace.assessments,
      verifications: [],
      authorizedReviewerIds: [],
      projects: [],
      resumeClaims: workspace.drafts.filter((draft) => draft.candidateId === workspace.candidateId).flatMap((draft) => draft.sections.flatMap((section) => section.claims.filter((claim) => claim.text.trim()))),
      experiences: answers?.hasExperience && answers.experience.trim() ? [{ id: "onboarding-experience", title: answers.experience.trim(), ...(answers.industry.trim() ? { industry: answers.industry.trim() } : {}), evidenceIds: [] }] : [],
      education: answers && (answers.education || answers.subject) ? [{ id: "onboarding-education", candidateId: workspace.candidateId, ...(answers.education ? { qualification: answers.education } : {}), ...(answers.subject ? { fieldOfStudy: answers.subject } : {}) }] : [],
      certifications: [],
    };
    const match = matchJobDescription({ draft: activeDraft, context, approvedSkills, now: new Date().toISOString() });
    saveJobDescription({ ...activeDraft, matchingResults: match.results, preparationRecommendations: match.recommendations, matchedAt: match.matchedAt, matchedCandidateRevision: workspace.candidateRevision, updatedAt: match.matchedAt });
    setNotice("Requirement review is ready. Results use only the information available in this session.");
  };

  const clearActive = () => {
    if (!activeDraft) return;
    const nextDraft = workspace.jobDescriptions.find((draft) => draft.id !== activeDraft.id) ?? null;
    removeJobDescription(activeDraft.id);
    setActiveId(nextDraft?.id ?? null);
    setNotice("This job description was cleared. Your candidate profile and other job descriptions remain in the session.");
  };

  const resultsAreCurrent = Boolean(activeDraft?.matchingResults && activeDraft.matchedCandidateRevision === workspace.candidateRevision);
  const resultFor = (requirementId: string) => resultsAreCurrent ? activeDraft?.matchingResults?.find((result) => result.requirementId === requirementId) : undefined;
  const recommendationFor = (requirementId: string) => resultsAreCurrent ? activeDraft?.preparationRecommendations?.find((item) => item.requirementId === requirementId) : undefined;

  return <main className="onboarding-page job-matcher-page">
    <header className="onboarding-header">
      <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">W</span><span>Wrench Wise</span></Link>
      <nav className="resume-nav" aria-label="Workspace"><Link href="/">Career planner</Link><Link href="/resume-builder">Resume Builder</Link><Link href="/assessment">Skill assessments</Link></nav>
    </header>

    <section className="job-matcher-shell" aria-labelledby="job-matcher-title">
      <span className="eyebrow">Job description matching · session only</span>
      <h1 id="job-matcher-title">Compare a role with what you can show today.</h1>
      <p className="job-intro">Paste the job description, review the extracted details, then compare it with the information you have shared. Results are guidance, not a hiring prediction.</p>
      <p className="privacy-note">Job descriptions and results stay in this browser session only. Refreshing or closing the session clears them; nothing is sent to an external service.</p>

      <form className="job-paste-form" onSubmit={createDraft}>
        <label className="field-label" htmlFor="job-source">Paste job description</label>
        <textarea id="job-source" rows={9} value={sourceText} onChange={(event) => setSourceText(event.target.value)} placeholder="Paste the job description text here" aria-describedby="job-source-help" />
        <p id="job-source-help" className="field-hint">The original text is preserved for review. The parser only makes conservative, source-linked proposals. Maximum 50,000 characters.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button-primary" type="submit">Review job description <span aria-hidden="true">→</span></button>
      </form>

      {notice && <p className="job-notice" role="status" aria-live="polite">{notice}</p>}

      {workspace.jobDescriptions.length > 1 && <label className="field-label job-picker-label" htmlFor="job-picker">Current job description<select id="job-picker" value={activeDraft?.id ?? ""} onChange={(event) => setActiveId(event.target.value)}>{workspace.jobDescriptions.map((draft, index) => <option key={draft.id} value={draft.id}>{draft.title || draft.company || `Job description ${index + 1}`}</option>)}</select></label>}

      {activeDraft && <section className="job-review" aria-labelledby="job-review-title">
        <div className="job-review-heading"><div><span className="eyebrow">Review before matching</span><h2 id="job-review-title">{activeDraft.title || "Job description"}</h2></div><button type="button" className="remove-section" onClick={clearActive}>Clear this job description</button></div>
        <div className="job-metadata">
          <label className="field-label" htmlFor="job-title">Job title<input id="job-title" value={activeDraft.title ?? ""} onChange={(event) => updateMetadata("title", event.target.value)} placeholder="Not identified in source" /></label>
          <label className="field-label" htmlFor="job-company">Company<input id="job-company" value={activeDraft.company ?? ""} onChange={(event) => updateMetadata("company", event.target.value)} placeholder="Not identified in source" /></label>
        </div>
        <details className="job-source-details"><summary>View original job description</summary><pre>{activeDraft.sourceText}</pre></details>
        <p className="field-hint">Required and preferred lines stay separate. Review the type and importance; unmapped lines remain unclassified. No production skill catalogue is published yet.</p>
        {activeDraft.requirements.length === 0 ? <p className="catalog-empty" role="status">No requirement lines could be extracted. The original description is still available above.</p> : <div className="job-requirement-list">
          {activeDraft.requirements.map((requirement) => {
            const result = resultFor(requirement.id);
            const recommendation = recommendationFor(requirement.id);
            return <article className="job-requirement" key={requirement.id}>
              <p className="job-source-phrase">{activeDraft.sourceText.slice(requirement.source.start, requirement.source.end)}</p>
              <p className="job-source-position">Source characters {requirement.source.start}–{requirement.source.end}</p>
              <div className="job-requirement-controls">
                <label className="field-label" htmlFor={`kind-${requirement.id}`}>Requirement type<select id={`kind-${requirement.id}`} value={requirement.kind} onChange={(event) => updateRequirement(requirement.id, { kind: event.target.value as JobRequirementKind })}>{kinds.map((kind) => <option key={kind} value={kind}>{kindLabel[kind]}</option>)}</select></label>
                <label className="field-label" htmlFor={`importance-${requirement.id}`}>Importance<select id={`importance-${requirement.id}`} value={requirement.importance} onChange={(event) => updateRequirement(requirement.id, { importance: event.target.value as JobRequirementImportance })}>{importanceOptions.map((importance) => <option key={importance} value={importance}>{importance[0]?.toUpperCase()}{importance.slice(1)}</option>)}</select></label>
              </div>
              {requirement.kind === "skill" && <p className="job-mapping-note">{requirement.mappedSkillId ? "Mapped to an approved skill." : "No approved skill mapping is available for this phrase. It will remain unclassified unless it exactly matches a self-reported skill."}</p>}
              {result && <div className="job-result" aria-label={`Result: ${classificationLabel[result.classification]}`}><strong>{classificationLabel[result.classification]}</strong><p>{result.explanation}</p>{result.evidence.length > 0 && <ul>{result.evidence.map((item) => <li key={`${item.sourceType}:${item.sourceId}`}>{item.sourceType.replaceAll("_", " ")}: {item.label}</li>)}</ul>}{recommendation && <p className="job-next-step"><strong>Suggested next step:</strong> {recommendation.description}</p>}</div>}
            </article>;
          })}
        </div>}
        <button type="button" className="button-primary" onClick={runMatch}>Match candidate information</button>
        {activeDraft.matchingResults && !resultsAreCurrent && <p className="job-notice" role="status">Candidate information changed after the last match. Run matching again to refresh this report.</p>}
        {resultsAreCurrent && <p className="field-hint" role="status">This report has no overall readiness percentage. A missing or unclassified requirement is not a confirmed gap.</p>}
      </section>}
    </section>
    <footer className="onboarding-footer">Wrench Wise · Matching uses only the reviewed source and current session information</footer>
  </main>;
}
