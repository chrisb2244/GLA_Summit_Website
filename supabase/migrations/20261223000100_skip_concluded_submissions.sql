-- Stop votes from overturning an outcome that has already been decided.
--
-- evaluate_submission only avoided writing the SAME outcome twice (ON CONFLICT in
-- apply_submission_outcome). It never checked for the opposite one, so a recount
-- could give a rejected submission an acceptance as well, or the reverse, and
-- email its presenters.
--
-- Organizers cannot cause a recount by voting: RLS locks votes once a submission
-- is concluded. Removing an organizer can, because the FK cascade deletes their
-- votes and submission_votes_evaluate fires for each one. A withdrawn talk (moved
-- from accepted to rejected by hand) or one declined by force_submission_outcome
-- could then be accepted because the remaining votes were all in favour.
--
-- Restated from 20260608120100; only the "already concluded" check is new.
-- CREATE OR REPLACE keeps the existing (revoked) grants.
CREATE OR REPLACE FUNCTION public.evaluate_submission(v_pid uuid)
  RETURNS text
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = ''
AS $$
DECLARE
  v_total   int;
  v_for     int;
  v_against int;
  v_abstain int;
  v_voted   int;
BEGIN
  IF v_pid IS NULL THEN
    RETURN NULL;
  END IF;

  -- Already concluded: the votes no longer decide anything.
  IF EXISTS (SELECT 1 FROM public.accepted_presentations WHERE id = v_pid)
     OR EXISTS (SELECT 1 FROM public.rejected_presentations WHERE id = v_pid) THEN
    RETURN NULL;
  END IF;

  SELECT count(*) INTO v_total FROM public.organizers;

  SELECT
    count(*) FILTER (WHERE vote = 'for'),
    count(*) FILTER (WHERE vote = 'against'),
    count(*) FILTER (WHERE vote = 'abstain')
  INTO v_for, v_against, v_abstain
  FROM public.submission_votes
  WHERE presentation_id = v_pid;

  v_voted := v_for + v_against + v_abstain;

  IF v_total > 0 AND v_voted = v_total AND v_for >= 1 AND v_against = 0 THEN
    -- ACCEPT: every organizer voted, at least one 'for', zero 'against'.
    RETURN public.apply_submission_outcome(v_pid, 'accepted');
  ELSIF v_total > 0 AND (2 * v_against + v_abstain) > v_total THEN
    -- DECLINE: a for/against tie can no longer be reached.
    RETURN public.apply_submission_outcome(v_pid, 'declined');
  END IF;

  RETURN NULL;
END;
$$;
