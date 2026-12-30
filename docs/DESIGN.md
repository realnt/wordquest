# Word Quest · Technical design

This entry describes the v1.6 implementation. The [Master Blueprint](Master_Blueprint.md) owns curriculum, exercise design and linguistic rules. GitHub [Issues](https://github.com/realnt/wordquest/issues) own behavior that has not shipped.

## Runtime and interfaces

| Entry / module | Role and boundary |
| --- | --- |
| `index.html`, `site-shell.js`, `site-version.js` | Home and six unit links, shared navigation and version badge. The badge indicates a version, not a unique commit. |
| `unit1.html` … `unit6.html`, `quest.js` | A shared engine selects the unit from `body[data-unit]`. It renders mission play, map, vocabulary, result and temporary practice views. |
| `content.js` | Single normalized dataset (`WORDQUEST_CONTENT`) for Units 1–6: unit metadata (including Unit 1 chapters), mission objects and glossaries, read through `WordQuestShell`. Keep content out of the engine. |
| `review.html`, `review-app.js`, `review-nav.js` | Review UI, Today count and route. `review.html?mode=today&auto=1` opens Today; `mode=mistakes&auto=1` opens the separate mistakes queue. |
| `review-data.js`, `review-core.js` | Read-only adapter for completed missions; deterministic selection, attempt grading and queue transitions. No progress writes here. |
| `review-memory.js`, `review-scheduler.js`, `vendor/ts-fsrs-5.4.2.umd.js` | Versioned review persistence and FSRS date hydration; exact vendored scheduler is compared with the pinned package in CI. The scheduler does not need a network connection; that does not guarantee offline site loading. |
| `speech.js` | Optional browser speech synthesis with UK/US voice and speed preferences. English text remains usable without speech; voices depend on the host device. |

## Mission content and identity

- Mission records supply a title, target word, scene, question, hints and explanation, with optional Chinese and word-formation/grammar/history. Choice answers refer to original option indices; display order is stable within a mission. Build records use tiles and either an explicit ordered answer or a normalized word match. Keep valid answers and distractors consistent in both languages.
- Saved missions use a **zero-based index within a unit**; review IDs derive from that position (`u1:m0`, etc.). Reordering or removing released entries can attach learner history to the wrong word. Preserve positions unless an explicit tested migration is approved. The normalized word key is separate and deduplicates the same target across review items.
- A map or Chinese translation should not expose the unsolved answer. The current Word Vault visibility and lack of site-wide Chinese preference are tracked UX gaps, not successful acceptance. See [#28](https://github.com/realnt/wordquest/issues/28) and [#27](https://github.com/realnt/wordquest/issues/27).

## Browser-local state

| Key | Contract |
| --- | --- |
| `wordquest_g7u1_v1` | `schema: 2` uses `current`, `maxUnlocked`, `completed` (`'solved' \| 'revealed' \| 'unknown'`), `misses`, `drafts`, `view` and `zh`. Legacy `earned`/`score` saves migrate on load/write (`> 0` → `'solved'`, `0` → `'unknown'`), merging any concurrent old-tab `earned` entries while preserving unknown legacy fields. |
| `wordquest_g7uN_semester_v1`, `N=2…6` | Separate per-unit `schema: 2` saves using `current`, `unlocked`, `completed` (`'solved' \| 'revealed' \| 'unknown'`), `mistakes`, `drafts`, `tab` and `zh`. Legacy `points` and numeric `completed` migrate on load/write (`> 0` → `'solved'`, `0` → `'unknown'`). |
| `wordquest_book_<bookId>_<unitId>_v1` | Separate per-unit `schema: 2` saves for non-G7A books (such as synthetic Book B via `unit.html?book=...&unit=...`). `wordquest_active_book_v1` stores the last explicitly played book ID for multi-book `Continue`. |
| `wordquest_review_v1` | `schema: 3`: `cards` (with `initialOutcome`), `wordDays` (same-day normalized `wordKey` official rating guard across books), Today and mistakes queues (with in-progress `draft`), `attempts` and `lastObservedAt`. `schema: 1` and `schema: 2` are read-compatible and migrate with CAS + Web Lock check on review write actions without changing FSRS dates or ratings. Review writes do not rewrite unit progress. |
| `wordquest_speech_accent_v1`, `wordquest_speech_speed_v1`, `wordquest_speech_voice_v1` | Independent preferences for a browser/device; voice choice may not exist on another device. |

Storage is per origin and profile. Refresh, replay, review, deployment and unrelated settings must not clear or reinterpret existing saves. In-progress mission/review wrong tries and hints persist in `drafts` / `session.draft` across refresh and tabs until solved or revealed. Migration is idempotent and CAS-protected (`raw` comparison before write): if a write fails (quota exceeded or storage denied) or a concurrent tab modifies the key, the original save remains intact and retries on the next action. Future unit schemas (`schema > 2`) and future review schemas (`schema > 3`) are rejected without overwriting or treating as empty; rolling back `wordquest_review_v1` to a `schema: 2` client rejects `schema: 3` without deleting data, so any rollback must retain a `schema: 3` reader or forward-fix. Before changing reset behavior, define exactly which keys change and verify cancellation, confirmation, unaffected units, voice settings and review consistency. Never call `localStorage.clear()` for a scoped reset.

- Unit saves re-read the current record before changing only the affected fields. Updated unit tabs on the same origin serialize writes with Web Locks where supported (including the first-completion review seed); without Web Locks, the synchronous re-read protects against stale snapshots but does not guarantee simultaneous writes. Tabs already open on an older release must reload to participate. This is not cross-origin synchronization and does not change the review storage contract. Menus, language and navigation through previously unlocked missions still work in the current tab if preferences cannot be written; completion, unlocks and reset require a successful save.

- Home, unit cards and the Today-empty return use the same read-only next-mission selector. It picks the earliest unlocked unfinished mission, prioritizing the lowest numbered unit with progress. A verified all-complete save goes to the review overview; an inconsistent save allows manual unit selection without writing or guessing. The explicit unit entry keeps its current mission/view in browser history for refresh; an ordinary unit URL still restores its saved view.

## Progress and delayed recall

- Word Quest has no XP, score, point deductions, floor, or bonus currency. A newly completed original mission records its learning outcome (`'solved'` or `'revealed'`) once, then seeds at most one review card. Practice mode changes neither saved completion nor historical mistakes; explicit reveal after three misses unlocks the next mission and records `'revealed'`. Legacy `0` XP completions migrate to `'unknown'` rather than guessing reveal or independent mastery.
- Today selects up to five distinct eligible words on the device's local date. An unfinished queue resumes; a carry-over item uses one of the next day's slots. Completed legacy missions without cards can become baseline candidates, not fabricated recall history. Mistakes use an independent queue.
- Grade only a completed attempt: any wrong answer or reveal → **Again**; otherwise a hint → **Hard**; otherwise **Good**. Opening hints never deducts points; reading a translation alone does not lower a grade. Same-day mistake replay can be practice-only without a second rating.
- Remembered requires a no-hint, first-try Good after at least 24 elapsed hours and estimated stability of at least seven days; it may revert after later failure.
- Reject repeated attempt IDs and stale queue items. Guard short clock rollbacks, recover bad future dates, and do not overwrite malformed/future-version storage or claim a failed write succeeded. These are browser-local checks, not a cross-device or distributed transaction guarantee.

## Acceptance checks

| Change | Verify |
| --- | --- |
| Content or scoring | All six units load. Check answer and translation integrity, hint/reveal behavior, legacy save round trip and no extra XP or mistakes from replay. |
| Review or storage | Check empty, resume, completed, rollover and duplicate attempt paths; stale/corrupt state and clock changes; compare original keys and review keys separately. |
| Localized controls or reset | Use both English and Chinese with a disposable fixture. Confirm no save mutation on cancel and only agreed keys on confirm; preserve keyboard focus and useful feedback. |
| Speech and responsive UI | Run desktop and narrow viewport checks, then verify physical iOS/Android where speech/device behavior is part of acceptance. A missing voice must not block learning. |
| Release | Check PR CI, exact merged commit, hosting proof and one live mission independently. See [README](../README.md#check-a-change). |

See [current work](TASKS.md) for issue-specific acceptance and [handover](HANDOVER.md) for evidence already recorded.

**Completion and review evidence.** A reopened mission shows the saved solved/revealed/unknown outcome; wrong/hint counts are not reconstructed from zeroed page state. On a later review, a hint or wrong answer recorded by another tab on the same queue item counts toward the single final rating. A stale control from a different review turn cannot move the current cursor. Updated pages use the same Web Lock for mission and review mutations where supported; legacy pages do not participate. An unscheduled legacy completion remains eligible for Today rather than receiving a fabricated historical rating.
