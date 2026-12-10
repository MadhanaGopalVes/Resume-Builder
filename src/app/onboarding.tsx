"use client";

import { useState } from "react";
import Link from "next/link";
import { buildCareerPathway } from "../domain/onboarding";
import type { CandidateSessionAnswers } from "../domain/contracts";
import { useCandidateWorkspace } from "./workspace-provider";

const steps = ["Introduction", "Education", "Experience", "Technical exposure", "Career interests", "Preferences", "Your profile", "Transition blueprint"];
type Draft = CandidateSessionAnswers;
const initial: Draft = { journey: "", education: "", subject: "", experience: "", industry: "", hasExperience: false, skills: [], targetRole: "", motivation: "", pace: "" };
const skillOptions = ["Programming", "Data analysis", "Cloud platforms", "AI and machine learning", "Databases", "Cybersecurity", "Version control", "I am not sure yet"];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const { workspace, updateAnswers } = useCandidateWorkspace();
  const draft = workspace.answers ?? initial;
  const [error, setError] = useState("");
  const blueprint = buildCareerPathway({ targetRole: draft.targetRole || "your chosen technology role", evidence: [] });
  const set = (key: keyof Draft, value: string | boolean | string[]) => updateAnswers({ ...draft, [key]: value });
  const next = () => {
    if ((step === 0 && !draft.journey) || (step === 4 && !draft.targetRole.trim())) {
      setError(step === 0 ? "Choose the option that best describes you." : "Enter a technology role you would like to explore.");
      return;
    }
    setError("");
    setStep((current) => Math.min(steps.length - 1, current + 1));
  };
  const back = () => { setError(""); setStep((current) => Math.max(0, current - 1)); };
  const toggleSkill = (skill: string) => set("skills", draft.skills.includes(skill) ? draft.skills.filter((item) => item !== skill) : [...draft.skills, skill]);

  return <main className="onboarding-page">
    <header className="onboarding-header"><Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">W</span><span>Wrench Wise</span></Link><nav className="resume-nav" aria-label="Workspace"><span>Career transition planner</span><Link href="/job-matcher">Job description matcher</Link><Link href="/resume-builder">Resume Builder</Link><Link href="/assessment">Skill assessments</Link></nav></header>
    <div className="onboarding-layout">
      <aside className="journey-rail" aria-label="Your progress">
        <p className="eyebrow">Your next chapter</p><h1>Build a path into technology.</h1>
        <p>Start with the experience you already have. A non-technical background does not limit the technology roles you can explore.</p>
        <ol>{steps.map((label, index) => <li key={label} className={index === step ? "active" : index < step ? "done" : ""}><span>{index < 6 ? index + 1 : index === 6 ? "✓" : "↗"}</span>{label}</li>)}</ol>
      </aside>

      <section className="form-panel" aria-labelledby="step-title">
        <div className="step-meta"><span>STEP {Math.min(step + 1, 6)} OF 6</span><span>{Math.round((Math.min(step, 5) / 5) * 100)}% complete</span></div>
        <div className="progress-track" role="progressbar" aria-label="Onboarding progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((Math.min(step, 5) / 5) * 100)}><span style={{ width: `${Math.round((Math.min(step, 5) / 5) * 100)}%` }} /></div>
        <form onSubmit={(event) => { event.preventDefault(); next(); }}>
          {step === 0 && <fieldset><legend id="step-title">Welcome. Where are you in your career?</legend><p className="field-hint">Choose the closest match. You can explore any technology career from here.</p><div className="choice-list">{[["student", "I am a student"], ["graduate", "I am a recent graduate or fresher"], ["technology", "I work in technology"], ["professional", "I work outside technology"], ["changing", "I am changing careers"]].map(([value, label]) => <label className="choice" key={value}><input type="radio" name="journey" value={value} checked={draft.journey === value} onChange={(event) => set("journey", event.target.value)} /><span>{label}</span></label>)}</div></fieldset>}
          {step === 1 && <fieldset><legend id="step-title">Tell us about your education</legend><p className="field-hint">Share what feels relevant. You can skip these details.</p><label className="field-label" htmlFor="education">Education level</label><select id="education" value={draft.education} onChange={(event) => set("education", event.target.value)}><option value="">Choose an option</option><option>High school</option><option>Undergraduate</option><option>Graduate degree</option><option>Postgraduate degree</option><option>Other</option><option>Prefer not to say</option></select><label className="field-label" htmlFor="subject">Field of study or subject</label><input id="subject" value={draft.subject} onChange={(event) => set("subject", event.target.value)} placeholder="For example, commerce or computer science" /></fieldset>}
          {step === 2 && <fieldset><legend id="step-title">What experience are you bringing?</legend><p className="field-hint">Work, volunteering, caregiving, and student projects can all build transferable strengths.</p><label className="choice"><input type="checkbox" checked={draft.hasExperience} onChange={(event) => set("hasExperience", event.target.checked)} /><span>I have experience I would like to include</span></label>{draft.hasExperience && <><label className="field-label" htmlFor="experience">Role or experience</label><input id="experience" value={draft.experience} onChange={(event) => set("experience", event.target.value)} placeholder="For example, Sales Manager" /><label className="field-label" htmlFor="industry">Industry or context</label><input id="industry" value={draft.industry} onChange={(event) => set("industry", event.target.value)} placeholder="For example, retail or healthcare" /></>}</fieldset>}
          {step === 3 && <fieldset><legend id="step-title">What technology have you explored?</legend><p className="field-hint">These are self-reported interests, not assessed skills. Leave everything unchecked if you are just getting started.</p><div className="check-list">{skillOptions.map((skill) => <label className="choice" key={skill}><input type="checkbox" checked={draft.skills.includes(skill)} onChange={() => toggleSkill(skill)} /><span>{skill}</span></label>)}</div></fieldset>}
          {step === 4 && <fieldset><legend id="step-title">What technology role interests you?</legend><p className="field-hint">You can name any technology role. We will only compare against role requirements after approved catalogue content is available.</p><label className="field-label" htmlFor="target-role">Role to explore</label><input id="target-role" value={draft.targetRole} onChange={(event) => set("targetRole", event.target.value)} placeholder="For example, AI Engineer" required /><label className="field-label" htmlFor="motivation">What interests you about this direction? <span className="optional">Optional</span></label><textarea id="motivation" rows={3} value={draft.motivation} onChange={(event) => set("motivation", event.target.value)} placeholder="Share what you hope to learn or work on" /></fieldset>}
          {step === 5 && <fieldset><legend id="step-title">Choose a pace that works for you</legend><p className="field-hint">This helps frame a plan. It does not predict or guarantee an outcome.</p><label className="field-label" htmlFor="pace">Time available for learning</label><select id="pace" value={draft.pace} onChange={(event) => set("pace", event.target.value)}><option value="">Choose an option</option><option>A few hours a week</option><option>Several hours a week</option><option>Flexible, I am still exploring</option><option>Not sure yet</option></select></fieldset>}
          {step === 6 && <div><span className="eyebrow">Your profile summary</span><h2 id="step-title">A starting point based on what you shared</h2><dl className="summary-list"><div><dt>Career stage</dt><dd>{draft.journey || "Not provided"}</dd></div><div><dt>Education</dt><dd>{[draft.education, draft.subject].filter(Boolean).join(" · ") || "Not provided"}</dd></div><div><dt>Experience</dt><dd>{draft.hasExperience ? [draft.experience, draft.industry].filter(Boolean).join(" · ") || "Details not provided" : "No previous work experience shared"}</dd></div><div><dt>Technology exposure</dt><dd>{draft.skills.filter((item) => item !== "I am not sure yet").join(", ") || "Not provided"} <span className="evidence-tag">Self-reported</span></dd></div><div><dt>Technology direction</dt><dd>{draft.targetRole}</dd></div></dl><p className="privacy-note">Your answers are held in this page session only. They are not saved to a database.</p></div>}
          {step === 7 && <div><span className="eyebrow">Career transition blueprint</span><h2 id="step-title">Your first steps toward {draft.targetRole}</h2><p className="blueprint-intro">Your experience in {draft.experience || "your current background"} is part of your story. It does not automatically prove technical skills, and it does not prevent you from pursuing this technology role.</p><ol className="blueprint-steps">{blueprint.steps.map((item) => <li key={item}><strong>{item}</strong><span>{item.startsWith("Review") ? `${draft.targetRole} requirements will only come from approved role catalogue records.` : item.startsWith("Assess") ? "Your selected technology interests are self-reported. Unanswered areas remain unknown, not gaps." : "Projects and assessments can help demonstrate skills over time. This plan is guidance, not a hiring guarantee."}</span></li>)}</ol>{!blueprint.catalogAvailable && <div className="catalog-empty" role="status"><strong>Approved role catalogue is not available yet</strong><span>No official course or role recommendations are shown until approved Wrench Wise catalogue records are connected.</span></div>}<p className="privacy-note">This blueprint is based only on the answers you entered in this session.</p><Link href="/assessment" className="button-secondary">Explore skill assessments</Link></div>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions">{step > 0 && <button className="button-secondary" type="button" onClick={back}>Back</button>}{step < 7 ? <button className="button-primary" type="submit">{step === 5 ? "Review my profile" : step === 6 ? "Build my transition blueprint" : "Continue"}<span aria-hidden="true">→</span></button> : <><Link href="/resume-builder" className="button-primary">Build a resume <span aria-hidden="true">→</span></Link><button className="button-secondary" type="button" onClick={() => { setStep(0); updateAnswers(initial); }}>Start over</button></>}</div>
        </form>
      </section>
    </div>
    <footer className="onboarding-footer">Wrench Wise · Your experience belongs to you</footer>
  </main>;
}
