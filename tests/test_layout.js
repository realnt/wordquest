/* Word Quest shared-shell regression checks (Node.js, no dependencies). */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const context={window:{}};
vm.runInNewContext(read('site-shell.js'),context);
const shell=context.window.WordQuestShell;

const home=shell.header({home:true});
assert.match(home,/<header class="wq-header navline top">/);
assert.match(home,/WORD QUEST/);
assert.match(home,/Etymonline/);
assert.doesNotMatch(home,/data-action="view"/);
assert.match(home,/href="index.html"/);
const u1=shell.header({unit:1,active:'vault',chinese:true});
assert.match(u1,/G7A · U1/);
assert.match(u1,/data-action="view" data-view="vault" data-val="vault"/);
assert.match(u1,/data-action="view" data-view="play" data-val="play"/);
assert.match(u1,/class="wq-navbtn navbtn nav active" data-action="view" data-view="vault"/);
assert.match(u1,/词汇库/);
const u2=shell.header({unit:2,active:'map'});
assert.match(u2,/data-view="map"/);
assert.match(u2,/data-val="map"/);
assert.match(u2,/G7A · U2/);
assert.doesNotMatch(u2,/词汇库/);
assert.match(shell.footer(),/<footer class="wq-footer foot footer">/);

const htmls=['index.html',...Array.from({length:6},(_,n)=>'unit'+(n+1)+'.html')];
for(const name of htmls){
  const html=read(name);
  assert.match(html, /href="site.css"/,'Shared CSS in '+name);
  assert.match(html, /src="site-shell.js"/,'Shared template in '+name);
  assert.match(html, /src="site-version.js"/,'Shared version in '+name);
  const cssAt=html.indexOf('href="site.css"');
  const cssBase=html.indexOf('href="'+'quest.css'+'"');
  assert.ok(cssAt>cssBase,'Shared CSS overrides page CSS on '+name);
}
const deploymentCopy=/Cloudflare Pages|Netlify deployment|upload the entire site package/i;
for(const name of [...htmls,'review.html']){
  assert.doesNotMatch(read(name),deploymentCopy,'Deployment notes belong in docs, not '+name);
}
assert.doesNotMatch(shell.footer(),deploymentCopy,'No deployment notes in the shared footer');
assert.match(read('index.html'),/Progress is saved per browser/,'Keep the learner progress notice');
const first=read('unit1.html');
assert.doesNotMatch(first,/<style\b|<script>(?!\s*<\/script>)/,'Unit 1 is purely declarative HTML');
assert.doesNotMatch(first,/src="unit1-data\.js"/,'Unit 1 uses unified content.js');
assert.match(first,/src="content\.js"/);
assert.match(first,/src="quest.js"/);
assert.match(first,/href="quest.css"/);
assert.doesNotMatch(first,/src="unit1.js"|href="unit1.css"/);
const engine=read('quest.js');
assert.doesNotMatch(engine,/WordQuestUnit1/);
assert.match(engine,/window\.WordQuestShell\.footer\(\)/);
const shellSource=read('site-shell.js');
assert.match(shellSource,/wordquest_g7u1_v1/,'Preserve Unit 1 progress key');
assert.match(shellSource,/wordquest_g7u.*semester_v1/,'Preserve others');
assert.match(engine,/shell\.bookUnitKey\(/,'Engine uses shared bookUnitKey');
assert.match(read('site-version.js'),/const VERSION='1\.6\.0'/);
console.log('Shared layout tests passed (home + 6 units + actions + styles + progress keys).');
const reads=new Map();
const stubMeta={title:'Unit',tagline:'Tag',focus:'Focus'};
const stubMissions=Array.from({length:4},(_,i)=>({word:'w'+i,title:'T'+i,mode:'choice'}));
context.window.WORDQUEST_CONTENT={
  meta:{1:stubMeta,2:stubMeta,3:stubMeta,4:stubMeta,5:stubMeta,6:stubMeta},
  glossaries:{1:[['w','词']],2:[['w','词']],3:[['w','词']],4:[['w','词']],5:[['w','词']],6:[['w','词']]},
  missions:{1:stubMissions,2:stubMissions,3:stubMissions,4:stubMissions,5:stubMissions,6:stubMissions}
};
context.window.localStorage={getItem:key=>reads.get(key)??null,setItem:()=>assert.fail('route selection wrote a save')};
assert.equal(shell.navigation().next.unit,1);
assert.equal(shell.navigation().next.index,0);
assert.equal(shell.navigation().continuing,false);
reads.set('wordquest_g7u2_semester_v1',JSON.stringify({current:2,unlocked:3,completed:{0:100,2:0},points:100}));
reads.set('wordquest_g7u4_semester_v1',JSON.stringify({current:2,unlocked:3,completed:{0:100,1:100,2:100},points:300}));
assert.equal(shell.navigation().next.unit,2);
assert.equal(shell.navigation().next.index,1,'Pick the first unfinished unlocked mission, not the highest XP or saved current');
assert.equal(shell.unitNavigation(JSON.stringify({current:0,maxUnlocked:1,earned:{0:0},score:0}),1,4).index,1);
assert.equal(shell.unitNavigation(JSON.stringify({current:2,maxUnlocked:1,earned:{0:100},score:100}),1,4).kind,'unavailable');
assert.equal(shell.unitNavigation(JSON.stringify({current:0,maxUnlocked:0,earned:{0:0},score:0}),1,4).kind,'unavailable');
reads.set('wordquest_g7u1_v1','not JSON');
assert.equal(shell.navigation().kind,'choose');
console.log('Read-only home navigation tests passed: fresh, mixed units, legacy zero and inconsistent progress.');

// Unified content & registry contract across all 6 units
const realCtx={};
realCtx.window=realCtx;
vm.createContext(realCtx);
vm.runInContext(read('site-shell.js'),realCtx);
vm.runInContext(read('content.js'),realCtx);
vm.runInContext(read('review-core.js'),realCtx);
vm.runInContext(read('review-data.js'),realCtx);
const realShell=realCtx.window.WordQuestShell;
const reviewData=realCtx.window.WordQuestReviewData;
assert.equal(realShell.unitKey(1),'wordquest_g7u1_v1');
assert.equal(realShell.unitKey(6),'wordquest_g7u6_semester_v1');
assert.equal(realShell.unitKey(0),'');
assert.equal(realShell.unitKey(7),'');
assert.equal(realShell.unitKey(-1),'');
assert.equal(realShell.unitKey('bad'),'');
assert.equal(realShell.unitMeta(1).title,'Trying New Things');
assert.equal(realShell.unitMeta(1).chapters.length,5);
assert.equal(realShell.unitMeta(7),null);
assert.equal(realShell.unitMission(1,-1),null);
assert.equal(realShell.unitMission(7,0),null);
assert.equal(realShell.unitMissions(0).length,0);
assert.equal(realShell.unitMissions(7).length,0);
assert.equal(realShell.unitGlossary(7).length,0);

const C=realCtx.window.WORDQUEST_CONTENT;
let totalMissions=0, totalGlossary=0;
for(const u of [1,2,3,4,5,6]){
  const expectedKey=u===1?'wordquest_g7u1_v1':'wordquest_g7u'+u+'_semester_v1';
  assert.equal(realShell.unitKey(u),expectedKey);
  assert.equal(reviewData.key(u),expectedKey);
  const meta=realShell.unitMeta(u);
  assert.equal(JSON.stringify(meta),JSON.stringify(C.meta[u]));
  const list=realShell.unitMissions(u);
  const glossary=realShell.unitGlossary(u);
  totalMissions+=list.length;
  totalGlossary+=glossary.length;
  assert.equal(list.length,C.missions[u].length);
  assert.equal(glossary.length,C.glossaries[String(u)].length);
  for(let i=0;i<list.length;i++){
    const m=list[i], single=realShell.unitMission(u,i);
    const rev=reviewData.mission('u'+u+':m'+i);
    assert.equal(JSON.stringify(single),JSON.stringify(m),'unitMission matches unitMissions['+i+']');
    assert.equal(JSON.stringify(m),JSON.stringify(C.missions[u][i]));
    assert.ok(rev,'Missing review mission u'+u+':m'+i);
    for(const f of ['word','title','titleZh','scene','sceneZh','question','questionZh',
      'mode','hints','hintsZh','explain','explainZh','connection','connectionZh','tag',
      'formation','formationZh','grammar','grammarZh','history','historyZh','url','chapter','icon']){
      assert.equal(JSON.stringify(rev[f]),JSON.stringify(m[f]),'u'+u+':m'+i+' review field '+f);
    }
    assert.equal(JSON.stringify(rev.options),JSON.stringify(m.options||[]));
    assert.equal(rev.answer,m.answer??null);
    assert.equal(JSON.stringify(rev.parts),JSON.stringify(m.parts||[]));
    assert.equal(JSON.stringify(rev.answerParts),JSON.stringify(m.answerParts||null));
  }
}
assert.equal(totalMissions,109);
assert.equal(totalGlossary,265);
assert.equal(reviewData.mission('u7:m0'),null);

// Review candidates + Today session across legacy and schema-2 saves
const legacyStore=new Map([
  ['wordquest_g7u1_v1',JSON.stringify({current:1,maxUnlocked:2,earned:{0:100,1:0},misses:{0:1},score:100})],
  ['wordquest_g7u2_semester_v1',JSON.stringify({current:1,unlocked:1,completed:{0:100},mistakes:{},points:100})],
  ['wordquest_g7u6_semester_v1',JSON.stringify({schema:2,current:0,unlocked:1,completed:{0:'revealed'},mistakes:{0:2}})]
]);
const mockStorage=store=>({getItem:k=>store.has(k)?store.get(k):null});
const cands=reviewData.candidates(mockStorage(legacyStore));
assert.equal(JSON.stringify(Array.from(cands,c=>[c.id,c.outcome,c.misses])),JSON.stringify([
  ['u1:m0','solved',1],
  ['u1:m1','unknown',0],
  ['u2:m0','solved',0],
  ['u6:m0','revealed',2]
]));
const today=realCtx.window.WordQuestReviewCore.makeDailySession({
  candidates:cands,cards:{},now:new Date('2026-12-29T10:00:00+08:00')
});
assert.equal(today.ids.length,4);
assert.equal(today.ids[0],'u6:m0');

// Missing or corrupted unit content degrades safely without throwing
assert.equal(realShell.contentStatus(C).ok,true);
assert.equal(realShell.contentStatus(null).ok,false);
assert.equal(realShell.contentStatus({meta:C.meta,glossaries:C.glossaries,missions:{}}).ok,false);
assert.equal(realShell.contentStatus({
  meta:{...C.meta,1:{...C.meta[1],title:''}},glossaries:C.glossaries,missions:C.missions
}).ok,false);
assert.equal(realShell.unitMeta(1,{meta:{}}),null);
assert.equal(realShell.unitMissions(1,{content:{missions:{}}}).length,0);
assert.equal(realShell.unitMission(1,0,{content:{missions:{}}}),null);
assert.equal(realShell.unitGlossary(1,{content:{glossaries:{}}}).length,0);

// index.html inline script must not throw TypeError when content.js is missing or corrupted
const homeHtml=read('index.html');
const homeScript=homeHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
const homeEls=new Map();
const makeEl=id=>({id,innerHTML:'',textContent:'',hidden:false,href:'',style:{},
  attributes:{},listeners:{},
  querySelector:()=>makeEl(id+'-child'),
  appendChild:()=>{},
  setAttribute:(k,v)=>{},removeAttribute:()=>{},
  addEventListener:(t,cb)=>{}
});
for(const id of ['wq-home-header','wq-home-footer','cards','home-entry-link','home-entry-en','home-entry-zh','home-entry-target','home-entry-warning','count','home-progress','home-progress-fill','home-progress-count']){
  homeEls.set(id,makeEl(id));
}
const brokenHomeCtx={
  document:{getElementById:id=>homeEls.get(id)||makeEl(id)},
  localStorage:{getItem:()=>null,setItem:()=>assert.fail('broken home must not write')},
  addEventListener:()=>{}
};
brokenHomeCtx.window=brokenHomeCtx;
vm.createContext(brokenHomeCtx);
vm.runInContext(read('site-shell.js'),brokenHomeCtx);
vm.runInContext(homeScript,brokenHomeCtx);
assert.equal(homeEls.get('home-entry-warning').hidden,false);
assert.match(homeEls.get('home-entry-warning').innerHTML,/home-retry-btn/);
assert.equal(homeEls.get('count').textContent,'— / 109');

const u2Save=JSON.stringify({schema:2,current:0,unlocked:1,completed:{0:'solved'},mistakes:{}});
const initialReviewSave=JSON.stringify({schema:2,cards:{
  'u1:m0':{id:'u1:m0',wordKey:'creative',initialOutcome:'solved',
    fsrs:{due:'2026-12-20T00:00:00.000Z',stability:3.2,difficulty:5,elapsed_days:1,scheduled_days:3,learning_steps:0,reps:1,lapses:0,state:2},
    due:'2026-12-20T00:00:00.000Z',firstSeenAt:'2026-12-18T00:00:00.000Z',lastReviewAt:'2026-12-19T00:00:00.000Z',
    lastRatedLocalDay:'2026-12-19',lastIndependentRecallAt:null,remembered:false,reviewCount:1}
},session:null,mistakesSession:null,lastObservedAt:'2026-12-19T00:00:00.000Z'});
const recoveryStore=new Map([
  ['wordquest_g7u2_semester_v1',u2Save],
  ['wordquest_review_v1',initialReviewSave]
]);
const rwStorage=store=>({
  getItem:k=>store.has(k)?store.get(k):null,
  setItem:(k,v)=>store.set(k,String(v))
});
const partialCtx={};
partialCtx.window=partialCtx;
vm.createContext(partialCtx);
vm.runInContext(read('site-shell.js'),partialCtx);
vm.runInContext(read('review-core.js'),partialCtx);
vm.runInContext(read('vendor/ts-fsrs-5.4.2.umd.js'),partialCtx);
vm.runInContext(read('review-scheduler.js'),partialCtx);
vm.runInContext(read('review-memory.js'),partialCtx);
partialCtx.WORDQUEST_CONTENT={
  meta:C.meta,
  glossaries:C.glossaries,
  missions:{2:C.missions[2],3:C.missions[3],4:C.missions[4],5:C.missions[5],6:C.missions[6]}
};
vm.runInContext(read('review-data.js'),partialCtx);
assert.deepEqual(Array.from(partialCtx.WordQuestReviewData.unavailableUnits()),[1]);
assert.equal(partialCtx.WordQuestReviewData.contentReady(),false);
assert.equal(partialCtx.WordQuestReviewData.mission('u1:m0'),null);
assert.equal(partialCtx.WordQuestReviewData.mission('u2:m0'),null);
assert.equal(partialCtx.WordQuestReviewData.candidates(rwStorage(recoveryStore)).length,0);
assert.equal(partialCtx.WordQuestShell.navigation().kind,'choose');

// review-app.js must block empty Today session creation when content is incomplete and preserve all saves
const revNode={innerHTML:'',addEventListener:()=>{}};
partialCtx.document={getElementById:id=>id==='review-root'?revNode:null,title:''};
partialCtx.navigator={};
partialCtx.scrollTo=()=>{};
partialCtx.localStorage=rwStorage(recoveryStore);
partialCtx.URLSearchParams=URLSearchParams;
partialCtx.location={search:''};
vm.runInContext(read('review-app.js'),partialCtx);
assert.match(revNode.innerHTML,/Content for Unit 1 could not be loaded/);
assert.match(revNode.innerHTML,/data-action="reload"/);
partialCtx.location={search:'?mode=today&auto=1'};
vm.runInContext(read('review-app.js'),partialCtx);
assert.match(revNode.innerHTML,/Unit content unavailable/);
assert.doesNotMatch(revNode.innerHTML,/Nothing due today/);
assert.equal(recoveryStore.get('wordquest_g7u2_semester_v1'),u2Save,'U2 save untouched during failed load');
assert.equal(recoveryStore.get('wordquest_review_v1'),initialReviewSave,'FSRS & review save untouched during failed load');

// Same-day recovery: once content.js is restored on the same day, Today builds the real queue and keeps FSRS intact
const recoveredCtx={};
recoveredCtx.window=recoveredCtx;
vm.createContext(recoveredCtx);
vm.runInContext(read('site-shell.js'),recoveredCtx);
vm.runInContext(read('content.js'),recoveredCtx);
vm.runInContext(read('review-core.js'),recoveredCtx);
vm.runInContext(read('vendor/ts-fsrs-5.4.2.umd.js'),recoveredCtx);
vm.runInContext(read('review-scheduler.js'),recoveredCtx);
vm.runInContext(read('review-memory.js'),recoveredCtx);
vm.runInContext(read('review-data.js'),recoveredCtx);
const recNode={innerHTML:'',addEventListener:()=>{}};
recoveredCtx.document={getElementById:id=>id==='review-root'?recNode:null,title:''};
recoveredCtx.navigator={};
recoveredCtx.scrollTo=()=>{};
recoveredCtx.localStorage=rwStorage(recoveryStore);
recoveredCtx.URLSearchParams=URLSearchParams;
recoveredCtx.location={search:'?mode=today&auto=1'};
vm.runInContext(read('review-app.js'),recoveredCtx);
const afterRecovery=JSON.parse(recoveryStore.get('wordquest_review_v1'));
assert.deepEqual(afterRecovery.session.ids,['u2:m0']);
assert.equal(afterRecovery.cards['u1:m0'].due,'2026-12-20T00:00:00.000Z','Existing FSRS card preserved on recovery');
assert.equal(recoveryStore.get('wordquest_g7u2_semester_v1'),u2Save);

// Omit content.js completely in quest.js: renders controlled alert with retry without throwing or mutating saves.
const brokenUnitNode={innerHTML:'',addEventListener:()=>{},querySelector:()=>({addEventListener:()=>{}})};
const brokenCtx={
  document:{body:{dataset:{unit:'1'}},title:'',getElementById:id=>id==='root'?brokenUnitNode:null},
  localStorage:{getItem:()=>null,setItem:()=>assert.fail('missing content must not write')}
};
brokenCtx.window=brokenCtx;
vm.createContext(brokenCtx);
vm.runInContext(read('site-shell.js'),brokenCtx);
vm.runInContext(read('quest.js'),brokenCtx);
assert.match(brokenUnitNode.innerHTML,/Unit content unavailable/);
assert.match(brokenUnitNode.innerHTML,/unit-retry-btn/);
console.log('Unified content & registry tests passed (109 missions, 265 glossary entries, legacy/schema-2, missing content & same-day recovery).');
