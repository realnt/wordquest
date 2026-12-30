/* Word Quest v1.6 — separate browser-local review persistence.
 * Uses exactly one versioned storage key per atomic operation. It NEVER writes
 * legacy Unit 1/2–6 progress, speech settings or historical mission XP.
 * Not loaded by gameplay pages until the review UI is independently approved.
 */
(function (root, factory) {
  'use strict';
  const api = factory(
    typeof module === 'object' && module.exports ? require('./review-core.js') : root.WordQuestReviewCore,
    typeof module === 'object' && module.exports ? require('./review-scheduler.js') : root.WordQuestScheduler
  );
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WordQuestReviewMemory = api;
})(typeof globalThis === 'object' ? globalThis : this, function (core, scheduler) {
  'use strict';
  if (!core || !scheduler) throw new Error('Review core and scheduler must load first');
  const RECOVERY_WINDOW_MS = 12 * 60 * 60 * 1000;
  const REMEMBERED_WAIT_MS = 24 * 60 * 60 * 1000;
  const has = (obj,key) => Object.prototype.hasOwnProperty.call(obj,key);
  const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
  function date(value) {
    if (value == null || value === '') return null;
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  function validStateV3(v) {
    return object(v) && v.schema === core.SCHEMA && object(v.cards) &&
      (v.session === null || object(v.session)) &&
      (!has(v,'wordDays') || object(v.wordDays)) &&
      (!has(v,'attempts') || object(v.attempts)) &&
      (!has(v,'mistakesSession') || v.mistakesSession === null || object(v.mistakesSession));
  }
  function validStateV2(v) {
    return object(v) && v.schema === core.V2_SCHEMA && object(v.cards) &&
      (v.session === null || object(v.session)) &&
      (!has(v,'attempts') || object(v.attempts)) &&
      (!has(v,'mistakesSession') || v.mistakesSession === null || object(v.mistakesSession));
  }
  function validStateV1(v) {
    return object(v) && v.schema === core.LEGACY_SCHEMA && object(v.cards) &&
      (v.session === null || object(v.session)) &&
      (!has(v,'bonus') || (object(v.bonus) && object(v.bonus.awardedByWord) &&
        Number.isSafeInteger(v.bonus.total) && v.bonus.total >= 0)) &&
      (!has(v,'attempts') || object(v.attempts)) &&
      (!has(v,'mistakesSession') || v.mistakesSession === null || object(v.mistakesSession));
  }
  function validOutcome(v) {
    return v === core.OUTCOMES.solved || v === core.OUTCOMES.revealed || v === core.OUTCOMES.unknown;
  }
  function migrateCard(card) {
    if (!object(card)) return card;
    const next = {...card};
    const initialOutcome = validOutcome(next.initialOutcome)
      ? next.initialOutcome
      : (next.revealedForZero === true
          ? core.OUTCOMES.revealed
          : (typeof next.originalXP === 'number' && Number.isFinite(next.originalXP) && next.originalXP > 0
              ? core.OUTCOMES.solved
              : core.OUTCOMES.unknown));
    delete next.originalXP;
    delete next.revealedForZero;
    next.initialOutcome = initialOutcome;
    return next;
  }
  function deriveWordDays(cards, existing) {
    const out = object(existing) ? {...existing} : {};
    for (const card of Object.values(cards || {})) {
      if (!object(card) || typeof card.wordKey !== 'string' || !card.wordKey) continue;
      if (typeof card.lastRatedLocalDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(card.lastRatedLocalDay)) {
        if (!out[card.wordKey] || card.lastRatedLocalDay > out[card.wordKey]) {
          out[card.wordKey] = card.lastRatedLocalDay;
        }
      }
    }
    return out;
  }
  function migrateState(v) {
    const next = {...v};
    delete next.bonus;
    const cards = {};
    for (const [id, card] of Object.entries(v.cards)) {
      cards[id] = migrateCard(card);
    }
    return {
      ...next,
      schema: core.SCHEMA,
      cards,
      wordDays: deriveWordDays(cards, v.wordDays),
      attempts: v.attempts || {},
      mistakesSession: v.mistakesSession || null
    };
  }
  function read(storage) {
    let raw;
    try { raw = storage.getItem(core.REVIEW_KEY); }
    catch (_) { return { ok:false, reason:'storage-unavailable' }; }
    if (raw == null) return {ok:true, migrated:false, raw:null, state:{...core.emptyReviewState(),attempts:{},
      mistakesSession:null}};
    let state;
    try { state = JSON.parse(raw); }
    catch (_) { return {ok:false, reason:'corrupt-review-data'}; }
    if (validStateV3(state)) {
      return {ok:true, migrated:false, raw, state:{...state,
        wordDays: object(state.wordDays) ? state.wordDays : deriveWordDays(state.cards),
        attempts:state.attempts || {},
        mistakesSession:state.mistakesSession || null}};
    }
    if (validStateV2(state) || validStateV1(state)) {
      return {ok:true, migrated:true, raw, state:migrateState(state)};
    }
    return {ok:false, reason:'unsupported-or-corrupt-review-data'};
  }
  function migrate(storage) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const snapshot = read(storage);
      if (!snapshot.ok) return {ok:false, saved:false, reason:snapshot.reason};
      if (!snapshot.migrated) return {ok:true, saved:false, reason:'already-migrated', state:snapshot.state};
      let current;
      try { current = storage.getItem(core.REVIEW_KEY); }
      catch (_) { return {ok:false, saved:false, reason:'storage-unavailable'}; }
      if (current !== snapshot.raw) continue;
      try { storage.setItem(core.REVIEW_KEY, JSON.stringify(snapshot.state)); }
      catch (_) { return {ok:false, saved:false, reason:'storage-write-failed'}; }
      return {ok:true, saved:true, state:snapshot.state};
    }
    return {ok:false, saved:false, reason:'concurrent-modification'};
  }
  function transact(storage, operation) {
    const snapshot = read(storage);
    if (!snapshot.ok) return snapshot;
    // Pure operation computes the full next value before any write.
    const output = operation(snapshot.state);
    if (!output || !output.changed) return {ok:true, saved:false,
      reason:output && output.reason || 'unchanged', state:snapshot.state};
    let current;
    try { current = storage.getItem(core.REVIEW_KEY); }
    catch (_) { return {ok:false, saved:false, reason:'storage-unavailable'}; }
    if (current !== snapshot.raw) {
      return {ok:false, saved:false, reason:'concurrent-modification'};
    }
    try { storage.setItem(core.REVIEW_KEY, JSON.stringify(output.state)); }
    catch (_) { return {ok:false, saved:false, reason:'storage-write-failed'}; }
    return {ok:true, saved:true, state:output.state, ...output.details};
  }
  function normalizeCandidate({bookId='g7a',unit,index,word,id:explicitId,outcome=core.OUTCOMES.unknown,misses=0}) {
    const id = core.missionId(unit,index,bookId,explicitId?{missionId:explicitId}:null);
    const key = core.wordKey(word);
    if (!key || !Number.isInteger(misses) || misses < 0)
      throw new TypeError('Invalid completed mission');
    const cleanOutcome = validOutcome(outcome) ? outcome : core.OUTCOMES.unknown;
    return {id,wordKey:key,initialOutcome:cleanOutcome,misses};
  }
  function prepare(state,now) {
    const cards = {...state.cards}, recovered = [];
    const limitDay = core.localDay(new Date(now.getTime() + RECOVERY_WINDOW_MS));
    for (const [id,card] of Object.entries(cards)) {
      if (!object(card)) continue;
      const recent = date(card.lastReviewAt);
      const first = date(card.firstSeenAt);
      const futureDay = typeof card.lastRatedLocalDay === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(card.lastRatedLocalDay) &&
        card.lastRatedLocalDay > limitDay;
      if ((recent && recent.getTime() > now.getTime() + RECOVERY_WINDOW_MS) ||
          futureDay) {
        // Real device clock was corrected after a far-future rating. Its FSRS
        // due/lastRatedLocalDay must not lock this card away until that year.
        cards[id] = {...card, fsrs:null, due:null, lastReviewAt:null,
          lastRatedLocalDay:null, lastIndependentRecallAt:null,
          firstSeenAt:first && first > now ? now.toISOString():card.firstSeenAt,
          remembered:false,clockCorrections:(card.clockCorrections||0)+1};
        recovered.push(id);
      }
    }
    const wordDays = deriveWordDays(cards, state.wordDays);
    for (const [wk, day] of Object.entries(wordDays)) {
      if (typeof day === 'string' && day > limitDay) delete wordDays[wk];
    }
    return {state:{...state,cards,wordDays}, recovered};
  }
  function seedFirstCompletion(storage, input, when) {
    const now = date(when);
    if (!now) throw new TypeError('Invalid completion time');
    const candidate = normalizeCandidate(input);
    const rating = core.gradeAttempt(input);
    if (!rating) return {ok:false,reason:'unfinished-attempt'};
    const initialOutcome = input.revealed
      ? core.OUTCOMES.revealed
      : (input.correct ? core.OUTCOMES.solved : candidate.initialOutcome);
    const day = core.localDay(now);
    return transact(storage,state=>{
      if (has(state.cards,candidate.id)) return {changed:false,reason:'already-seeded'};
      const result = scheduler.next(null,now,rating);
      const card = {...candidate,initialOutcome,fsrs:result.card,due:result.card.due,
        firstSeenAt:now.toISOString(),lastReviewAt:now.toISOString(),
        lastRatedLocalDay:day,lastIndependentRecallAt:null,
        remembered:false,reviewCount:0,lastLog:result.log};
      const prevWordDay = state.wordDays?.[candidate.wordKey];
      const nextWordDay = prevWordDay && prevWordDay > day ? prevWordDay : day;
      return {changed:true,state:{...state,cards:{...state.cards,[candidate.id]:card},
        wordDays:{...(state.wordDays||{}),[candidate.wordKey]:nextWordDay},
        lastObservedAt:now.toISOString()}};
    });
  }
  function startToday(storage, candidates, when, options) {
    if (options && options.contentReady === false) return {ok:false,saved:false,reason:'content-unavailable'};
    const now = date(when);
    if (!now) throw new TypeError('Invalid session date');
    if (!Array.isArray(candidates)) throw new TypeError('Candidates must be an array');
    return transact(storage,raw=>{
      const {state,recovered}=prepare(raw,now);
      const session = core.makeDailySession({
        candidates,cards:state.cards,wordDays:state.wordDays,now,previous:state.session});
      const same = JSON.stringify(state.session) === JSON.stringify(session);
      if (same && !recovered.length) return {changed:false,reason:'session-unchanged'};
      return {changed:true,state:{...state,session,lastObservedAt:now.toISOString()},
        details:{recovered}};
    });
  }

  // A separate queue means "Review mistakes" never discards an unfinished Today
  // session or resets the five-per-local-day cap.
  function startMistakes(storage, candidates, when, options) {
    if (options && options.contentReady === false) return {ok:false,saved:false,reason:'content-unavailable'};
    const now=date(when);
    if(!now || !Array.isArray(candidates)) return {ok:false,reason:'invalid-mistakes-session'};
    return transact(storage,raw=>{
      const {state,recovered}=prepare(raw,now);
      const previous=state.mistakesSession;
      const unfinished=previous && previous.kind==='mistakes' &&
        Array.isArray(previous.ids) && Number.isInteger(previous.cursor) &&
        previous.cursor < previous.ids.length;
      if(unfinished && !recovered.length)
        return {changed:false,reason:'session-unchanged'};
      const known = new Set(candidates.filter(c=>c && c.misses>0).map(c=>c.id));
      const sorted=candidates.filter(c=>c && c.misses>0 && known.has(c.id))
        .sort((a,b)=>b.misses-a.misses || a.id.localeCompare(b.id));
      const seen=new Set(), ids=[];
      for(const c of sorted) {
        if(!c.wordKey || seen.has(c.wordKey))continue;
        seen.add(c.wordKey);ids.push(c.id);
      }
      // Every launch has its own token so legitimate next-day review attempts
      // cannot accidentally reuse a completed session's attempt ID.
      const token='mistakes:'+now.getTime()+':'+String((previous?.generation||0)+1);
      const session={kind:'mistakes',day:core.localDay(now),ids,cursor:0,
        results:[],generation:(previous?.generation||0)+1,token};
      return {changed:true,state:{...state,mistakesSession:session,
        lastObservedAt:now.toISOString()},details:{recovered}};
    });
  }

  function recordReview(storage, input, when) {
    const now = date(when);
    if (!now) throw new TypeError('Invalid review timestamp');
    const candidate = normalizeCandidate(input);
    if (typeof input.attemptId !== 'string' || !/^[\w:-]{1,128}$/.test(input.attemptId))
      return {ok:false,reason:'invalid-attempt-id'};
    if (input.mode !== 'today' && input.mode !== 'mistakes')
      return {ok:false,reason:'invalid-review-mode'};
    if (!core.gradeAttempt(input)) return {ok:false,reason:'unfinished-attempt'};
    const day = core.localDay(now);
    return transact(storage,raw=>{
      const {state,recovered}=prepare(raw,now);
      if (has(state.attempts,input.attemptId)) return {changed:false,reason:'already-rated'};
      // A different tab may already have used help or missed on this item.
      // Derive the rating from the same snapshot that advances the cursor.
      const queue=input.mode==='today'?state.session:state.mistakesSession;
      // The UI supplied an exact turn. Validate against the transaction's snapshot
      // even when an older tab cleared the mistakes queue before this read.
      if (has(input,'expectedTurn') && (!queue || queue.kind!==input.mode ||
          !Array.isArray(queue.ids) || queue.ids[queue.cursor]!==candidate.id ||
          turnKey(queue)!==input.expectedTurn)) {
        return {changed:false,reason:'not-current-session-item'};
      }
      const draft=queue?.draft?.id===candidate.id?queue.draft:null;
      const rating=core.gradeAttempt({...input,
        wrongCount:Math.max(Number(input.wrongCount)||0,Number(draft?.tries)||0),
        hintsUsed:Math.max(Number(input.hintsUsed)||0,Number(draft?.hint)||0)});
      const prev = has(state.cards,candidate.id) ? state.cards[candidate.id] : null;
      let nextSession=state.session;
      let nextMistakesSession=state.mistakesSession;
      let sessionAdvanced=false;
      if(input.mode==='today' || (input.mode==='mistakes' && nextMistakesSession)) {
        const current=input.mode==='today'?nextSession:nextMistakesSession;
        if(!current || current.kind!==input.mode)
          return {changed:false,reason:'no-active-review-session'};
        const step=core.finishSessionItem(current,candidate.id,rating,now);
        if (!step.committed) return {changed:false,reason:'not-current-session-item'};
        const cleared={...step.session};
        delete cleared.draft;
        if(input.mode==='today') nextSession=cleared;
        else nextMistakesSession=cleared;
        sessionAdvanced=true;
      }
      const cardRatedToday=!!(prev && prev.lastRatedLocalDay &&
        prev.lastRatedLocalDay >= day);
      const wordRatedToday=!!(state.wordDays && typeof state.wordDays[candidate.wordKey]==='string' &&
        state.wordDays[candidate.wordKey] >= day);
      if(cardRatedToday || wordRatedToday){
        if(sessionAdvanced){
          // Same-day practice (same card or another book's card sharing wordKey)
          // advances the queue cleanly without creating a second FSRS rating.
          const attempts={...state.attempts,[input.attemptId]:{
            id:candidate.id,rating,at:now.toISOString(),practiceOnly:true}};
          return {changed:true,state:{...state,session:nextSession,
            mistakesSession:nextMistakesSession,attempts,
            lastObservedAt:now.toISOString()},details:{
              rating,practiceOnly:true,recovered}};
        }
        return {changed:false,reason:'already-rated-today'};
      }
      const previousFSRS = prev && scheduler.hydrate(prev.fsrs) ? prev.fsrs : null;
      const result = scheduler.next(previousFSRS,now,rating);
      // No invented original completion timestamp for old saves.
      const first = prev && date(prev.firstSeenAt) || now;
      const delayed = now.getTime() - first.getTime() >= REMEMBERED_WAIT_MS;
      const independentlyRecalled = delayed && rating === 'Good';
      const remembered = independentlyRecalled && result.card.stability >= 7;
      const card={...candidate,
        initialOutcome:(prev && validOutcome(prev.initialOutcome))?prev.initialOutcome:candidate.initialOutcome,
        fsrs:result.card,due:result.card.due,firstSeenAt:first.toISOString(),
        lastReviewAt:now.toISOString(),lastRatedLocalDay:day,
        lastIndependentRecallAt:independentlyRecalled?now.toISOString():
          (prev && prev.lastIndependentRecallAt)||null,
        remembered,
        reviewCount:(prev && prev.reviewCount||0)+1,
        clockCorrections:(prev && prev.clockCorrections||0),
        lastLog:result.log
      };
      const attempts={...state.attempts,[input.attemptId]:{
        id:candidate.id,rating,at:now.toISOString()}};
      return {changed:true,state:{...state,cards:{...state.cards,[candidate.id]:card},
        wordDays:{...(state.wordDays||{}),[candidate.wordKey]:day},
        session:nextSession,mistakesSession:nextMistakesSession,
        attempts,lastObservedAt:now.toISOString()},
      details:{rating,recovered}};
    });
  }
  function turnKey(s) {
    return (s.kind==='today'?'today:'+s.day:'mistakes:'+s.token)+':'+s.cursor+':'+s.ids[s.cursor];
  }
  function saveDraft(storage, mode, id, draft, expectedTurn) {
    if (mode !== 'today' && mode !== 'mistakes') return {ok:false,reason:'invalid-review-mode'};
    return transact(storage, state => {
      const current = mode === 'today' ? state.session : state.mistakesSession;
      if (!current || current.kind !== mode || !Array.isArray(current.ids) ||
          current.ids[current.cursor] !== id || turnKey(current) !== expectedTurn) {
        return {changed:false,reason:'not-current-session-item'};
      }
      const cleanDraft = {
        id,
        tries: Number.isInteger(draft?.tries) && draft.tries >= 0 && draft.tries <= 3 ? draft.tries : 0,
        hint: Number.isInteger(draft?.hint) && draft.hint >= 0 && draft.hint <= 2 ? draft.hint : 0,
        wrongChoices: Array.isArray(draft?.wrongChoices)
          ? draft.wrongChoices.filter(x => Number.isInteger(x) && x >= 0) : [],
        feedback: draft?.feedback === 'wrong' ? 'wrong' : ''
      };
      const old=current.draft;
      if (old && old.id===id) {
        cleanDraft.wrongChoices=[...new Set([...(Array.isArray(old.wrongChoices)?old.wrongChoices:[]),...cleanDraft.wrongChoices])];
        cleanDraft.tries=Math.min(3,Math.max(cleanDraft.tries,Number(old.tries)||0,cleanDraft.wrongChoices.length));
        cleanDraft.hint=Math.min(2,Math.max(cleanDraft.hint,Number(old.hint)||0));
        if(old.feedback==='wrong')cleanDraft.feedback='wrong';
      }
      const nextSession = {...current, draft: cleanDraft};
      return {
        changed: true,
        state: mode === 'today'
          ? {...state, session: nextSession}
          : {...state, mistakesSession: nextSession}
      };
    });
  }
  return Object.freeze({read,migrate,seedFirstCompletion,startToday,
    startMistakes,recordReview,saveDraft,turnKey});
});
