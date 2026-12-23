-- pgTAP tests for 20261223000000_order_presenter_lists.sql
--
-- Assumes the migration under test has already been applied. The explicit
-- BEGIN/ROLLBACK is required (`supabase test db` does not wrap the file in a
-- transaction) and discards everything seeded below.

BEGIN;
SELECT plan(9);

-- One accepted presentation with five presenters. The submitter's last name
-- sorts last, two co-presenters have identical names (only the id can order
-- them), and rows are inserted in an order that matches none of the expected ones.
-- The on-signup trigger creates each profile from raw_user_meta_data.
INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT v.id::uuid, v.email, json_build_object('firstname', v.first, 'lastname', v.last)
FROM (VALUES
  ('00000000-0000-4000-8000-00000000000a', 'order-submitter@test.email', 'Sub',  'Zulu'),
  ('00000000-0000-4000-8000-00000000000b', 'order-twin-1@test.email',    'Twin', 'Mike'),
  ('00000000-0000-4000-8000-00000000000c', 'order-twin-2@test.email',    'Twin', 'Mike'),
  ('00000000-0000-4000-8000-00000000000d', 'order-first@test.email',     'Zoe',  'Alpha'),
  ('00000000-0000-4000-8000-00000000000e', 'order-pending@test.email',   'Pen',  'Bravo')
) v(id, email, first, last);

INSERT INTO public.presentation_submissions
  (id, submitter_id, title, abstract, learning_points, presentation_type, year, is_submitted)
VALUES
  ('00000000-0000-4000-8000-0000000000ff', '00000000-0000-4000-8000-00000000000a',
   'Ordering test', 'abstract', 'learning points', 'full length', '2027', true);

INSERT INTO public.presentation_presenters (presentation_id, presenter_id, status)
SELECT '00000000-0000-4000-8000-0000000000ff', v.id::uuid, v.status
FROM (VALUES
  ('00000000-0000-4000-8000-00000000000c', 'accepted'),
  ('00000000-0000-4000-8000-00000000000e', 'pending'),
  ('00000000-0000-4000-8000-00000000000b', 'accepted'),
  ('00000000-0000-4000-8000-00000000000a', 'accepted'),
  ('00000000-0000-4000-8000-00000000000d', 'accepted')
) v(id, status)
ON CONFLICT (presentation_id, presenter_id) DO UPDATE SET status = EXCLUDED.status;

INSERT INTO public.accepted_presentations (id, year)
VALUES ('00000000-0000-4000-8000-0000000000ff', '2027')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- get_all_presentations
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE pub AS
SELECT * FROM public.get_all_presentations()
WHERE presentation_id = '00000000-0000-4000-8000-0000000000ff';

SELECT is(
  (SELECT all_presenters FROM pub),
  ARRAY['00000000-0000-4000-8000-00000000000a',
        '00000000-0000-4000-8000-00000000000d',
        '00000000-0000-4000-8000-00000000000e',
        '00000000-0000-4000-8000-00000000000b',
        '00000000-0000-4000-8000-00000000000c']::uuid[],
  'public ids: submitter, then last name, then id for identical names'
);
SELECT is(
  (SELECT all_presenters_names FROM pub),
  ARRAY['Sub Zulu', 'Zoe Alpha', 'Pen Bravo', 'Twin Mike', 'Twin Mike'],
  'public full names line up with the ids'
);
SELECT is(
  (SELECT all_presenter_firstnames FROM pub),
  ARRAY['Sub', 'Zoe', 'Pen', 'Twin', 'Twin'],
  'public first names line up with the ids'
);
SELECT is(
  (SELECT all_presenter_lastnames FROM pub),
  ARRAY['Zulu', 'Alpha', 'Bravo', 'Mike', 'Mike'],
  'public last names line up with the ids'
);

-- ---------------------------------------------------------------------------
-- get_reviewable_submissions (organizers only)
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT id FROM public.organizers ORDER BY id LIMIT 1),
                    'role', 'authenticated')::text, true);

SELECT is(
  (SELECT array_agg(p.id ORDER BY p.idx)
   FROM public.get_reviewable_submissions('2027') r,
        unnest(r.presenters) WITH ORDINALITY AS p(id, firstname, lastname, idx)
   WHERE r.presentation_id = '00000000-0000-4000-8000-0000000000ff'),
  (SELECT all_presenters FROM pub),
  'the review page lists presenters in the public order'
);

-- ---------------------------------------------------------------------------
-- get_my_submissions: names of non-accepted presenters are NULL and sort last
-- ---------------------------------------------------------------------------
SELECT set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000000d","role":"authenticated"}', true);

CREATE TEMP TABLE mine AS
SELECT * FROM public.get_my_submissions()
WHERE presentation_id = '00000000-0000-4000-8000-0000000000ff';

SELECT is(
  (SELECT all_presenters_ids FROM mine),
  ARRAY['00000000-0000-4000-8000-00000000000a',
        '00000000-0000-4000-8000-00000000000d',
        '00000000-0000-4000-8000-00000000000b',
        '00000000-0000-4000-8000-00000000000c',
        '00000000-0000-4000-8000-00000000000e']::uuid[],
  'own submissions: same order, with a pending presenter last'
);
SELECT is(
  (SELECT all_firstnames || all_lastnames FROM mine),
  ARRAY['Sub', 'Zoe', 'Twin', 'Twin', NULL, 'Zulu', 'Alpha', 'Mike', 'Mike', NULL],
  'own submissions: names line up with the ids'
);
SELECT is(
  (SELECT all_presenter_statuses FROM mine),
  ARRAY['accepted', 'accepted', 'accepted', 'accepted', 'pending'],
  'own submissions: statuses line up with the ids'
);
SELECT is(
  (SELECT all_presenter_emails FROM mine),
  ARRAY(SELECT ae.email FROM mine m, unnest(m.all_presenters_ids) WITH ORDINALITY u(id, idx)
        LEFT JOIN public.account_emails ae ON ae.user_id = u.id AND ae.is_primary
        ORDER BY u.idx),
  'own submissions: emails line up with the ids'
);

SELECT * FROM finish();
ROLLBACK;
