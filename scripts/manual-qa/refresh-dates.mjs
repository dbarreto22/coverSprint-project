import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";
import {
  activities, classOccurrences, createLocalAdminClient, FIXTURE, fixtureQualifications, instructors,
} from "./common.mjs";
import { calculateFixtureDates, classifyStart } from "./dates.mjs";

const project = "coversprint-local-manual-qa";
const apiUrl = "http://127.0.0.1:54321";
const migrations = ["202611250001", "202611270001"];
const businessTables = [
  "absences", "outreach_campaigns", "outreach_rounds", "assignments", "outbox_events",
  "campaign_occurrences", "outreach_round_occurrences", "campaign_invitations",
  "availability_responses", "availability_choices", "audit_events",
];
const definitions = Object.values(classOccurrences);
const ownsFixture = `institution_id = '${FIXTURE.institutionId}'`;
const knownIds = (fixtures) => fixtures.map(({ id }) => `'${id}'`).join(", ");
const fixtureRows = (table, fixtures) => `(
  select coalesce(jsonb_agg(to_jsonb(t) order by id), '[]'::jsonb)
  from public.${table} t where ${ownsFixture} or id in (${knownIds(fixtures)})
)`;
const snapshot = `jsonb_build_object(
  'institution', (select to_jsonb(i) from public.institutions i where id = '${FIXTURE.institutionId}'),
  'manager', (select id from auth.users where email = '${FIXTURE.managerEmail}' and email_confirmed_at is not null
    and raw_user_meta_data->>'${FIXTURE.managerUserMetadataKey}' = '${FIXTURE.managerUserMetadataValue}'),
  'memberships', (select coalesce(jsonb_agg(to_jsonb(m) order by user_id, role), '[]'::jsonb)
    from public.institution_memberships m where ${ownsFixture}),
  'instructors', ${fixtureRows("instructors", Object.values(instructors))},
  'activities', ${fixtureRows("activities", Object.values(activities))},
  'occurrences', ${fixtureRows("class_occurrences", definitions)},
  'qualifications', (select coalesce(jsonb_agg(to_jsonb(q) order by instructor_id, activity_id), '[]'::jsonb)
    from public.instructor_qualifications q where ${ownsFixture}),
  'migrations', (select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'pendingOutbox', (select count(*) from public.outbox_events where dispatched_at is null),
  'business', jsonb_build_array(${businessTables.map((table) =>
    `(select count(*) from public.${table} where ${ownsFixture})`).join(", ")})
)`;

function runDocker(args, input, errorMessage) {
  const fallback = join(process.env.LOCALAPPDATA ?? "", "Programs", "DockerDesktop", "resources", "bin", "docker.exe");
  const binary = process.platform === "win32" && existsSync(fallback) ? fallback : "docker";
  try {
    return execFileSync(binary, args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], timeout: 30_000 });
  } catch {
    throw new Error(errorMessage);
  }
}

function localDockerHost() {
  const host = process.env.DOCKER_HOST
    ?? runDocker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"], undefined, "Cannot inspect the active Docker context.").trim();
  if (!/^(?:unix:\/\/\/[^\r\n]+|npipe:\/\/\/\/\.\/pipe\/docker(?:DesktopLinuxEngine|_engine))$/.test(host)) {
    throw new Error("The Docker context must use a local Unix socket or Windows Docker named pipe.");
  }
  return host;
}

function sql(host, input, errorMessage) {
  return runDocker(["--host", host, "exec", "-i", `supabase_db_${project}`,
    "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres"], input, errorMessage);
}

function verifyIdentities(rows, fixtures) {
  return rows.length === fixtures.length && fixtures.every((f) => rows.some((row) =>
    row.id === f.id && row.institution_id === FIXTURE.institutionId));
}

export function verifyRefreshSnapshot(state) {
  if (JSON.stringify(state.migrations) !== JSON.stringify(migrations)) {
    throw new Error("The local migration history does not match the Manual QA project.");
  }
  const institution = state.institution;
  if (!institution || institution.id !== FIXTURE.institutionId || institution.name !== FIXTURE.institutionName
    || !state.manager || state.memberships.length !== 1 || state.memberships[0].user_id !== state.manager
    || state.memberships[0].role !== "manager") {
    throw new Error("The marked synthetic institution and confirmed manager membership are required.");
  }
  if (state.pendingOutbox !== 0 || state.business.some((count) => count !== 0)) {
    throw new Error("The fixture has workflow history or the local outbox has pending work. Dates were not changed.");
  }
  if (!verifyIdentities(state.instructors, Object.values(instructors))
    || !verifyIdentities(state.activities, Object.values(activities))
    || !verifyIdentities(state.occurrences, definitions)
    || state.qualifications.length !== fixtureQualifications.length
    || !fixtureQualifications.every((expected) => state.qualifications.some((row) =>
      row.instructor_id === expected.instructor_id && row.activity_id === expected.activity_id))) {
    throw new Error("The fixture identities, counts, or instructor qualifications do not match the seed definitions.");
  }

  const wallTime = new Intl.DateTimeFormat("en-GB", {
    timeZone: institution.timezone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  for (const occurrence of definitions) {
    const row = state.occurrences.find(({ id }) => id === occurrence.id);
    const expectedTime = [occurrence.hour, occurrence.minute, 0].map((value) => String(value).padStart(2, "0")).join(":");
    if (row.instructor_id !== occurrence.owner.id || row.activity_id !== occurrence.activity.id
      || Boolean(row.cancelled_at) !== occurrence.cancelled
      || Date.parse(row.ends_at) - Date.parse(row.starts_at) !== 3_600_000
      || wallTime.format(new Date(row.starts_at)) !== expectedTime) {
      throw new Error(`Occurrence ${occurrence.alias} has an unexpected association, cancellation state, duration, or local start time.`);
    }
  }
}

async function verifyLocalProject() {
  const config = readFileSync("supabase/config.toml", "utf8");
  const env = parseEnv(readFileSync(".env.local", "utf8"));
  if (!/^project_id = "coversprint-local-manual-qa"\r?$/m.test(config)
    || env.NEXT_PUBLIC_SUPABASE_URL !== apiUrl || !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SERVICE_ROLE_KEY
    || env.NEXT_PUBLIC_SUPABASE_SECRET_KEY || env.NEXT_PUBLIC_SERVICE_ROLE_KEY) {
    throw new Error("Refresh requires the specified project and exact loopback URL with local-only keys.");
  }
  const host = localDockerHost();
  const ports = runDocker(["--host", host, "port", `supabase_kong_${project}`, "8000/tcp"],
    undefined, "Cannot find the expected local Supabase gateway.");
  if (!/:54321\s*$/m.test(ports)) throw new Error("The expected Supabase gateway does not publish port 54321.");

  let running;
  try {
    const dockerEnv = { ...process.env, DOCKER_HOST: host };
    delete dockerEnv.DOCKER_CONTEXT;
    const status = execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "--output", "env"], {
      env: dockerEnv, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30_000,
    });
    running = parseEnv(status);
  } catch {
    throw new Error("Cannot compare keys against the running local Supabase CLI status.");
  }
  if (running.API_URL !== apiUrl || ![running.PUBLISHABLE_KEY, running.ANON_KEY].includes(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
    || !env.SUPABASE_SECRET_KEY || ![running.SECRET_KEY, running.SERVICE_ROLE_KEY].includes(env.SUPABASE_SECRET_KEY)) {
    throw new Error("The configured keys do not match the running local Supabase instance.");
  }

  // Use the verified file values, even if the caller's shell defines other Supabase credentials.
  process.env.NEXT_PUBLIC_SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
  process.env.SUPABASE_SECRET_KEY = env.SUPABASE_SECRET_KEY ?? "";
  const admin = createLocalAdminClient();
  const url = `${apiUrl}/rest/v1/institutions?select=id&limit=1`;
  const publishable = await fetch(url, {
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY }, redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!(publishable.ok || (await publishable.json()).code === "42501")) {
    throw new Error("The verified publishable key could not reach local PostgREST.");
  }
  return { host, admin };
}

const jsonSql = (value) => `convert_from(decode('${Buffer.from(JSON.stringify(value)).toString("base64")}', 'base64'), 'UTF8')::jsonb`;

export function validateUpdatedSql(state, reference, plan, resultSql = snapshot, clockSql = "clock_timestamp()") {
  const expected = plan.map(({ id, startsAt, endsAt, urgency, localDay }) => ({
    id, starts_at: startsAt, ends_at: endsAt, urgent: urgency === "urgent", local_day: localDay,
  }));
  const pair = (left, right, overlaps) => `
    select 1 from jsonb_to_recordset(actual->'occurrences') as a(id uuid, starts_at timestamptz, ends_at timestamptz)
    cross join jsonb_to_recordset(actual->'occurrences') as b(id uuid, starts_at timestamptz, ends_at timestamptz)
    where a.id = '${classOccurrences[left].id}' and b.id = '${classOccurrences[right].id}'
      and (a.starts_at < b.ends_at and b.starts_at < a.ends_at) = ${overlaps}
  `;
  return `
    declare
      actual jsonb := ${resultSql};
      baseline jsonb := ${jsonSql(state)};
      verified_at timestamptz := ${clockSql};
      zone text := baseline->'institution'->>'timezone';
      cutoff timestamptz := verified_at + make_interval(mins => (baseline->'institution'->>'urgent_threshold_minutes')::integer);
    begin
      if verified_at not between '${reference.toISOString()}'::timestamptz
        and '${reference.toISOString()}'::timestamptz + interval '30 seconds' then
        raise exception 'QA date plan expired before commit';
      end if;
      if (actual - 'occurrences') is distinct from (baseline - 'occurrences')
        or jsonb_array_length(actual->'occurrences') is distinct from ${definitions.length} then
        raise exception 'QA fixture or workflow state changed after update';
      end if;
      if exists (
        select 1
        from jsonb_to_recordset(${jsonSql(expected)})
          as p(id uuid, starts_at timestamptz, ends_at timestamptz, urgent boolean, local_day date)
        full join jsonb_array_elements(actual->'occurrences') as r(row) on (r.row->>'id')::uuid = p.id
        left join jsonb_array_elements(baseline->'occurrences') as old(row) on old.row->>'id' = r.row->>'id'
        cross join lateral (values ((r.row->>'starts_at')::timestamptz, (r.row->>'ends_at')::timestamptz)) as t(start_at, end_at)
        where p.id is null or old.row is null
          or (r.row - 'starts_at' - 'ends_at') is distinct from (old.row - 'starts_at' - 'ends_at')
          or t.start_at is distinct from p.starts_at or t.end_at is distinct from p.ends_at
          or t.end_at - t.start_at is distinct from (old.row->>'ends_at')::timestamptz - (old.row->>'starts_at')::timestamptz
          or (t.start_at at time zone zone)::time is distinct from ((old.row->>'starts_at')::timestamptz at time zone zone)::time
          or (t.end_at at time zone zone)::time is distinct from ((old.row->>'ends_at')::timestamptz at time zone zone)::time
          or (t.start_at at time zone zone)::date is distinct from p.local_day
          or (t.start_at <= cutoff) is distinct from p.urgent
          or t.start_at <= verified_at
          or (not p.urgent and t.start_at <= cutoff + interval '23 hours 59 minutes')
          or ((p.local_day + 1) is distinct from (t.start_at at time zone 'UTC')::date
            and p.id = '${classOccurrences.range_last.id}')
      ) then raise exception 'Updated QA occurrence differs from its validated plan'; end if;
      if not exists (${pair("cross_a", "cross_b", true)})
        or not exists (${pair("max_a", "max_b", true)})
        or not exists (${pair("busy_target", "busy_schedule", true)})
        or not exists (${pair("multi_a", "multi_b", false)}) then
        raise exception 'Updated QA occurrence overlaps are invalid';
      end if;
    end;
  `;
}

export function refreshTransactionSql(state, reference, plan) {
  const patches = plan.map(({ id, startsAt, endsAt }) => ({ id, starts_at: startsAt, ends_at: endsAt }));
  const tables = ["auth.users", "supabase_migrations.schema_migrations",
    ...["institutions", "institution_memberships", "instructors", "activities", "instructor_qualifications",
      "class_occurrences", ...businessTables].map((table) => `public.${table}`)];
  return `
    begin;
    set local lock_timeout = '2s';
    set local statement_timeout = '10s';
    lock table ${tables.join(", ")} in share row exclusive mode;
    do $refresh$
    declare changed integer;
    begin
      if ${snapshot} is distinct from ${jsonSql(state)} then
        raise exception 'QA fixture or business state changed since validation';
      end if;
      if clock_timestamp() not between '${reference.toISOString()}'::timestamptz
        and '${reference.toISOString()}'::timestamptz + interval '30 seconds' then
        raise exception 'QA date plan is stale';
      end if;
      update public.class_occurrences c set starts_at = p.starts_at, ends_at = p.ends_at
      from jsonb_to_recordset(${jsonSql(patches)})
        as p(id uuid, starts_at timestamptz, ends_at timestamptz)
      where c.id = p.id and c.${ownsFixture};
      get diagnostics changed = row_count;
      if changed <> ${definitions.length} then raise exception 'Unexpected occurrence count'; end if;
    end;
    $refresh$;
    do $verify$ ${validateUpdatedSql(state, reference, plan)} $verify$;
    commit;
  `;
}

function applyDates(host, state, reference, plan) {
  sql(host, refreshTransactionSql(state, reference, plan),
    "Refresh transaction failed or was interrupted. Verify with a new preview before retrying.");
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--apply")) {
    throw new Error("Usage: npm run qa:refresh-dates [-- --apply]");
  }
  const { host, admin } = await verifyLocalProject();
  const { state, now } = JSON.parse(sql(host, `
    begin read only;
    select jsonb_build_object('state', ${snapshot}, 'now', statement_timestamp());
    rollback;
  `, "Cannot read the local PostgreSQL fixture snapshot."));
  verifyRefreshSnapshot(state);
  const { data, error } = await admin.auth.admin.getUserById(state.manager);
  if (error || data.user?.id !== state.manager || data.user.email !== FIXTURE.managerEmail
    || !data.user.email_confirmed_at
    || data.user.user_metadata?.[FIXTURE.managerUserMetadataKey] !== FIXTURE.managerUserMetadataValue) {
    throw new Error("Local Auth did not confirm the same marked manager as PostgreSQL.");
  }

  const { timezone, urgent_threshold_minutes: threshold } = state.institution;
  const reference = new Date(now);
  const plan = calculateFixtureDates(reference, timezone, threshold);
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, dateStyle: "short", timeStyle: "short", hourCycle: "h23",
  });
  const show = (timestamp) => local.format(new Date(timestamp));
  console.log(`${args.length ? "Apply" : "Read-only preview"} at ${show(now)} (${timezone}), urgency threshold ${threshold} minutes.`);
  for (const proposed of plan) {
    const row = state.occurrences.find(({ id }) => id === proposed.id);
    const currentUrgency = classifyStart(row.starts_at, reference, threshold);
    const status = row.cancelled_at ? ", cancelled" : Date.parse(row.starts_at) <= reference.getTime() ? ", started" : "";
    const proposedStatus = proposed.cancelled ? ", cancelled" : "";
    console.log(`${proposed.dateGroup} / ${proposed.alias} (${proposed.id}): ${show(row.starts_at)} – ${show(row.ends_at)} [${currentUrgency}${status}] → ${show(proposed.startsAt)} – ${show(proposed.endsAt)} [${proposed.urgency}${proposedStatus}]. ${proposed.label}.`);
  }
  if (args.length) {
    applyDates(host, state, reference, plan);
    console.log(`Updated only the start and end timestamps of ${plan.length} fixture occurrences.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (error) {
    // Native process and HTTP errors can contain request or query detail.
    console.error(error instanceof Error && error.constructor === Error ? error.message : "Local fixture refresh preflight failed.");
    process.exitCode = 1;
  }
}
