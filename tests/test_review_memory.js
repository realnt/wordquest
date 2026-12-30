'use strict';
process.env.TZ = 'Asia/Singapore';
const assert = require('node:assert/strict');
const S = require('../review-scheduler.js');
const M = require('../review-memory.js');
const C = require('../review-core.js');
const upstream = require('../vendor/ts-fsrs-5.4.2.umd.js');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const now = new Date('2026-10-29T04:00:00.000Z');
const delayed = new Date('2026-10-31T04:00:00.000Z');
const word = {unit:1,index:0,word:'Solar Panel',outcome:'unknown',misses:3};
const candidate = {...word,id:'u1:m0',wordKey:'solar panel'};
const good = {finished:true,correct:true};
const reveal = {finished:true,revealed:true};
function memory(initial={}) {
  const contents = new Map(Object.entries(initial)); let writes=0;
  return {contents, get writes(){return writes;},
    getItem:key=>contents.has(key)?contents.get(key):null,
    setItem(key,val){writes++;contents.set(key,String(val));}};
}
function test(name,fn) {fn();console.log('PASS',name);}

test('actual pinned FSRS UMD works without network',()=>{
  assert.equal(typeof upstream.fsrs,'function');
  assert.equal(typeof upstream.createEmptyCard,'function');
  assert.equal(S.VERSION,'5.4.2');
  assert.equal(S.CONFIG.enable_fuzz,false);
  assert.equal(S.RATINGS.Good,upstream.Rating.Good);
  const first=S.next(null,now,'Good');
  const missed=S.next(null,now,'Again');
  assert.ok(first.card.stability>missed.card.stability);
  assert.ok(Date.parse(first.card.due)>Date.parse(missed.card.due));
  assert.equal(first.log.review,now.toISOString());
});

test('the same UMD bundle exposes FSRS in a plain browser-like global context',()=>{
  const source=fs.readFileSync(path.join(__dirname,'..','vendor','ts-fsrs-5.4.2.umd.js'),'utf8');
  const context={}; vm.createContext(context); vm.runInContext(source,context);
  assert.equal(typeof context.FSRS.fsrs,'function');
  assert.equal(typeof context.FSRS.createEmptyCard,'function');
});
test('FSRS full card round-trips Date values and rejects invalid state',()=>{
  const original=S.next(null,now,'Good').card;
  const restored=S.hydrate(JSON.parse(JSON.stringify(original)));
  assert.ok(restored.due instanceof Date);
  assert.ok(restored.last_review instanceof Date);
  assert.deepEqual(S.serialize(restored),original);
  assert.ok(S.next(original,delayed,'Good').card.stability>original.stability);
  assert.equal(S.hydrate({due:'bad'}),null);
  assert.throws(()=>S.next(null,now,'Easy'),RangeError);
});

test('fresh review state does not write or modify any old progress key',()=>{
  const old='{"earned":{"0":0},"misses":{"0":3},"score":0}';
  const st=memory({'wordquest_g7u1_v1':old});
  assert.equal(M.read(st).ok,true);
  assert.equal(st.writes,0);
  assert.equal(st.contents.size,1);
  const saved=M.seedFirstCompletion(st,{...word,...reveal},now);
  assert.equal(saved.saved,true);
  assert.equal(st.writes,1);
  assert.equal(st.getItem('wordquest_g7u1_v1'),old);
  const card=M.read(st).state.cards['u1:m0'];
  assert.equal(card.initialOutcome,'revealed');
  assert.equal('revealedForZero' in card,false);
  assert.equal('originalXP' in card,false);
  assert.equal(M.seedFirstCompletion(st,{...word,...reveal},now).saved,false);
});

test('an incomplete initial attempt does not create review state',()=>{
  const st=memory();
  assert.equal(M.seedFirstCompletion(st,{...word,finished:false},now).ok,false);
  assert.equal(st.writes,0);
});

test('delayed independent Good updates FSRS without any Review XP or bonus ledger',()=>{
  const st=memory();
  M.seedFirstCompletion(st,{...word,...reveal},now);
  const count=st.writes;
  const result=M.recordReview(st,{...word,...good,attemptId:'r:1',mode:'mistakes'},delayed);
  assert.equal(result.rating,'Good');
  assert.equal('earnedReviewXP' in result,false);
  assert.equal(st.writes,count+1);
  const saved=M.read(st).state;
  assert.equal('bonus' in saved,false);
  assert.equal(saved.cards['u1:m0'].remembered,false);
  assert.equal(M.recordReview(st,{...word,...good,attemptId:'r:1',mode:'mistakes'},delayed).saved,false);
  assert.equal(M.recordReview(st,{...word,...good,attemptId:'r:2',mode:'mistakes'},delayed).saved,false);
  assert.equal(st.writes,count+1);
});

test('legacy unknown-outcome completion keeps initialOutcome unknown and never invents mastery',()=>{
  const st=memory();
  const outcome=M.recordReview(st,{...word,...good,attemptId:'legacy:1',mode:'mistakes'},now);
  assert.equal('earnedReviewXP' in outcome,false);
  assert.equal(M.read(st).state.cards['u1:m0'].firstSeenAt,now.toISOString());
  assert.equal(M.read(st).state.cards['u1:m0'].remembered,false);
  assert.equal(M.read(st).state.cards['u1:m0'].initialOutcome,'unknown');
});

test('remembered requires real later Good and stability at least seven',()=>{
  const st=memory();
  const learned={...word,index:1,outcome:'solved'};
  M.seedFirstCompletion(st,{...learned,...good},now);
  assert.equal(M.recordReview(st,{...learned,...good,attemptId:'same:1',mode:'mistakes'},now).saved,false);
  const response=M.recordReview(st,{...learned,...good,attemptId:'late:1',mode:'mistakes'},delayed);
  assert.equal(response.saved,true);
  const card=M.read(st).state.cards['u1:m1'];
  assert.ok(card.fsrs.stability>=7);
  assert.equal(card.remembered,true);
});

test('Today session and result save atomically without bonus ledger',()=>{
  const st=memory();
  M.seedFirstCompletion(st,{...word,...reveal},now);
  const before=st.writes;
  assert.equal(M.startToday(st,[candidate],delayed).saved,true);
  assert.equal(st.writes,before+1);
  assert.deepEqual(M.read(st).state.session.ids,['u1:m0']);
  assert.equal(M.recordReview(st,{...word,...good,attemptId:'today:1',mode:'today'},delayed).saved,true);
  assert.equal(st.writes,before+2);
  const snapshot=M.read(st).state;
  assert.equal(snapshot.session.cursor,1);
  assert.equal('bonus' in snapshot,false);
  assert.equal(snapshot.cards['u1:m0'].reviewCount,1);
  assert.equal(M.recordReview(st,{...word,...good,attemptId:'today:1',mode:'today'},delayed).saved,false);
  assert.equal(st.writes,before+2);
});

test('future clock incorrectly saved cannot lock review until next year',()=>{
  const future=new Date('2027-06-01T05:00:00Z');
  const corrected=new Date('2026-10-30T05:00:00Z');
  const st=memory();
  M.seedFirstCompletion(st,{...word,outcome:'solved',...good},future);
  const outcome=M.startToday(st,[{...candidate,outcome:'solved'}],corrected);
  assert.deepEqual(outcome.recovered,['u1:m0']);
  const state=M.read(st).state;
  assert.equal(state.cards['u1:m0'].fsrs,null);
  assert.equal(state.cards['u1:m0'].lastRatedLocalDay,null);
  assert.equal(state.cards['u1:m0'].firstSeenAt,corrected.toISOString());
  assert.deepEqual(state.session.ids,['u1:m0']);
  assert.equal(M.recordReview(st,{...word,...good,outcome:'solved',attemptId:'clock:1',mode:'today'},corrected).saved,true);
});

test('corrupt future day marker without a review timestamp also recovers',()=>{
  const st=memory();
  M.seedFirstCompletion(st,{...word,...good,outcome:'solved'},now);
  const state=M.read(st).state;
  state.cards['u1:m0'].lastReviewAt=null;
  state.cards['u1:m0'].lastRatedLocalDay='2027-06-01';
  st.setItem(C.REVIEW_KEY,JSON.stringify(state));
  const updated=M.startToday(st,[candidate],new Date('2026-10-30T05:00:00Z'));
  assert.deepEqual(updated.recovered,['u1:m0']);
  assert.equal(M.read(st).state.cards['u1:m0'].lastRatedLocalDay,null);
});
test('corrupt due date is rescheduled as a baseline instead of lost',()=>{
  const st=memory();
  M.seedFirstCompletion(st,{...word,...good,outcome:'solved'},now);
  const v=M.read(st).state;
  v.cards['u1:m0'].fsrs={due:'bad'};
  v.cards['u1:m0'].due='bad';
  st.setItem(C.REVIEW_KEY,JSON.stringify(v));
  assert.deepEqual(M.startToday(st,[candidate],delayed).state.session.ids,['u1:m0']);
  assert.equal(M.recordReview(st,{...word,...good,outcome:'solved',mode:'today',attemptId:'bad:1'},delayed).saved,true);
  assert.ok(S.hydrate(M.read(st).state.cards['u1:m0'].fsrs));
});

test('corrupt or future-version storage is not silently overwritten',()=>{
  const st=memory({[C.REVIEW_KEY]:'{invalid'});
  assert.equal(M.seedFirstCompletion(st,{...word,...good},now).ok,false);
  assert.equal(st.writes,0);
  const newer=memory({[C.REVIEW_KEY]:JSON.stringify({...C.emptyReviewState(),schema:3})});
  assert.equal(M.startToday(newer,[candidate],now).ok,false);
  assert.equal(newer.writes,0);
});

test('incomplete textbook content does not freeze or write an empty Today or Mistakes session',()=>{
  const st=memory();
  M.seedFirstCompletion(st,{...word,...good,outcome:'solved'},now);
  const writesBefore=st.writes;
  const beforeRaw=st.getItem(C.REVIEW_KEY);
  const blockedToday=M.startToday(st,[],delayed,{contentReady:false});
  const blockedMistakes=M.startMistakes(st,[],delayed,{contentReady:false});
  assert.equal(blockedToday.ok,false);
  assert.equal(blockedToday.saved,false);
  assert.equal(blockedToday.reason,'content-unavailable');
  assert.equal(blockedMistakes.ok,false);
  assert.equal(blockedMistakes.saved,false);
  assert.equal(st.writes,writesBefore);
  assert.equal(st.getItem(C.REVIEW_KEY),beforeRaw);
});

test('write failure must not pretend it saved',()=>{
  const st=memory();
  st.setItem=()=>{throw Error('storage quota');};
  const response=M.seedFirstCompletion(st,{...word,...good},now);
  assert.equal(response.ok,false);
  assert.equal(response.reason,'storage-write-failed');
});

test('separate mistake queue resumes and never destroys Today session',()=>{
 const st=memory(),more={unit:2,index:1,word:'breathe',outcome:'solved',misses:2};
 M.seedFirstCompletion(st,{...word,...reveal},now);
 M.seedFirstCompletion(st,{...more,...good},now);
 const candidates=[candidate,{...more,id:'u2:m1',wordKey:'breathe'}];
 M.startToday(st,candidates,delayed);
 const today=JSON.stringify(M.read(st).state.session);
 let started=M.startMistakes(st,candidates,delayed);
 assert.equal(started.saved,true);
 assert.deepEqual(started.state.mistakesSession.ids,['u1:m0','u2:m1']);
 assert.equal(JSON.stringify(started.state.session),today);
 const paused=M.startMistakes(st,candidates,delayed);
 assert.equal(paused.saved,false);
 assert.equal(JSON.stringify(M.read(st).state.session),today);
 const r=M.recordReview(st,{...word,...good,attemptId:'mistakes:start1',mode:'mistakes'},delayed);
 assert.equal(r.saved,true);
 assert.equal('earnedReviewXP' in r,false);
 assert.equal(M.read(st).state.mistakesSession.cursor,1);
 assert.equal(JSON.stringify(M.read(st).state.session),today);
 assert.equal(M.recordReview(st,{...word,...good,attemptId:'mistakes:start1',mode:'mistakes'},delayed).saved,false);
});

test('same-day mistakes can be practiced but never double-rate FSRS',()=>{
 const st=memory();
 M.seedFirstCompletion(st,{...word,...reveal},now);
 M.startMistakes(st,[candidate],now);
 const before=M.read(st).state.cards['u1:m0'].fsrs;
 const r=M.recordReview(st,{...word,...good,attemptId:'mistakes:same-day',mode:'mistakes'},now);
 assert.equal(r.saved,true);
 assert.equal(r.practiceOnly,true);
 assert.equal('earnedReviewXP' in r,false);
 const saved=M.read(st).state;
 assert.deepEqual(saved.cards['u1:m0'].fsrs,before);
 assert.equal(saved.cards['u1:m0'].reviewCount,0);
 assert.equal('bonus' in saved,false);
 assert.equal(saved.mistakesSession.cursor,1);
 assert.equal(M.recordReview(st,{...word,...good,attemptId:'mistakes:same-day',mode:'mistakes'},now).saved,false);
});

console.log('FSRS persistence suite complete.');

test('a stale review answer respects shared hint and wrong-attempt evidence exactly once',()=>{
 for(const [tries,hint,expected] of [[0,1,'Hard'],[1,0,'Again'],[1,1,'Again']]){
  const st=memory();
  M.startToday(st,[candidate],now);
  const turn=M.turnKey(M.read(st).state.session);
  assert.equal(M.saveDraft(st,'today',candidate.id,{tries,hint,wrongChoices:tries?[1]:[]},turn).saved,true);
  const stale={...word,...good,attemptId:'today:stale',mode:'today',wrongCount:0,hintsUsed:0};
  const result=M.recordReview(st,stale,now);
  assert.equal(result.rating,expected);
  assert.equal(result.state.cards[candidate.id].reviewCount,1);
  assert.equal(result.state.session.cursor,1);
  const stored=st.getItem(C.REVIEW_KEY);
  assert.equal(M.recordReview(st,stale,now).saved,false);
  assert.equal(st.getItem(C.REVIEW_KEY),stored);
 }
});

test('retry merges persisted evidence and never writes to a replacement turn',()=>{
 const st=memory();M.startToday(st,[candidate],now);
 const turn=M.turnKey(M.read(st).state.session);
 assert.equal(M.saveDraft(st,'today',candidate.id,{tries:1,wrongChoices:[1],feedback:'wrong'},turn).saved,true);
 const result=M.saveDraft(st,'today',candidate.id,{tries:1,hint:1,wrongChoices:[2]},turn);
 assert.deepEqual(result.state.session.draft,{id:candidate.id,tries:2,hint:1,wrongChoices:[1,2],feedback:'wrong'});
 const untouched=st.getItem(C.REVIEW_KEY);
 assert.equal(M.saveDraft(st,'today',candidate.id,{tries:3},turn+'-old').saved,false);
 assert.equal(st.getItem(C.REVIEW_KEY),untouched);
});

test('a provided mistakes turn cannot rate after its queue disappears; legacy unbound use is unchanged',()=>{
 const st=memory();
 const start=M.startMistakes(st,[candidate],now);
 const expectedTurn=M.turnKey(start.state.mistakesSession);
 const replaced={...start.state,mistakesSession:null};
 st.setItem(C.REVIEW_KEY,JSON.stringify(replaced));const before=st.getItem(C.REVIEW_KEY);
 const input={...word,...good,attemptId:expectedTurn,mode:'mistakes'};
 const result=M.recordReview(st,{...input,expectedTurn},now);
 assert.equal(result.saved,false);assert.equal(result.reason,'not-current-session-item');
 assert.equal(st.getItem(C.REVIEW_KEY),before);
 assert.equal(M.recordReview(st,input,now).saved,true);
});
