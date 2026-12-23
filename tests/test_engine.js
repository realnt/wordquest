/* Unified engine integration tests, Node.js vm / no browser packages.
   Verify real Unit 1 legacy progress and Units 2–6 shared-game behavior. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=filename=>fs.readFileSync(path.join(root,filename),'utf8');
function game(unit,saved){
  const data=saved instanceof Map?saved:new Map(Object.entries(saved||{}));
  const events={},inputs={};
  const app={
    innerHTML:'',addEventListener:(type,cb)=>{events[type]=cb;},
    querySelector:selector=>({
      addEventListener:(type,cb)=>{inputs[selector+'#'+type]=cb;},
      innerHTML:''
    })
  };
  const localStorage={
    getItem:key=>data.has(key)?data.get(key):null,
    setItem:(key,value)=>data.set(key,String(value))
  };
  const context={window:{scrollTo:()=>{},confirm:()=>true},localStorage,
    document:{body:{dataset:{unit:String(unit)}},
      title:'',getElementById:id=>id==='root'?app:null}};
  vm.createContext(context);
  vm.runInContext(read('site-shell.js'),context);
  vm.runInContext(read('content.js'),context);
  if(unit===1)vm.runInContext(read('unit1-data.js'),context);
  vm.runInContext(read('quest.js'),context);
  const click=(action,extra={})=>{
    const target={dataset:{action,...extra}};
    target.closest=selector=>selector==='[data-action]'?target:null;
    assert.ok(events.click,'Expected gameplay listener');
    events.click({target});
  };
  return {app,data,click,context,readKey:key=>JSON.parse(data.get(key)||'null')};
}
const KEY1='wordquest_g7u1_v1',KEY2='wordquest_g7u2_semester_v1';
// Full storage must not lock the learner out of already saved material.
{
 const raw=JSON.stringify({schema:2,current:0,unlocked:1,completed:{0:'solved'},
  mistakes:{},tab:'play',zh:false});
 const g=game(2,{[KEY2]:raw});
 g.context.localStorage.setItem=()=>{throw new Error('QuotaExceededError');};
 g.click('view',{view:'map'});
 assert.match(g.app.innerHTML,/Mission map · 闯关地图/);
 g.click('view',{view:'vault'});
 assert.match(g.app.innerHTML,/id="search"/);
 g.click('zh');
 assert.match(g.app.innerHTML,/中文辅助 ON/);
 g.click('jump',{n:'1'});
 assert.match(g.app.innerHTML,/MISSION 2/);
 assert.match(g.app.innerHTML,/Preferences not saved/);
 g.click('view',{view:'map'});
 g.click('restart');
 assert.match(g.app.innerHTML,/Mission map · 闯关地图/);
 assert.match(g.app.innerHTML,/Could not save/);
 assert.equal(g.data.get(KEY2),raw,'A refused reset may not erase or rewrite progress');
}
// Separate tabs over the same browser store; no Web Locks in the VM.
for(const unit of [1,2]){
 const first=unit===1,key=first?KEY1:KEY2;
 const shared=new Map([[key,JSON.stringify(first
  ?{schema:2,current:0,maxUnlocked:0,completed:{},misses:{},view:'play',zh:false,legacyMeta:'keep'}
  :{schema:2,current:0,unlocked:0,completed:{},mistakes:{},tab:'play',zh:false,legacyMeta:'keep'})]]);
 const a=game(unit,shared),b=game(unit,shared),stale=game(unit,shared);
 const miss=()=>{if(first){a.click('part',{n:'0'});a.click('check');}else a.click('choose',{n:'1'});};
 const solve=g=>{if(first){g.click('part',{n:'2'});g.click('part',{n:'0'});g.click('check');}
  else g.click('choose',{n:'0'});};
 miss();solve(a);
 const x=a.readKey(key);
 for(const [action,data] of [['view',{view:'vault'}],['view',{view:'map'}],['zh',{}],['jump',{n:'0'}]]){
  b.click(action,data);
  const y=b.readKey(key);
  for(const field of (first?['completed','maxUnlocked','misses']:['completed','unlocked','mistakes']).concat('legacyMeta'))
   assert.deepEqual(y[field],x[field],`Unit ${unit}: old tab ${action} must preserve ${field}`);
  assert.equal('score' in y,false);
  assert.equal('points' in y,false);
  assert.equal('earned' in y,false);
 }
 solve(stale);
 assert.equal(stale.readKey(key).completed['0'],'solved','A stale completion must not overwrite');
 a.context.window.confirm=()=>false;
 const before=a.data.get(key);a.click('restart');
 assert.equal(a.data.get(key),before,'Cancelled reset never writes');
 a.context.window.confirm=()=>true;
 shared.set('wordquest_review_v1','{"unchanged":true}');
 a.click('restart');b.click('view',{view:'vault'});
 assert.deepEqual(b.readKey(key).completed,{},'An old tab may not bring back cleared progress');
 assert.equal(shared.get('wordquest_review_v1'),'{"unchanged":true}');
}

{
 const g=game(1,{});
 const data=g.context.window.WordQuestUnit1;
 assert.equal(data.missions.length,23,'All original Unit 1 missions are present');
 assert.equal(data.missionTranslations.length,23);
 assert.equal(data.originMeta.length,23);
 assert.equal(data.originExtras.length,23);
 assert.equal(Object.values(data.glossary).flat().length,43,'All Unit 1 textbook words are present');
 for(let n=0;n<23;n++){
   const stored={current:n,maxUnlocked:23,earned:{},misses:{},score:0,view:'play',zh:true};
   const m=game(1,{[KEY1]:JSON.stringify(stored)});
   assert.ok(m.app.innerHTML.includes('data-action="choose"')||
     m.app.innerHTML.includes('data-action="part"'),
     'Mission '+(n+1)+' renders an answer control');
   assert.match(m.app.innerHTML,/YOUR MISSION/);
 }
 const result=game(1,{[KEY1]:JSON.stringify({
    current:22,maxUnlocked:23,earned:Object.fromEntries(Array.from({length:23},(_,i)=>[i,100])),
    misses:{},score:2300,view:'result',zh:false
 })});
 assert.match(result.app.innerHTML,/You're a Word Explorer!/,
    'Legacy completed game opens results screen');
}

{
 const g=game(1,{});
 assert.match(g.app.innerHTML,/Catch the Wind/);
 assert.match(g.app.innerHTML,/WIND|wind/);
 assert.match(g.app.innerHTML,/data-action="part"/);
 assert.match(g.app.innerHTML,/Word Vault/);
 assert.match(g.app.innerHTML,/speech-settings-trigger|WORD QUEST/);
 g.click('part',{n:'2'});
 g.click('part',{n:'0'});
 g.click('check');
 const saved=g.readKey(KEY1);
 assert.equal(saved.completed['0'],'solved','Original first mission correct token order');
 assert.equal(saved.maxUnlocked,1);
 assert.equal('score' in saved,false);
 assert.equal('earned' in saved,false);
 assert.equal(saved.current,0);
 assert.match(g.app.innerHTML,/Word Formation|Word Discovery/);
 assert.match(g.app.innerHTML,/Etymonline/);
 assert.match(g.app.innerHTML,/Next mission/);
 g.click('view',{view:'map'});
 assert.match(g.app.innerHTML,/Chapter A/);
 assert.match(g.app.innerHTML,/Chapter E/);
 assert.equal(g.readKey(KEY1).view,'map');
 g.click('view',{view:'vault'});
 assert.match(g.app.innerHTML,/43 entries/);
 assert.match(g.app.innerHTML,/data-speak-word/);
 g.click('view',{view:'play'});
 g.click('next');
 assert.equal(g.readKey(KEY1).current,1);
}
{
 const existing={current:3,maxUnlocked:5,earned:{0:90,1:0,2:70},misses:{2:1},
  score:160,view:'play',zh:true,level:'standard'};
 const g=game(1,{[KEY1]:JSON.stringify(existing)});
 assert.match(g.app.innerHTML,/The Strange New Machine/,'Legacy save restores Unit 1 mission 4 (retitled in v1.5.4)');
 assert.match(g.app.innerHTML,/curious/);
 assert.match(g.app.innerHTML,/cn-title/);
 g.click('view',{view:'map'});
 const saved=g.readKey(KEY1);
 assert.equal(saved.completed['0'],'solved');
 assert.equal(saved.completed['1'],'unknown','Legacy 0 XP stays unknown');
 assert.equal(saved.completed['2'],'solved');
 assert.equal(saved.maxUnlocked,5);
 assert.equal('score' in saved,false);
 assert.equal('earned' in saved,false);
 assert.equal(saved.level,'standard','Unknown legacy state properties retained');
 assert.equal(saved.zh,true);
}
{
 const g=game(1,{[KEY1]:JSON.stringify({current:3,maxUnlocked:3,
  earned:{0:100,1:100,2:100},misses:{},score:300,view:'play',zh:false})});
 g.click('choose',{n:'1'});
 g.click('choose',{n:'1'});
 assert.equal(g.readKey(KEY1).misses['3'],1,'Repeat wrong choice is ignored');
 g.click('choose',{n:'2'});
 assert.equal(g.readKey(KEY1).misses['3'],2,'Distinct wrong choices count once');
 g.click('choose',{n:'0'});
 assert.equal(g.readKey(KEY1).completed['3'],'solved');
 assert.equal(g.readKey(KEY1).maxUnlocked,4);
}
{
 const g=game(2,{});
 assert.match(g.app.innerHTML,/The Wobbly Bridge/);
 g.click('choose',{n:'0'});
 assert.equal(g.readKey(KEY2).completed['0'],'solved');
 assert.equal(g.readKey(KEY2).unlocked,1);
 assert.equal('points' in g.readKey(KEY2),false);
 assert.ok(!Object.hasOwn(g.readKey(KEY2),'earned'),'Other units retain their own progress schema');
}
for(let unit=3;unit<=6;unit++){
 const g=game(unit,{});
 assert.match(g.app.innerHTML,new RegExp('UNIT '+unit));
 assert.match(g.app.innerHTML,/data-action="choose"|data-action="part"/);
 assert.doesNotMatch(g.app.innerHTML,/\bXP\b/,'No XP in unit UI');
}

/* Replay is a disposable practice attempt, never changing saved completion or mistakes. */
{
 const g=game(1,{});
 g.click('part',{n:'2'});g.click('part',{n:'0'});g.click('check');
 const storedBefore=g.data.get(KEY1);
 assert.match(g.app.innerHTML,/data-action="replay"/);
 g.click('replay');
 assert.match(g.app.innerHTML,/Practice mode/);
 assert.match(g.app.innerHTML,/data-action="part"/,'Completed Unit 1 build puzzle is interactive again');
 assert.equal(g.data.get(KEY1),storedBefore,'Entering practice never alters saved Unit 1 data');
 g.click('part',{n:'2'});g.click('part',{n:'0'});g.click('check');
 assert.match(g.app.innerHTML,/Practice complete/);
 assert.equal(g.data.get(KEY1),storedBefore,'Perfect practice cannot alter saved Unit 1 data');
 g.click('replay');
 for(let n=0;n<3;n++){g.click('part',{n:'0'});g.click('check');}
 assert.match(g.app.innerHTML,/Reveal solution/,'Three wrong builds require explicit reveal');
 g.click('reveal');
 assert.match(g.app.innerHTML,/Practice complete/,'Revealed practice shows explanation');
 assert.doesNotMatch(g.app.innerHTML,/No XP this time|Solution revealed/,'Practice reveal does not show first-time reveal note');
 assert.equal(g.data.get(KEY1),storedBefore,'Practice misses and auto-unlocks must not change completion or misses');
 const refresh=game(1,{[KEY1]:storedBefore});
 assert.match(refresh.app.innerHTML,/data-action="replay"/,'Saved completion survives refresh');
 refresh.click('replay');
 assert.match(refresh.app.innerHTML,/data-action="part"/);
}
{
 const g=game(2,{});
 g.click('choose',{n:'0'});
 const saved=g.data.get(KEY2);
 assert.equal(g.readKey(KEY2).completed['0'],'solved');
 g.click('replay');
 assert.match(g.app.innerHTML,/Practice mode/);
 assert.match(g.app.innerHTML,/data-action="choose"/,'Completed choice puzzle can be answered again');
 assert.equal(g.data.get(KEY2),saved);
 g.click('choose',{n:'1'}); // wrong in practice
 assert.match(g.app.innerHTML,/Not quite/);
 assert.equal(g.data.get(KEY2),saved,'Practice mistakes are not persisted');
 g.click('choose',{n:'0'}); // correct
 assert.match(g.app.innerHTML,/Practice complete/);
 assert.equal(g.data.get(KEY2),saved,'Correct replay cannot alter saved progress');
 g.click('replay');
 g.click('choose',{n:'1'});
 g.click('choose',{n:'1'});
 g.click('choose',{n:'2'});
 assert.match(g.app.innerHTML,/data-n="1" disabled/,'Wrong option remains disabled');
 g.click('choose',{n:'0'});
 assert.match(g.app.innerHTML,/Practice complete/);
 assert.equal(g.data.get(KEY2),saved,'Practice cannot change original completion');
 g.click('view',{view:'map'});
 g.click('jump',{n:'0'});
 assert.match(g.app.innerHTML,/data-action="replay"/,'Normal review still shows past completion');
 assert.doesNotMatch(g.app.innerHTML,/Practice mode/,'Navigating away exits practice mode');
}
{
 // A completed mission reopened from a legacy saved Unit 5 game migrates safely and can be retried.
 const key='wordquest_g7u5_semester_v1';
 const old={current:0,unlocked:1,completed:{0:80},mistakes:{0:2},points:80,zh:false,tab:'play'};
 const g=game(5,{[key]:JSON.stringify(old)});
 const afterMigration=g.data.get(key);
 assert.equal(JSON.parse(afterMigration).completed['0'],'solved');
 assert.equal('points' in JSON.parse(afterMigration),false);
 assert.match(g.app.innerHTML,/data-action="replay"/);
 g.click('replay');
 assert.match(g.app.innerHTML,/data-action="part"/,'Completed Unit 5 word build can replay');
 g.click('part',{n:'1'});g.click('part',{n:'0'});g.click('check'); // IM + POLITE
 assert.match(g.app.innerHTML,/Practice complete/);
 assert.equal(g.data.get(key),afterMigration,'Replay leaves migrated Unit 5 progress unchanged');
}


/* Every choice mission: stable shuffle, hidden spoilers, distributed answers. */
{
 const answerPositions=[0,0,0];
 const key=unit=>unit===1?KEY1:'wordquest_g7u'+unit+'_semester_v1';
 let checked=0,reordered=0;
 for(let unit=1;unit<=6;unit++){
  const base=game(unit,{});
  const puzzles=unit===1?base.context.window.WordQuestUnit1.missions:base.context.window.WORDQUEST_CONTENT.missions[unit];
  for(let i=0;i<puzzles.length;i++){
   const p=puzzles[i],mode=unit===1?p.type:p.mode;
   if(mode!=='choice')continue;
   const saved=unit===1?{schema:2,current:i,maxUnlocked:i,completed:{},misses:{},view:'play'}:
     {schema:2,current:i,unlocked:i,completed:{},mistakes:{},tab:'play'};
   const g=game(unit,{[key(unit)]:JSON.stringify(saved)});
   const currentOrder=()=>[...g.app.innerHTML.matchAll(/class="option [^"]*" data-action="choose" data-n="(\d+)"/g)].map(match=>Number(match[1]));
   const order=currentOrder();
   assert.equal(order.length,p.options.length,'All choices must render');
   if(order.some((n,j)=>n!==j))reordered++;
   const pos=order.indexOf(p.answer);
   assert.ok(pos>=0,'Original answer index must be preserved');
   answerPositions[pos]++;checked++;
   g.click('hint');
   assert.deepEqual(currentOrder(),order,'Hint redraw must preserve choice order');
   g.click('view',{view:'map'});
   assert.ok(!g.app.innerHTML.includes('<small>'+p.word+'</small>'),
     'Unsolved map must not show '+p.word);
  }
 }
 assert.equal(checked,77,'Every multiple choice mission tested');
 assert.ok(reordered>50,'Most data-ordered choices should move');
 assert.ok(answerPositions.every(n=>n>=12&&n<=40),
   'Answer position balance: '+JSON.stringify(answerPositions));
}
{
 const g=game(2,{});
 g.click('choose',{n:'1'});
 const saved=g.data.get(KEY2);
 assert.equal(g.readKey(KEY2).mistakes['0'],1);
 assert.match(g.app.innerHTML,/class="option wrong" data-action="choose" data-n="1" disabled/);
 g.click('choose',{n:'1'});
 assert.equal(g.data.get(KEY2),saved,'Repeated wrong tap must be ignored');
 g.click('hint');
 assert.match(g.app.innerHTML,/data-action="choose" data-n="1" disabled/);
 g.click('choose',{n:'0'});
 assert.equal(g.readKey(KEY2).completed['0'],'solved','Miss plus hint still records solved');
}
{
 const g=game(1,{});
 for(let i=0;i<3;i++){g.click('part',{n:'0'});g.click('check');}
 assert.match(g.app.innerHTML,/Reveal solution/,'Three wrong builds do not auto-solve');
 assert.equal(g.readKey(KEY1).completed?.['0'],undefined);
 g.click('reveal');
 assert.equal(g.readKey(KEY1).completed['0'],'revealed','Explicit reveal records revealed state');
 assert.match(g.app.innerHTML,/Solution revealed\. Tap Replay to try it on your own\./,'Reveal explains next step without XP');
 assert.equal(g.readKey(KEY1).maxUnlocked,1);
 assert.equal(g.readKey(KEY1).misses['0'],3);
}

console.log('Unified engine tests passed: six units, replay, learning-state safety, saved progress, content.');
