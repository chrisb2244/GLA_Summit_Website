-- Give every aggregated presenter list the same, fixed order:
--   the submitter, then the remaining presenters by last name.
--
-- array_agg without ORDER BY returns rows in whatever order the plan produces,
-- so the names shown for a presentation (and the presentation list, which sorts
-- by first presenter) could change without any change to the data.
--
-- Callers read the per-presenter arrays by index (names[i] belongs to ids[i]), so
-- all the arrays in a function must be ordered identically. Each function
-- therefore defines the order once, as sort_key, and every aggregate uses that.
-- Rows compare field by field, with NULLs last. The first name and then the id
-- break ties, so that presenters sharing a name still have a fixed order.
--
-- get_editable_submission_emails is deliberately left alone: it already has a
-- fixed order (by address), and its caller only ever shows addresses.
--
-- CREATE OR REPLACE keeps the existing grants; no signature changes.


-- Restated from 20251103050749; only sort_key and the aggregates' ORDER BY
-- are new.
CREATE OR REPLACE FUNCTION public.get_all_presentations()
  RETURNS TABLE(
    presentation_id uuid,
    scheduled_for timestamptz,
    year summit_year,
    title text,
    abstract text,
    presentation_type presentation_type,
    primary_presenter uuid,
    all_presenters uuid[],
    all_presenters_names text[],
    all_presenter_firstnames text[],
    all_presenter_lastnames text[]
  )
  LANGUAGE sql
  SET search_path TO 'public'
  SECURITY INVOKER
  AS $function$
    SELECT
      ap.id as presentation_id,
      scheduled_for,
      ap.year,
      p.title,
      p.abstract,
      p.presentation_type,
      p.submitter_id as primary_presenter,
      p.all_presenters,
      p.all_presenters_names,
      p.all_presenter_firstnames,
      p.all_presenter_lastnames
    FROM
      accepted_presentations ap
    JOIN (
      SELECT
        ps.id,
        ps.title,
        ps.abstract,
        ps.presentation_type,
        ps.submitter_id,
        array_agg(ppn.presenter_id ORDER BY o.sort_key) AS all_presenters,
        array_agg(coalesce(trim(coalesce(ppn.firstname, '') || ' ' || coalesce(ppn.lastname, '')), '') ORDER BY o.sort_key) AS all_presenters_names,
        array_agg(coalesce(ppn.firstname, '') ORDER BY o.sort_key) AS all_presenter_firstnames,
        array_agg(coalesce(ppn.lastname, '') ORDER BY o.sort_key) AS all_presenter_lastnames
      FROM
        presentation_submissions ps
        JOIN (
          SELECT
            pp.presentation_id,
            pp.presenter_id,
            prof.firstname,
            prof.lastname
          FROM
            presentation_presenters pp
            INNER JOIN profiles prof ON pp.presenter_id = prof.id
        ) ppn ON ps.id = ppn.presentation_id
        CROSS JOIN LATERAL (
          SELECT ROW(
            ppn.presenter_id <> ps.submitter_id, -- false sorts first: the submitter
            ppn.lastname,
            ppn.firstname,
            ppn.presenter_id
          ) AS sort_key
        ) o
      GROUP BY
        ps.id
    ) p USING (id)
  $function$;


-- Restated from 20260805120000; only sort_key and the aggregates' ORDER BY
-- are new.
--
-- This sorts on the names the function returns, which are NULL unless the
-- presenter has accepted. Those presenters therefore come last, ordered by id.
-- Sorting on the underlying profile name instead would reveal something about a
-- name this function is meant to withhold.
CREATE OR REPLACE FUNCTION public.get_my_submissions()
 RETURNS TABLE(
   presentation_id uuid,
   title text,
   abstract text,
   learning_points text,
   presentation_type presentation_type,
   submitter_id uuid,
   is_submitted boolean,
   year summit_year,
   updated_at timestamptz,
   all_presenters_ids uuid[],
   all_firstnames text[],
   all_lastnames text[],
   all_presenter_emails text[],
   all_presenter_statuses text[]
 )
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
SELECT
      ps.id as presentation_id,
      ps.title,
      ps.abstract,
      ps.learning_points,
      ps.presentation_type,
      ps.submitter_id,
      ps.is_submitted,
      ps.year,
      ps.updated_at,
      array_agg(ppn.presenter_id ORDER BY o.sort_key) as all_presenters_ids,
      array_agg(ppn.firstname ORDER BY o.sort_key) as all_firstnames,
      array_agg(ppn.lastname ORDER BY o.sort_key) as all_lastnames,
      array_agg(ppn.email ORDER BY o.sort_key) as all_presenter_emails,
      array_agg(ppn.status ORDER BY o.sort_key) as all_presenter_statuses
    FROM public.presentation_submissions ps
    JOIN (
      SELECT
        pp.presentation_id,
        pp.presenter_id,
        pp.status,
        CASE WHEN pp.status = 'accepted' THEN prof.firstname ELSE NULL END AS firstname,
        CASE WHEN pp.status = 'accepted' THEN prof.lastname ELSE NULL END AS lastname,
        ae.email
      FROM public.presentation_presenters pp
      LEFT JOIN public.profiles prof
        ON pp.presenter_id = prof.id
      LEFT JOIN public.account_emails ae
        ON ae.user_id = pp.presenter_id AND ae.is_primary
    ) ppn on ps.id = ppn.presentation_id
    CROSS JOIN LATERAL (
      SELECT ROW(
        ppn.presenter_id <> ps.submitter_id, -- false sorts first: the submitter
        ppn.lastname,
        ppn.firstname,
        ppn.presenter_id
      ) AS sort_key
    ) o
    WHERE presentation_id IN (
      SELECT presentation_id
      FROM public.presentation_presenters ppp
      WHERE ppp.presenter_id = auth.uid()
    )
    GROUP BY ps.id;
  $function$;


-- Restated from 20251104015726; only the aggregate's ORDER BY is new.
CREATE OR REPLACE FUNCTION public.get_reviewable_submissions(target_year public.summit_year)
  RETURNS TABLE(
    presentation_id uuid,
    title text,
    abstract text,
    presentation_type public.presentation_type,
    learning_points text,
    submitter_id uuid,
    presenters public.presenter_info[],
    updated_at timestamptz
  )
  LANGUAGE plpgsql
  SET search_path TO 'public'
  AS $$
    BEGIN
      IF (SELECT count(*) FROM organizers WHERE id = auth.uid()) != 1 then
        -- Not an organizer
        RETURN;
      END IF;

      RETURN QUERY
      SELECT
        ps.id,
        ps.title,
        ps.abstract,
        ps.presentation_type,
        ps.learning_points,
        ps.submitter_id,
        array_agg(row(p.id, p.firstname, p.lastname)::presenter_info
          ORDER BY (p.id = ps.submitter_id) DESC, p.lastname, p.firstname, p.id
        ),
        ps.updated_at
      FROM presentation_submissions ps
        JOIN presentation_presenters pp ON pp.presentation_id = ps.id
        JOIN profiles p ON p.id = pp.presenter_id
      WHERE ps.year = target_year
        AND ps.is_submitted = true
      GROUP BY ps.id;
    END;
  $$;
