"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import type { CandidateSessionAnswers, JobDescriptionDraft, ResumeDraft, ResumeIntegrityFinding, SkillAssessment } from "../domain/contracts";
import type { ResumeIntegritySources } from "../domain/resume";
import { removeJobDescriptionDraft, upsertJobDescriptionDraft } from "../domain/job-matching";

export type CandidateWorkspace = {
  candidateId: string;
  answers: CandidateSessionAnswers | null;
  drafts: ResumeDraft[];
  assessments: SkillAssessment[];
  jobDescriptions: JobDescriptionDraft[];
  candidateRevision: number;
  findingReviews: Record<string, ResumeIntegrityFinding["reviewState"]>;
};

type WorkspaceActions = {
  updateAnswers: (answers: CandidateSessionAnswers) => void;
  saveDraft: (draft: ResumeDraft) => void;
  saveAssessments: (assessments: SkillAssessment[]) => void;
  saveJobDescription: (draft: JobDescriptionDraft) => void;
  removeJobDescription: (id: string) => void;
  saveFindingReview: (findingId: string, state: ResumeIntegrityFinding["reviewState"]) => void;
};

const initial: CandidateWorkspace = { candidateId: "session-only", answers: null, drafts: [], assessments: [], jobDescriptions: [], candidateRevision: 0, findingReviews: {} };
type SessionStore = { snapshot: CandidateWorkspace; listeners: Set<() => void> };
function createSessionStore(): SessionStore { return { snapshot: initial, listeners: new Set() }; }
const browserStoreKey = "__wrenchWiseCandidateWorkspace";
const store: SessionStore = typeof window === "undefined"
  ? createSessionStore()
  : ((window as unknown as Record<string, SessionStore | undefined>)[browserStoreKey] ??= createSessionStore());
function subscribe(listener: () => void) { store.listeners.add(listener); return () => store.listeners.delete(listener); }
function getSnapshot() { return store.snapshot; }
function getServerSnapshot() { return initial; }
function updateWorkspace(update: (current: CandidateWorkspace) => CandidateWorkspace) {
  store.snapshot = update(store.snapshot);
  store.listeners.forEach((listener) => listener());
}

const actions: WorkspaceActions = {
  updateAnswers: (answers) => updateWorkspace((current) => ({ ...current, answers, candidateRevision: current.candidateRevision + 1 })),
  saveDraft: (draft) => updateWorkspace((current) => ({ ...current, drafts: current.drafts.some((item) => item.id === draft.id) ? current.drafts.map((item) => item.id === draft.id ? draft : item) : [...current.drafts, draft], candidateRevision: current.candidateRevision + 1 })),
  saveAssessments: (assessments) => updateWorkspace((current) => ({ ...current, assessments: [...current.assessments.filter((item) => !assessments.some((next) => next.id === item.id)), ...assessments], candidateRevision: current.candidateRevision + 1 })),
  saveJobDescription: (draft) => updateWorkspace((current) => ({ ...current, jobDescriptions: upsertJobDescriptionDraft(current.jobDescriptions, draft) })),
  removeJobDescription: (id) => updateWorkspace((current) => ({ ...current, jobDescriptions: removeJobDescriptionDraft(current.jobDescriptions, id) })),
  saveFindingReview: (findingId, state) => updateWorkspace((current) => ({ ...current, findingReviews: { ...current.findingReviews, [findingId]: state } })),
};

const WorkspaceContext = createContext<WorkspaceActions | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  return <WorkspaceContext.Provider value={actions}>{children}</WorkspaceContext.Provider>;
}

export function useCandidateWorkspace() {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error("Candidate workspace provider is missing.");
  const workspace = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const integritySources = (): ResumeIntegritySources => {
    const answers = workspace.answers;
    const experiences = answers?.hasExperience && answers.experience.trim() ? [{ id: "onboarding-experience", title: answers.experience.trim(), ...(answers.industry.trim() ? { industry: answers.industry.trim() } : {}), evidenceIds: [] }] : [];
    const education = answers && (answers.education || answers.subject) ? [{ id: "onboarding-education", candidateId: workspace.candidateId, ...(answers.education ? { qualification: answers.education } : {}), ...(answers.subject ? { fieldOfStudy: answers.subject } : {}) }] : [];
    const evidence = (answers?.skills ?? []).filter((skill) => skill !== "I am not sure yet").map((skill, index) => ({ id: `onboarding-skill-${index}`, candidateId: workspace.candidateId, skillId: `candidate-interest-${index}`, sourceType: "self_report" as const, state: "unverified" as const, recordedAt: new Date(0).toISOString(), label: skill }));
    return { candidateId: workspace.candidateId, experiences, education, evidence, assessments: workspace.assessments } as ResumeIntegritySources;
  };
  return { ...context, workspace, integritySources };
}
