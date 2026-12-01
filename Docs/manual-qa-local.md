# Local Manual QA

This guide creates a synthetic-only CoverSprint fixture on a local Supabase stack. It does not configure WhatsApp, contact instructors, or use hosted services. The dashboard and the currently implemented Supabase/Inngest flows are the QA surface; some scenarios require inspecting the local Supabase Studio.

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

The seed prints the actual date values for the range and other date groups. All class times are created in `America/Montevideo`; dates advance relative to the local calendar date on which the seed runs. `urgent_threshold_minutes` is set to the schema maximum of 10,080 minutes (7 days) so the urgent fixtures remain urgent for several days and the 8- and 10-day fixtures remain non-urgent.

## Scenarios and synthetic responses

Create absences from the manager dashboard. Use the fixture instructor and the dates printed by the seed command. Date ranges are inclusive and interpreted in the institution timezone.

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
| Cross-round assignment conflict | Create an absence for **QA Absent · cross-round conflict** on the urgent date. Start outreach for `cross_a`, submit its response, and wait for its assignment to commit. Then start outreach for overlapping `cross_b` and submit the same instructor's response. The later round should finish `uncovered`, with no overlapping active assignment; inspect the zero-covered assignment audit entry. | `npm run qa:respond -- cross_round_a candidate_cross cross_a`; after the first assignment commits, `npm run qa:respond -- cross_round_b candidate_cross cross_b`. |

The response helper calls the existing `submit_invitation_response` RPC using the selected fixture instructor and classes. Use `-` instead of a class list to decline all classes offered in that round, for example `npm run qa:respond -- normal candidate_normal -`. A valid response can be submitted again while that round remains open to exercise selection edits. After early closure or deadline expiry, the existing RPC must reject it.

All instructor phone values are synthetic, use a deliberately non-routable `+999…` value, and are only populated to satisfy the current eligibility predicate. They are not WhatsApp identities or consent records. No phone messages, provider calls, or external notifications are part of local QA.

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
- The cross-round case is sequential; it checks the commit-time conflict behavior, not a truly concurrent race.
- The manager dashboard shows the urgent occurrence and its start button while non-urgent outreach is active. Its campaign-level summary stays “Convocatoria activa” until the normal round closes; the approved design derives `manager_action_required` only when no round is open. The schema has no separate alert delivery mechanism, so this setup can verify visibility/action, not the immediate delivery of an alert.
- The dashboard has no response-window settings UI. Database configuration is supported and the seed helper can set it for local QA; whether managers need self-service configuration remains a pilot/product validation question.
- The Technical Design still contains stale pending-approval wording for the already-approved urgent outreach response window (section 5.1.1 and the open questions near the end). The approved rule is to use the institution-configured window, defaulting to 60 minutes from that urgent round's start; the Design document was intentionally not changed in this increment.
