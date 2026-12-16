---
name: coversprint-development
description: Implement or review CoverSprint changes across Next.js, Supabase, PostgreSQL, and Inngest using the repository's engineering and verification workflow.
---

# CoverSprint development

1. Read the applicable [AGENTS.md](../../../AGENTS.md), then open the [standards](../../../Docs/development-standards.md), [completion criteria](../../../Docs/definition-of-done.md), [debt register](../../../Docs/technical-debt.md), and [project status](../../../Docs/project-status.md). Read the relevant [design](../../../Docs/diseno-tecnico-cobertura-turnos.md) and [local QA procedures](../../../Docs/manual-qa-local.md). Check the working tree and identify the authorized target, business behavior, and verification gates.
2. Trace the normal entry point and existing tests before planning. For implementation, choose the smallest cohesive change that satisfies the approved design. For review, lead with reproducible behavior, authorization, and regression findings. Separate verified defects from code-review risks and suggestions.
3. For frontend work, read the installed Next.js guide, then follow the current server-rendering and authenticated form flow. Check relevant narrow, keyboard, loading, error, and success states. For backend work, trace the Server Action or event through the responsible RPC or pure domain calculation. Review tenant checks and failure semantics at the actual boundary.
4. For database or workflow changes, inspect role grants, RLS, locks, the outbox, idempotency, and the worker/database compatibility boundary. Use an approved isolated target for migration and write tests. Treat historical QA as evidence and preserve its original fixtures and runtime history.
5. Run applicable checks from the [quality gate proposal](../../../Docs/development-standards.md#quality-gate-proposal) and record results, skips, target, and limitations. Use the [approved Definition of Done](../../../Docs/definition-of-done.md) as the authoritative completion standard. Apply its verification statuses and check current task acceptance criteria before assigning a verdict.
6. Register new findings, update statuses supported by verified evidence, and update milestone or activation status when applicable. Report changed files, actual checks, evidence, and outstanding verification. Keep unrelated fixes separate.
