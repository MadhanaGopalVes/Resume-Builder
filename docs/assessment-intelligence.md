# Assessment and evidence intelligence

## Status and boundary

Assessment content is provided through the provider-neutral `AssessmentContentRepository` interface. Candidate attempts, responses, text/code submissions, and results remain in page memory; there is no browser persistence, external evaluation, or database write. `/assessment` receives an empty production content list until approved material is connected. Synthetic fixtures exist only in automated tests.

Milestone 3 PostgreSQL runtime verification remains a mandatory release gate before storing candidate data. The existing assessment write RPC accepts self-assessments only; this milestone does not change database schema or persistence.

## Facts, not a single ladder

Candidate assertion, attached evidence, assessment outcome, and independent verification are separate facts. `SkillEvidence` records provenance and its existing status vocabulary. `SkillAssessment` remains the authoritative per-skill assessment outcome; it carries attempt, assessment version, and scoring version references. An inconclusive result has no proficiency and readiness logic ignores it. A project or portfolio reference supplies context, not automatic proof. `SkillVerification` records the reviewer, time, basis, skill, and evidence references; it does not mutate an assessment or self-report.

Candidate-input acceptance permits only unverified/evidenced states. Only the assessment engine derives a scored result, and only reviewer authorization can create a verification fact. Production services must obtain reviewer identity from a trusted authorization boundary, never request it from a candidate. The pure domain function accepts an explicit allowlist for testability; it is not an authentication implementation.

## Content versioning and scoring

Templates, questions, tasks, rubrics, and scoring rules are immutable by `(id, version)`. Every attempt snapshots template and scoring versions; every response references its question version; practical submissions reference task versions. Retakes append new attempts and do not alter earlier responses or results.

Objective questions use answer keys. Multi-select partial credit requires an explicit versioned rule. Required unanswered questions block completion; optional unanswered items are omitted. Scenario answers and practical submissions remain pending review. Scores are per skill, not a candidate aggregate. Proficiency is assigned only when the template contains non-overlapping, bounded, approved thresholds. Without thresholds, an objectively scored result is inconclusive for proficiency; it is not converted to a gap. Pending subjective evaluation suppresses premature skill results for its mapped skills.

## Governance

Approved content requires a reviewer and review time. Content must map to known skills and, where relevant, approved technology roles. The engine rejects non-approved templates and version mismatches. Owners must review correctness, accessibility, rubric clarity, scoring validity, and proficiency thresholds before publication. No production questions, official role mappings, or proficiency thresholds have been authored here.

## Candidate workflow

The assessment route presents availability, instructions, time/type metadata, one question or task per step, progress, review, and skill-wise outcome/provenance summaries when approved content exists. Keyboard focus moves to the active question heading. Candidate answers are session-only and disappear when the page session ends. No candidate code is executed. The current published experience is the explicit “no approved assessments published” state because the catalogue is empty.
