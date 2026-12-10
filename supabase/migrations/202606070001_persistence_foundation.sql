begin;

-- Stable catalog identities with immutable, reviewable revisions.
create table public.technology_roles (
  id uuid primary key default gen_random_uuid(),
  role_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.technology_role_versions (
  role_id uuid not null references public.technology_roles(id) on delete restrict,
  version integer not null check (version > 0),
  name text not null check (length(btrim(name)) > 0),
  description text not null,
  status text not null check (status in ('draft', 'in_review', 'approved', 'retired')),
  source_reference text not null,
  authored_by text not null,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (role_id, version),
  check (status <> 'approved' or (reviewed_by is not null and reviewed_at is not null))
);

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  skill_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.skill_versions (
  skill_id uuid not null references public.skills(id) on delete restrict,
  version integer not null check (version > 0),
  name text not null check (length(btrim(name)) > 0),
  description text not null,
  category text not null,
  status text not null check (status in ('draft', 'in_review', 'approved', 'retired')),
  source_reference text not null,
  authored_by text not null,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (skill_id, version),
  check (status <> 'approved' or (reviewed_by is not null and reviewed_at is not null))
);

create table public.technology_role_competencies (
  role_id uuid not null,
  role_version integer not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  minimum_level text not null check (minimum_level in ('awareness', 'working', 'proficient', 'advanced')),
  importance text not null check (importance in ('required', 'preferred')),
  primary key (role_id, role_version, skill_id),
  foreign key (role_id, role_version) references public.technology_role_versions(role_id, version) on delete restrict
);

create table public.knowledge_content (
  id uuid primary key default gen_random_uuid(),
  content_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.knowledge_content_versions (
  content_id uuid not null references public.knowledge_content(id) on delete restrict,
  version integer not null check (version > 0),
  kind text not null check (kind in ('resume_pattern', 'interview_question', 'technical_assignment', 'assessment_rubric')),
  title text not null check (length(btrim(title)) > 0),
  description text not null,
  content text not null,
  status text not null check (status in ('draft', 'in_review', 'approved', 'retired')),
  source_reference text not null,
  authored_by text not null,
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (content_id, version),
  check (status <> 'approved' or (reviewed_by is not null and reviewed_at is not null))
);

create table public.knowledge_content_roles (
  content_id uuid not null,
  content_version integer not null,
  role_id uuid not null references public.technology_roles(id) on delete restrict,
  primary key (content_id, content_version, role_id),
  foreign key (content_id, content_version) references public.knowledge_content_versions(content_id, version) on delete restrict
);

create table public.knowledge_content_skills (
  content_id uuid not null,
  content_version integer not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  primary key (content_id, content_version, skill_id),
  foreign key (content_id, content_version) references public.knowledge_content_versions(content_id, version) on delete restrict
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  course_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.course_versions (
  course_id uuid not null references public.courses(id) on delete restrict,
  version integer not null check (version > 0),
  name text not null check (length(btrim(name)) > 0),
  description text not null,
  official_page_url text not null check (official_page_url ~ '^https://'),
  status text not null check (status in ('draft', 'in_review', 'approved', 'retired')),
  available boolean not null default false,
  source_reference text not null,
  authored_by text not null,
  reviewed_by text,
  reviewed_at timestamptz,
  target_learner_level text not null check (target_learner_level in ('awareness', 'working', 'proficient', 'advanced')),
  assessment_methods text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (course_id, version),
  check (status <> 'approved' or (reviewed_by is not null and reviewed_at is not null))
);

create table public.course_modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null,
  course_version integer not null,
  title text not null check (length(btrim(title)) > 0),
  unique (id, course_id, course_version),
  foreign key (course_id, course_version) references public.course_versions(course_id, version) on delete restrict
);

create table public.course_learning_outcomes (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null,
  course_version integer not null,
  description text not null,
  proficiency text not null check (proficiency in ('awareness', 'working', 'proficient', 'advanced')),
  unique (id, course_id, course_version),
  foreign key (course_id, course_version) references public.course_versions(course_id, version) on delete restrict
);

create table public.course_outcome_skills (
  outcome_id uuid not null,
  course_id uuid not null,
  course_version integer not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  primary key (outcome_id, skill_id),
  foreign key (outcome_id, course_id, course_version) references public.course_learning_outcomes(id, course_id, course_version) on delete restrict
);

create table public.course_module_outcomes (
  module_id uuid not null,
  outcome_id uuid not null,
  course_id uuid not null,
  course_version integer not null,
  primary key (module_id, outcome_id),
  foreign key (module_id, course_id, course_version) references public.course_modules(id, course_id, course_version) on delete restrict,
  foreign key (outcome_id, course_id, course_version) references public.course_learning_outcomes(id, course_id, course_version) on delete restrict
);

create table public.course_skills (
  course_id uuid not null,
  course_version integer not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  proficiency text not null check (proficiency in ('awareness', 'working', 'proficient', 'advanced')),
  primary key (course_id, course_version, skill_id),
  foreign key (course_id, course_version) references public.course_versions(course_id, version) on delete restrict
);

create table public.course_skill_modules (
  course_id uuid not null,
  course_version integer not null,
  skill_id uuid not null,
  module_id uuid not null,
  primary key (course_id, course_version, skill_id, module_id),
  foreign key (course_id, course_version, skill_id) references public.course_skills(course_id, course_version, skill_id) on delete restrict,
  foreign key (module_id, course_id, course_version) references public.course_modules(id, course_id, course_version) on delete restrict
);

create table public.course_prerequisites (
  course_id uuid not null,
  course_version integer not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  minimum_level text not null check (minimum_level in ('awareness', 'working', 'proficient', 'advanced')),
  primary key (course_id, course_version, skill_id),
  foreign key (course_id, course_version) references public.course_versions(course_id, version) on delete restrict
);

create table public.course_projects (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null,
  course_version integer not null,
  description text not null,
  unique (id, course_id, course_version),
  foreign key (course_id, course_version) references public.course_versions(course_id, version) on delete restrict
);

create table public.course_project_outcomes (
  project_id uuid not null,
  outcome_id uuid not null,
  course_id uuid not null,
  course_version integer not null,
  primary key (project_id, outcome_id),
  foreign key (project_id, course_id, course_version) references public.course_projects(id, course_id, course_version) on delete restrict,
  foreign key (outcome_id, course_id, course_version) references public.course_learning_outcomes(id, course_id, course_version) on delete restrict
);

create table public.course_role_mappings (
  course_id uuid not null,
  course_version integer not null,
  role_id uuid not null references public.technology_roles(id) on delete restrict,
  approved_by text not null,
  approved_at timestamptz not null,
  primary key (course_id, course_version, role_id),
  foreign key (course_id, course_version) references public.course_versions(course_id, version) on delete restrict
);

create table public.course_role_mapping_skills (
  course_id uuid not null,
  course_version integer not null,
  role_id uuid not null,
  skill_id uuid not null,
  primary key (course_id, course_version, role_id, skill_id),
  foreign key (course_id, course_version, role_id) references public.course_role_mappings(course_id, course_version, role_id) on delete restrict,
  foreign key (course_id, course_version, skill_id) references public.course_skills(course_id, course_version, skill_id) on delete restrict
);

-- Candidate-owned data. owner_id is duplicated on child rows for simple, indexed RLS
-- and is bound to the candidate by composite foreign keys.
create table public.candidate_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  schema_version smallint not null default 1 check (schema_version = 1),
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id),
  unique (id, owner_id)
);

create table public.candidate_experiences (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  title text not null,
  organization text,
  industry text,
  description text,
  unique (id, candidate_id, owner_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade
);

create table public.candidate_career_interests (
  candidate_id uuid not null,
  owner_id uuid not null,
  role_id uuid not null references public.technology_roles(id) on delete restrict,
  priority integer not null check (priority > 0),
  primary key (candidate_id, role_id),
  unique (candidate_id, priority),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade
);

create table public.resumes (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  title text not null,
  private_object_key text not null check (private_object_key !~* '^https?://'),
  media_type text not null check (media_type in ('application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, candidate_id, owner_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade
);

create table public.candidate_projects (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  title text not null,
  description text not null,
  course_id uuid references public.courses(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (id, candidate_id, owner_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade
);

create table public.candidate_project_skills (
  candidate_id uuid not null,
  owner_id uuid not null,
  project_id uuid not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  primary key (project_id, skill_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade,
  foreign key (project_id, candidate_id, owner_id) references public.candidate_projects(id, candidate_id, owner_id) on delete cascade
);

create table public.job_descriptions (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  title text not null,
  company text,
  target_role_id uuid references public.technology_roles(id) on delete restrict,
  source_text text,
  created_at timestamptz not null default now(),
  unique (id, candidate_id, owner_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade
);

create table public.job_description_competencies (
  candidate_id uuid not null,
  owner_id uuid not null,
  job_description_id uuid not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  minimum_level text not null check (minimum_level in ('awareness', 'working', 'proficient', 'advanced')),
  importance text not null check (importance in ('required', 'preferred')),
  primary key (job_description_id, skill_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade,
  foreign key (job_description_id, candidate_id, owner_id) references public.job_descriptions(id, candidate_id, owner_id) on delete cascade
);

create table public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  course_id uuid not null,
  course_version integer not null,
  status text not null check (status in ('interested', 'in_progress', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, candidate_id, owner_id),
  unique (candidate_id, course_id, course_version),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade,
  foreign key (course_id, course_version) references public.course_versions(course_id, version) on delete restrict
);

create table public.learning_milestones (
  id uuid primary key default gen_random_uuid(),
  progress_id uuid not null,
  candidate_id uuid not null,
  owner_id uuid not null,
  completed_at timestamptz not null,
  unique (id, progress_id, candidate_id, owner_id),
  foreign key (progress_id, candidate_id, owner_id) references public.learning_progress(id, candidate_id, owner_id) on delete cascade
);

create table public.skill_assessments (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  assessment_type text not null check (assessment_type in ('self_assessment', 'assignment', 'review')),
  rubric_id uuid references public.knowledge_content(id) on delete restrict,
  outcome text not null check (outcome in ('not_yet_demonstrated', 'demonstrated')),
  proficiency text check (proficiency in ('awareness', 'working', 'proficient', 'advanced')),
  assessed_at timestamptz not null default now(),
  unique (id, candidate_id, owner_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade,
  check ((outcome = 'demonstrated' and proficiency is not null) or (outcome = 'not_yet_demonstrated' and proficiency is null))
);

create table public.skill_evidence (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  source_type text not null check (source_type in ('self_report', 'resume', 'work_experience', 'project', 'assessment', 'coursework')),
  resume_id uuid,
  experience_id uuid,
  project_id uuid,
  assessment_id uuid,
  learning_progress_id uuid,
  state text not null check (state in ('unverified', 'evidenced', 'assessed', 'verified')),
  proficiency text check (proficiency in ('awareness', 'working', 'proficient', 'advanced')),
  verified_by text,
  recorded_at timestamptz not null default now(),
  unique (id, candidate_id, owner_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade,
  foreign key (resume_id, candidate_id, owner_id) references public.resumes(id, candidate_id, owner_id) on delete cascade,
  foreign key (experience_id, candidate_id, owner_id) references public.candidate_experiences(id, candidate_id, owner_id) on delete cascade,
  foreign key (project_id, candidate_id, owner_id) references public.candidate_projects(id, candidate_id, owner_id) on delete cascade,
  foreign key (assessment_id, candidate_id, owner_id) references public.skill_assessments(id, candidate_id, owner_id) on delete cascade,
  foreign key (learning_progress_id, candidate_id, owner_id) references public.learning_progress(id, candidate_id, owner_id) on delete cascade,
  check (
    (source_type = 'self_report' and num_nonnulls(resume_id, experience_id, project_id, assessment_id, learning_progress_id) = 0) or
    (source_type = 'resume' and resume_id is not null and num_nonnulls(resume_id, experience_id, project_id, assessment_id, learning_progress_id) = 1) or
    (source_type = 'work_experience' and experience_id is not null and num_nonnulls(resume_id, experience_id, project_id, assessment_id, learning_progress_id) = 1) or
    (source_type = 'project' and project_id is not null and num_nonnulls(resume_id, experience_id, project_id, assessment_id, learning_progress_id) = 1) or
    (source_type = 'assessment' and assessment_id is not null and num_nonnulls(resume_id, experience_id, project_id, assessment_id, learning_progress_id) = 1) or
    (source_type = 'coursework' and learning_progress_id is not null and num_nonnulls(resume_id, experience_id, project_id, assessment_id, learning_progress_id) = 1)
  ),
  check (state <> 'assessed' or proficiency is not null),
  check (state <> 'verified' or verified_by is not null)
);

create table public.candidate_experience_evidence (
  candidate_id uuid not null,
  owner_id uuid not null,
  experience_id uuid not null,
  evidence_id uuid not null,
  primary key (experience_id, evidence_id),
  foreign key (experience_id, candidate_id, owner_id) references public.candidate_experiences(id, candidate_id, owner_id) on delete cascade,
  foreign key (evidence_id, candidate_id, owner_id) references public.skill_evidence(id, candidate_id, owner_id) on delete cascade
);

create table public.candidate_project_evidence (
  candidate_id uuid not null,
  owner_id uuid not null,
  project_id uuid not null,
  evidence_id uuid not null,
  primary key (project_id, evidence_id),
  foreign key (project_id, candidate_id, owner_id) references public.candidate_projects(id, candidate_id, owner_id) on delete cascade,
  foreign key (evidence_id, candidate_id, owner_id) references public.skill_evidence(id, candidate_id, owner_id) on delete cascade
);

create table public.skill_assessment_evidence (
  candidate_id uuid not null,
  owner_id uuid not null,
  assessment_id uuid not null,
  evidence_id uuid not null,
  primary key (assessment_id, evidence_id),
  foreign key (assessment_id, candidate_id, owner_id) references public.skill_assessments(id, candidate_id, owner_id) on delete cascade,
  foreign key (evidence_id, candidate_id, owner_id) references public.skill_evidence(id, candidate_id, owner_id) on delete cascade
);

create table public.learning_milestone_evidence (
  candidate_id uuid not null,
  owner_id uuid not null,
  progress_id uuid not null,
  milestone_id uuid not null,
  evidence_id uuid not null,
  primary key (milestone_id, evidence_id),
  foreign key (milestone_id, progress_id, candidate_id, owner_id) references public.learning_milestones(id, progress_id, candidate_id, owner_id) on delete cascade,
  foreign key (progress_id, candidate_id, owner_id) references public.learning_progress(id, candidate_id, owner_id) on delete cascade,
  foreign key (evidence_id, candidate_id, owner_id) references public.skill_evidence(id, candidate_id, owner_id) on delete cascade
);

create table public.readiness_snapshots (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null,
  owner_id uuid not null,
  target_role_id uuid references public.technology_roles(id) on delete restrict,
  job_description_id uuid,
  catalog_revision text not null,
  assessed_at timestamptz not null default now(),
  unique (id, candidate_id, owner_id),
  foreign key (candidate_id, owner_id) references public.candidate_profiles(id, owner_id) on delete cascade,
  foreign key (job_description_id, candidate_id, owner_id) references public.job_descriptions(id, candidate_id, owner_id) on delete cascade,
  check (target_role_id is not null or job_description_id is not null)
);

create table public.readiness_snapshot_gaps (
  snapshot_id uuid not null,
  candidate_id uuid not null,
  owner_id uuid not null,
  skill_id uuid not null references public.skills(id) on delete restrict,
  required_level text not null check (required_level in ('awareness', 'working', 'proficient', 'advanced')),
  classification text not null check (classification in ('confirmed_gap', 'assessment_needed', 'resume_evidence_missing', 'no_gap')),
  resume_evidence_present boolean not null,
  current_level text check (current_level in ('awareness', 'working', 'proficient', 'advanced')),
  primary key (snapshot_id, skill_id),
  foreign key (snapshot_id, candidate_id, owner_id) references public.readiness_snapshots(id, candidate_id, owner_id) on delete cascade
);

-- Index the owner predicate and common candidate-scoped queries/FK columns.
create index candidate_experiences_owner_idx on public.candidate_experiences(owner_id, candidate_id);
create index candidate_interests_owner_idx on public.candidate_career_interests(owner_id, candidate_id, priority);
create index resumes_owner_candidate_created_idx on public.resumes(owner_id, candidate_id, created_at desc);
create index projects_owner_candidate_created_idx on public.candidate_projects(owner_id, candidate_id, created_at desc);
create index project_skills_owner_candidate_idx on public.candidate_project_skills(owner_id, candidate_id, project_id);
create index evidence_owner_candidate_skill_idx on public.skill_evidence(owner_id, candidate_id, skill_id, recorded_at desc);
create index assessments_owner_candidate_skill_idx on public.skill_assessments(owner_id, candidate_id, skill_id, assessed_at desc);
create index job_descriptions_owner_candidate_created_idx on public.job_descriptions(owner_id, candidate_id, created_at desc);
create index jd_competencies_owner_candidate_idx on public.job_description_competencies(owner_id, candidate_id, job_description_id);
create index learning_progress_owner_candidate_updated_idx on public.learning_progress(owner_id, candidate_id, updated_at desc);
create index learning_milestones_owner_candidate_idx on public.learning_milestones(owner_id, candidate_id, progress_id);
create index readiness_owner_candidate_assessed_idx on public.readiness_snapshots(owner_id, candidate_id, assessed_at desc);
create index readiness_gaps_owner_candidate_idx on public.readiness_snapshot_gaps(owner_id, candidate_id, snapshot_id);
create index experience_evidence_owner_candidate_idx on public.candidate_experience_evidence(owner_id, candidate_id, experience_id);
create index project_evidence_owner_candidate_idx on public.candidate_project_evidence(owner_id, candidate_id, project_id);
create index assessment_evidence_owner_candidate_idx on public.skill_assessment_evidence(owner_id, candidate_id, assessment_id);
create index milestone_evidence_owner_candidate_idx on public.learning_milestone_evidence(owner_id, candidate_id, progress_id);
create index role_versions_approved_idx on public.technology_role_versions(role_id, version desc) where status = 'approved';
create index skill_versions_approved_idx on public.skill_versions(skill_id, version desc) where status = 'approved';
create index course_versions_available_idx on public.course_versions(course_id, version desc) where status = 'approved' and available;
create index course_role_mapping_lookup_idx on public.course_role_mapping_skills(role_id, skill_id, course_id, course_version);
create unique index technology_role_one_approved_version on public.technology_role_versions(role_id) where status = 'approved';
create unique index skill_one_approved_version on public.skill_versions(skill_id) where status = 'approved';
create unique index knowledge_content_one_approved_version on public.knowledge_content_versions(content_id) where status = 'approved';
create unique index course_one_available_version on public.course_versions(course_id) where status = 'approved' and available;

-- Candidate data is inaccessible without a verified auth.uid() claim.
do $policies$
declare
  table_name text;
  candidate_tables text[] := array[
    'candidate_profiles', 'candidate_experiences', 'candidate_career_interests', 'resumes',
    'candidate_projects', 'candidate_project_skills', 'job_descriptions', 'job_description_competencies',
    'learning_progress', 'learning_milestones', 'skill_assessments', 'skill_evidence',
    'candidate_experience_evidence', 'candidate_project_evidence', 'skill_assessment_evidence',
    'learning_milestone_evidence', 'readiness_snapshots', 'readiness_snapshot_gaps'
  ];
begin
  foreach table_name in array candidate_tables loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
    execute format('revoke all on table public.%I from anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', table_name);
    execute format('create policy %I on public.%I for select to authenticated using (owner_id = (select auth.uid()))', table_name || '_select_owned', table_name);
    if table_name = 'skill_evidence' then
      execute format('create policy %I on public.%I for insert to authenticated with check (owner_id = (select auth.uid()) and state in (''unverified'', ''evidenced''))', table_name || '_insert_owned', table_name);
      execute format('create policy %I on public.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and state in (''unverified'', ''evidenced''))', table_name || '_update_owned', table_name);
    elsif table_name = 'skill_assessments' then
      execute format('create policy %I on public.%I for insert to authenticated with check (owner_id = (select auth.uid()) and assessment_type = ''self_assessment'')', table_name || '_insert_owned', table_name);
      execute format('create policy %I on public.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and assessment_type = ''self_assessment'')', table_name || '_update_owned', table_name);
    elsif table_name = 'learning_progress' then
      execute format('create policy %I on public.%I for insert to authenticated with check (owner_id = (select auth.uid()) and status in (''interested'', ''in_progress''))', table_name || '_insert_owned', table_name);
      execute format('create policy %I on public.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and status in (''interested'', ''in_progress''))', table_name || '_update_owned', table_name);
    else
      execute format('create policy %I on public.%I for insert to authenticated with check (owner_id = (select auth.uid()))', table_name || '_insert_owned', table_name);
      execute format('create policy %I on public.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', table_name || '_update_owned', table_name);
    end if;
    execute format('create policy %I on public.%I for delete to authenticated using (owner_id = (select auth.uid()))', table_name || '_delete_owned', table_name);
  end loop;
end
$policies$;

-- Catalog data is read-only and only approved/current records are visible to signed-in clients.
do $catalog_rls$
declare
  table_name text;
  catalog_tables text[] := array[
    'technology_roles', 'technology_role_versions', 'technology_role_competencies', 'skills', 'skill_versions',
    'knowledge_content', 'knowledge_content_versions', 'knowledge_content_roles', 'knowledge_content_skills',
    'courses', 'course_versions', 'course_modules', 'course_learning_outcomes', 'course_outcome_skills', 'course_module_outcomes',
    'course_skills', 'course_skill_modules', 'course_prerequisites', 'course_projects', 'course_project_outcomes', 'course_role_mappings', 'course_role_mapping_skills'
  ];
begin
  foreach table_name in array catalog_tables loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from anon, authenticated', table_name);
    execute format('grant select on table public.%I to authenticated', table_name);
  end loop;
end
$catalog_rls$;

create policy technology_roles_approved_select on public.technology_roles for select to authenticated
  using (exists (select 1 from public.technology_role_versions v where v.role_id = public.technology_roles.id and v.status = 'approved'));
create policy technology_role_versions_approved_select on public.technology_role_versions for select to authenticated
  using (status = 'approved');
create policy role_competencies_approved_select on public.technology_role_competencies for select to authenticated
  using (exists (select 1 from public.technology_role_versions v where v.role_id = public.technology_role_competencies.role_id and v.version = public.technology_role_competencies.role_version and v.status = 'approved'));
create policy skills_approved_select on public.skills for select to authenticated
  using (exists (select 1 from public.skill_versions v where v.skill_id = public.skills.id and v.status = 'approved'));
create policy skill_versions_approved_select on public.skill_versions for select to authenticated using (status = 'approved');
create policy knowledge_content_approved_select on public.knowledge_content for select to authenticated
  using (exists (select 1 from public.knowledge_content_versions v where v.content_id = public.knowledge_content.id and v.status = 'approved'));
create policy knowledge_content_versions_approved_select on public.knowledge_content_versions for select to authenticated using (status = 'approved');
create policy knowledge_content_roles_approved_select on public.knowledge_content_roles for select to authenticated
  using (exists (select 1 from public.knowledge_content_versions v where v.content_id = public.knowledge_content_roles.content_id and v.version = public.knowledge_content_roles.content_version and v.status = 'approved'));
create policy knowledge_content_skills_approved_select on public.knowledge_content_skills for select to authenticated
  using (exists (select 1 from public.knowledge_content_versions v where v.content_id = public.knowledge_content_skills.content_id and v.version = public.knowledge_content_skills.content_version and v.status = 'approved'));
create policy courses_approved_select on public.courses for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.courses.id and v.status = 'approved' and v.available));
create policy course_versions_approved_select on public.course_versions for select to authenticated using (status = 'approved' and available);
create policy course_modules_approved_select on public.course_modules for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_modules.course_id and v.version = public.course_modules.course_version and v.status = 'approved' and v.available));
create policy course_outcomes_approved_select on public.course_learning_outcomes for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_learning_outcomes.course_id and v.version = public.course_learning_outcomes.course_version and v.status = 'approved' and v.available));
create policy course_outcome_skills_approved_select on public.course_outcome_skills for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_outcome_skills.course_id and v.version = public.course_outcome_skills.course_version and v.status = 'approved' and v.available));
create policy course_module_outcomes_approved_select on public.course_module_outcomes for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_module_outcomes.course_id and v.version = public.course_module_outcomes.course_version and v.status = 'approved' and v.available));
create policy course_skills_approved_select on public.course_skills for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_skills.course_id and v.version = public.course_skills.course_version and v.status = 'approved' and v.available));
create policy course_skill_modules_approved_select on public.course_skill_modules for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_skill_modules.course_id and v.version = public.course_skill_modules.course_version and v.status = 'approved' and v.available));
create policy course_prerequisites_approved_select on public.course_prerequisites for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_prerequisites.course_id and v.version = public.course_prerequisites.course_version and v.status = 'approved' and v.available));
create policy course_projects_approved_select on public.course_projects for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_projects.course_id and v.version = public.course_projects.course_version and v.status = 'approved' and v.available));
create policy course_project_outcomes_approved_select on public.course_project_outcomes for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_project_outcomes.course_id and v.version = public.course_project_outcomes.course_version and v.status = 'approved' and v.available));
create policy course_role_mappings_approved_select on public.course_role_mappings for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_role_mappings.course_id and v.version = public.course_role_mappings.course_version and v.status = 'approved' and v.available));
create policy course_role_mapping_skills_approved_select on public.course_role_mapping_skills for select to authenticated
  using (exists (select 1 from public.course_versions v where v.course_id = public.course_role_mapping_skills.course_id and v.version = public.course_role_mapping_skills.course_version and v.status = 'approved' and v.available));

-- Aggregate mutations are a single RPC request and therefore one PostgreSQL transaction.
create or replace function public.save_candidate_profile(p_profile jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  actor uuid := (select auth.uid());
  candidate uuid := (p_profile->>'id')::uuid;
  item jsonb;
  experience uuid;
begin
  if actor is null or p_profile->>'ownerId' is distinct from actor::text then
    raise exception 'authenticated owner context required' using errcode = '42501';
  end if;
  if (p_profile->>'schemaVersion')::integer <> 1 then
    raise exception 'unsupported profile schema version' using errcode = '22023';
  end if;
  insert into public.candidate_profiles(id, owner_id, schema_version, display_name)
  values (candidate, actor, 1, nullif(p_profile->>'displayName', ''))
  on conflict (id) do update set display_name = excluded.display_name, updated_at = now()
  where public.candidate_profiles.owner_id = actor;
  if not found then raise exception 'candidate profile not found or not owned' using errcode = '42501'; end if;

  delete from public.candidate_experiences e
  where e.candidate_id = candidate and e.owner_id = actor
    and not exists (
      select 1 from jsonb_array_elements(coalesce(p_profile->'experiences', '[]'::jsonb)) item
      where (item->>'id')::uuid = e.id
    );
  delete from public.candidate_career_interests where candidate_id = candidate and owner_id = actor;
  for item in select value from jsonb_array_elements(coalesce(p_profile->'experiences', '[]'::jsonb)) loop
    experience := (item->>'id')::uuid;
    insert into public.candidate_experiences(id, candidate_id, owner_id, title, organization, industry, description)
    values (experience, candidate, actor, item->>'title', item->>'organization', item->>'industry', item->>'description')
    on conflict (id) do update set title = excluded.title, organization = excluded.organization,
      industry = excluded.industry, description = excluded.description
    where public.candidate_experiences.candidate_id = candidate and public.candidate_experiences.owner_id = actor;
    if not found then raise exception 'experience not found or not owned' using errcode = '42501'; end if;
    delete from public.candidate_experience_evidence where experience_id = experience and owner_id = actor;
    insert into public.candidate_experience_evidence(candidate_id, owner_id, experience_id, evidence_id)
    select candidate, actor, experience, (value #>> '{}')::uuid from jsonb_array_elements(coalesce(item->'evidenceIds', '[]'::jsonb));
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_profile->'careerInterests', '[]'::jsonb)) loop
    insert into public.candidate_career_interests(candidate_id, owner_id, role_id, priority)
    values (candidate, actor, (item->>'technologyRoleId')::uuid, (item->>'priority')::integer);
  end loop;
end
$function$;

create or replace function public.save_candidate_project(p_project jsonb)
returns void language plpgsql security invoker set search_path = '' as $function$
declare actor uuid := (select auth.uid()); candidate uuid := (p_project->>'candidateId')::uuid; project uuid := (p_project->>'id')::uuid; item jsonb;
begin
  if actor is null or p_project->>'ownerId' is distinct from actor::text then raise exception 'authenticated owner context required' using errcode = '42501'; end if;
  insert into public.candidate_projects(id, candidate_id, owner_id, title, description, course_id)
  values (project, candidate, actor, p_project->>'title', p_project->>'description', nullif(p_project->>'courseId', '')::uuid)
  on conflict (id) do update set title = excluded.title, description = excluded.description, course_id = excluded.course_id
  where public.candidate_projects.owner_id = actor and public.candidate_projects.candidate_id = candidate;
  if not found then raise exception 'project not found or not owned' using errcode = '42501'; end if;
  delete from public.candidate_project_skills where project_id = project and owner_id = actor;
  delete from public.candidate_project_evidence where project_id = project and owner_id = actor;
  for item in select value from jsonb_array_elements(coalesce(p_project->'skillIds', '[]'::jsonb)) loop
    insert into public.candidate_project_skills(candidate_id, owner_id, project_id, skill_id) values (candidate, actor, project, (item #>> '{}')::uuid);
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_project->'evidenceIds', '[]'::jsonb)) loop
    insert into public.candidate_project_evidence(candidate_id, owner_id, project_id, evidence_id) values (candidate, actor, project, (item #>> '{}')::uuid);
  end loop;
end
$function$;

create or replace function public.save_skill_assessment(p_assessment jsonb)
returns void language plpgsql security invoker set search_path = '' as $function$
declare actor uuid := (select auth.uid()); candidate uuid := (p_assessment->>'candidateId')::uuid; assessment uuid := (p_assessment->>'id')::uuid; item jsonb;
begin
  if actor is null then raise exception 'authenticated owner context required' using errcode = '42501'; end if;
  if p_assessment->>'assessmentType' is distinct from 'self_assessment' then
    raise exception 'only candidate self-assessments can be written in this milestone' using errcode = '42501';
  end if;
  insert into public.skill_assessments(id, candidate_id, owner_id, skill_id, assessment_type, rubric_id, outcome, proficiency, assessed_at)
  values (assessment, candidate, actor, (p_assessment->>'skillId')::uuid, p_assessment->>'assessmentType', nullif(p_assessment->>'rubricId', '')::uuid,
          p_assessment->>'outcome', p_assessment->>'proficiency', coalesce((p_assessment->>'assessedAt')::timestamptz, now()))
  on conflict (id) do update set outcome = excluded.outcome, proficiency = excluded.proficiency, rubric_id = excluded.rubric_id, assessed_at = excluded.assessed_at
  where public.skill_assessments.owner_id = actor and public.skill_assessments.candidate_id = candidate;
  if not found then raise exception 'assessment not found or not owned' using errcode = '42501'; end if;
  delete from public.skill_assessment_evidence where assessment_id = assessment and owner_id = actor;
  for item in select value from jsonb_array_elements(coalesce(p_assessment->'evidenceIds', '[]'::jsonb)) loop
    insert into public.skill_assessment_evidence(candidate_id, owner_id, assessment_id, evidence_id)
    values (candidate, actor, assessment, (item #>> '{}')::uuid);
  end loop;
end
$function$;

create or replace function public.save_job_description(p_description jsonb)
returns void language plpgsql security invoker set search_path = '' as $function$
declare actor uuid := (select auth.uid()); candidate uuid := (p_description->>'candidateId')::uuid; jd uuid := (p_description->>'id')::uuid; item jsonb;
begin
  if actor is null or p_description->>'ownerId' is distinct from actor::text then raise exception 'authenticated owner context required' using errcode = '42501'; end if;
  insert into public.job_descriptions(id, candidate_id, owner_id, title, company, target_role_id, source_text)
  values (jd, candidate, actor, p_description->>'title', p_description->>'company', nullif(p_description->>'targetTechnologyRoleId', '')::uuid, p_description->>'sourceText')
  on conflict (id) do update set title = excluded.title, company = excluded.company, target_role_id = excluded.target_role_id, source_text = excluded.source_text
  where public.job_descriptions.owner_id = actor and public.job_descriptions.candidate_id = candidate;
  if not found then raise exception 'job description not found or not owned' using errcode = '42501'; end if;
  delete from public.job_description_competencies where job_description_id = jd and owner_id = actor;
  for item in select value from jsonb_array_elements(coalesce(p_description->'requiredCompetencies', '[]'::jsonb)) loop
    insert into public.job_description_competencies(candidate_id, owner_id, job_description_id, skill_id, minimum_level, importance)
    values (candidate, actor, jd, (item->>'skillId')::uuid, item->>'minimumLevel', item->>'importance');
  end loop;
end
$function$;

create or replace function public.save_learning_progress(p_progress jsonb)
returns void language plpgsql security invoker set search_path = '' as $function$
declare actor uuid := (select auth.uid()); candidate uuid := (p_progress->>'candidateId')::uuid; progress uuid := (p_progress->>'id')::uuid; item jsonb; milestone uuid;
begin
  if actor is null then raise exception 'authenticated owner context required' using errcode = '42501'; end if;
  if p_progress->>'status' = 'completed' then raise exception 'course completion requires an approved verification flow' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.course_versions cv
    where cv.course_id = (p_progress->>'courseId')::uuid
      and cv.version = (p_progress->>'courseVersion')::integer
      and cv.status = 'approved' and cv.available
  ) then raise exception 'course version is not approved and available' using errcode = '23503'; end if;
  insert into public.learning_progress(id, candidate_id, owner_id, course_id, course_version, status)
  values (progress, candidate, actor, (p_progress->>'courseId')::uuid, (p_progress->>'courseVersion')::integer, p_progress->>'status')
  on conflict (id) do update set status = excluded.status, updated_at = now()
  where public.learning_progress.owner_id = actor and public.learning_progress.candidate_id = candidate;
  if not found then raise exception 'learning progress not found or not owned' using errcode = '42501'; end if;
  delete from public.learning_milestones where progress_id = progress and owner_id = actor;
  for item in select value from jsonb_array_elements(coalesce(p_progress->'milestones', '[]'::jsonb)) loop
    milestone := (item->>'id')::uuid;
    insert into public.learning_milestones(id, progress_id, candidate_id, owner_id, completed_at)
    values (milestone, progress, candidate, actor, (item->>'completedAt')::timestamptz);
    insert into public.learning_milestone_evidence(candidate_id, owner_id, progress_id, milestone_id, evidence_id)
    select candidate, actor, progress, milestone, (value #>> '{}')::uuid from jsonb_array_elements(coalesce(item->'evidenceIds', '[]'::jsonb));
  end loop;
end
$function$;

create or replace function public.save_readiness_snapshot(p_snapshot jsonb)
returns void language plpgsql security invoker set search_path = '' as $function$
declare actor uuid := (select auth.uid()); candidate uuid := (p_snapshot->>'candidateId')::uuid; snapshot uuid := (p_snapshot->>'id')::uuid; item jsonb;
begin
  if actor is null then raise exception 'authenticated owner context required' using errcode = '42501'; end if;
  insert into public.readiness_snapshots(id, candidate_id, owner_id, target_role_id, job_description_id, catalog_revision, assessed_at)
  values (snapshot, candidate, actor, nullif(p_snapshot->>'targetTechnologyRoleId', '')::uuid, nullif(p_snapshot->>'jobDescriptionId', '')::uuid,
          p_snapshot->>'catalogRevision', coalesce((p_snapshot->>'assessedAt')::timestamptz, now()))
  on conflict (id) do update set target_role_id = excluded.target_role_id, job_description_id = excluded.job_description_id,
    catalog_revision = excluded.catalog_revision, assessed_at = excluded.assessed_at
  where public.readiness_snapshots.owner_id = actor and public.readiness_snapshots.candidate_id = candidate;
  if not found then raise exception 'readiness snapshot not found or not owned' using errcode = '42501'; end if;
  delete from public.readiness_snapshot_gaps where snapshot_id = snapshot and owner_id = actor;
  for item in select value from jsonb_array_elements(coalesce(p_snapshot->'gaps', '[]'::jsonb)) loop
    insert into public.readiness_snapshot_gaps(snapshot_id, candidate_id, owner_id, skill_id, required_level, classification, resume_evidence_present, current_level)
    values (snapshot, candidate, actor, (item->>'skillId')::uuid, item->>'requiredLevel', item->>'classification', (item->>'resumeEvidencePresent')::boolean, item->>'currentLevel');
  end loop;
end
$function$;

create or replace function public.delete_candidate_data(p_candidate_id uuid)
returns boolean language plpgsql security invoker set search_path = '' as $function$
declare actor uuid := (select auth.uid()); affected integer;
begin
  if actor is null then raise exception 'authenticated owner context required' using errcode = '42501'; end if;
  delete from public.candidate_profiles where id = p_candidate_id and owner_id = actor;
  get diagnostics affected = row_count;
  return affected = 1;
end
$function$;

revoke all on function public.save_candidate_profile(jsonb) from public, anon;
revoke all on function public.save_candidate_project(jsonb) from public, anon;
revoke all on function public.save_skill_assessment(jsonb) from public, anon;
revoke all on function public.save_job_description(jsonb) from public, anon;
revoke all on function public.save_learning_progress(jsonb) from public, anon;
revoke all on function public.save_readiness_snapshot(jsonb) from public, anon;
revoke all on function public.delete_candidate_data(uuid) from public, anon;
grant execute on function public.save_candidate_profile(jsonb) to authenticated;
grant execute on function public.save_candidate_project(jsonb) to authenticated;
grant execute on function public.save_skill_assessment(jsonb) to authenticated;
grant execute on function public.save_job_description(jsonb) to authenticated;
grant execute on function public.save_learning_progress(jsonb) to authenticated;
grant execute on function public.save_readiness_snapshot(jsonb) to authenticated;
grant execute on function public.delete_candidate_data(uuid) to authenticated;

commit;
