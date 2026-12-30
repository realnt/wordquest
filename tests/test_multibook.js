/* Multi-book architecture tests for #73 (Node.js VM, real ts-fsrs, no external deps). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function makeEnv({ search = '', store = new Map(), extraBooks = null } = {}) {
  const ctx = {
    URLSearchParams,
    location: { search },
    navigator: {},
    scrollTo: () => {},
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('content.js'), ctx);
  vm.runInContext(read('synthetic-b.js'), ctx);
  if (extraBooks) {
    Object.assign(ctx.WORDQUEST_BOOKS, extraBooks);
  }
  vm.runInContext(read('site-shell.js'), ctx);
  vm.runInContext(read('review-core.js'), ctx);
  vm.runInContext(read('vendor/ts-fsrs-5.4.2.umd.js'), ctx);
  vm.runInContext(read('review-scheduler.js'), ctx);
  vm.runInContext(read('review-memory.js'), ctx);
  vm.runInContext(read('review-data.js'), ctx);
  return ctx;
}

// MB-01: Namespace isolation, catalog validation, and 3rd book extensibility
{
  const defaultEnv = makeEnv();
  assert.equal(defaultEnv.WordQuestShell.catalog().length, 1, 'Default mode exposes only G7A');
  assert.equal(defaultEnv.WordQuestShell.bookUnitKey('g7a', 1), 'wordquest_g7u1_v1');
  assert.equal(defaultEnv.WordQuestShell.bookUnitKey('synthetic-b', 'u1'), 'wordquest_book_synthetic-b_u1_v1');
  assert.equal(defaultEnv.WordQuestShell.missionIdFor('g7a', 1, 0), 'u1:m0');
  assert.equal(defaultEnv.WordQuestShell.missionIdFor('synthetic-b', 'u1', 0), 'synthetic-b:u1:m0');

  const dualEnv = makeEnv({ search: '?book=synthetic-b' });
  assert.equal(dualEnv.WordQuestShell.catalog().length, 2);
  assert.equal(dualEnv.WordQuestShell.catalogStatus().ok, true);
  assert.equal(dualEnv.WordQuestReviewData.mission('u1:m0').bookId, 'g7a');
  assert.equal(dualEnv.WordQuestReviewData.mission('synthetic-b:u1:m0').bookId, 'synthetic-b');
  assert.notEqual(
    dualEnv.WordQuestReviewData.mission('u1:m0').word,
    dualEnv.WordQuestReviewData.mission('synthetic-b:u1:m0').word
  );

  // 3rd synthetic book works with zero engine changes
  const thirdEnv = makeEnv({
    search: '?book=synthetic-b',
    extraBooks: {
      'synthetic-c': {
        bookId: 'synthetic-c',
        title: 'Synthetic Book C',
        shortTitle: 'Book C',
        units: ['u1'],
        meta: { u1: { title: 'Unit C1', tagline: 'Tag C', focus: 'Focus C' } },
        glossaries: { u1: [['orbit', '轨道']] },
        missions: { u1: [{ word: 'orbit', title: 'Orbital', mode: 'choice', options: ['orbit', 'a'], answer: 0 }] }
      }
    }
  });
  assert.equal(thirdEnv.WordQuestShell.catalog().length, 3);
  assert.equal(thirdEnv.WordQuestShell.catalogStatus().ok, true);
  assert.equal(thirdEnv.WordQuestReviewData.mission('synthetic-c:u1:m0').word, 'orbit');

  // Duplicate missionId fails closed
  const dupEnv = makeEnv({
    extraBooks: {
      'bad-book': {
        bookId: 'bad-book',
        units: ['u1'],
        meta: { u1: { title: 'Bad', tagline: 'Bad', focus: 'Bad' } },
        glossaries: { u1: [['w', '词']] },
        missions: {
          u1: [
            { missionId: 'dup:1', word: 'one', title: 'One', mode: 'choice', options: ['one', 'two'], answer: 0 },
            { missionId: 'dup:1', word: 'two', title: 'Two', mode: 'choice', options: ['one', 'two'], answer: 1 }
          ]
        }
      }
    }
  });
  assert.equal(dupEnv.WordQuestShell.catalogStatus().ok, false);
  assert.equal(dupEnv.WordQuestShell.navigation().kind, 'choose');
}

// MB-02: Multi-book Continue navigation prefers activeBook and falls back cleanly
{
  const store = new Map([
    ['wordquest_g7u1_v1', JSON.stringify({ schema: 2, current: 0, maxUnlocked: 1, completed: { 0: 'solved' }, misses: {} })],
    ['wordquest_book_synthetic-b_u1_v1', JSON.stringify({ schema: 2, current: 0, unlocked: 1, completed: { 0: 'solved' }, mistakes: {} })],
    ['wordquest_active_book_v1', 'synthetic-b']
  ]);
  const env = makeEnv({ store });
  const nav = env.WordQuestShell.navigation();
  assert.equal(nav.kind, 'mission');
  assert.equal(nav.next.bookId, 'synthetic-b');
  assert.equal(nav.next.unitId, 'u1');
  assert.equal(nav.next.index, 1);
  assert.equal(env.WordQuestShell.entryHref(nav.next), 'unit.html?book=synthetic-b&unit=u1&entry=next');

  // Complete all of synthetic-b -> falls back to started G7A
  store.set('wordquest_book_synthetic-b_u1_v1', JSON.stringify({ schema: 2, current: 2, unlocked: 3, completed: { 0: 'solved', 1: 'solved', 2: 'solved' }, mistakes: {} }));
  store.set('wordquest_book_synthetic-b_u2_v1', JSON.stringify({ schema: 2, current: 1, unlocked: 2, completed: { 0: 'solved', 1: 'solved' }, mistakes: {} }));
  const fallbackNav = env.WordQuestShell.navigation();
  assert.equal(fallbackNav.kind, 'mission');
  assert.equal(fallbackNav.next.bookId, 'g7a');
  assert.equal(fallbackNav.next.unit, 1);
  assert.equal(fallbackNav.next.index, 1);
  assert.equal(env.WordQuestShell.entryHref(fallbackNav.next), 'unit1.html?entry=next');
}

// MB-03 & MB-04: Cross-book Today (5 distinct words), same-day word protection (both orders), schema 2->3 migration
{
  const day1 = new Date('2026-12-28T10:00:00+08:00');
  const day2 = new Date('2026-12-29T10:00:00+08:00');
  const day3 = new Date('2026-12-30T10:00:00+08:00');
  const store = new Map([
    // G7A: u1:m18 (creative), u2:m0 (brave), u2:m1, u2:m2
    ['wordquest_g7u1_v1', JSON.stringify({ schema: 2, current: 18, maxUnlocked: 19, completed: { 18: 'solved' }, misses: { 18: 1 } })],
    ['wordquest_g7u2_semester_v1', JSON.stringify({ schema: 2, current: 2, unlocked: 3, completed: { 0: 'solved', 1: 'solved', 2: 'solved' }, mistakes: {} })],
    // Book B: u1:m0 (creative, 2 misses), u1:m1 (brave), u1:m2 (nebula), u2:m0 (orbit), u2:m1 (compass)
    ['wordquest_book_synthetic-b_u1_v1', JSON.stringify({ schema: 2, current: 2, unlocked: 3, completed: { 0: 'solved', 1: 'solved', 2: 'solved' }, mistakes: { 0: 2 } })],
    ['wordquest_book_synthetic-b_u2_v1', JSON.stringify({ schema: 2, current: 1, unlocked: 2, completed: { 0: 'solved', 1: 'solved' }, mistakes: {} })],
    // Legacy schema 2 review save with u1:m18 due on day1
    ['wordquest_review_v1', JSON.stringify({
      schema: 2,
      cards: {
        'u1:m18': {
          id: 'u1:m18', wordKey: 'creative', initialOutcome: 'solved',
          fsrs: { due: day1.toISOString(), stability: 2.3, difficulty: 5, elapsed_days: 1, scheduled_days: 2, learning_steps: 0, reps: 1, lapses: 0, state: 2 },
          due: day1.toISOString(), firstSeenAt: '2026-12-26T10:00:00+08:00',
          lastReviewAt: '2026-12-26T10:00:00+08:00', lastRatedLocalDay: '2026-12-26',
          lastIndependentRecallAt: null, remembered: false, reviewCount: 1
        }
      },
      session: null, mistakesSession: null, lastObservedAt: '2026-12-26T10:00:00+08:00',
      keepUnknown: 'ok'
    })]
  ]);

  const env = makeEnv({ store });
  const M = env.WordQuestReviewMemory, D = env.WordQuestReviewData;
  const cands = D.candidates(env.localStorage);
  assert.ok(cands.length >= 8);

  // Start Today on day2 -> max 5 distinct wordKeys, schema 2 -> 3 migration preserves unknown fields
  const started = M.startToday(env.localStorage, cands, day2);
  assert.equal(started.ok, true);
  assert.equal(started.saved, true);
  assert.equal(started.state.schema, 3);
  assert.equal(started.state.keepUnknown, 'ok');
  assert.equal(started.state.session.ids.length, 5);
  const selectedWords = started.state.session.ids.map(id => D.mission(id).word.toLowerCase());
  assert.equal(new Set(selectedWords).size, 5, 'Today must have 5 distinct words across books');

  // Verify Today -> Mistakes same-day word protection:
  // If creative is rated in Today (u1:m18), rating synthetic-b:u1:m0 in Mistakes on same day2 is practiceOnly!
  assert.ok(started.state.session.ids.includes('u1:m18'), 'Overdue u1:m18 should be selected in Today');
  const mStart = M.startMistakes(env.localStorage, cands, day2);
  assert.equal(mStart.ok, true);

  // Advance Today up to u1:m18
  let curState = M.read(env.localStorage).state;
  for (const id of curState.session.ids) {
    const cand = cands.find(c => c.id === id);
    const res = M.recordReview(env.localStorage, {
      ...cand, finished: true, correct: true, revealed: false, wrongCount: 0, hintsUsed: 0,
      attemptId: 'day2:today:' + id, expectedTurn: M.turnKey(M.read(env.localStorage).state.session), mode: 'today'
    }, day2);
    assert.equal(res.ok, true);
    assert.equal(res.saved, true);
  }
  // Now rate synthetic-b:u1:m0 ('creative') in Mistakes on same day2 -> must be practiceOnly!
  const bMistake = cands.find(c => c.id === 'synthetic-b:u1:m0');
  const mCur = M.read(env.localStorage).state.mistakesSession;
  assert.equal(mCur.ids[0], 'synthetic-b:u1:m0');
  const mRes = M.recordReview(env.localStorage, {
    ...bMistake, finished: true, correct: true, revealed: false, wrongCount: 0, hintsUsed: 0,
    attemptId: 'day2:mistakes:b', expectedTurn: M.turnKey(mCur), mode: 'mistakes'
  }, day2);
  assert.equal(mRes.ok, true);
  assert.equal(mRes.saved, true);
  assert.equal(mRes.practiceOnly, true, 'Same normalized word on same day must be practiceOnly');
  assert.equal(M.read(env.localStorage).state.cards['synthetic-b:u1:m0'], undefined, 'practiceOnly must not create or mutate FSRS card');

  // Next day (day3): synthetic-b:u1:m0 is eligible and gets its own FSRS rating
  const day3Start = M.startToday(env.localStorage, cands, day3);
  assert.equal(day3Start.ok, true);
  assert.ok(day3Start.state.session.ids.includes('synthetic-b:u1:m0'), 'Second sense eligible on next day');

  // Reverse order: seedFirstCompletion or Mistakes first -> frozen Today item advances as practiceOnly (no deadlock)
  const revStore = new Map([
    ['wordquest_g7u1_v1', JSON.stringify({ schema: 2, current: 18, maxUnlocked: 19, completed: { 18: 'solved' }, misses: {} })],
    ['wordquest_book_synthetic-b_u1_v1', JSON.stringify({ schema: 2, current: 0, unlocked: 1, completed: { 0: 'solved' }, mistakes: {} })]
  ]);
  const revEnv = makeEnv({ search: '?book=synthetic-b', store: revStore });
  const rCands = revEnv.WordQuestReviewData.candidates(revEnv.localStorage);
  const rToday = revEnv.WordQuestReviewMemory.startToday(revEnv.localStorage, rCands, day2);
  const firstId = rToday.state.session.ids[0]; // u1:m18 or synthetic-b:u1:m0 (both are 'creative')
  const otherId = firstId === 'u1:m18' ? 'synthetic-b:u1:m0' : 'u1:m18';
  // Seed otherId on day2 (simulating completing the other book's creative mission on the same day)
  const seeded = revEnv.WordQuestReviewMemory.seedFirstCompletion(revEnv.localStorage, {
    ...rCands.find(c => c.id === otherId), finished: true, correct: true, revealed: false, wrongCount: 0, hintsUsed: 0
  }, day2);
  assert.equal(seeded.saved, true);
  // Completing firstId in frozen Today must advance cleanly as practiceOnly without deadlock
  const frozenFinish = revEnv.WordQuestReviewMemory.recordReview(revEnv.localStorage, {
    ...rCands.find(c => c.id === firstId), finished: true, correct: true, revealed: false, wrongCount: 0, hintsUsed: 0,
    attemptId: 'rev:1', expectedTurn: revEnv.WordQuestReviewMemory.turnKey(revEnv.WordQuestReviewMemory.read(revEnv.localStorage).state.session), mode: 'today'
  }, day2);
  assert.equal(frozenFinish.ok, true);
  assert.equal(frozenFinish.saved, true);
  assert.equal(frozenFinish.practiceOnly, true);
  assert.equal(frozenFinish.state.session.cursor, 1);
}

console.log('Multi-book tests passed (MB-01..MB-04: catalog, Continue, 5-word Today, same-day protection, schema 3 migration).');
