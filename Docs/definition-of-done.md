# Definition of Done

| Metadata | Value |
|---|---|
| Version | 1.0 |
| Status | Approved |
| Approved by | Product Owner |
| Approval date | 2026-12-15 |

This is CoverSprint's authoritative completion standard. All 27 criteria below are approved. Apply area-specific criteria according to the task scope.

## Code Quality

1. Comply with the acceptance criteria.
2. Respect the existing architecture.
3. Write readable, cohesive code with descriptive names.
4. Avoid unnecessary duplication and abstractions.
5. Use strict TypeScript typing and justify any use of `any`.
6. Remove dead code and avoid unnecessary dependencies.

## Frontend

7. Separate presentation from business logic.
8. Provide loading, error, success, and empty states.
9. Support accessibility and keyboard navigation.
10. Use responsive design.
11. Reuse components where doing so provides value.

## Backend and Security

12. Validate and authorize on the server.
13. Guarantee institutional isolation.
14. Handle errors explicitly.
15. Protect atomicity, idempotency, and concurrency where applicable.
16. Version and verify migrations.
17. Enforce least privilege and protect credentials.

## Testing and Verification

18. Add automated tests proportional to the change.
19. Cover relevant positive, negative, and boundary cases.
20. Introduce no known regressions.
21. Pass lint, type checking, and build.
22. Document test results and pending verification.

## Documentation and Maintenance

23. Update technical documentation.
24. Register new findings in [technical debt](technical-debt.md).
25. Update [project status](project-status.md) where applicable.
26. Follow [AGENTS.md](../AGENTS.md) and the [CoverSprint development skill](../.agents/skills/coversprint-development/SKILL.md).
27. Keep changes within the authorized scope.

## Application rules

| Status | Meaning |
|---|---|
| PASS | The applicable criterion is satisfied and supported by evidence. |
| FAIL | The applicable criterion is unsatisfied. |
| BLOCKED | An identified blocker prevents verification. |
| UNVERIFIED | The applicable criterion has yet to be verified. |
| N/A | The criterion does not apply. Record the justification. |

Account for every applicable criterion. Report skipped tests as skipped. Withhold a fully complete verdict while any mandatory acceptance criterion remains unsatisfied. Test coverage should be proportional to the change and its risks. Avoid arbitrary percentage thresholds.
