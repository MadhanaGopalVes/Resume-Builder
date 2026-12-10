"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AssessmentAttempt, AssessmentResponse, AssessmentTemplate, PracticalSubmission } from "../../domain/contracts";
import { deriveSkillAssessments, evaluateAttempt, getAttemptCompletion, isEligibleAssessment } from "../../domain/assessment";
import { useCandidateWorkspace } from "../workspace-provider";

export default function AssessmentExperience({ templates }: { templates: AssessmentTemplate[] }) {
  const { workspace, saveAssessments } = useCandidateWorkspace();
  const [template, setTemplate] = useState<AssessmentTemplate | null>(null);
  const [answers, setAnswers] = useState<Record<string, string[] | string>>({});
  const [taskAnswers, setTaskAnswers] = useState<Record<string, string>>({});
  const [position, setPosition] = useState(0);
  const [review, setReview] = useState(false);
  const [results, setResults] = useState<ReturnType<typeof deriveSkillAssessments> | null>(null);
  const [error, setError] = useState("");
  const questionHeading = useRef<HTMLLegendElement>(null);
  const available = templates.filter((item) => isEligibleAssessment(item));
  const questions = template?.questions ?? [];
  const tasks = template?.practicalTasks ?? [];
  const totalItems = questions.length + tasks.length;
  const currentQuestion = position < questions.length ? questions[position] : undefined;
  const currentTask = position >= questions.length ? tasks[position - questions.length] : undefined;
  useEffect(() => { questionHeading.current?.focus(); }, [position, template]);
  const updateAnswer = (value: string) => { if (!currentQuestion) return; setAnswers((previous) => {
    const old = previous[currentQuestion.id];
    if (currentQuestion.type === "multi_select") {
      const selected = Array.isArray(old) ? old : [];
      return { ...previous, [currentQuestion.id]: selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value] };
    }
    return { ...previous, [currentQuestion.id]: value };
  }); };
  const formatAnswer = (value: string | string[] | undefined) => Array.isArray(value) ? value.join(", ") : value;

  const submit = () => {
    if (!template) return;
    const now = new Date().toISOString();
    const attempt: AssessmentAttempt = { id: crypto.randomUUID(), candidateId: workspace.candidateId, templateId: template.id, templateVersion: template.version, scoringVersion: template.scoringVersion, state: "submitted", startedAt: now, submittedAt: now, responseIds: [], submissionIds: [] };
    const responses: AssessmentResponse[] = template.questions.flatMap((question) => {
      const value = answers[question.id];
      if (!value || Array.isArray(value) && !value.length) return [];
      return [{ id: crypto.randomUUID(), attemptId: attempt.id, questionId: question.id, questionVersion: question.version, answeredAt: now, ...(Array.isArray(value) ? { selectedChoiceIds: value } : question.type === "scenario" ? { text: value } : { selectedChoiceIds: [value] }) }];
    });
    const submissions: PracticalSubmission[] = tasks.flatMap((task) => {
      const text = taskAnswers[task.id]?.trim();
      return text ? [{ id: crypto.randomUUID(), attemptId: attempt.id, taskId: task.id, taskVersion: task.version, submittedAt: now, text }] : [];
    });
    const completion = getAttemptCompletion(template, responses, submissions);
    if (!completion.complete) { setError("Answer all required questions before submitting. Unanswered optional questions will not count against you."); return; }
    try {
      const evaluation = evaluateAttempt(template, attempt, responses, submissions, now);
      const skillResults = deriveSkillAssessments({ candidateId: attempt.candidateId, attemptId: attempt.id, template, evaluation, assessedAt: now });
      setResults(skillResults);
      saveAssessments(skillResults);
      setError(evaluation.status === "pending_review" ? "Some responses are marked pending review in this session. No evaluator has been notified." : "Assessment results are ready.");
      setReview(false);
    } catch { setError("This assessment could not be evaluated. Please return to the assessment list."); }
  };

  return <main className="onboarding-page">
    <header className="onboarding-header"><Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">W</span><span>Wrench Wise</span></Link><nav className="resume-nav" aria-label="Workspace"><Link href="/">Career planner</Link><Link href="/job-matcher">Job description matcher</Link><Link href="/resume-builder">Resume Builder</Link></nav></header>
    <section className="assessment-shell" aria-live="polite">
      {!template && !results && <>
        <span className="eyebrow">Skill assessment</span><h1>Show what you know, one step at a time.</h1>
        <p className="hero-copy">Assessments are selected from approved content and matched to relevant skills. Self-reported interests and project descriptions are not treated as assessed proficiency.</p>
        {available.length === 0 ? <div className="catalog-empty assessment-empty" role="status"><strong>No approved assessments have been published yet</strong><span>We do not use sample questions as production content. Check back when reviewed assessments for your technology interests are available.</span></div> : <ul className="assessment-list">{available.map((item) => <li key={`${item.id}:${item.version}`}><div><h2>{item.title}</h2><p>{item.description}</p><span>{item.type} · {item.estimatedMinutes ? `${item.estimatedMinutes} minutes` : "Time not specified"} · version {item.version}</span></div><button className="button-primary" onClick={() => { setTemplate(item); setError(""); }}>Review instructions</button></li>)}</ul>}
        <p className="privacy-note">Assessment answers exist only in this page session and are cleared when you leave. They are not saved or sent to an external service.</p>
        <Link href="/" className="button-secondary">Return to career planner</Link>
      </>}
      {template && !review && !results && (currentQuestion || currentTask) && <>
        <span className="eyebrow">{template.type} assessment · version {template.version}</span><h1>{template.title}</h1><p className="field-hint">{template.description}</p>
        <p className="assessment-progress">{currentQuestion ? `Question ${position + 1}` : `Practical task ${position - questions.length + 1}`} of {totalItems}</p><div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={totalItems} aria-valuenow={position + 1} aria-label="Assessment progress"><span style={{ width: `${((position + 1) / totalItems) * 100}%` }} /></div>
        <fieldset className="assessment-question"><legend ref={questionHeading} tabIndex={-1}>{currentQuestion?.prompt ?? currentTask?.instructions}{currentQuestion && !currentQuestion.required && <span className="optional"> Optional</span>}</legend>
          {currentQuestion?.type === "scenario" ? <><label className="field-label" htmlFor="scenario-answer">Your response</label><textarea id="scenario-answer" rows={6} value={String(answers[currentQuestion.id] ?? "")} onChange={(event) => updateAnswer(event.target.value)} /><p className="privacy-note">This response is pending evaluator review; it will not be automatically scored.</p></> : currentQuestion ? <div className="choice-list">{currentQuestion.choices?.map((choice) => <label className="choice" key={choice.id}><input type={currentQuestion.type === "multi_select" ? "checkbox" : "radio"} name={`question-${currentQuestion.id}`} checked={(Array.isArray(answers[currentQuestion.id]) ? answers[currentQuestion.id] as string[] : [answers[currentQuestion.id]]).includes(choice.id)} onChange={() => updateAnswer(choice.id)} /><span>{choice.label}</span></label>)}</div> : <><label className="field-label" htmlFor="task-submission">Your practical response</label><textarea id="task-submission" rows={8} value={taskAnswers[currentTask!.id] ?? ""} onChange={(event) => setTaskAnswers((previous) => ({ ...previous, [currentTask!.id]: event.target.value }))} /><p className="privacy-note">Submitted work will await the configured reviewer or secure evaluation process. Code is not executed here.</p></>}
        </fieldset><p className="privacy-note">Unanswered questions are never automatically scored as incorrect.</p>
        <div className="form-actions"><button className="button-secondary" onClick={() => { if (position === 0) setTemplate(null); else setPosition(position - 1); }}>Back</button><button className="button-primary" onClick={() => { if (position + 1 === totalItems) setReview(true); else setPosition(position + 1); }}> {position + 1 === totalItems ? "Review responses" : "Next"} <span aria-hidden="true">→</span></button></div>
      </>}
      {template && review && !results && <><span className="eyebrow">Review before submission</span><h1>Check your responses</h1><ol className="response-review">{questions.map((question, index) => <li key={`${question.id}:${question.version}`}><strong>{index + 1}. {question.prompt}</strong><span>{formatAnswer(answers[question.id]) || "Not answered (optional)"}</span><button className="text-button" onClick={() => { setPosition(index); setReview(false); }}>Edit</button></li>)}{tasks.map((task, index) => <li key={`${task.id}:${task.version}`}><strong>{questions.length + index + 1}. Practical submission</strong><span>{taskAnswers[task.id]?.trim() || "Not submitted"}</span><button className="text-button" onClick={() => { setPosition(questions.length + index); setReview(false); }}>Edit</button></li>)}</ol>{error && <p role="alert" className="form-error">{error}</p>}<p className="privacy-note">Submitting runs only the approved deterministic rules in this session. Responses are not stored.</p><div className="form-actions"><button className="button-secondary" onClick={() => { setReview(false); setPosition(Math.max(0, totalItems - 1)); }}>Back</button><button className="button-primary" onClick={submit}>Submit assessment</button></div></>}
      {results && <><span className="eyebrow">Assessment summary</span><h1>Your skill-wise results</h1>{error && <p role="status" className="catalog-empty">{error}</p>}{results.length ? <ul className="skill-results">{results.map((result) => <li key={result.skillId}><strong>{result.skillId}</strong><span>{result.outcome === "inconclusive" ? "Inconclusive: this assessment has no approved proficiency thresholds." : result.outcome === "demonstrated" ? `Demonstrated at ${result.proficiency} level under this assessment.` : "Not yet demonstrated under this assessment."}</span><small>Assessment result · version {result.assessmentVersion} · human verification not performed</small></li>)}</ul> : <p className="field-hint">No objective skill results were available. Any subjective response is awaiting evaluator review.</p>}<p className="privacy-note">This is not an overall skill score or a job-readiness guarantee. Results and responses are held in memory only.</p><button className="button-secondary" onClick={() => { setTemplate(null); setAnswers({}); setTaskAnswers({}); setResults(null); }}>Back to assessments</button></>}
    </section><footer className="onboarding-footer">Wrench Wise · Assessment answers are session-only</footer>
  </main>;
}
