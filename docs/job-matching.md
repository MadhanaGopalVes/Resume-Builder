# Job description matching

## Scope and privacy

The `/job-matcher` workflow accepts pasted job description text, keeps the original source, and stores drafts and results only in the shared in-memory candidate workspace. Multiple descriptions remain independent during a browser session; clearing one does not clear candidate data or the other descriptions. A refresh clears the session. The route does not use the Supabase adapter, browser storage, AI, scraping, or external services.

## Extraction and review

The deterministic parser recognizes explicit title/company labels, common section headings, list items, and required/preferred labels. Each proposed requirement retains its exact source phrase and JavaScript string offsets into the unmodified source. Unknown headings and text remain visible as unclassified review items. Only approved skill definitions and explicitly supplied approved aliases can produce a skill ID. No production catalogue entries or aliases are currently supplied. Candidate corrections are scoped to one draft and do not change catalogue data.

## Matching rules

Matching is provider-neutral in `src/domain/job-matching.ts` and uses existing readiness classification for assessed proficiency. Exact candidate self-report matches remain self-reported. Resume mentions remain candidate claims. Project/work/coursework evidence remains evidence available without establishing independent verification. Only candidate-scoped applicable assessment results or a verification linked to its evidence and an authorized reviewer can demonstrate proficiency. Confirmed gaps require current, applicable negative or below-level evidence. An approved matching assessment-validity policy can expire results; the absence of a policy does not invent an expiry.

Education, experience, certification, and responsibility requirements use separate profile classifications. A title cannot establish years of experience; missing or ambiguous details ask for clarification rather than implying an unmet requirement. No aggregate readiness percentage or course recommendation is produced.

Matching results record the candidate workspace revision used. Edits to candidate answers, assessments, or resume drafts make previous results visibly stale until the candidate runs matching again.

## Verification

Synthetic domain tests cover extraction offsets, headings/lists, required/preferred statuses, approved aliases, candidate corrections, session deletion, evidence provenance, assessment validity, non-skill comparisons, and recommendation boundaries. Browser checks cover the guided flow and responsive/keyboard behavior. The production role and skill catalogues remain empty; matching depth is limited until approved content and mappings are supplied.
