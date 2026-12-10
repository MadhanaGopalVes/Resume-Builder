begin;

select plan(22);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('10000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm3-user-a@example.invalid', '', now(), now(), now()),
  ('10000000-0000-4000-8000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm3-user-b@example.invalid', '', now(), now(), now());

insert into public.candidate_profiles(id, owner_id)
values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002');

insert into public.courses(id, course_key)
values ('30000000-0000-4000-8000-000000000001', 'synthetic-rls-test-course');
insert into public.course_versions(course_id, version, name, description, official_page_url, status, available, source_reference, authored_by, reviewed_by, reviewed_at, target_learner_level)
values ('30000000-0000-4000-8000-000000000001', 1, 'Synthetic test course', 'Test fixture only', 'https://example.invalid/course', 'approved', true, 'synthetic test fixture', 'test', 'test', now(), 'awareness');
insert into public.skills(id, skill_key) values ('40000000-0000-4000-8000-000000000001', 'synthetic-rls-test-skill');
insert into public.skill_versions(skill_id, version, name, description, category, status, source_reference, authored_by, reviewed_by, reviewed_at)
values ('40000000-0000-4000-8000-000000000001', 1, 'Synthetic test skill', 'Test fixture only', 'test', 'approved', 'synthetic test fixture', 'test', 'test', now());
insert into public.resumes(id, candidate_id, owner_id, title, private_object_key, media_type)
values ('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Synthetic test resume', 'synthetic/test.pdf', 'application/pdf');
insert into public.skill_evidence(id, candidate_id, owner_id, skill_id, source_type, resume_id, state)
values ('60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'resume', '50000000-0000-4000-8000-000000000001', 'evidenced');

select is(
  (select count(*)::integer from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = any(array[
    'candidate_profiles', 'candidate_experiences', 'candidate_career_interests', 'resumes', 'candidate_projects',
    'candidate_project_skills', 'job_descriptions', 'job_description_competencies', 'learning_progress',
    'learning_milestones', 'skill_assessments', 'skill_evidence', 'candidate_experience_evidence',
    'candidate_project_evidence', 'skill_assessment_evidence', 'learning_milestone_evidence',
    'readiness_snapshots', 'readiness_snapshot_gaps'
   ]) and c.relrowsecurity),
  18,
  'RLS is enabled on every candidate-owned table'
);

select is(
  (select count(*)::integer from pg_policies
   where schemaname = 'public'
     and tablename = any(array[
      'candidate_profiles', 'candidate_experiences', 'candidate_career_interests', 'resumes', 'candidate_projects',
      'candidate_project_skills', 'job_descriptions', 'job_description_competencies', 'learning_progress',
      'learning_milestones', 'skill_assessments', 'skill_evidence', 'candidate_experience_evidence',
      'candidate_project_evidence', 'skill_assessment_evidence', 'learning_milestone_evidence',
      'readiness_snapshots', 'readiness_snapshot_gaps'
     ])
     and roles @> array['authenticated']::name[]
     and cmd in ('SELECT', 'INSERT', 'UPDATE', 'DELETE')),
  72,
  'Each candidate-owned table has four authenticated policies'
);

select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
set local role authenticated;
select is((select count(*)::integer from public.candidate_profiles where id = '20000000-0000-4000-8000-000000000001'), 1, 'user A can read their profile');
select is((select count(*)::integer from public.candidate_profiles where id = '20000000-0000-4000-8000-000000000002'), 0, 'user A cannot read user B profile');
select is((select count(*)::integer from public.resumes where id = '50000000-0000-4000-8000-000000000001'), 1, 'user A can read their resume metadata');
select is((select count(*)::integer from public.skill_evidence where id = '60000000-0000-4000-8000-000000000001'), 1, 'user A can read their skill evidence');
select is((with changed as (update public.candidate_profiles set display_name = 'forged' where id = '20000000-0000-4000-8000-000000000002' returning id) select count(*)::integer from changed), 0, 'user A cannot update user B profile');
select is((with removed as (delete from public.candidate_profiles where id = '20000000-0000-4000-8000-000000000002' returning id) select count(*)::integer from removed), 0, 'user A cannot directly delete user B profile');
select throws_ok(
  $$insert into public.candidate_profiles(id, owner_id) values ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002')$$,
  '42501', null, 'user A cannot insert a profile owned by user B'
);
select throws_ok(
  $$select public.save_candidate_profile('{"id":"20000000-0000-4000-8000-000000000003","ownerId":"10000000-0000-4000-8000-000000000002","schemaVersion":1,"experiences":[],"careerInterests":[]}'::jsonb)$$,
  '42501', null, 'profile RPC rejects a caller-supplied foreign owner'
);
select throws_ok(
  $$update public.skill_evidence set state = 'verified', verified_by = 'forged-reviewer' where id = '60000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'candidate cannot promote evidence to verified'
);
select throws_ok(
  $$insert into public.skill_evidence(id, candidate_id, owner_id, skill_id, source_type, state) values ('60000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'resume', 'evidenced')$$,
  '23514', null, 'evidence requires a source matching source_type'
);
select throws_ok(
  $$select public.save_learning_progress('{"id":"70000000-0000-4000-8000-000000000001","candidateId":"20000000-0000-4000-8000-000000000001","courseId":"30000000-0000-4000-8000-000000000001","courseVersion":1,"status":"completed","milestones":[{"id":"80000000-0000-4000-8000-000000000001","completedAt":"2026-12-07T12:00:00Z","evidenceIds":[]}]}'::jsonb)$$,
  '42501', null, 'candidate cannot claim course completion without a verification flow'
);
select is(public.delete_candidate_data('20000000-0000-4000-8000-000000000002'), false, 'candidate deletion RPC cannot delete another owner profile');

reset role;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000002', true);
set local role authenticated;
select is((select count(*)::integer from public.candidate_profiles where id = '20000000-0000-4000-8000-000000000002'), 1, 'user B can read their profile');
select is((select count(*)::integer from public.candidate_profiles where id = '20000000-0000-4000-8000-000000000001'), 0, 'user B cannot read user A profile');
select is((select count(*)::integer from public.resumes where id = '50000000-0000-4000-8000-000000000001'), 0, 'user B cannot read user A resume metadata');
select is((select count(*)::integer from public.skill_evidence where id = '60000000-0000-4000-8000-000000000001'), 0, 'user B cannot read user A skill evidence');
select is(public.delete_candidate_data('20000000-0000-4000-8000-000000000001'), false, 'user B cannot delete user A through the RPC');
select is(public.delete_candidate_data('20000000-0000-4000-8000-000000000002'), true, 'user B can delete their own candidate data');
select ok(exists(select 1 from public.course_versions where course_id = '30000000-0000-4000-8000-000000000001'), 'candidate deletion preserves global catalog data');

reset role;
select set_config('request.jwt.claim.sub', '', true);
set local role anon;
select is((select count(*)::integer from public.candidate_profiles), 0, 'missing authentication context exposes no candidate profiles');

select * from finish();
rollback;
