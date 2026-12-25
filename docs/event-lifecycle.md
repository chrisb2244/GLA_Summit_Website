# Event lifecycle runbook

How the website moves through one GLA Summit cycle: adding the year, announcing
the event, opening and closing presentation submissions, publishing the
programme, running the event, and wrapping up afterwards.

Each phase lists what to change, where, and how to check it. The steps are
reconstructed from the 2025, 2026 and 2027 commits (examples are cited so you
can `git show` them). Paths are relative to the repo root.

Throughout, `YYYY` is the new event year and `PREV` the one before it.

---

## The controls at a glance

Almost everything is driven from `frontend/src/app/configConstants.ts`:

| Constant | Drives | Changed in phase |
| --- | --- | --- |
| `ticketYear` | Site title and OG/Twitter metadata (`sharedMetadata.ts`), homepage `<title>`, homepage OG image (`/api/og/YYYY`), the header and homepage dates, which year `/ticket` issues, the event `.ics` file, account emails (login, registration, address changes), the media-page "updating banners" text | 2. Announce |
| `summitStartDates` | Start date per year. Every displayed event date comes from it, through `frontend/src/lib/eventDates.ts` (the OG image reads it directly). `Record<SummitYear, …>`, so the build fails until the new year has an entry | 1. Add year |
| `eventUrl` | URL/location in the event `.ics` file | 5. Tickets |
| `submissionsForYear` | Year stamped on new submissions, `/review-submissions`, `/admin/create-presenter`, the year in emails about submissions and their outcome | 3. Open submissions |
| `CAN_SUBMIT_PRESENTATION` | Homepage "Submit a presentation" button, the menu entry, final submission (enforced server-side too) | 3. Open / 6. Close |
| `CAN_SUBMIT_DRAFT` | "Save as draft" checkbox and draft saving (independent of the above) | 3. Open / 9. Post-event |
| `ORGANIZER_VOTING` | Vote buttons on `/review-submissions` (the record stays visible when off) | 3. Open / 6. Close / 9. Post-event |
| `MEDIA_BANNERS_AVAILABLE` | `/media` shows banners, or a "being updated" notice | 2. Announce (off) / 4. Banners (on) |
| `currentDisplayYear` | Default `/presentation-list` and `/presenter-list` year, the latest year in their year buttons and the sitemap (`frontend/src/lib/listedYears.ts`), menu links, `/full-agenda` data and start time | 7. Programme |
| `AGENDA_IS_CURRENT` | "Agenda" menu entry and the presentation list's "see our agenda" line. Set by hand, not derived from the years: `currentDisplayYear` moves to `YYYY` once presentations are accepted, but the agenda is blank until they are scheduled. `/full-agenda` itself stays reachable | 2. Announce (off) / 7. Programme (on, with the schedule) |
| `TICKET_DESIGN_VERSION` | Cache-buster for the ticket image; bump when the ticket *design* changes (the year is part of the signed data, so already in the URL) | as needed |

Text that is **not** derived from a constant and must be edited by hand:

- `frontend/src/app/page.tsx`: homepage body. It keeps commented-out blocks for
  each phase (announcement, post-event thanks, tickets-open, "Go to the
  Event!" button, closing-soon, recordings-coming); swap by commenting them in and out.
- `frontend/public/media/GLA-logo-mobile.svg`: year in `<text x="240" y="225">`.
- `frontend/src/app/agendaExtras.ts`: keynotes, welcome, expert bar.

Visual baselines that tend to move: `frontend/playwright/homepage.spec.ts-snapshots/`
(`homepage-submissions-closed-*` when `CAN_SUBMIT_PRESENTATION` is false,
`homepage-*` when true). The header date also shows on the presentation-list,
presenter-list and ticket baselines, though a date change has so far stayed
inside their 2% tolerance.

---

## 1. Add the year

Do this before anything else; every later phase needs the year in the type.

Example: 2027 (`20261216000000_add_2027_summit_year.sql`, `20261216000100_add_2027_ticket_sequence.sql`); 2025 (`621e89e0`).

1. **Enum migration.** Add `supabase/migrations/<timestamp>_add_YYYY_summit_year.sql`:
   ```sql
   ALTER TYPE public.summit_year ADD VALUE IF NOT EXISTS 'YYYY';
   ```
   Keep it in its own file: a new enum value cannot be used in the transaction
   that adds it. Do **not** edit `20251102040149_create_types.sql` instead: an edited, already-applied migration never
   reaches an existing database.
2. **Ticket sequence migration**, in a *later* file:
   ```sql
   INSERT INTO public.ticket_sequences (year) VALUES ('YYYY') ON CONFLICT DO NOTHING;
   ```
   The `create_ticket_sequence` trigger creates `public.ticket_sequence_YYYY`.
   Without this row, `/ticket` fails once `ticketYear` is `YYYY`.
3. **Seed.** In `supabase/seeds/seed.sql`, add `('YYYY', 'public.ticket_sequence_YYYY')`
   to the `ticket_sequences` insert and a matching `CREATE SEQUENCE IF NOT EXISTS`
   (seed runs bypass triggers).
4. **Apply to the hosted databases.** CI does not run migrations. Apply both
   files, in order, to the production project **and** the shared TEST project used
   by `.github/workflows/e2e.yml` (`npx supabase db push` against each linked
   project, or the SQL editor). Do this *before* deploying code that uses the year.
5. **Regenerate types.** `npm run db:reset` (or `npx supabase migration up --local`),
   then `npm run gen_types` from the repo root. The local DB must match this branch:
   if it has migrations from another branch applied, `migration up` refuses and
   `gen_types` picks up the other branch's schema. The expected diff to
   `frontend/src/lib/sb_databaseModels.ts` is just the `summit_year` union and the
   `Constants.public.Enums.summit_year` array.
6. **Compile-time guards.** The build fails until each of these lists the year:
   - `summityears` in `frontend/src/lib/databaseModels.ts`
   - `summitStartDates` in `configConstants.ts` (month is 0-based: `Date.UTC(2027, 5, 14, 12)` is 14 June)
   - `agendaExtras` in `frontend/src/app/agendaExtras.ts` (use `[]` for now)

Check: `cd frontend && npx tsc --noEmit && npm run lint && npx vitest run`.

## 2. Announce the event

Example: 2027 (`ab18100a`); 2026 (`9be66586`, after `9fe4ab20`).

1. `ticketYear = 'YYYY'` in `configConstants.ts`. The site title, OG image,
   `.ics`, account emails and the header's date line (e.g.
   `14 – 15 Jun 2027, 12:00 UTC`) follow automatically. From this deploy
   `/ticket` also issues `YYYY` tickets, whatever the homepage says. Tickets
   already shared keep showing their own year.
2. `eventUrl`: the platform link if it exists, otherwise leave it on
   `https://www.glasummit.org/` so the `.ics` does not point at last year's event.
3. `MEDIA_BANNERS_AVAILABLE = false` until new banners exist (phase 4); otherwise
   `/media` keeps offering last year's banners.
4. `AGENDA_IS_CURRENT = false`: removes the "Agenda" menu entry and the
   presentation list's link to the agenda, which would otherwise lead to `PREV`'s
   schedule. (Before the constant existed, the entry was commented out by hand:
   removed in `ea4ea0a2` the day after the 2022 event, restored in `7de6a3c5` on
   2026 event day.)
5. `GLA-logo-mobile.svg`: change the year text.
6. `frontend/src/app/page.tsx`: comment out the post-event thanks block and uncomment the
   announcement block ("excited to announce the next GLA Summit, scheduled for 24
   hours starting at …"). Its date and the page `<title>` follow `ticketYear`, so
   need no edit. Leave the tickets block commented out.
7. Leave `currentDisplayYear` alone: the presentation lists and agenda keep
   showing `PREV` until `YYYY` presentations are accepted (phase 7).
8. Regenerate the homepage and presentation-list baselines (see
   [Visual baselines](#visual-baselines)); the menu and the list intro change.

Check: `/` shows `<title>GLA Summit YYYY</title>` and the new date in the
header and announcement, `/api/og/YYYY` renders the right date, `/api/ics` has
`DTSTART:YYYYMMDDT120000Z`, `/full-agenda` still lays out `PREV`.

## 3. Open presentation submissions

Example: 2026 (`9fe4ab20`, `a7f5c87f`, voting `39e7cda2`).

1. `submissionsForYear = 'YYYY'`.
2. `CAN_SUBMIT_PRESENTATION = true` and, usually, `CAN_SUBMIT_DRAFT = true`. The
   homepage button and the "Submit a Presentation" menu entry appear automatically.
3. `ORGANIZER_VOTING = true` once organizers start reviewing (2026 turned it on a
   month after opening).
4. Optional: in `supabase/seeds/seed.sql`, add a few submitted/draft rows for
   `YYYY` (see "Local interactive-testing data for the current submission year") so
   `/review-submissions` has something to show locally.
5. Regenerate the homepage baseline: the spec now compares against
   `homepage-*.png` (the open-state file), which will still show the previous cycle.

Check: the Playwright suite (`presentation-submission`, `review-force-conclusion`,
`admin-presenter-creation` and `copresenter-*` all key off `submissionsForYear`).

## 4. Publish media banners

Example: 2026 (`aa0dc015`).

1. Add `attendee-{fb,in,li,tw}-YYYY.png` and `speaker-{fb,in,li,tw}-YYYY.png` to
   `frontend/public/media/banners/` and remove `PREV`'s.
   Don't commit the `*:Zone.Identifier` files Windows adds to downloads
   (`aa0dc015` did, and they had to be removed).
2. Point the eight imports at the top of `frontend/src/app/media/page.tsx` at the new files.
3. `MEDIA_BANNERS_AVAILABLE = true`.

## 5. Open tickets / event platform

Example: 2026 (`9be66586`, `81ab04b2`).

1. `eventUrl` = the platform registration link.
2. `frontend/src/app/page.tsx`: uncomment the "open for YYYY tickets!" block with the new link,
   and `generalEventButton` along with its `Button` import.
3. If the ticket image design changed, bump `TICKET_DESIGN_VERSION`.
4. Regenerate the homepage baseline.

## 6. Close presentation submissions

Example: 2026 (`988899bf`); 2025 (`b0d2fb65`).

1. Optionally first show the "We're closing submissions very soon" block in `frontend/src/app/page.tsx`.
2. `CAN_SUBMIT_PRESENTATION = false`. The homepage button and menu entry
   disappear, and the server action rejects final submissions.
3. `CAN_SUBMIT_DRAFT`: 2026 kept drafts open until after the event; turn off when
   you no longer want drafts.
4. `ORGANIZER_VOTING = false` once decisions are made.
5. Regenerate the homepage baseline (back to `homepage-submissions-closed-*.png`).

## 7. Publish the programme

Example: 2026 (`8565300d`, `c1120c81`, `5973a2f2`, `d3ae400c`, `8080a7f6`).

This happens in two stages, usually in separate releases: presentations are
accepted and listed first, and scheduled later. In between, `/full-agenda` is for
`YYYY` but blank ("This year's agenda has not been published yet"), so it must
not be linked yet.

**7a. Presentations accepted: list them**

1. `currentDisplayYear = 'YYYY'` (menu links, list-page defaults, `/full-agenda`).
   The year buttons and sitemap entries follow. Leave `AGENDA_IS_CURRENT = false`.
2. Regenerate the presentation-list and presenter-list baselines.

Presentations without a `scheduled_for` are listed without a time, and their own
page says "Unscheduled".

**7b. Schedule ready: publish the agenda**

1. Schedule: write `supabase/maintenance/YYYY_schedule.sql` (see
   `2026_schedule.sql`: keyed on title, guarded, run as `postgres` against
   production) to set `accepted_presentations.scheduled_for`. Times are public as
   soon as they are set, so load only confirmed ones.
2. `agendaExtras.ts`: add the welcome, keynotes and expert-bar sessions for `YYYY`.
   Not before the schedule is loaded: any entry here replaces the "not been
   published yet" message with an agenda holding only those sessions.
3. `AGENDA_IS_CURRENT = true`, once the schedule is in production. This brings
   back the "Agenda" menu entry and the presentation list's agenda link.
4. Seeds and CI: add accepted, scheduled `YYYY` rows to `seed.sql` if specs should
   cover the new year, and replay them into the TEST project
   (`supabase/maintenance/test_db_agenda.md`).
5. Regenerate the homepage and presentation-list baselines (the menu and the
   list intro change).

## 8. Event day

- `frontend/src/app/page.tsx`: show `generalEventButton` ("Go to the Event!") and the note about
  the customised links in ticket emails.

## 9. After the event

Example: 2026 (`e3a3b997`).

1. `frontend/src/app/page.tsx`: swap the announcement block for the post-event thanks block
   ("would like to thank all those who presented at, or attended …"), comment out
   the tickets/event blocks, and optionally show "We will be working on uploading
   recordings of our YYYY presentations".
2. `CAN_SUBMIT_DRAFT = false`, `ORGANIZER_VOTING = false`.
3. Recordings: write `supabase/maintenance/YYYY_video_links.sql` (see
   `2026_video_links.sql`) to insert `video_links` rows. The revalidation webhook
   refreshes the presentation pages.
4. Regenerate the homepage baseline.

The header date needs no edit: the same text is used before and after the event.

Then go back to phase 1 for the next year.

---

## Withdrawing an accepted presentation

This can happen at any point after acceptance, and there is no UI for it. Move the
presentation from accepted to rejected in **one transaction**, as `postgres`:

```sql
BEGIN;
DELETE FROM public.accepted_presentations WHERE id = '<presentation id>';
INSERT INTO public.rejected_presentations (id) VALUES ('<presentation id>');
COMMIT;
```

Don't only delete the acceptance: that puts the presentation back under review,
where the votes already cast can accept it again and email the presenters. The
votes themselves can stay: they are not recounted once a presentation is rejected
(this needs migration `20261223000100_skip_concluded_submissions.sql`).

The presentation leaves the public lists, the agenda and its public page (the
`accepted_presentations` trigger refreshes the caches), and its presenters see
"Withdrawn/Declined". No email is sent, so contact them separately. Its
`scheduled_for` is lost with the row; note it first if you may need it.

---

## Visual baselines

Regenerate against a production build, not `next dev` (see `CLAUDE.md`):

```sh
cd frontend
npm run build
USE_MOCK_EMAIL=true npm start            # in another terminal
npm run playwright -- --reporter=line playwright/homepage.spec.ts --update-snapshots=all
npx playwright test --project firefox --reporter=line playwright/homepage.spec.ts --update-snapshots=all
```

The `=all` matters: without it, images that differ but are still within the 2%
tolerance are left as they were. A changed header date or menu entry is that small.

Look at the regenerated PNGs before committing them. Run the full suite in both
browsers to catch other baselines that drift.

## Known gaps

- **Ticket links from before 2027 carry no year** and are all shown as 2026
  tickets (`getTicketYear` in `frontend/src/app/ticket/utils.ts`), including any
  from an earlier event. Later links hold their year in the signed data.
- **Migrations are applied by hand** to production and the TEST project; nothing in CI does it.
