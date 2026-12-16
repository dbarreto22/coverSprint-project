# Local Manual QA

This guide creates a synthetic-only CoverSprint fixture on a local Supabase stack. It does not configure WhatsApp, contact instructors, or use hosted services. The dashboard and the currently implemented Supabase/Inngest flows are the QA surface; some scenarios require inspecting the local Supabase Studio.

### DEV-001 verification and activation

Keep the historical Manual QA database and its workflow evidence intact. Use a disposable local database for the temporal SQL and authorization tests. Run both SQL files under `scripts/manual-qa/` with `psql -v ON_ERROR_STOP=1` after applying the migrations to that isolated database. The temporal test rolls back its own fixture. The assignment planner tests run with `node --test src/lib/domain/assignment.test.mjs`.

The default transition interval is 30 minutes. DEV-002 adds the manager settings editor and its audited write operation. FQA-06A, FQA-06B, and FQA-14 require separate fixture runs with recorded dates, transition settings, and workflow identifiers.

For a separately approved activation, quiesce manager submissions and assignment work on the verified target. Account for queued or retrying assignment runs, then apply migration `202612150003` and start the matching application and Inngest worker before resuming submissions or dispatch. The old two-argument assignment RPC is removed, so mixed worker and database versions will fail assignment calls. Verify grants, function registration and pending work on the target before resuming. Keep submissions and processing paused if either half of activation fails.

An active coverage assignment attached to a canceled class is excluded from eligibility checks and remains visible in storage. Review those rows by joining active assignments through affected occurrences to canceled classes. Resolve lifecycle inconsistencies separately through an authorized operation.

## DEV-001B retained integration tooling

TECH-002G inspected the retained local `integration.mjs`, `README.md`, and `manifest.json` as files. All three were available. [Project status](project-status.md#approved-and-verified) records the historical results.

- **Reuse and portability.** The harness and runbook provide a usable Windows-oriented reference. The harness expects the repository working directory, the installed Next.js executable, an externally supplied Inngest executable, a local evidence directory, and specific loopback ports. Generalize paths and ports with explicit validated configuration and fail on conflicts.
- **Credentials and isolation.** The harness reads keys from environment variables, pins the isolated project and API origin, rejects redirects, and restricts commit interception to known rounds. Harden future checked-in tooling with a child-process environment allowlist, explicit target and registration checks, and a sanitized evidence allowlist. Keep credentials and private startup logs local.
- **Synchronization and fixture lifecycle.** Its test-only proxy commits the configuration change after observing the planned RPC and before forwarding the original request. It records actual RPC results and before/after IDs. The four independent synthetic institutions have unique IDs and a database clock anchor. Preserve the fixture and evidence lifecycle across shutdown, and verify natural dispatcher readiness before provisioning. A second complete run remains pending.
- **Proposed placement.** Subject to separate approval, keep reusable source and an operator runbook under `scripts/integration/`. Keep per-run output outside version control in an explicitly supplied local evidence directory, separate from source. Retain a sanitized manifest and trace references, plus private local diagnostics where necessary. Review the source for machine-specific configuration and credential propagation before checking it in. Do not commit generated manifests, service state, private logs, or real credentials.

Track the migration to reusable tooling and repeatability under [QA-005](technical-debt.md). The retained prototype and its evidence were left in place.

## Prerequisites

- Node.js 22, as specified by `.nvmrc`.
- Docker Desktop or another Docker-compatible runtime, running before Supabase is started.
- Dependencies installed from the project lockfile with `npm ci`.
- Do not link this checkout to a hosted Supabase project. The Supabase configuration is local-only and the data helpers reject any URL except `http://localhost`, `http://127.0.0.1`, or `http://[::1]`.

The CLI versions are pinned: Supabase CLI `3.1.0` is a project development dependency; the Inngest Dev Server command invokes `inngest-cli@1.53.0`. Supabase documents project-scoped CLI installation and use through `npx`; its current stable CLI release is 3.1.0. Inngest documents its npm CLI package and local Dev Server workflow; its current release is 1.53.0. See [Supabase CLI installation](https://supabase.com/docs/guides/local-development/cli/getting-started), [Supabase CLI releases](https://github.com/supabase/cli/releases), [Inngest local development](https://www.inngest.com/docs/local-development), and [Inngest releases](https://github.com/inngest/inngest/releases).

## Start the local stack

Run these commands from the repository root:

```sh
npm ci
npm run supabase:start
npm run supabase:status
```

`supabase:start` starts the stack for this local project and applies pending migrations. If the stack was already running before migrations were added, apply them explicitly with `npm run supabase:migrate`; that command includes `--local`. The only migration applied is the existing application migration. The local config disables automatic SQL seed files because the fixture is managed by the scripts below.

Create an ignored `.env.local` containing only the local API URL and keys shown by `npm run supabase:status`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<local publishable key>
SUPABASE_SECRET_KEY=<local secret key>
```

The Supabase secret key is server-side only. Do not prefix it with `NEXT_PUBLIC_`, do not copy a hosted key into this file, and do not commit `.env.local`. Root `.gitignore` already ignores `.env*`; it also ignores the Supabase CLI's local `supabase/.temp/` state.

Start the local Inngest Dev Server in one terminal, then the app in another:

```sh
npm run inngest:dev
```

```sh
npm run dev:manual-qa
```

The app script sets `INNGEST_DEV=1`; do not set Inngest Cloud event or signing keys for this local run. The repository's current Inngest functions process the local outbox and deadlines. There is no WhatsApp sender in this increment, so these events do not send messages.

## Seed the fixture

In another terminal:

```sh
npm run qa:seed
```

The helper creates the fixed, marked institution, manager, instructors, qualifications, and class occurrences. It prints a temporary random manager password once. Sign in to the local app at `http://localhost:3000` with that email and password. Re-running the seed helper upserts the fixture and rotates the synthetic manager password. The default response window is 60 minutes.

To exercise a non-default setting, seed the same fixture with a different valid value, such as 15 minutes:

```sh
npm run qa:seed -- --response-window=15
```

This updates only the marked fixture institution's `response_window_minutes`. The current dashboard has no institution settings page and does not display the deadline, so inspect `institutions.response_window_minutes` and the created round's `deadline_at` in local Supabase Studio. Use a fresh absence after changing the value. Re-seeding also refreshes fixture rows and rotates the manager password.

The seed captures one reference timestamp and prints each occurrence?s calculated local date and UTC start. The schedule uses the institution timezone. Previously, the seed added the 3-, 8-, and 10-day scenario offsets both to the group date and again to individual occurrences, while printing the group dates. The shared calculation now applies each group offset once. The range controls intentionally retain their day offsets of ?1, 0, 1, and 2 relative to the first range date.

## Preview or refresh occurrence dates

Run this from the repository root with the local Supabase stack running and the existing ignored `.env.local` configured:

```sh
npm run qa:refresh-dates
```

This read-only preview prints the current and proposed local start and end times for all 19 occurrences, their urgency, and the scenario relationships. Use the **current** column to enter absence dates for the stored fixture. Preview again near the start of QA because the urgency cutoff moves with the database clock.

Before creating any absences or outreach, you can refresh dates explicitly:

```sh
npm run qa:refresh-dates -- --apply
```

The command requires the `coversprint-local-manual-qa` Docker project and its verified local keys at `http://127.0.0.1:54321`. It requires the marked institution and manager, the expected fixture identities and associations, empty fixture workflow tables, and an empty pending outbox across the local project. Application rechecks the preview inputs under database locks and updates only the start and end times in one transaction. Before committing, it reads the updated rows back and checks their timestamps, unchanged fixture properties, and scenario constraints. Any failed check rolls back the update. It preserves credentials, IDs, relationships, cancellation timestamps, and institution settings.

The plan targets the third local day for urgent fixtures where possible, with at least 24 hours before the first class and the latest urgent start at least 12 hours inside the urgency cutoff. Normal fixtures start on the eighth day or later with at least 24 hours beyond the urgency cutoff. Assignment and date-range fixtures anchor two additional days after the normal group. If the configured threshold cannot satisfy these margins, the command stops. Use the live preview output for the exact days and times.

Refresh only before workflows start. Campaigns, rounds, eligibility checks, and assignments depend on the scheduled starts and ends. Changing those dates after workflows exist could invalidate deadlines or conflict checks. The command refuses that state even if earlier workflow records have already completed.

## Scenarios and synthetic responses

Create absences from the manager dashboard. Use the fixture instructor and the dates printed by the seed or shown in the current column of the refresh preview. Date ranges are inclusive and interpreted in the institution timezone.

| Scenario | Manager action and expected observation | Synthetic response command |
| --- | --- | --- |
| Inclusive date range and timezone boundary | Create an absence for **QA Absent · date range**, from the printed date-range start through end. `range_first` and `range_last` are included; `range_last` falls on the next UTC calendar date but remains on the final Montevideo date. `range_prev`, `range_after`, and the cancelled occurrence are excluded. | `npm run qa:respond -- range candidate_range range_first,range_last` |
| Normal outreach | Create an absence for **QA Absent · normal outreach** on the printed normal date. Confirm the round opens and the manager view shows pending instructor status before response. | `npm run qa:respond -- normal candidate_normal normal` |
| Mixed urgent and normal | Create an absence for **QA Absent · mixed urgency** from the printed urgent date through the printed normal date. The urgent occurrence remains `urgent_paused` with a start button while the non-urgent occurrence proceeds through normal outreach. The campaign summary remains active while a normal round is open; the urgent occurrence itself is actionable immediately. | `npm run qa:respond -- mixed_normal candidate_normal mixed_normal`; after selecting **Iniciar convocatoria urgente** for `mixed_urgent`, run `npm run qa:respond -- mixed_urgent candidate_urgent mixed_urgent`. |
| Urgent, no eligible instructor | Create an absence for **QA Absent · no eligible candidate** on the printed urgent date. Start outreach. It should remain `uncovered`, with no invitations and no `coverage/outreach-round-created` event. Check its audit entry in local Studio. | None; the fixture intentionally has no qualification for this activity. |
| Urgent with an eligible instructor | Create an absence for **QA Absent · urgent with candidates** on the printed urgent date. Start outreach and confirm a separate `manager_urgent` round and audit event. | `npm run qa:respond -- urgent candidate_urgent urgent` |
| Maximum coverage with overlapping choices | Create an absence for **QA Absent · maximum coverage** on the printed assignment date. The two occurrences overlap; the flexible instructor can select both, while the A-only and B-only instructors can make a two-class solution feasible. Respond for every invitation before assignment runs. Confirm the result covers both occurrences and no instructor receives both overlapping classes. | `npm run qa:respond -- max_coverage candidate_max_flex max_a,max_b`; `npm run qa:respond -- max_coverage candidate_max_a max_a`; `npm run qa:respond -- max_coverage candidate_max_b max_b`. |
| First valid server response tie-break | Create an absence for **QA Absent · response tie-break** on the assignment date. Both eligible instructors select the same class. Submit the first instructor's response before the second; once all invitees respond, the earlier server-received response should win. The helper prints each backend `received_at`. | Run sequentially: `npm run qa:respond -- tie_break candidate_tie_early tie`, then `npm run qa:respond -- tie_break candidate_tie_late tie`. |
| Multiple non-overlapping classes | Create an absence for **QA Absent · non-overlapping classes** on the assignment date. One eligible instructor selects both classes. Confirm both may be assigned to that instructor. | `npm run qa:respond -- nonoverlap candidate_multi multi_a,multi_b` |
| Scheduled conflict exclusion | Create an absence for **QA Absent · busy instructor exclusion** on the assignment date. `candidate_busy` already has an overlapping scheduled class and should not be invited; `candidate_busy_alternative` can be invited. | `npm run qa:respond -- busy_instructor candidate_busy_alternative busy_target` |
| FQA-06A — Existing assignment conflict | In an isolated fixture, start outreach for `cross_a`, submit its response, and wait for assignment. Open overlapping `cross_b` afterward. The active assignment excludes the candidate at invitation time. Verify the no-candidate outcome and preservation of assignment A. | `npm run qa:respond -- cross_round_a candidate_cross cross_a`. Round B has no invitation to answer. |
| FQA-06B — Stale invitation conflict | In a separate isolated fixture, open both rounds before responding. Accept A and wait for its assignment. Accept B through its existing invitation before the deadline. Verify the offer is retained, round B finishes `uncovered`, and the audit and outcome event show zero covered. Only assignment A survives. | `npm run qa:respond -- cross_round_a candidate_cross cross_a`, then `npm run qa:respond -- cross_round_b candidate_cross cross_b` after verifying A's assignment. |
| FQA-14 — Minimum transition and institution settings | Use a third isolated fixture. At 30 minutes, verify gap-only exclusions, acceptance at exactly 30, both chronological directions, regular classes and active coverage, and compatible assignment batches. After DEV-002, save zero in the manager UI, refresh, and confirm adjacency is allowed while overlap is still prohibited. Verify authorization, institution isolation, audit, and preservation of confirmed assignments. | Prepare independent fixtures and fresh rounds for the two settings. |

The response helper calls the existing `submit_invitation_response` RPC using the selected fixture instructor and classes. It is a trusted synthetic adapter that uses the local server-side service role and resolves an existing fixture invitation. It exercises the database response rules and timestamp without an instructor sign-in. The response RPC denies execution to application roles `anon` and `authenticated`. Use `-` instead of a class list to decline all classes offered in that round, for example `npm run qa:respond -- normal candidate_normal -`. A valid response can be submitted again while that round remains open to exercise selection edits. After early closure or deadline expiry, the existing RPC must reject it.

All instructor phone values are synthetic, use a deliberately non-routable `+999…` value, and are only populated to satisfy the current eligibility predicate. They are not WhatsApp identities or consent records. No phone messages, provider calls, or external notifications are part of local QA.

## Local RPC authorization

| RPC | PUBLIC | anon | authenticated | service_role | Legitimate caller and authorization |
| --- | --- | --- | --- | --- | --- |
| `submit_invitation_response(uuid, uuid[])` | Denied | Denied | Denied | Allowed | Trusted response backend and local synthetic QA helper. Validates an existing invitation, its choices, and the response deadline. |
| `close_outreach_round(uuid)` | Denied | Denied | Denied | Allowed | Inngest deadline handler and reconciliation. Early closure is handled within the response transaction. |
| `commit_round_assignments(uuid, jsonb)` | Denied | Denied | Denied | Allowed | Inngest assignment handler. Checks round state and proposed assignments. |
| `mark_round_assignment_review_required(uuid, text)` | Denied | Denied | Denied | Allowed | Inngest assignment handler when automatic planning needs review. |
| `create_manager_absence(uuid, uuid, date, date, text)` | Denied | Allowed | Allowed | Allowed | Manager server action. The RPC requires the caller to manage the institution. |
| `start_urgent_outreach(uuid)` | Denied | Allowed | Allowed | Allowed | Manager server action. The RPC requires the caller to manage the institution and the occurrence to be paused. |
| `current_user_is_manager(uuid)` | Denied | Allowed | Allowed | Allowed | Used by manager RPCs and RLS. Looks up the caller's own authenticated identity and membership. |

This table lists application-role execution privileges. The manager RPCs still enforce the caller's institution membership. The four backend RPCs rely on their execution grants for caller authorization. The local schema still has default function grants for `anon` and `authenticated` on new public functions created by `postgres`. Review those defaults separately under SEC-002.

After applying local migrations, run the focused PostgreSQL regression from the repository root:

```sh
docker exec -i supabase_db_coversprint-local-manual-qa psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < scripts/manual-qa/response-rpc-auth.test.sql
```

In PowerShell, pipe `Get-Content -Raw scripts/manual-qa/response-rpc-auth.test.sql` into the same `docker exec` command. The test uses a read-only transaction and null identifiers to verify denial at the RPC execution boundary.

## Cleanup and shutdown

When finished, remove only the marked fixture and its marked Auth user:

```sh
npm run qa:cleanup
npm run supabase:stop
```

Cleanup first checks the institution name marker, the manager's Auth metadata marker, and that its instructors, activities, classes, memberships, and absences belong to this fixture. If it finds unrelated rows, it stops without deleting. It deletes only the fixture institution's QA campaign data and the exact seeded IDs, then removes the institution and synthetic manager. It never truncates tables, deletes all Auth users, drops schemas, or resets the database. Stopping Supabase preserves local database state; seed again later if needed.

Do not use `supabase db reset` as a cleanup step: it recreates the local database and discards other local development data. The fixture helper is the scoped cleanup path.

## Coverage limits and current design notes

- There is no instructor WhatsApp response UI; synthetic responses use the existing RPC helper. No WhatsApp credentials, real-account/real-device flow validation, inbound webhook delivery, delivery status, or actual manager alert delivery can be exercised.
- Responses receive timestamps from the database clock. The helper cannot forge a provider event timestamp, simulate webhook retry/out-of-order delivery, or reliably create a late-arriving event. A one-minute response window can shorten deadline waiting (`npm run qa:seed -- --response-window=1`), but boundary timing still depends on the scheduler.
- FQA-06A and FQA-06B exercise different sequential conflicts. Concurrent commits require a separate multi-session test.
- The manager dashboard shows the urgent occurrence and its start button while non-urgent outreach is active. Its campaign-level summary stays “Convocatoria activa” until the normal round closes; the approved design derives `manager_action_required` only when no round is open. The schema has no separate alert delivery mechanism, so this setup can verify visibility/action, not the immediate delivery of an alert.
- The dashboard has no response-window settings UI. Database configuration is supported and the seed helper can set it for local QA; whether managers need self-service configuration remains a pilot/product validation question.
- The Technical Design still contains stale pending-approval wording for the already-approved urgent outreach response window (section 5.1.1 and the open questions near the end). The approved rule is to use the institution-configured window, defaulting to 60 minutes from that urgent round's start; the Design document was intentionally not changed in this increment.
