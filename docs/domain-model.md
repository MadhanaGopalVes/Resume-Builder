# Domain contracts and content governance

## Relationships and ownership

- A candidate profile is owned by one account (`ownerId`). It holds background experience and ordered interests that reference technology-role records only. Experience can be from any industry and supports transferable-skill evidence.
- Candidate projects are owned profile artifacts and link to demonstrated skill evidence; course project outcomes may be recorded as candidate projects without assuming course completion.
- Technology roles refer to versioned skill definitions and required proficiency levels. Job descriptions are private candidate-owned snapshots with their own competency requirements and may optionally reference a technology role.
- Skill evidence belongs to a candidate and a skill and points to a source record, never to an inferred capability. Assessments are separate records with outcome, level, assessor type, time, and evidence references.
- Resume records belong to the candidate and owner. They contain a private storage key and metadata, not public URLs or binary content. A resume mention alone is evidence to review, not a verified capability.
- Editable `ResumeDraft` records are separate from `ResumeRecord` file metadata. A draft contains ordered optional sections and claims with authorship and candidate-scoped source references. Milestone 6 keeps drafts in the root React workspace only; it does not persist drafts or create resume files.
- Readiness snapshots capture the role/JD, catalog revision, time, and per-skill classification. Learning progress is candidate-owned and references a versioned course; recorded interest, progress, and completion are distinct states.
- Course catalog records describe approved content, modules, outcomes, projects, assessment methods, prerequisites, skills taught, and explicitly approved technology-role mappings.

## Skill state and gap rules

`unverified` means a claim has no corroborating evidence. `evidenced` means a candidate artifact or record supports the claim, without formal proficiency assessment. `assessed` records a proficiency outcome. `verified` records a human review and requires reviewer identity. A self-assessment is not verification. The absence of a skill from a resume never establishes a skill gap.

Readiness distinguishes `assessment_needed`, `resume_evidence_missing`, `confirmed_gap`, and `no_gap`. A confirmed gap requires an assessed or human-verified proficiency below the target level. Existing evidence with no assessment asks for assessment. A separate evidence-backed skill omitted from a resume is surfaced as missing resume evidence, not as a skill deficit. No evidence yields assessment needed, never confirmed gap.

## Deterministic course recommendations

Eligibility is independent of AI. The engine requires an approved, currently available catalog record, an explicit approved mapping to the selected technology role, a mapped skill that is a confirmed gap, curriculum coverage for that skill, and all prerequisite proficiency to be present in assessed/verified candidate skills. Unknown or unmet prerequisites exclude a course. Recommendations are ordered by covered confirmed-gap count and then name. Recommendation cards are projected from the catalog record, including its official URL; the CTA label is `Explore Wrench Wise Course`. If there are no eligible records, return the uncovered confirmed gaps and no course CTA. Clicking a CTA records interest at most; it does not establish enrollment or completion.

## Catalog governance and reference content

The database model and the authored content are separate concerns. `KnowledgeContent` distinguishes resume patterns, interview questions, technical assignments, and assessment rubrics; course mappings are separately versioned on course records. Technology-role and skill taxonomy entries have their own versions. These contracts define where content belongs; they do not supply that content.

Content owners must submit source provenance, author/reviewer, review date, status, and version. A designated domain/content reviewer approves role and skill taxonomies, question/assignment/rubric material, and course mappings before publication. Course records, role requirements, and skill definitions retain provenance and approval metadata. Course details and official URLs must be confirmed against Wrench Wise source material; no inferred curriculum, price, course, or URL is publishable. Draft and review states are not recommendation eligible. Publish immutable revisions; corrections create a new version, retain prior references for readiness/audit history, and retire obsolete records rather than rewriting historical learning progress. Re-review published content on a defined owner-controlled schedule. The initial catalog remains empty until this process approves actual content.

## Validation, persistence, and evolution

Canonical IDs are opaque strings; contracts contain no ORM, SQL, MongoDB, or provider-native type. `schemaVersion` and catalog/content `version` support explicit evolution. Validate unknown input at API/import boundaries before domain use. Repository methods carry `ownerId` explicitly so future server adapters can enforce ownership; this is not a substitute for authorization at the service and storage layers.

PostgreSQL can map these records to normalized tables and foreign keys; a later MongoDB adapter can store the same domain shapes in documents. Keep rules and contracts in the domain module and map provider records at adapter boundaries. Migration requires versioned export/import, referential-integrity and owner reconciliation, validation, migration tests, and rollback; do not dual-write or treat a provider swap as configuration-only.

## Privacy and data lifecycle

Candidate experiences, evidence, resume metadata, job descriptions, assessments, and learning history are personal data scoped to the owner. Do not place raw resume bytes or public object URLs in these contracts. Future storage adapters must use private object storage, server-side ownership checks, least privilege, retention/deletion policy, and auditable access. Aggregated recommendation metrics must be minimized and de-identified. No identity, storage, or database adapter is implemented in this milestone.
