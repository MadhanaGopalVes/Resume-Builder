"use client";

import Link from "next/link";
import { useState } from "react";
import type { ResumeClaim, ResumeDraft, ResumeSection, ResumeSectionKind } from "../../domain/contracts";
import { addResumeSection, analyzeResumeIntegrity, createResumeDraftFromAnswers, parseResumeDraft, removeResumeSection, reorderResumeSection } from "../../domain/index";
import { useCandidateWorkspace } from "../workspace-provider";

const kinds: ResumeSectionKind[] = ["contact", "headline", "summary", "education", "experience", "skills", "projects", "certifications", "achievements", "additional"];
const kindNames: Record<ResumeSectionKind, string> = { contact: "Contact details", headline: "Professional headline", summary: "Summary", education: "Education", experience: "Experience", skills: "Technical skills", projects: "Projects", certifications: "Certifications", achievements: "Achievements", additional: "Additional information" };
const claimTypes: ResumeClaim["claimType"][] = ["general", "skill", "numerical_achievement", "experience", "project", "qualification"];

function newClaim(): ResumeClaim { return { id: crypto.randomUUID(), text: "", claimType: "general", authorship: "candidate_authored", sourceReferences: [] }; }

export default function ResumeBuilder() {
  const { workspace, saveDraft, integritySources, saveFindingReview } = useCandidateWorkspace();
  const [activeId, setActiveId] = useState<string | null>(workspace.drafts[0]?.id ?? null);
  const [draftError, setDraftError] = useState("");
  const activeDraft = workspace.drafts.find((draft) => draft.id === activeId) ?? workspace.drafts[0] ?? null;
  const sources = integritySources();
  const references = new Set<string>([
    "candidate_profile:" + workspace.candidateId,
    ...(sources.education ?? []).map((item) => `education:${item.id}`),
    ...(sources.experiences ?? []).map((item) => `experience:${item.id}`),
    ...(sources.evidence ?? []).map((item) => `skill_evidence:${item.id}`),
    ...(sources.projects ?? []).map((item) => `project:${item.id}`),
  ]);
  const integrity = activeDraft ? analyzeResumeIntegrity(activeDraft, sources).map((finding) => ({ ...finding, reviewState: workspace.findingReviews[finding.id] ?? finding.reviewState })) : [];

  const createDraft = () => {
    if (!workspace.answers) return;
    const now = new Date().toISOString();
    const draft = createResumeDraftFromAnswers(workspace.answers, workspace.candidateId, crypto.randomUUID(), now);
    if (workspace.drafts.length > 0) draft.title = `My resume draft ${workspace.drafts.length + 1}`;
    saveDraft(draft);
    setActiveId(draft.id);
  };
  const updateDraft = (transform: (draft: ResumeDraft) => ResumeDraft) => {
    if (!activeDraft) return;
    const next = transform(activeDraft);
    const result = parseResumeDraft(next, workspace.candidateId, references);
    if (!result.success) { setDraftError(result.issues[0]?.message ?? "Please check this resume detail."); return; }
    setDraftError("");
    saveDraft({ ...result.data, updatedAt: new Date().toISOString() });
  };
  const updateSection = (sectionId: string, transform: (section: ResumeSection) => ResumeSection) => updateDraft((draft) => ({ ...draft, approvedForExport: false, sections: draft.sections.map((section) => section.id === sectionId ? transform(section) : section) }));
  const addClaim = (sectionId: string) => updateSection(sectionId, (section) => ({ ...section, visible: true, claims: [...section.claims, newClaim()] }));
  const updateClaim = (sectionId: string, claimId: string, transform: (claim: ResumeClaim) => ResumeClaim) => updateSection(sectionId, (section) => ({ ...section, claims: section.claims.map((claim) => claim.id === claimId ? transform(claim) : claim) }));

  if (!workspace.answers) return <main className="resume-app"><header className="onboarding-header"><Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">W</span><span>Wrench Wise</span></Link><span>Resume Builder</span></header><section className="resume-empty"><span className="eyebrow">Session workspace</span><h1>Start with your candidate profile</h1><p>Your onboarding details are not available in this browser session. Return to the career planner and add your background before creating a resume.</p><p className="privacy-note">The workspace is held in memory only. A browser refresh clears it; no resume data is stored or sent externally.</p><Link href="/" className="button-primary">Go to career planner <span aria-hidden="true">→</span></Link></section></main>;

  return <main className="resume-app">
    <header className="onboarding-header"><Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">W</span><span>Wrench Wise</span></Link><nav className="resume-nav" aria-label="Workspace"><Link href="/">Career planner</Link><Link href="/job-matcher">Job description matcher</Link><Link href="/assessment">Skill assessments</Link></nav></header>
    <div className="resume-heading"><div><span className="eyebrow">Resume Builder · session only</span><h1>Shape your story with care.</h1><p>Start from details you supplied, add only accurate information, and review every claim before export.</p></div>{workspace.drafts.length > 0 && <button className="button-secondary" onClick={createDraft}>New resume draft</button>}</div>
    {workspace.drafts.length > 1 && <label className="draft-picker">Current draft<select aria-label="Choose a resume draft" value={activeDraft?.id ?? ""} onChange={(event) => setActiveId(event.target.value)}>{workspace.drafts.map((draft) => <option key={draft.id} value={draft.id}>{draft.title}</option>)}</select></label>}
    {!activeDraft ? <section className="resume-empty"><h2>Your profile is ready to use</h2><p>We will bring forward the details you entered. No employers, dates, qualifications, projects, achievements, or skills are inferred.</p><button className="button-primary" onClick={createDraft}>Start a resume draft <span aria-hidden="true">→</span></button><p className="privacy-note">Refreshing or closing this tab clears your candidate profile and drafts.</p></section> : <>
      <div className="resume-workspace">
        <section className="resume-editor" aria-labelledby="editor-title">
          <div className="resume-panel-heading"><div><span className="eyebrow">Editor</span><h2 id="editor-title">Your content</h2></div><span className="completion-count">{activeDraft.sections.filter((item) => item.visible && item.claims.some((claim) => claim.text.trim())).length} sections started</span></div>
          <label className="field-label" htmlFor="draft-title">Draft name</label><input id="draft-title" value={activeDraft.title} onChange={(event) => updateDraft((draft) => ({ ...draft, title: event.target.value, approvedForExport: false }))} />
          <label className="field-label" htmlFor="target-role">Resume purpose or target role</label><input id="target-role" value={activeDraft.targetTechnologyRole ?? ""} onChange={(event) => updateDraft((draft) => ({ ...draft, targetTechnologyRole: event.target.value, approvedForExport: false }))} placeholder="Optional" />
          <label className="field-label" htmlFor="layout">Resume layout</label><select id="layout" value={activeDraft.layout} onChange={(event) => updateDraft((draft) => ({ ...draft, layout: event.target.value as ResumeDraft["layout"], approvedForExport: false }))}><option value="fresher">Fresher</option><option value="experienced">Experienced professional</option><option value="career_changer">Technology career changer</option></select>
          <p className="field-hint">Sections are flexible. Add only what applies; completion hints never block export.</p>
          <label className="field-label" htmlFor="add-section">Add a section</label><div className="add-row"><select id="add-section" defaultValue="additional">{kinds.map((kind) => <option key={kind} value={kind}>{kindNames[kind]}</option>)}</select><button className="button-secondary" onClick={() => { const element = document.getElementById("add-section") as HTMLSelectElement | null; if (element) updateDraft((draft) => ({ ...draft, sections: addResumeSection(draft.sections, element.value as ResumeSectionKind), approvedForExport: false })); }}>Add section</button></div>
          {draftError && <p className="form-error" role="alert">{draftError}</p>}
          <div className="section-editor-list">{[...activeDraft.sections].sort((a, b) => a.order - b.order).map((section, index, ordered) => <fieldset className="section-editor" key={section.id}>
            <legend><span>{section.title}</span><span className="completion-tag">{section.claims.some((claim) => claim.text.trim()) ? "Started" : "Optional"}</span></legend>
            <div className="section-tools"><label><input type="checkbox" checked={section.visible} onChange={(event) => updateSection(section.id, (item) => ({ ...item, visible: event.target.checked }))} /> Show in resume</label><button aria-label={`Move ${section.title} up`} disabled={index === 0} onClick={() => updateDraft((draft) => ({ ...draft, sections: reorderResumeSection(draft.sections, section.id, -1), approvedForExport: false }))}>↑</button><button aria-label={`Move ${section.title} down`} disabled={index === ordered.length - 1} onClick={() => updateDraft((draft) => ({ ...draft, sections: reorderResumeSection(draft.sections, section.id, 1), approvedForExport: false }))}>↓</button><button className="remove-section" onClick={() => updateDraft((draft) => ({ ...draft, sections: removeResumeSection(draft.sections, section.id), approvedForExport: false }))}>Remove section</button></div>
            <label className="field-label" htmlFor={`section-title-${section.id}`}>Section heading</label><input id={`section-title-${section.id}`} value={section.title} onChange={(event) => updateSection(section.id, (item) => ({ ...item, title: event.target.value }))} />
            {section.claims.map((claim, claimIndex) => <div className="claim-editor" key={claim.id}><label className="field-label" htmlFor={`claim-${claim.id}`}>{section.title} item {claimIndex + 1}</label><textarea id={`claim-${claim.id}`} rows={3} value={claim.text} onChange={(event) => updateClaim(section.id, claim.id, (item) => ({ ...item, text: event.target.value, authorship: "candidate_authored" }))} placeholder="Enter accurate information" />{claim.claimType === "experience" && <div className="date-fields"><label htmlFor={`start-${claim.id}`}>Start month/year <input id={`start-${claim.id}`} type="month" value={claim.startDate?.year ? `${claim.startDate.year}-${String(claim.startDate.month ?? 1).padStart(2, "0")}` : ""} onChange={(event) => { const [year, month] = event.target.value.split("-").map(Number); updateClaim(section.id, claim.id, (item) => ({ ...item, startDate: event.target.value ? { year, month } : undefined })); }} /></label><label htmlFor={`end-${claim.id}`}>End month/year <input id={`end-${claim.id}`} type="month" value={claim.endDate?.year ? `${claim.endDate.year}-${String(claim.endDate.month ?? 1).padStart(2, "0")}` : ""} disabled={claim.isCurrent} onChange={(event) => { const [year, month] = event.target.value.split("-").map(Number); updateClaim(section.id, claim.id, (item) => ({ ...item, endDate: event.target.value ? { year, month } : undefined })); }} /></label><label className="current-role"><input type="checkbox" checked={claim.isCurrent ?? false} onChange={(event) => updateClaim(section.id, claim.id, (item) => ({ ...item, isCurrent: event.target.checked, ...(event.target.checked ? { endDate: undefined } : {}) }))} /> Current role</label></div>}<div className="claim-meta"><label htmlFor={`claim-type-${claim.id}`}>Information type</label><select id={`claim-type-${claim.id}`} value={claim.claimType} onChange={(event) => updateClaim(section.id, claim.id, (item) => ({ ...item, claimType: event.target.value as ResumeClaim["claimType"] }))}>{claimTypes.map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select><span>{claim.authorship === "profile_derived" ? "From your profile" : "Written by you"}</span><button className="remove-claim" onClick={() => updateSection(section.id, (item) => ({ ...item, claims: item.claims.filter((current) => current.id !== claim.id) }))}>Remove item</button></div>{claim.sourceReferences.length > 0 && <p className="provenance-note">Source: {claim.sourceReferences.map((source) => source.sourceType.replaceAll("_", " ")).join(", ")}. Source links remain attached as you edit.</p>}</div>)}
            <button className="text-button" onClick={() => addClaim(section.id)}>Add item</button>
          </fieldset>)}</div>
        </section>

        <aside className="resume-side" aria-label="Resume review and preview">
          <section className="review-panel"><span className="eyebrow">Integrity checker</span><h2>Review claims with context</h2><p className="field-hint">Findings are prompts for review, not truth verdicts. They do not block export.</p>
            {integrity.length === 0 ? <p className="no-findings" role="status">No deterministic review prompts found in the current draft.</p> : <ul className="finding-list">{integrity.map((finding) => <li key={finding.id} className={`finding finding-${finding.severity}`}><div><strong>{finding.category.replaceAll("_", " ")}</strong><span className="finding-state">{finding.reviewState}</span></div><p>{finding.explanation}</p><p><strong>Next step:</strong> {finding.recommendedAction}</p><div className="finding-actions"><button className="text-button" onClick={() => saveFindingReview(finding.id, "reviewed")}>Mark reviewed</button><button className="text-button" onClick={() => saveFindingReview(finding.id, "acknowledged")}>Acknowledge</button></div></li>)}</ul>}
          </section>
          <section className={`resume-preview preview-${activeDraft.layout}`} aria-label={`${activeDraft.layout.replaceAll("_", " ")} resume preview`}>
            <div className="preview-top"><span>PREVIEW</span><span>{activeDraft.layout.replaceAll("_", " ")}</span></div>
            <div className="print-resume"><h2>{activeDraft.title || "Untitled resume"}</h2>{activeDraft.targetTechnologyRole && <p className="preview-target">{activeDraft.targetTechnologyRole}</p>}
              {activeDraft.sections.filter((section) => section.visible).sort((a, b) => a.order - b.order).map((section) => <section key={section.id} className="preview-section"><h3>{section.title}</h3>{section.claims.filter((claim) => claim.text.trim()).map((claim) => <p key={claim.id} className="preview-claim">{claim.text}</p>)}{section.claims.every((claim) => !claim.text.trim()) && <p className="preview-placeholder">No details added</p>}</section>)}
            </div>
          </section>
          <section className="export-panel"><label className="approval-check"><input type="checkbox" checked={activeDraft.approvedForExport} onChange={(event) => updateDraft((draft) => ({ ...draft, approvedForExport: event.target.checked }))} /><span>I have reviewed and approve the content in this resume.</span></label><p className="privacy-note">Your edits, answers, findings, and drafts are held in memory only. Refreshing or closing this session clears them.</p><button className="button-primary" disabled={!activeDraft.approvedForExport} onClick={() => window.print()}>Print or save as PDF</button>{!activeDraft.approvedForExport && <p className="approval-hint">Approve your content before opening the print dialog.</p>}</section>
        </aside>
      </div>
    </>}
    <footer className="onboarding-footer">Candidate-authored information remains identifiable. No AI, external service, or database is used.</footer>
  </main>;
}
