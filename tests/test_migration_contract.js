/* Legacy save migration, failure recovery, and rollback contract tests (AP-05 / #59).
 * Verifies X02, X03, X04, X05 without touching browser storage or clearing site data.
 */
'use strict';
process.env.TZ = 'Asia/Singapore';
const assert = require('node:assert/strict');
const C = require('../review-core.js');
const M = require('../review-memory.js');
const S = require('../review-scheduler.js');

function test(name, fn) {
  try { fn(); console.log('✓', name); }
  catch (e) { console.error('✗', name); throw e; }
}

function memory(initial = {}, { failWrite = false, failRead = false } = {}) {
  const contents = new Map(Object.entries(initial));
  let writes = 0;
  return {
    contents,
    get writes() { return writes; },
    getItem(key) {
      if (failRead) throw new Error('SecurityError: storage denied');
      return contents.has(key) ? contents.get(key) : null;
    },
    setItem(key, val) {
      if (failWrite) throw new Error('QuotaExceededError');
      writes++;
      contents.set(key, String(val));
    }
  };
}

const now = new Date('2026-12-22T04:00:00.000Z');
const later = new Date('2026-12-24T04:00:00.000Z');

test('X02/X03: parseProgress reads legacy Unit 1 & 2-6 saves without exposing originalXP and keeps 0 XP as unknown', () => {
  const u1Legacy = {
    current: 2, maxUnlocked: 3,
    earned: { 0: 100, 1: 0, 2: 55 },
    misses: { 1: 3, 2: 1 },
    score: 155, view: 'play', zh: true, legacyMeta: 'keep'
  };
  const u2Legacy = {
    current: 1, unlocked: 2,
    completed: { 0: 0, 1: 80 },
    mistakes: { 0: 3, 1: 0 },
    points: 80, tab: 'play', zh: false
  };
  const p1 = C.parseProgress(u1Legacy, 1, 23);
  assert.deepEqual(p1.map(x => [x.id, x.outcome, x.misses]), [
    ['u1:m0', 'solved', 0],
    ['u1:m1', 'unknown', 3],
    ['u1:m2', 'solved', 1]
  ]);
  for (const item of p1) {
    assert.equal('originalXP' in item, false, 'parseProgress must not emit originalXP');
  }
  const p2 = C.parseProgress(u2Legacy, 2, 18);
  assert.deepEqual(p2.map(x => [x.id, x.outcome, x.misses]), [
    ['u2:m0', 'unknown', 3],
    ['u2:m1', 'solved', 0]
  ]);
});

test('X03: review-memory migrates schema 1 (with bonus, originalXP, revealedForZero) to schema 2 idempotently', () => {
  const fsrsCard = S.next(null, now, 'Good').card;
  const legacyReview = {
    schema: 1,
    cards: {
      'u1:m0': {
        id: 'u1:m0', wordKey: 'solar panel', originalXP: 0, misses: 3,
        fsrs: fsrsCard, due: fsrsCard.due,
        firstSeenAt: now.toISOString(), lastReviewAt: now.toISOString(),
        lastRatedLocalDay: '2026-12-22', lastIndependentRecallAt: null,
        remembered: false, revealedForZero: true, reviewCount: 1,
        clockCorrections: 0, customCardNote: 'preserve-me'
      },
      'u2:m0': {
        id: 'u2:m0', wordKey: 'curious', originalXP: 75, misses: 1,
        fsrs: fsrsCard, due: fsrsCard.due,
        firstSeenAt: now.toISOString(), lastReviewAt: now.toISOString(),
        lastRatedLocalDay: '2026-12-22', lastIndependentRecallAt: null,
        remembered: false, revealedForZero: false, reviewCount: 0
      },
      'u3:m0': {
        id: 'u3:m0', wordKey: 'ancient', originalXP: 0, misses: 0,
        fsrs: fsrsCard, due: fsrsCard.due,
        firstSeenAt: now.toISOString(), lastReviewAt: now.toISOString(),
        lastRatedLocalDay: '2026-12-22', lastIndependentRecallAt: null,
        remembered: false, revealedForZero: false, reviewCount: 0
      }
    },
    session: { kind: 'today', day: '2026-12-22', ids: ['u1:m0'], cursor: 0, results: [] },
    mistakesSession: null,
    attempts: { 'today:2026-12-22:0:u1:m0': { id: 'u1:m0', rating: 'Again', at: now.toISOString() } },
    bonus: { awardedByWord: { 'solar panel': { at: now.toISOString(), sourceMission: 'u1:m0', amount: 25 } }, total: 25 },
    lastObservedAt: now.toISOString(),
    extraTopLevel: 'keep-top'
  };

  const st = memory({ [C.REVIEW_KEY]: JSON.stringify(legacyReview) });
  const res = M.migrate(st);
  assert.equal(res.ok, true);
  assert.equal(res.saved, true);

  const migratedRaw = st.getItem(C.REVIEW_KEY);
  const migrated = JSON.parse(migratedRaw);
  assert.equal(migrated.schema, 2);
  assert.equal('bonus' in migrated, false, 'bonus ledger must be removed');
  assert.equal(migrated.extraTopLevel, 'keep-top', 'unknown top-level fields preserved');
  assert.deepEqual(migrated.session, legacyReview.session, 'active session preserved');
  assert.deepEqual(migrated.attempts, legacyReview.attempts, 'attempts preserved');

  const c1 = migrated.cards['u1:m0'];
  assert.equal('originalXP' in c1, false);
  assert.equal('revealedForZero' in c1, false);
  assert.equal(c1.initialOutcome, 'revealed');
  assert.equal(c1.customCardNote, 'preserve-me');
  assert.equal(c1.due, fsrsCard.due);

  const c2 = migrated.cards['u2:m0'];
  assert.equal(c2.initialOutcome, 'solved');

  const c3 = migrated.cards['u3:m0'];
  assert.equal(c3.initialOutcome, 'unknown', '0 XP without revealedForZero stays unknown');

  // Repeated migration is idempotent and performs no extra write.
  const writesBefore = st.writes;
  const second = M.migrate(st);
  assert.equal(second.ok, true);
  assert.equal(second.saved, false);
  assert.equal(st.writes, writesBefore);
  assert.equal(st.getItem(C.REVIEW_KEY), migratedRaw);
});

test('X05: migration failure (QuotaExceededError / denied / corrupt / future version) never overwrites or treats as empty', () => {
  const legacyRaw = JSON.stringify({
    schema: 1,
    cards: {},
    session: null,
    bonus: { awardedByWord: {}, total: 0 },
    lastObservedAt: null
  });

  // Write failure preserves original data and can recover on retry.
  const failWriteStore = memory({ [C.REVIEW_KEY]: legacyRaw }, { failWrite: true });
  const failed = M.migrate(failWriteStore);
  assert.equal(failed.ok, false);
  assert.equal(failed.saved, false);
  assert.equal(failWriteStore.getItem(C.REVIEW_KEY), legacyRaw);

  // Read failure reports storage-unavailable.
  const failReadStore = memory({ [C.REVIEW_KEY]: legacyRaw }, { failRead: true });
  assert.equal(M.read(failReadStore).ok, false);

  // Corrupt JSON is not overwritten.
  const corruptStore = memory({ [C.REVIEW_KEY]: '{not-json' });
  assert.equal(M.migrate(corruptStore).ok, false);
  assert.equal(corruptStore.getItem(C.REVIEW_KEY), '{not-json');
  assert.equal(corruptStore.writes, 0);

  // Future schema version (> 2) is not overwritten or treated as empty.
  const futureRaw = JSON.stringify({ schema: 99, cards: { 'u1:m0': {} }, session: null });
  const futureStore = memory({ [C.REVIEW_KEY]: futureRaw });
  const futureRead = M.read(futureStore);
  assert.equal(futureRead.ok, false);
  assert.equal(futureRead.reason, 'unsupported-or-corrupt-review-data');
  assert.equal(M.migrate(futureStore).ok, false);
  assert.equal(futureStore.getItem(C.REVIEW_KEY), futureRaw);
  assert.equal(futureStore.writes, 0);
});

test('X04: FSRS due dates and ratings remain identical after migration without XP or bonus', () => {
  const st = memory();
  const seed = M.seedFirstCompletion(st, {
    unit: 1, index: 0, word: 'Solar Panel', outcome: 'revealed', misses: 3,
    finished: true, revealed: true
  }, now);
  assert.equal(seed.saved, true);
  const reviewRes = M.recordReview(st, {
    unit: 1, index: 0, word: 'Solar Panel', outcome: 'revealed', misses: 3,
    finished: true, correct: true, attemptId: 'r:1', mode: 'mistakes'
  }, later);
  assert.equal(reviewRes.saved, true);
  assert.equal(reviewRes.rating, 'Good');
  assert.equal('earnedReviewXP' in reviewRes, false, 'earnedReviewXP must not be returned');

  const card = M.read(st).state.cards['u1:m0'];
  const expected = S.next(S.next(null, now, 'Again').card, later, 'Good').card;
  assert.equal(card.due, expected.due);
  assert.equal(card.fsrs.stability, expected.stability);
  assert.equal('originalXP' in card, false);
  assert.equal('revealedForZero' in card, false);
});

test('Mixed-path Unit 1: parseProgress merges completed + earned written by an open old tab', () => {
  const mixed = {
    schema: 2, current: 1, maxUnlocked: 2,
    completed: { 0: 'solved' },
    earned: { 1: 100 },
    misses: {}, view: 'play', zh: false
  };
  const items = C.parseProgress(mixed, 1, 23);
  assert.deepEqual(items.map(x => [x.id, x.outcome]), [
    ['u1:m0', 'solved'],
    ['u1:m1', 'solved']
  ]);
});

test('X05 concurrency: interleaved FSRS card during migrate() is never overwritten', () => {
  const card1 = S.next(null, now, 'Good').card;
  const card2 = S.next(null, now, 'Again').card;
  const oneCardV1 = JSON.stringify({
    schema: 1,
    cards: { 'u1:m0': { id: 'u1:m0', wordKey: 'windsurf', originalXP: 100, misses: 0, fsrs: card1, due: card1.due, firstSeenAt: now.toISOString(), lastReviewAt: now.toISOString(), lastRatedLocalDay: '2026-12-22', remembered: false, revealedForZero: false, reviewCount: 0 } },
    session: null, bonus: { awardedByWord: {}, total: 0 }, lastObservedAt: now.toISOString()
  });
  const twoCardV1 = JSON.stringify({
    schema: 1,
    cards: {
      'u1:m0': { id: 'u1:m0', wordKey: 'windsurf', originalXP: 100, misses: 0, fsrs: card1, due: card1.due, firstSeenAt: now.toISOString(), lastReviewAt: now.toISOString(), lastRatedLocalDay: '2026-12-22', remembered: false, revealedForZero: false, reviewCount: 0 },
      'u1:m1': { id: 'u1:m1', wordKey: 'curious', originalXP: 50, misses: 1, fsrs: card2, due: card2.due, firstSeenAt: now.toISOString(), lastReviewAt: now.toISOString(), lastRatedLocalDay: '2026-12-22', remembered: false, revealedForZero: false, reviewCount: 0 }
    },
    session: null, bonus: { awardedByWord: {}, total: 0 }, lastObservedAt: now.toISOString()
  });

  // Deterministic interleaving: first getItem returns 1-card v1; second getItem (CAS check) returns 2-card v1.
  let reads = 0;
  let stored = oneCardV1;
  const interleaved = {
    getItem(key) {
      if (key !== C.REVIEW_KEY) return null;
      reads++;
      if (reads === 2) stored = twoCardV1;
      return stored;
    },
    setItem(key, val) {
      if (key === C.REVIEW_KEY) stored = String(val);
    }
  };
  const res = M.migrate(interleaved);
  assert.equal(res.ok, true);
  assert.equal(res.saved, true);
  const final = JSON.parse(stored);
  assert.equal(final.schema, 2);
  assert.deepEqual(Object.keys(final.cards).sort(), ['u1:m0', 'u1:m1'], 'Both FSRS cards must survive interleaved migration');
});

console.log('Migration contract tests passed.');
