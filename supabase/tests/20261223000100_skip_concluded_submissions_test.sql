-- pgTAP tests for 20261223000100_skip_concluded_submissions.sql
--
-- Assumes the migration under test has already been applied. The explicit
-- BEGIN/ROLLBACK is required (`supabase test db` does not wrap the file in a
-- transaction) and discards everything below.
--
-- Three organizers; removing the third forces a recount of what they voted on.

BEGIN;
SELECT plan(8);

DELETE FROM public.submission_votes;
DELETE FROM public.organizers;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('33333333-3333-4333-8333-333333330001', 'skip1@test.email', '{"firstname":"S","lastname":"One"}'),
  ('33333333-3333-4333-8333-333333330002', 'skip2@test.email', '{"firstname":"S","lastname":"Two"}'),
  ('33333333-3333-4333-8333-333333330003', 'skip3@test.email', '{"firstname":"S","lastname":"Three"}');
INSERT INTO public.organizers (id) VALUES
  ('33333333-3333-4333-8333-333333330001'),
  ('33333333-3333-4333-8333-333333330002'),
  ('33333333-3333-4333-8333-333333330003');

INSERT INTO public.presentation_submissions
  (id, submitter_id, title, abstract, is_submitted, presentation_type, year)
SELECT ('44444444-4444-4444-8444-44444444000' || g)::uuid,
       '33333333-3333-4333-8333-333333330001',
       'Skip talk ' || g, 'Abstract', true, 'full length', '2027'
FROM generate_series(1, 4) g;

-- 1: accepted unanimously, then withdrawn as the runbook describes.
INSERT INTO public.submission_votes (presentation_id, organizer_id, vote)
SELECT '44444444-4444-4444-8444-444444440001', id, 'for' FROM public.organizers;
SELECT ok(
  EXISTS (SELECT 1 FROM public.accepted_presentations WHERE id = '44444444-4444-4444-8444-444444440001'),
  'a unanimous vote still accepts'
);
DELETE FROM public.accepted_presentations WHERE id = '44444444-4444-4444-8444-444444440001';
INSERT INTO public.rejected_presentations (id) VALUES ('44444444-4444-4444-8444-444444440001');

-- 2: declined by hand while the third organizer was the only one against.
INSERT INTO public.rejected_presentations (id) VALUES ('44444444-4444-4444-8444-444444440002');
INSERT INTO public.submission_votes (presentation_id, organizer_id, vote) VALUES
  ('44444444-4444-4444-8444-444444440002', '33333333-3333-4333-8333-333333330001', 'for'),
  ('44444444-4444-4444-8444-444444440002', '33333333-3333-4333-8333-333333330002', 'for'),
  ('44444444-4444-4444-8444-444444440002', '33333333-3333-4333-8333-333333330003', 'against');

-- 3: accepted by hand, though the votes left after the removal would decline it.
INSERT INTO public.accepted_presentations (id, year) VALUES ('44444444-4444-4444-8444-444444440003', '2027');
INSERT INTO public.submission_votes (presentation_id, organizer_id, vote) VALUES
  ('44444444-4444-4444-8444-444444440003', '33333333-3333-4333-8333-333333330001', 'against'),
  ('44444444-4444-4444-8444-444444440003', '33333333-3333-4333-8333-333333330002', 'abstain'),
  ('44444444-4444-4444-8444-444444440003', '33333333-3333-4333-8333-333333330003', 'for');

-- 4: still under review, so the recount should decide it.
INSERT INTO public.submission_votes (presentation_id, organizer_id, vote) VALUES
  ('44444444-4444-4444-8444-444444440004', '33333333-3333-4333-8333-333333330001', 'for'),
  ('44444444-4444-4444-8444-444444440004', '33333333-3333-4333-8333-333333330002', 'for'),
  ('44444444-4444-4444-8444-444444440004', '33333333-3333-4333-8333-333333330003', 'against');

DELETE FROM public.organizers WHERE id = '33333333-3333-4333-8333-333333330003';

SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.accepted_presentations WHERE id = '44444444-4444-4444-8444-444444440001'),
  'a withdrawn talk is not accepted again when an organizer is removed'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.rejected_presentations WHERE id = '44444444-4444-4444-8444-444444440001'),
  'and stays rejected'
);
SELECT is(
  (SELECT count(*)::int FROM public.submission_votes WHERE presentation_id = '44444444-4444-4444-8444-444444440001'),
  2,
  'with the remaining votes kept'
);
SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.accepted_presentations WHERE id = '44444444-4444-4444-8444-444444440002'),
  'a declined talk is not accepted when the only vote against it goes'
);
SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.rejected_presentations WHERE id = '44444444-4444-4444-8444-444444440003'),
  'an accepted talk is not declined by a recount'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.accepted_presentations WHERE id = '44444444-4444-4444-8444-444444440004'),
  'a talk still under review is decided by the recount'
);
SELECT is(
  has_function_privilege('authenticated', 'public.evaluate_submission(uuid)', 'EXECUTE'),
  false,
  'evaluate_submission is still not callable by users'
);

SELECT * FROM finish();
ROLLBACK;
