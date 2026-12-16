# CoverSprint engineering standards

Use these standards for human and AI-assisted changes. The [technical design](diseno-tecnico-cobertura-turnos.md) owns business rules. The [Definition of Done](definition-of-done.md) is the authoritative completion standard. Check [project status](project-status.md) before taking action on a local or shared environment.

## Design and Clean Code

- Keep changes focused on the task and preserve existing callers, stored data, and developer work. Use clear names and explicit inputs, outputs, and side effects. Extract a helper when it makes a rule easier to understand, keeps invariants consistent, or gives a meaningful test seam.
- Follow the current flow from the App Router and Server Actions into Supabase RPCs and from the committed outbox into Inngest. Keep pure calculations in the domain module. Add architectural layers or dependencies only for a demonstrated need.
- Prefer existing representations and entry points. Treat partial failures, retries, idempotency, and concurrency as design inputs when changing business writes. Document decisions that change a contract or operational sequence.

## TypeScript and boundaries

- Keep strict checking. Use concrete types for domain inputs and results, and explicit unions for distinct states. Narrow unknown inputs at the boundary. Reuse Zod where runtime parsing is needed.
- Check query projection, nullability, and RPC results against the actual schema. A type assertion or Supabase override describes an expected shape and provides no runtime validation. Avoid unchecked casts across external boundaries.
- Pass business settings explicitly. Keep timestamp precision and local-date interpretation consistent with the approved design, including occurrence priority, receipt ordering, and commit-time temporal checks.

## React and Next.js

- Read the relevant docs shipped with the installed Next.js version before a Next.js change. Keep server rendering, authenticated reads, and Server Actions on the server. Add a Client Component when interaction needs browser state or APIs.
- Give routes and components clear responsibilities. Separate substantial rendering or state derivation when it improves readability or testing. Fetch independent data concurrently where useful and keep queries scoped to the selected institution.
- Use semantic landmarks, headings, labels, and native controls. Check keyboard access, focus, error announcements, contrast, narrow screens, and long content. Distinguish eligibility from a confirmed assignment in the interface.
- Account for loading, empty, unavailable, validation, and success states. Show meaningful user-facing errors and preserve useful input when the flow allows it.

## Backend, SQL, and multi-tenant security

- Treat Server Actions and routes as trust boundaries. Parse input, authenticate the caller, and derive or verify access to the target institution in the database. Treat hidden fields and UI filters as untrusted input.
- Keep business transitions, final eligibility checks, and atomic writes in PostgreSQL where the schema already owns them. Preserve tenant-scoped relations, RLS, documented lock order, and transactional audit and outbox writes. Keep workflow orchestration in Inngest and pure assignment calculation in the domain module.
- Use additive migrations and preserve applied migration files. Review existing data, defaults and constraints, effective privileges, search path and function ownership, index impact, and application/database activation order. Test the entire migration chain on an isolated database. Verify both allowed and denied callers for sensitive RPCs and check effective overloads.
- Keep service-role and signing keys in server-only configuration. Preserve least privilege for functions, tables, roles, and event consumers. Do not log credentials, session tokens, or private data. Use sanitized identifiers in evidence.
- Check database and service results explicitly. Distinguish user errors, conflicts, authorization failures, and infrastructure errors where callers need different outcomes. Use bounded retries for recoverable failures and preserve observability of permanent errors.

## Testing and repository workflow

- Test changed behavior through its normal entry point where feasible. Use domain tests for rules and boundaries, SQL for privileges and transactional invariants, and isolated app/worker integration for durable behavior. For UI changes, check the rendered states and interaction. Include relevant failure and cross-tenant cases.
- Start with the current tree and applicable checks in the [quality gate proposal](#quality-gate-proposal). Record commands, target, results, and gaps. Keep automated and Manual QA fixtures separate and preserve historical evidence.
- Use repository-managed tooling and the lockfile. Keep changes reviewable, avoid formatting churn, and obtain authorization for dependencies, infrastructure, CI enforcement, or deployment changes when they are outside the task.
- Update design for approved business rule changes, the Manual QA guide for operational procedures, the [debt register](technical-debt.md) for findings, and project status for milestone or activation changes. Record evidence in version-controlled summaries so later work can resume from the repository.

## Quality gate proposal

These are recommendations for incremental adoption. TECH-002 does not configure CI or change enforcement.

| Area | Current capability | Smallest next gate |
|---|---|---|
| Lint and whitespace | ESLint flat config with Next.js Core Web Vitals and TypeScript rules. Git whitespace checking. No dedicated formatter script or configuration was found. | Run `npm run lint` and `git diff --check`. In CI check the change against its merge base. Keep formatting scoped to edits. |
| Type checks and build | Strict TypeScript, installed compiler, and `npm run build`, which type-checks. No dedicated typecheck script. | Build in an isolated environment. Consider an explicit local compiler check after preparing the Next.js generated types if a faster gate is needed. |
| Unit and tooling tests | Node test runner for planner, date, and fixture-refresh files. Some refresh tests are opt-in Docker read-only probes. | Run the three suites with Node. Report skipped Docker probes separately and run them when the verified local target is available and authorized. |
| SQL and workflow | Two SQL regressions using `psql`. DEV-001B tested real workflows with an isolated harness outside the repository. No automated workflow gate is checked in. | Apply the migration chain to a disposable local database and run both SQL files with `ON_ERROR_STOP`. Gate workflow changes on isolated dispatch and runtime evidence when approved. |
| Frontend tests | Manual browser checks and ESLint. No browser or component test harness was found. | Use a keyboard and responsive smoke check for affected screens. Decide separately whether repeated flows warrant browser automation. |
| Dependencies and CI | npm lockfile and versioned project scripts. No checked-in CI workflow or dependency security gate was found. | Review lockfile changes and run an approved registry-backed audit in CI or as a separate check. Start CI with lockfile install, lint, Node tests, and build. Add SQL isolation as a separate job after the runner and resource policy are agreed. |

Pure local test entry point:

```sh
node --test src/lib/domain/assignment.test.mjs scripts/manual-qa/dates.test.mjs scripts/manual-qa/refresh-dates.test.mjs
```

See the [Manual QA guide](manual-qa-local.md) and [project status](project-status.md) before using Docker-backed checks or applying migrations.
