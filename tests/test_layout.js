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
assert.match(first,/src="unit1-data.js"/);
assert.match(first,/src="quest.js"/);
assert.match(first,/href="quest.css"/);
assert.doesNotMatch(first,/src="unit1.js"|href="unit1.css"/);
const unitData=read('unit1-data.js');
assert.match(unitData,/const missions=\[/,'Preserve all Unit 1 missions as data');
const engine=read('quest.js');
assert.match(engine,/window\.WordQuestUnit1/);
assert.match(engine,/window\.WordQuestShell\.footer\(\)/);
const shellSource=read('site-shell.js');
assert.match(shellSource,/wordquest_g7u1_v1/,'Preserve Unit 1 progress key');
assert.match(shellSource,/wordquest_g7u.*semester_v1/,'Preserve others');
assert.match(engine,/shell\.unitKey\(/,'Engine uses shared unitKey');
assert.match(read('site-version.js'),/const VERSION='1\.6\.0'/);
console.log('Shared layout tests passed (home + 6 units + actions + styles + progress keys).');
const reads=new Map();
context.window.WordQuestUnit1={missions:Array(4)};
context.window.WORDQUEST_CONTENT={missions:{2:Array(4),3:Array(4),4:Array(4),5:Array(4),6:Array(4)}};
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

// Unit registry & Unit 1 normalization contract with real content.
const realCtx={};
realCtx.window=realCtx;
vm.createContext(realCtx);
vm.runInContext(read('site-shell.js'),realCtx);
vm.runInContext(read('content.js'),realCtx);
vm.runInContext(read('unit1-data.js'),realCtx);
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
assert.equal(realShell.unitMeta(7),null);
assert.equal(realShell.unitMission(1,-1),null);
assert.equal(realShell.unitMission(7,0),null);
assert.equal(realShell.unitMissions(0).length,0);
assert.equal(realShell.unitMissions(7).length,0);
assert.equal(realShell.unitGlossary(7).length,0);

// Field-by-field equivalence across all 6 units (109 missions, 265 glossary entries)
const U1=realCtx.window.WordQuestUnit1, C=realCtx.window.WORDQUEST_CONTENT;
let totalMissions=0, totalGlossary=0;
for(const u of [1,2,3,4,5,6]){
  const expectedKey=u===1?'wordquest_g7u1_v1':'wordquest_g7u'+u+'_semester_v1';
  assert.equal(realShell.unitKey(u),expectedKey);
  assert.equal(reviewData.key(u),expectedKey);
  const meta=realShell.unitMeta(u);
  assert.ok(meta&&meta.title&&meta.tagline&&meta.focus);
  if(u>=2)assert.equal(JSON.stringify(meta),JSON.stringify(C.meta[u]));
  const list=realShell.unitMissions(u);
  const glossary=realShell.unitGlossary(u);
  totalMissions+=list.length;
  totalGlossary+=glossary.length;
  if(u===1){
    assert.equal(list.length,U1.missions.length);
    assert.equal(glossary.length,Object.values(U1.glossary).flat().length);
  }else{
    assert.equal(list.length,C.missions[u].length);
    assert.equal(glossary.length,C.glossaries[String(u)].length);
  }
  for(let i=0;i<list.length;i++){
    const m=list[i], single=realShell.unitMission(u,i);
    const rev=reviewData.mission('u'+u+':m'+i);
    assert.equal(JSON.stringify(single),JSON.stringify(m),'unitMission matches unitMissions['+i+']');
    assert.ok(rev,'Missing review mission u'+u+':m'+i);
    if(u===1){
      const raw=U1.missions[i], z=U1.missionTranslations[i], k=U1.originMeta[i], h=U1.originExtras[i];
      assert.equal(m.word,raw.word);
      assert.equal(m.title,raw.title);
      assert.equal(m.titleZh,z.titleZh);
      assert.equal(m.scene,raw.scene);
      assert.equal(m.sceneZh,z.sceneZh);
      assert.equal(m.question,raw.question);
      assert.equal(m.questionZh,z.questionZh);
      assert.equal(m.mode,raw.type==='build'?'build':'choice');
      assert.equal(m.answer,raw.type==='choice'?raw.answer:null);
      assert.equal(JSON.stringify(m.parts),JSON.stringify(raw.tokens||[]));
      assert.equal(JSON.stringify(m.answerParts),JSON.stringify(raw.type==='build'?raw.answer:null));
      assert.equal(JSON.stringify(m.hints),JSON.stringify(raw.hint));
      assert.equal(JSON.stringify(m.hintsZh),JSON.stringify(z.hintsZh));
      assert.equal(m.explain,raw.explain);
      assert.equal(m.explainZh,z.explainZh);
      assert.equal(m.connection,raw.origin);
      assert.equal(m.connectionZh,z.originZh);
      assert.equal(m.tag,k.kind);
      assert.equal(m.history,h.en);
      assert.equal(m.historyZh,h.zh);
      assert.equal(m.formation,z.formation);
      assert.equal(m.formationZh,z.formationZh);
      assert.equal(m.grammar,z.grammar);
      assert.equal(m.grammarZh,z.grammarZh);
      assert.equal(m.url,raw.url);
      assert.equal(m.chapter,raw.ch);
      assert.equal(m.icon,raw.icon);
      assert.equal(m.iconAfterAnswer,raw.iconAfterAnswer);
      assert.equal(JSON.stringify(m.distractorFeedback),JSON.stringify(raw.distractorFeedback));
    }else{
      const raw=C.missions[u][i];
      assert.equal(JSON.stringify(m),JSON.stringify(raw));
    }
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

// Missing unit data degrades safely without throwing
assert.equal(realShell.unitMeta(2,{meta:{}}),null);
assert.equal(realShell.unitMissions(1,{unit1:null}).length,0);
assert.equal(realShell.unitMissions(2,{content:{missions:{}}}).length,0);
assert.equal(realShell.unitMission(1,0,{unit1:null}),null);
assert.equal(realShell.unitMission(3,0,{content:{missions:{}}}),null);
assert.equal(realShell.unitGlossary(1,{unit1:{}}).length,0);
assert.equal(realShell.unitGlossary(4,{content:{glossaries:{}}}).length,0);
const partialCtx={};
partialCtx.window=partialCtx;
vm.createContext(partialCtx);
vm.runInContext(read('site-shell.js'),partialCtx);
vm.runInContext(read('review-core.js'),partialCtx);
vm.runInContext(read('content.js'),partialCtx);
// Omit unit1-data.js completely: Units 2-6 must still work and Unit 1 must degrade safely.
vm.runInContext(read('review-data.js'),partialCtx);
assert.deepEqual(Array.from(partialCtx.WordQuestReviewData.unavailableUnits()),[1]);
assert.equal(partialCtx.WordQuestReviewData.mission('u1:m0'),null);
assert.equal(partialCtx.WordQuestReviewData.mission('u2:m0').word,C.missions[2][0].word);
const partialCands=partialCtx.WordQuestReviewData.candidates(mockStorage(legacyStore));
assert.equal(JSON.stringify(Array.from(partialCands,c=>c.id)),JSON.stringify(['u2:m0','u6:m0']));
assert.equal(partialCtx.WordQuestShell.navigation().kind,'choose');

// review-app.js must warn about unavailable units and not falsely report "Nothing due today"
const revNode={innerHTML:'',addEventListener:()=>{}};
partialCtx.document={getElementById:id=>id==='review-root'?revNode:null,title:''};
partialCtx.navigator={};
partialCtx.scrollTo=()=>{};
partialCtx.localStorage=mockStorage(legacyStore);
partialCtx.WordQuestReviewMemory={
  read:()=>({ok:true,state:{schema:2,cards:{},session:null,mistakesSession:null}}),
  startToday:()=>({ok:true}),
  startMistakes:()=>({ok:true}),
  turnKey:s=>s.kind+':'+s.cursor
};
partialCtx.URLSearchParams=URLSearchParams;
partialCtx.location={search:''};
vm.runInContext(read('review-app.js'),partialCtx);
assert.match(revNode.innerHTML,/Content for Unit 1 could not be loaded/);
partialCtx.WordQuestReviewMemory.read=()=>({ok:true,state:{schema:2,cards:{},session:{kind:'today',day:'2026-12-29',ids:[],cursor:0,results:[]},mistakesSession:null}});
partialCtx.location={search:'?mode=today&auto=1'};
vm.runInContext(read('review-app.js'),partialCtx);
assert.match(revNode.innerHTML,/Unit content unavailable/);
assert.doesNotMatch(revNode.innerHTML,/Nothing due today/);

// Omit both content scripts in quest.js: renders controlled alert without throwing or mutating saves.
const brokenUnitNode={innerHTML:'',addEventListener:()=>{}};
const brokenCtx={
  document:{body:{dataset:{unit:'2'}},title:'',getElementById:id=>id==='root'?brokenUnitNode:null},
  localStorage:{getItem:()=>null,setItem:()=>assert.fail('missing content must not write')}
};
brokenCtx.window=brokenCtx;
vm.createContext(brokenCtx);
vm.runInContext(read('site-shell.js'),brokenCtx);
vm.runInContext(read('quest.js'),brokenCtx);
assert.match(brokenUnitNode.innerHTML,/Unit content unavailable/);
console.log('Shared unit registry & Unit 1 normalization tests passed (109 missions, 265 glossary entries, legacy/schema-2, missing globals).');
