# Word Quest · Technical handover

Baseline checked 16 December 2026. For current issue status and acceptance, start with the [milestone checklist](TASKS.md) and follow its GitHub links.

## What matters when taking over

- **Keep the original learning paths.** Unit 1 has a legacy format and chapter-specific content, but uses the shared engine. Save positions carry identity. Keep the Unit 1 adapter and legacy keys, avoid reordering shipped missions, and verify a fresh profile and a populated one.
- **Do not equate XP with retention.** Mission replay is non-scoring. Spaced review is separately persisted and uses elapsed time, hints and independent recall. Fake-clock regression tests are useful and do not replace the real next-day check.
- **Do not infer deployment from a badge or a PR.** Pages and Workers use different origins and their own progress. Changing origin does not migrate progress. Cloudflare preview behavior is tracked in [#14](https://github.com/realnt/wordquest/issues/14).

## Evidence and open work

- [PR #23](https://github.com/realnt/wordquest/pull/23) merged the v1.6 review foundation. Older Blueprint/guide passages may still describe it as a draft; their design history remains useful. Use [current design](DESIGN.md) for behavior and [#17](https://github.com/realnt/wordquest/issues/17) for remaining learner acceptance.
- On 16 Dec 2026, the main-branch Pages baseline `f418e27` had a successful [Actions run](https://github.com/realnt/wordquest/actions/runs/49746348857) after the [retry-artifact fix](https://github.com/realnt/wordquest/pull/31). That evidence says nothing about Cloudflare previews or phone voice behavior.
- The draft [PR #32](https://github.com/realnt/wordquest/pull/32), head `1359633` when reviewed here, covers only empty word-building submission in [#27](https://github.com/realnt/wordquest/issues/27). Desktop Chromium passed 26/26 and [PR CI](https://github.com/realnt/wordquest/actions/runs/49762197604) passed. The feature was not merged at this checkpoint, and no physical-phone or live verification of the fix was performed. Keep #27 open for reset, Chinese help, wrong-part feedback and XP details.

- On 22 Dec 2026, [#59](https://github.com/realnt/wordquest/issues/59) (AP-05) removed Mission XP, Review XP, deductions, floors, and bonus ledgers from runtime and UI, migrating unit saves (`wordquest_g7u1_v1`, `wordquest_g7uN_semester_v1`) and `wordquest_review_v1` to `schema: 2` (`'solved' | 'revealed' | 'unknown'`). Legacy `0` XP migrates to `'unknown'`; failed writes leave original saves intact and future `schema > 2` saves are never overwritten or treated as empty.

For the next handoff, append only facts another maintainer needs: date, exact revision and evidence, outstanding gap and the next decision. Private discussions and learner data do not belong in this repository.
