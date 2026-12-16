<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## CoverSprint development

### Before work

1. Read applicable repository instructions and check the working tree. Preserve existing developer changes.
2. Read the [engineering standards](Docs/development-standards.md), [Definition of Done](Docs/definition-of-done.md), relevant [technical debt](Docs/technical-debt.md), [project status](Docs/project-status.md), and applicable [technical design](Docs/diseno-tecnico-cobertura-turnos.md) sections.
3. Use [`coversprint-development`](.agents/skills/coversprint-development/SKILL.md) for implementation and code review. Load the linked file directly when automatic skill selection is unavailable.
4. Verify scope, authorization, target environment, and acceptance criteria before edits or operations. Consult the [Manual QA guide](Docs/manual-qa-local.md) for local runtime changes and fixture checks.

### Before reporting completion

1. Run applicable quality checks and review the work against the [approved Definition of Done](Docs/definition-of-done.md), the authoritative completion standard, and current task criteria.
2. Register new findings, update existing statuses only when evidence supports the change, and update project status when milestones or activation state change.
3. Report changed files, actual test results, limitations, and unverified behavior.
