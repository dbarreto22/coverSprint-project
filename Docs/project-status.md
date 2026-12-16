# CoverSprint project status

## Current phase

DEV-001 is complete. DEV-001B, TECH-002, TECH-002F, and TECH-002G are complete within their documented and verified scopes. FUNC-010 is the next proposed implementation. DEV-002 remains pending authorization. Manual Functional QA is paused. The [technical design](diseno-tecnico-cobertura-turnos.md) owns product behavior, and [technical debt](technical-debt.md) owns finding states.

## Approved and verified

- The Product Owner approved all 27 criteria in the [Definition of Done v1.0](definition-of-done.md) on December 15, 2026. It is the authoritative completion standard. Historical items with incomplete evidence retain their scope and open verification in the [debt register](technical-debt.md).

- **REQ-001 remains open.** It provides a per-institution minimum transition time of 0–120 whole minutes, default 30. The setting applies to schedule and coverage eligibility, planning, and transactional assignment. Managers may administer their own institution's setting through the future audited update path. DEV-001 implemented core enforcement, FUNC-001, and FUNC-002. DEV-002 owns the settings UI and authorized audit operation. A manual assignment or override flow is future work.
- **DEV-001B** ran the five-migration chain on isolated Supabase and the actual Next.js/Inngest workflow. At the exact 30-minute boundary, two assignments committed. Tightening from 15 to 30 minutes replanned to one assignment. Loosening from 30 to 15 minutes replanned to two. Six stale commits moved the bounded case to review with zero assignments and one manager-review audit. All eight stale attempts left assignment, audit, and outcome record IDs unchanged. The three committed rounds passed finalized-round idempotency. One natural dispatcher run sent eight events. All four assignment workflows completed with zero Inngest retries.
- **DEV-001B evidence index.** Dispatcher `01M9YBREBEGKSRE9B0DVZRJAG8`. Assignment runs for normal, tightening, loosening, and bounded review respectively were `01M9YBRES4QEZ0TWVJCJNBFJG5`, `01M9YBRES5FC2Z72DBH74K5NM3`, `01M9YBRF145EWFP7QP4EM927KS`, and `01M9YBRF0ZTN8H64S0M73J8C6J`. The full manifest and harness were retained outside Git. This summary is the portable evidence record. Historical DEV-001B checks passed all 34 Node tests, temporal SQL and RPC authorization regressions, tenant isolation, lint, production build, and working-tree whitespace. TECH-002G checked the documentation and inspected the retained evidence without rerunning those checks.
- **Historical Manual QA.** Retain evidence for FQA-01/01B, FQA-03/03B, and FQA-05 through 05C. FQA-05C verified the natural finalized-round no-op. Exact scheduler equality failed and open-round premature-wake recovery remains unverified. FQA-06 stopped before absence submission. DEV-001B was technical integration verification. FQA-06A, FQA-06B, FQA-14, and remaining Manual QA require distinct fixtures and their own authorization.

## Migration and activation

Last verified during DEV-001B:

| Environment | State at the last verification |
|---|---|
| Historical project `coversprint-local-manual-qa` | Supabase was restored and healthy for required services. Original migrations `202611250001`, `202611270001`, `202612150001`, and `202612150002` were preserved. All 18 baseline fingerprints and 17 full-table fingerprints matched. The 19 original classes, assignment for occurrence 310, and historical Inngest execution history were preserved. Historical Next.js was intentionally left stopped because the current application requires the newer assignment RPC signature. |
| Isolated project `coversprint-dev001b` | All five migrations, including `202612150003`, were applied. The application, worker, proxy, and Supabase services were stopped. The database volume and collected evidence were retained. |

Apply the temporal migration and matching assignment worker together on an explicitly approved target. The migration replaces the two-argument commit RPC. See the [coordinated local activation procedure](manual-qa-local.md#dev-001-verification-and-activation) before starting or migrating any existing environment.

## Pending work

- FUNC-010 is ready for a focused implementation proposal. Keep coverage and deterministic tie-break semantics and test distinct sub-millisecond timestamps and true ties.
- When authorized, implement DEV-002 with institution-scoped manager authorization, server-side validation, configuration locking, and atomic before/after audit.
- Integration regression remains pending for later wake behavior of the four isolated deadline handlers and for clearing a populated conflict-exclusion set.
- QA-005 tracks permanent tooling, fixture isolation, and a second complete isolated run after shutdown. See the [tooling assessment](manual-qa-local.md#dev-001b-retained-integration-tooling).
- Formal definitions for FQA-11 through FQA-13 remain unavailable. Manual Functional QA remains paused.
