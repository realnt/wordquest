# Word Quest · Milestone checklist

GitHub is the source of truth for issue scope and work status. This list breaks open work into small checks; mark an item complete only when its evidence is linked. Do not close a parent merely because one slice passes.

## 1. Stabilize v1.6 player paths

- [x] [#27](https://github.com/realnt/wordquest/issues/27): Confirm empty word checks show useful feedback without changing attempts, focus or saved state. Merged in [PR #32](https://github.com/realnt/wordquest/pull/32) (`a64eefc`, 17 Dec 2026; physical-device check remains open under #27).
- [ ] [#27](https://github.com/realnt/wordquest/issues/27): Agree the reset scope; test cancel and confirm using disposable saves. Check unaffected units, review records and voice settings separately.
- [ ] [#27](https://github.com/realnt/wordquest/issues/27): Make Chinese help consistent across units, review and affected controls; verify on/off and reload without exposing answers.
- [ ] [#27](https://github.com/realnt/wordquest/issues/27): Preserve or highlight wrong word-part selections (XP requirements superseded by [#59](https://github.com/realnt/wordquest/issues/59)).
- [ ] [#28](https://github.com/realnt/wordquest/issues/28): Combine repeated correct-answer explanations and keep Next reachable at a narrow width.
- [ ] [#28](https://github.com/realnt/wordquest/issues/28): Mask unsolved vocabulary answers in the Vault and test search, keyboard and unlocked behavior.
- [ ] [#28](https://github.com/realnt/wordquest/issues/28): Separate “nothing due” from “review finished”; make the next playable option visible.
- [ ] [#28](https://github.com/realnt/wordquest/issues/28): Make missing voices a clear non-blocking state and verify ordinary playback/fallback on physical iOS and Android.

## 2. Verify learning and release behavior

- [ ] [#17](https://github.com/realnt/wordquest/issues/17): Start from legacy and new saves; finish Today, resume after reload, and replay without duplicate ratings or altering learning state.
- [ ] [#17](https://github.com/realnt/wordquest/issues/17): Record a real next-day recall check separately from fake-clock automation. Verify no-hint recall and the remembered threshold; do not treat CI as learner evidence.
- [x] [#14](https://github.com/realnt/wordquest/issues/14): Diagnose Cloudflare PR preview checks separately from GitHub Pages. Closed 17 Dec 2026; keep verifying Cloudflare Workers and GitHub Pages independently per release.

## 3. After retention acceptance

- [ ] [#18](https://github.com/realnt/wordquest/issues/18): Scope and test a small deeper-practice step before expanding the Vault, recall question types or learning summary.
- [ ] [#22](https://github.com/realnt/wordquest/issues/22): Revisit configurable daily practice size only if there is a tested need; default remains five in v1.6.

**Deferred:** [Content Studio #24](https://github.com/realnt/wordquest/issues/24). No new units, accounts or cross-device sync in the stability milestone.
