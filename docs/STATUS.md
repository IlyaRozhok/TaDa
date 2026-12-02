# STATUS — the live project doc

One screen: what is true now, what is open, what needs a human on a host.
This file replaced `PROGRESS.md` (owner decision 2026-08-21): the phase-based
refactoring campaign it tracked is finished, and its full decision log is
preserved at `docs/archive/PROGRESS-refactoring-2026-07-08.md`. New work is
tracked by PRs; anything that must outlive a PR (follow-ups, host actions,
decisions) is recorded HERE, briefly, with a date.

## Where things stand (2026-08-25)

- Refactoring phases 0–6 are closed; Phase 7 (scale) never formally started.
  History: the archived PROGRESS file.
- External review batches 1–5 merged as #139–#143: security hardening, CI
  gates, matching performance, SEO, EmailJS → SES, OpenAPI codegen pipeline,
  booking lifecycle, shortlist on its table, CV contact masking.
- Review round 3 (2026-08-25, deep pass) produced a package roadmap A–F (see
  «Review roadmap» below). Package A — silent data-integrity bugs — is the
  current PR: null-vs-undefined clears, atomic refresh rotation,
  compare-and-swap booking transitions, transactions on multi-step writes,
  `users.google_id` index restored, `preferences.user_id` UNIQUE (with
  dedupe), building deletion detaches units instead of cascading into
  booking history, upload errors as 4xx, `ParseUUIDPipe` on uuid params.
  All three migrations rehearsed against a live local Postgres.
- **The results feed shows the full listed inventory** (owner decision,
  2026-08-28). `GET /matching/matched-properties` is the single read path for
  `/app/units` under every sort: matching pre-filters are **opt-in**
  (`?prefilters=true`) instead of on by default, so nothing is hidden for
  scoring badly — a poor match gets its real low percentage and sinks — and
  `total` is the full listed count. The route also takes `sort`
  (`best_match | low_price | high_price | low_deposit | high_deposit |
  date_added`), which fixed non-best-match sorts ordering only the visible 12
  rows. Cards show the real match % whatever the sort.
- **Review round 4 (2026-08-30, post-release prod-readiness + UX pass)** —
  four parallel deep reviews (backend prod-readiness, tenant journey,
  operator/admin journey, frontend prod quality). Full findings with
  file:line evidence: `docs/audit/06-prod-readiness-review-2026-08-30.md`.
  Two systemic themes: the product is silent when it fails, and admin
  tooling could destroy data in one click. Result: hotfix packages G1
  (backend, current PR) and G2 (frontend), plus package H (admin
  visibility), inserted before D in the roadmap below.
- CI gates every deploy: typecheck, lint (0 errors; warnings are backlog),
  unit tests, build, generated-API-types freshness, e2e smoke (5 specs
  against a real stack). Fresh checkouts bootstrap with `scripts/setup.sh`
  (Claude Code web sessions run it via the SessionStart hook).

## Review roadmap (agreed 2026-08-25, work top to bottom)

- **B — the matching engine tells the truth**:
  - ~~property lifecycle status filtered in every read path and driven from
    the booking pipeline~~ — **done (B1, current PR)**:
    `draft/listed/under_offer/let/archived`, public catalogue/landing/
    matching serve `listed` only, the detail endpoint still resolves
    `under_offer`/`let` (shared links badge instead of 404), the booking
    pipeline drives `listed → under_offer → let` and reverts on cancel.
    Frontend follow-ups: badge `under_offer`/`let` on the detail page,
    status control in the admin property form (API accepts `status` already).
  - ~~location wired in~~ — **done (B2, current PR)**: postcode/lat/lng/
    borough geocoded via postcodes.io on property and building-address
    writes (failure-tolerant — a lookup outage never blocks a save);
    location scorer enabled as category 18 (weight 15; only tenants with a
    location preference are affected); search matches address, postcode and
    borough. Follow-up: backfill geocoding for pre-existing rows (they stay
    null until their address is next edited) — a one-off script over
    properties with an address and no postcode.
  - ~~one governed vocabulary for categorical fields~~ — **done (B3,
    current PR)**: canonical sets in `common/constants/vocabulary.ts`,
    DTOs normalize known aliases and reject the rest (property and
    preferences sides), stored data normalized by migration (rehearsed on
    dirty seeds). The geocoding backfill script also ships here
    (`geo:backfill` / `geo:backfill:prod` — host action #5 below).
  - ~~single unknown-data policy~~ — **done (B4, current PR — closes
    package B)**: missing property-side data scores a fixed 30% partial
    with `match: false` in every scorer (`scoring/unknown-data.ts`) —
    blank listings no longer outrank honest ones; the
    `family_status`/`occupation` targeting columns are read as the
    authoritative signal (tenant-type heuristics remain the fallback);
    the smoking scorer no longer invents `propertySmoking = false`.
- **C — the funnel stops being silent**:
  - ~~transactional emails + viewing appointment~~ — **done (C1, current
    PR)**: tenant receipt + operator alert on every booking (re)submit,
    tenant email on every status transition (with a plain-language
    explanation per stage), viewing proposal/confirmation emails.
    Recipients are resolved from the database by user/property id — never
    from event payloads (invariant 2 extended). `proposed_viewing_at` +
    `viewing_confirmed_at` on bookings; admin `PATCH
    /booking-requests/:id/viewing`, tenant `POST .../viewing/confirm`.
    Frontend follow-ups: show/confirm the viewing slot in the tenant UI,
    set it from the admin requests table (API is ready).
  - ~~honest trust signals~~ — **done (C2, current PR — closes
    package C)**: KYC/referencing badges are admin-set only — the tenant CV
    update DTO no longer accepts them (a tenant could previously type
    `"passed"` into their own trust badges); admins set them via
    `PATCH /tenant-cv/:userId/verification`. `epc_rating` (A–G) added to
    properties (legally required on listing advertisements; MEES bans
    letting below E). Public property responses carry
    `deposit_exceeds_cap` — Tenant Fees Act 2019 five/six-week cap computed
    from price and deposit. Frontend follow-ups (API ready): EPC input +
    deposit-cap warning in the admin property form, EPC badge on the
    listing detail page, verification controls in the admin users/CV view.
- ~~**G1 — prod-critical backend hotfixes**~~ — **done (current PR)**, from
  review round 4 (audit 06): operator-owned FKs `CASCADE → RESTRICT` +
  guarded deletion (409 instead of catalogue wipe; live tenancy blocks
  deletion; abandoned deals revert the property lifecycle in-transaction;
  property deletion refuses when contract+/rented bookings exist — archive
  instead); Google sign-in links admin-created accounts by verified email
  (they could never log in before, and the email was bricked); `email`
  removed from the self-service profile DTO (squatting attack); SES/S3
  client timeouts (a hung connection silently stopped all email delivery);
  matching scorers compare multi-select preferences any-of (a thorough
  tenant scored 0 on occupation/family/children); viewing email asks for a
  reply instead of pointing at a screen that does not exist; booking list
  query params validated.
- ~~**G2 — frontend hotfixes**~~ — **done (current PR)**, audit 06 items:
  one shared logout path (`lib/performLogout.ts`) — the mobile Sign Out now
  revokes the server session and hard-navigates; English OAuth error screen
  without debug UI; root error boundary + `global-error` + styled 404; feed
  load failure shows an error-with-retry instead of "No results found";
  preferences Finish surfaces failures and stays on the wizard (onSubmit
  rethrows), autosave queues per-field and reads existing prefs through a
  synchronous ref (no more lost fields / duplicate creates); RTK
  error-shape reads fixed in the booking submit and the admin status
  handler, `apiErrorMessage` joins ValidationPipe's `string[]`; a cancelled
  booking no longer locks "Request" (re-apply works as the email promises);
  preferences mutations invalidate all Property caches (match scores and
  feed order refresh); i18n first paint is `en` to match prerendered HTML
  (locale applied post-hydration — kills the hydration failure for every
  non-English visitor); `/auth/me` retries once on non-401 failures instead
  of booting signed-in users to the landing; the shortlist heart renders
  only for tenant/admin and failures toast; availability display: past
  date → "Available now", missing date → "Contact for availability".
- **H (next) — the admin panel can see (and the tenant can act)**: property status
  badge + filter + form control (incl. `epc_rating`, deposit-cap warning,
  verification controls — C2 API is ready); hand-set status validated
  against active bookings; tenant "my requests" view with status
  explanations + viewing slot confirm (then restore the "confirm in your
  account" email copy); booking modal gating matches the backend contract
  (email OR phone); 0%-match badge → "Set preferences"; viewing columns +
  status filter in the admin requests table; call-request handled state +
  `tel:` link; CV unmasking by relationship (booking at `contacting`+), not
  by login; zero-values (floor 0/studio) and `available_from` clearing;
  admin modals hoisted out of render (rules-of-hooks fix).
- **D — operator dashboard**: own listings, booking requests on own
  properties (scope the existing admin view by `operator_id`), rights over
  early statuses, email on a new request (add the CV share link + property
  URL to it), operator access to their own buildings.
- **E — frontend unwinding**: server-fetched data passed into detail clients
  and public pages ungated from session init; server-side
  `onboarding_completed` in `/auth/me` (kills the three competing sources of
  truth and the redirect races incl. `navigationGuard.ts`); one session
  guard in segment layouts instead of ten inline copies; dissolve
  `useTenantDashboard` into RTK Query hooks (it leaks every cache
  subscription it opens).
- **F — operations (fold into other PRs as touched)**: DB pool size +
  `statement_timeout`; container `mem_limit`; Joi env validation
  (`FRONTEND_URL` unset currently redirects prod OAuth to localhost);
  per-route throttle + sane file-count limit on uploads (100+ × 50 MB
  buffers in RAM today), or presigned-PUT uploads.

## Host actions (blocking, in order)

1. **Install and rehearse the DB backup** — run the «Install DB backup»
   workflow to completion, do the two superuser prerequisites in
   `docs/ops/BACKUP_RUNBOOK.md`, restore into a scratch database once.
   Until then a push to `main` fails its deploy on the backup gate (by
   design), and the migrate-before-serve deploy reorder stays blocked.
2. **Vercel:** set `NEXT_PUBLIC_SITE_ENV=production` in the Production scope
   (indexability switch — without it the prod site stays `noindex` unless
   the legacy `NEXT_PUBLIC_VERCEL_ENV` happens to be exposed).
3. **EmailJS:** delete the keys in the EmailJS dashboard and any `EMAILJS_*`
   Vercel vars — nothing reads them since #142.
4. **Host `.env` files:** remove the stale `CORS_ORIGIN=http://localhost:3000`
   value — the env union still honours it, which re-adds localhost to the
   production CORS allowlist.
5. **Feedback Fish:** create the project at feedback.fish and set
   `NEXT_PUBLIC_FEEDBACK_FISH_PROJECT_ID` in the Vercel **Production** scope
   and in **Preview** (that is what stage.ta-da.co deploys from). Until it is
   set, no header shows a "Feedback" button and the widget script is never
   loaded — by design, so no dead control ships. The loader lives in the root
   layout, so it covers every route. Nothing about the visitor is passed to
   the widget.

   The loader URL must spell the parameter **`pid`** (`ff.js?pid=…`). It
   shipped as `projectId=` and the widget opened against a null project:
   `ff.js` recovers its project by running `/(?:\?|&)pid=(\w*)/` over its own
   `document.currentScript.src`, and `projectId` matches nothing. Fixed
   2026-09-10; do not rename it back.

   **The official `@feedback-fish/react` package was evaluated and rejected**
   (2026-09-10). It fixes nothing here — it injects the same script the same
   dynamic way and differs only in sending `pid` — while its peer range is
   React `^16.8 || ^17 || ^18` against this repo's React 19, so `npm install`
   needs `--legacy-peer-deps` and `npm ci` fails outright, which would break
   all four CI install steps. Revisit only if the package adds React 19 to
   its peers.
6. **Geocoding backfill** (after the B2/B3 migrations are deployed): run it
   once on each host (stage, then prod), from `/opt/tada`:

   ```
   docker compose exec -T backend npm run geo:backfill:prod
   ```

   The script lives at `backend/src/scripts/backfill-geocoding.ts` and is
   compiled into the image as `dist/scripts/backfill-geocoding.js`, so it
   runs inside the container the same way migrations do — no host `npm ci`,
   no copying `.env` around, no `DB_HOST` override: the container already has
   the credentials via `env_file` and resolves `host.docker.internal`.
   Locally the dev variant `npm run geo:backfill` (ts-node, real `.env` in
   `backend/`) still works unchanged. Idempotent and resumable; rows whose
   address has no full UK postcode are reported and skipped.
7. **SMS phone verification (phase 3)** — shipped dark; nothing changes for
   users until step d. In order:
   a. **Twilio:** create a Verify service; enable SMS geo permissions for
      exactly the countries in `DEFAULT_ALLOWED_PHONE_COUNTRIES`
      (`backend/src/modules/phone-verification/phone-verification.config.ts`)
      or in `ALLOWED_PHONE_COUNTRIES` if set — the two lists must match.
      Since 2026-10-13 that includes Guernsey, Jersey and Isle of Man
      (GG/JE/IM: +44 numbers under their own ISO codes, separate in Twilio).
   b. **Host `.env` (`/opt/tada/.env`):**
      - **prod:** `SITE_ENV=production` — set it before the release that
        carries phase 3. It is the only production signal the stub guard
        reads (NODE_ENV is production on stage too). Then `OTP_PROVIDER=twilio`
        + `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`,
        `TURNSTILE_SECRET_KEY`; optionally `ALLOWED_PHONE_COUNTRIES`. Without
        Twilio, prod verification answers 503; `OTP_PROVIDER=stub` there
        refuses to start.
      - **stage:** `OTP_PROVIDER=stub` to test the whole flow with code 000000
        and no SMS (no `SITE_ENV`). Left unset, stage answers 503 — a deployed
        host gets the stub only when it asks for it by name. Switch to the
        Twilio values once they exist.
   c. **Cloudflare + Vercel:** create an invisible Turnstile widget for
      ta-da.co and stage.ta-da.co; set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in
      Vercel Production and Preview, its secret as `TURNSTILE_SECRET_KEY`.
   d. **Only then** `PHONE_VERIFICATION_REQUIRED=true` (stage first, check the
      flow on /app/verify-phone, then prod). Every existing user is
      unverified and will be routed to the screen at their next request. In
      production the backend refuses to start with the flag on but no Twilio
      — a guard against locking everyone out.
8. **HubSpot CRM sync** (added 2026-10-19) — shipped off; nothing is sent
   until the host sets it. In order, stage first:
   a. **Migration `1788800000000-AddHubspotDealIds`** (nullable
      `hubspot_deal_id` on `call_requests` and `booking_requests`). On prod,
      apply its SQL by hand before the merge, as for the phone migrations —
      the new entity column is in every INSERT, so new code against the old
      schema fails those inserts until `mig:run:prod` runs.
   b. **HubSpot:** a Service Key with crm.objects.contacts.read/write and
      crm.objects.deals.read/write; add crm.schemas.contacts.read/write and
      the sync creates its contact properties itself. Without the schema
      scope create them by hand in Settings → Properties → Contact
      (group "Contact information"): `tada_nationality`, `tada_source`,
      `tada_cv_url` (single-line text) and `tada_signup_date` (date picker).
      Until then those four are skipped and the log says so once.
   c. **Host `.env`:** `HUBSPOT_ENABLED=true`, `HUBSPOT_ACCESS_TOKEN=pat-eu1-…`,
      `HUBSPOT_PORTAL_ID=26725201`; restart the backend. Flag on without a
      token logs a warning and stays off.
   d. Check a test sign-up, CV and booking on stage: contact lifecycle
      lead → MQL → SQL, one deal per booking request in the default
      pipeline's first stage. Book a call is not synced (2026-10-21). Failed syncs are `notifications` rows with
      `channel = 'hubspot'` and `last_error`, retried up to 5 times.

9. **Admin visibility (`is_visible`)** (added 2026-11-03) — on prod, apply the
   migration's SQL by hand before the merge: the entities now read the new
   columns, so new code against the old schema fails until `mig:run:prod`:
   ```sql
   ALTER TABLE "properties" ADD COLUMN IF NOT EXISTS "is_visible" boolean NOT NULL DEFAULT true;
   ALTER TABLE "buildings" ADD COLUMN IF NOT EXISTS "is_visible" boolean NOT NULL DEFAULT true;
   ```
   `mig:run:prod` then records `1788900000000` as a no-op.

## Open follow-ups (recorded, not scheduled)

- **Preferences autosave, after the area/smoker fix** (added 2026-12-02,
  SCRUM-180/184).
  - `transformFormDataForApi` still writes `flexible_budget` unconditionally
    (`move_in_flexibility === "flexible"`), so every single-field autosave
    sends `flexible_budget: false` — the same clobbering that cleared
    `smoker`. Scan the rest of the transform for the same pattern.
  - `preferences.min/max_square_meters` are `int`; the DTO now rounds the
    wizard's two-decimal m² to whole meters. A reload can therefore show the
    sq ft value a few feet off what was typed (500 → 495). Making the
    columns `numeric` removes the drift but is a schema change on a live
    table (and needs a numeric transformer, or the API returns strings).
  - The area inputs take whole square feet (digits only): "52,5" becomes
    525 sq ft. The SCRUM-180 ticket assumed m² input with a decimal.

- **Stage boot crash of 2026-10-12, and the prod deploy step** (added
  2026-10-12). Stage crash-looped on boot after its `/opt/tada/.env` stopped
  saying `NODE_ENV=production`: the logger then chose the `pino-pretty`
  transport, a devDependency absent from the image. The deploy reported it as
  "Migration failed" because `docker compose exec` had no container to run in.
  Fixed in code (5d9880f: pretty only when installed) and the staging step now
  checks the container is up and prints its log (9079fbe). Two things remain:
  - Keep `NODE_ENV=production` on both hosts — it drives secure cookies, CORS
    and the log level. `SITE_ENV` is only the phone-stub guard and changes
    nothing else.
  - The **production** deploy step still has the old blind spot (a boot crash
    reads as a migration failure). Give it the same container check; it was
    left alone to avoid editing the prod deploy during an incident.

- **Admin booking requests, after the lean table** (added 2026-11-04).
  - `PATCH /booking-requests/:id/status` still answers with the full tenant
    row (`updateStatus` loads the relation); only `GET /booking-requests` was
    narrowed. `GET /booking-requests/me` does too, but that is the tenant's own
    row.
  - No pagination or search yet: the list is the whole table.
  - The frontend has no UI to propose or confirm a viewing; the API exists.
  - `shared/lib/bookingStatus.ts` mirrors the backend's transition rules; change
    them together.

- **Match weights, after the bedroom reweighting** (added 2026-11-04).
  `bedrooms` 25, `propertyType` 4 (defaults now sum to 115); bedrooms score by
  distance to the nearest selected count (100% / 40% / 0), "5+" is five or
  more, a `studio` counts as 0 bedrooms.
  - The wizard asks "Rooms" (`wizard.step3.des.text2`) and has no studio option:
    "2 rooms" can read as a 1-bed in the UK, and a studio-seeker can only say so
    through the property type. The label is a Localazy change.
  - `?prefilters=true` (opt-in, debug) still narrows on the raw column with
    ±1: it drops a 7-bed for a "5+" search and keeps a studio stored as 1.

- **Admin visibility, follow-ups** (added 2026-11-03). Effective visibility
  is derived (`modules/property/property.visibility.ts`), never written.
  - New bookings and shortlist adds are not refused for a hidden property: the
    pages are 404, but the API still accepts a known id. Existing bookings and
    shortlist entries deliberately keep working.
  - The admin's "open public page" on a hidden item is a 404 too; there is no
    preview of hidden items.
  - A visibility change clears the feed's ranking cache
    (`catalogue.visibility-changed`), so count and list agree at once. That
    relies on the backend being one process; a second instance would need a
    shared cache. The server-rendered metadata of a public page is ISR-cached
    for 5 minutes.
  - The operator's PATCH silently drops `is_visible`, as it does
    `is_landing_listing`.

- **HubSpot CRM sync, after the MVP** (added 2026-10-19).
  - Deals land in the default pipeline's first stage. A dedicated "TaDa
    tenants" pipeline (Booking → Viewing → Offer → Let) would make the
    board meaningful; create it in HubSpot and point the sync at its id.
  - Book a call is not synced since 2026-10-21: it is open to anonymous
    visitors, who are not CRM contacts. `call_requests.hubspot_deal_id`
    (migration 1788800000000) is therefore unused — drop it in a follow-up
    migration.
  - One-way and event-driven. Since 2026-10-20 a tenant's changed phone or
    name (profile save or a newly verified number) refreshes the contact,
    stage untouched; other profile fields, booking status changes and
    existing users are not synced. A backfill of existing tenants would be
    a one-off script.
  - Booking deals carry two links (2026-10-20), custom deal properties
    created on first run with crm.schemas.deals.write: `tada_cv_url`
    ("Tenant CV", when the tenant has shared their CV) and
    `tada_property_url` ("Property"), both single-line text. Links are built on the host's `FRONTEND_URL` (stage links to
    stage) — `/cv/{share_uuid}` and `/app/properties/{id}`; the contact's
    `tada_cv_url` uses the same base now.
  - A deal created at HubSpot whose id then fails to save on our row is
    logged, not retried (a retry would duplicate it) — rare, and visible in
    the log.
  - `NOTIFICATIONS_ENABLED=false` stops the HubSpot sync too: it rides the
    same pipeline.

- **Phone verification, after phase 3** (added 2026-10-12).
  - The gate covers every role, admins included: an admin without a
    verified phone is locked out like anyone else once the flag is on.
    Decide before step 7d whether staff should be exempt.
  - The verification screen is English-only (the spec fixes the messages);
    its labels are not in Localazy.
  - Onboarding and profile settings offer SMS verification only with the
    gate on (`verificationRequired` from /auth/phone/config, or a pending
    user): then inline, in place (2026-10-14). With the gate off they show
    the plain optional phone field and no verification UI, so nothing there
    can send a code. /app/verify-phone is only the login gate's screen — it
    still works if opened by URL. A new number clears `phone_verified_at`,
    so with the gate on it is verified again.
  - `phone_verification_events` grows by a few rows per verification and is
    never pruned; add a retention job if it ever matters.
  - `backend/src/modules/phone-verification/testing/in-memory-ledger.ts` is a
    test helper that compiles into `dist/` (harmless, unused at runtime).

- **Phone handling, after phase 1** (added 2026-10-12). Phase 1 stores every
  new phone as an E.164 mobile with `users.phone_country`, and adds
  `users.phone_needs_update` for the backfill. Left for later, in order:
  1. **Backfill** (phase 2): normalise existing `users.phone` values to E.164,
     NULL out `""`, set `phone_country`, and set `phone_needs_update` on what
     cannot be normalised (truncated, landline, junk — e.g. the tenant with
     `+447041 23079`, whose missing digit is unrecoverable).
  2. **Only then the CHECK** `phone IS NULL OR phone ~ '^\+[1-9][0-9]{7,14}$'`.
     It cannot go in before the backfill: legacy rows violate it (4 of 10 on
     the local DB), and `NOT VALID` is no escape — Postgres checks a CHECK on
     every UPDATE of a row, so the refresh-token rotation on sign-in would
     start failing for every user with a legacy phone.
  - Strict mobile-only rejects UK `070` personal numbers (not MOBILE in
    libphonenumber) and landlines, on every phone form including Book a call.
  - The client (`frontend/src/shared/lib/phone.ts`) and the server
    (`backend/src/common/phone/phone.ts`) mirror the same processing order
    and carry the same test tables — change them together.
  - `frontend/src/app/components/ui/SmartPhoneInput.tsx` still uses react-imask
    masks; it is only reachable through `InputField type="tel"`, which nothing
    renders. Delete it or move it onto `phone.ts`.
- **Nationality aliases on the Tenant Statistics dashboard** (added
  2026-09-30). `users.nationality` mixes the dropdown's country names
  ("United Kingdom") with older free-text demonyms ("British"), so
  `GET /admin/stats` merges them through `NATIONALITY_ALIASES` in
  `backend/src/modules/admin-stats/admin-stats.helpers.ts` before the
  top-10. A variant that is not in the map shows up as its own bar — extend
  the map when one does. The helper also carries `DROPDOWN_COUNTRIES`, a copy
  of the names in `frontend/src/shared/lib/countries.ts`; the two must stay
  in step (a test pins every alias to a listed country). Cleaning the stored
  values would let the map go.
- **The London region→borough map is duplicated across the two apps**
  (added 2026-09-10, with the area-matching fix). `DISTRICTS_BY_AREA` lives in
  both `frontend/src/constants/admin-form-options.ts` (what the preferences
  wizard offers) and `backend/src/modules/matching/scoring/london-areas.ts`
  (what the location scorer resolves an area to). They must stay 1:1 — a
  borough added to one and not the other silently stops matching by area, with
  no error anywhere. This is not a monorepo and there is no shared package to
  hold it once; the honest options are a generated file, publishing the
  constant through the API, or leaving the copies and remembering. Left as
  copies with a comment on each. Also note `preferred_areas` holds two
  spellings — the wizard stores `"East London"`, older rows and the entity's
  own ApiProperty example carry `"East"` — so the backend normalizes a
  trailing "London" away before comparing. Cleaning the stored values would
  let that normalization go.
- **The 5,000-row ranking ceiling now warns, and that warning needs a home**
  (added 2026-08-28, with the full-inventory feed PR).
  `MatchingService` logs `WARN` when the ranking pass comes back with exactly
  `RANKING_CANDIDATE_CEILING` (5,000) candidates — at that point the feed is
  "the newest 5,000 listed properties", not the inventory, and the oldest stock
  leaves it with no other symptom. Nothing alerts on it yet: it goes to the
  container log like any other warning. When the log line starts appearing,
  the fix is not a bigger ceiling but moving the ranking into SQL (a scoring
  expression, or a materialised score per (tenant, property)) — the TypeScript
  pass is what the ceiling protects.
- **The now-dead half of `useTenantDashboard`** (added 2026-08-28, with the
  full-inventory feed PR). `/app/units` was the only caller passing
  `useMatchedProperties: false`; it now passes `true`, so the hook's
  `getPublicProperties` branch, its `useFullCountForHeader` full-count
  round-trip and its no-session public fallback are reachable by nobody on
  this page. The hook also still fetches a page of its own that the feed no
  longer reads — the units page takes only preferences, the search term and
  the session gate from it. Both are cleanup for the "dissolve
  `useTenantDashboard` into RTK Query hooks" item under review roadmap E,
  which is where this properly belongs; doing it inside the feed PR would
  have touched every other grid that shares the hook.
- **`getPublicPropertiesAll` cannot page** (added 2026-08-28).
  `frontend/src/store/api/properties.api.ts:166` calls
  `GET /properties/public/all` with `building_id` and nothing else, so the
  backend's `normalizeFindParams` defaults apply and the caller silently gets
  the newest 12 — a building with more units cannot show them, and there is no
  `page`/`limit` in the query args to ask with. The endpoint is paginated; only
  the client's argument type is not.
- **`/app/auth` pushes the post-login redirect instead of replacing it**
  (added 2026-08-27, out of scope of the back-navigation PR). The
  already-authenticated guard at `frontend/src/app/app/auth/page.tsx:29` does
  `router.push("/app/units")`, so the sign-in screen stays in the history
  behind the listing and the browser's own back button walks straight into it
  — where the same guard fires again. It should `replace`. Left alone because
  changing it touches the authenticated-redirect path, not the back
  affordance, and deserves its own verification pass.
- **Admin panel keeps `activeSection` in component state, not the URL**
  (added 2026-08-27, out of scope of the back-navigation PR). Switching admin
  sections pushes no history entry and the section is not addressable, so
  back from an admin section leaves the panel entirely and a reload or a
  shared link always lands on the default section. The fix is to drive
  `activeSection` from a search param — a state-management change to the
  admin shell, not a navigation one.
- **No indexes behind the admin properties search/filters** (added
  2026-08-27). `GET /properties` now filters server-side on
  `title`/`descriptions` (ILIKE), `property_type`, `bathrooms` and
  `is_landing_listing`; only `bedrooms`, `building_id` and `created_at` are
  indexed today. At the current row count a sequential scan is fine. When it
  stops being fine the fix is a trigram index (`pg_trgm`) for the text search
  plus btree indexes on the filter columns — which needs `CREATE INDEX
  CONCURRENTLY` outside a transaction, so it is a deliberate migration with
  its own PR, not a drive-by.
- **Landing listings copy is not in Localazy yet** (added 2026-08-27). The
  section renders English fallbacks via `translateWithFallback` for six keys
  — `landing.{operators,tenant}.web.listings.{title,subtitle,seeAll}`. Add
  them in Localazy and re-sync; no code change needed once they land.
- **Listing disclaimer copy is not in Localazy yet** (added 2026-08-27). The
  property detail page renders the English fallback via `translateWithFallback`
  for `listing.disclaimer.operator.content`. Add the key and its six
  translations in Localazy and re-sync; no code change needed once they land.
- **The admin "view as tenant" banner keys are not in Localazy yet** (added
  2026-09-19, with the view-as lens). `generalKeys.viewAs`:
  `admin.view.as.title` ("Viewing as") · `admin.view.as.read.only`
  ("read-only") · `admin.view.as.exit` ("Exit") · `admin.view.as.unnamed`
  ("this tenant"). Only admins see the banner, but it sits on the translated
  `/app/units` and property pages, so it reads through `translateWithFallback`
  with those English fallbacks until the owner adds them.
- **`backend/openapi.json` does not describe `asUserId` yet** (added
  2026-09-19). The three matching routes gained the admin-only `asUserId`
  query parameter and the feed a `viewingAs` field; the snapshot is refreshed
  by hand (`npm run openapi:dump`), and CI only checks the generated types
  against the committed snapshot, so nothing fails — the spec just lags until
  the next dump. The frontend types for it are hand-written in
  `store/api/matching.api.ts`.
- **`TenantUniversalHeader`'s `showPreferencesButton` prop is dead** (noticed
  2026-09-19). It is accepted and ignored — `preferences/page.tsx` passes
  `false` and still gets the button. Wiring it up would change that page's
  header, so it was left alone; the view-as lens uses its own `viewAsMode`.
- **`share.feedback.btn` is not in Localazy yet** (added 2026-09-04 as
  `header.feedback`, renamed 2026-09-10). One key, the label of the
  "Feedback" button (`generalKeys.feedback.button`), which now sits in every
  header in the app — the landing header's desktop menu and mobile menu, the
  tenant and admin app headers, and the privacy/terms bars. It renders the
  English fallback "Feedback" via `translateWithFallback` until the owner adds
  it; no code change needed once it lands.
- **"Book a call" copy is not in Localazy yet** (added 2026-08-27, keys
  renamed to the owner's scheme 2026-08-28, reason list flattened and the
  preferred-time field turned into free text 2026-08-28, preferred-contact-method
  field added 2026-09-04). The modal and the header pill render English
  fallbacks via `translateWithFallback`. Add these keys in Localazy and
  re-sync; no code change needed once they land.
  Every key lives in one file now
  (`frontend/src/app/lib/translationsKeys/generalKeys.ts`, under `bookACall`),
  because both landings render the identical modal — the landing is recorded as
  the request's `source`, not as a different option list:
  `book.call.` +
  `title` · `subtitle` ·
  `field1.title` · `field1.subtitle` ·
  `field1.option1` … `field1.option10` ·
  `field2.title` · `field2.subtitle` ·
  `field3.title` · `field3.subtitle` ·
  `field3.option1` · `field3.option2` · `field3.option3` ·
  `field4.title` · `field4.subtitle` ·
  `field5.title` · `field5.subtitle` ·
  `btn` · `btn.pending` ·
  `notification.complete` · `notification.error` ·
  `validation.required` · `validation.phone` · `validation.email`.
  Both option lists are **positional**: the object key is the stable slug the
  backend stores, and the `optionN` number is its place in the list. Reordering
  either means renumbering the keys here, in `BookACallModal`'s `REASONS` /
  `CONTACT_METHODS`, and in the backend's `call-request.vocabulary.ts`.
  **field4 has no options**: preferred time is a plain text input, so whatever
  the visitor types is stored and mailed verbatim.
  **field3 chooses the field under it.** `option1`/`option2` (voice/video call)
  show the phone, `option3` (email) shows an email input instead — exactly one
  is ever visible, filled and required, and the backend stores exactly the one
  the method names. Neither of those two inputs has its own `book.call.` label:
  the **phone** reuses the profile settings key `wizard.profile.phone` ("Phone
  Number") so it cannot read differently on the landing and in the account
  form, and the **email** reuses
  `landing.operators.web.contact.popup.email.{title,text}` (already translated,
  via `generalKeys.modalForm`). If the owner would rather the modal own that
  copy, add `book.call.field3.emailLabel` / `.emailPlaceholder` and point
  `BookACallModal` at them.
  Three keys here were **not** in the owner's brief and are the agent's
  extension of the owner's own scheme, flagged for approval: `field3.subtitle`
  (the dropdown's empty-state placeholder, matching `field1.subtitle`),
  `validation.email` (the invalid-address message; `validation.required`
  covers the blank case), and the `modalForm` email reuse described above.
  The **header pill** reads `book.call.title`, the same key as the modal
  heading (changed 2026-08-28); the landing-scoped
  `landing.common.web.bookacall.header.btn` is no longer referenced by the code
  and can be retired in Localazy.
- **`callRequest.ts` hand-writes its request type** (added 2026-08-27,
  narrowed 2026-08-28: the generated types were regenerated in the C2 PR and
  now carry `/api/call-requests`). Swap the local type in
  `frontend/src/app/lib/callRequest.ts` for
  `components["schemas"]["CreateCallRequestDto"]`.
- **Call requests have no admin pagination** (added 2026-08-27).
  `GET /call-requests` returns the whole table, mirroring `GET /booking-requests`,
  which does the same. Both want the paginated shape the properties listing
  already uses; doing it for one and not the other would split the convention,
  so it is one follow-up covering both.
- **Migration chain does not replay from an empty database** (noted
  2026-08-18) and carries a duplicate timestamp `1767000000000` (two files).
  Repairing either means renumbering applied migrations plus a host-side
  `UPDATE` of the `migrations` table — one deliberate operation, not a
  drive-by. Until then fresh environments use `TYPEORM_SYNCHRONIZE=true`.
- **Drop `tenant_profiles.shortlisted_properties`** (frozen jsonb column)
  once the `shortlist` table is verified in production; also stop
  initialising it to `[]` on profile creation.
- **Role transitions destroy Preferences** (`user-role.service.ts`
  hard-deletes on tenant→admin and back) and there are two live role-change
  paths with different semantics plus one dead one — consolidate on
  `UserRoleService`, make transitions non-destructive, add specs.
- **OpenAPI adoption**: annotate response shapes with `@ApiResponse({type})`
  so response typing becomes possible, then migrate hand-written `app/types`
  one domain at a time (generated types currently have one consumer).
- **i18n bundle**: all 12 locales (~440 KB chunk) ship statically on every
  route — convert `I18nContext` to per-locale dynamic `import()`. Largest
  measurable user-facing perf win available.
- **No `middleware.ts`**: route protection is client-side only; the admin
  panel shell is statically served to anyone. Add cookie-checking middleware
  for `/app/admin/*`, `/app/profile/*`.
- **`unoptimized: true` images** (presigned URLs defeat the optimizer) — fix
  is stable media URLs, then re-enable optimization.
- **FSD remnants** (`entities/features/shared/widgets`, 39 files vs 179 in
  `app/`) — fold back or finish; owner decision pending.
- **Test depth**: backend 10 spec files / 180 source (≈24% statements), zero
  controller specs; frontend component tests absent (vitest is node-env).
  Priority spec targets: `user-role.service`, `property.service`,
  `shortlist.service`.
- **Lint backlog**: backend 40 warnings, frontend ~460 (incl. `no-console`
  and 25 `set-state-in-effect`); `react-hooks/rules-of-hooks` is still
  `warn` because of one violation in `admin/panel/page.tsx:624` — fix it and
  promote the rule to error.
- **Single-session auth model**: one `refresh_token_hash` per user — second
  device silently logs out the first. Wants a sessions table. (Rotation is
  atomic since package A, so the same-device two-tab race no longer corrupts
  the stored hash — the loser gets a clean 401.)
- **Building→property inheritance has no owner** (round-3 finding): create
  copies nine fields, update propagates four, and matching scores the
  property-side copies — a building edit half-propagates. Wants one
  `propagateInheritedFields` owned by the property module, or reading
  through the relation.
- **Terraform under `infrastructure/`** does not describe the real host —
  either adopt it properly or archive it.
- **Rollback runbook** does not exist (LAUNCH_PLAN item 3); the sketched
  "redeploy previous image" path needs an image registry.
- **Demo-request abuse ceiling**: per-IP throttle + per-email/day dedupe
  only; add a global daily cap or CAPTCHA before the landing gets traffic.

## How to work here

See `CLAUDE.md` for the full rules. Short version: branch from `develop`,
one PR per coherent change, update this file when a PR leaves behind a
follow-up, a decision, or a host action.
