(function(){'use strict';
const DATA=window.WORDQUEST_CONTENT;
const shell=window.WordQuestShell;
const params=window.location?.search?new URLSearchParams(window.location.search):null;
const rawUnitAttr=document.body.dataset.unit;
const bookId=rawUnitAttr?'g7a':(params?.get('book')||'g7a');
const book=shell.findBook?shell.findBook(bookId,{includeSynthetic:true}):null;
const rawUnit=rawUnitAttr||params?.get('unit')||'';
const unit=bookId==='g7a'?Number(rawUnit):rawUnit;
const first=bookId==='g7a'&&unit===1;
const contentCheck=bookId==='g7a'
 ?shell.contentStatus(DATA)
 :shell.catalogStatus({includeSynthetic:bookId==='synthetic-b'});
const validBookUnit=bookId==='g7a'
 ?contentCheck.ok
 :Boolean(contentCheck.ok&&book&&Array.isArray(book.units)&&book.units.includes(unit));
const info=validBookUnit?shell.unitMeta(unit,DATA,bookId):null;
const puzzles=validBookUnit?shell.unitMissions(unit,{content:DATA,bookId}):[];
const glossary=validBookUnit?shell.unitGlossary(unit,{content:DATA,bookId}):[];
const KEY=validBookUnit?shell.bookUnitKey(bookId,unit):'';
if(!validBookUnit||!info||!puzzles.length||!glossary.length||!KEY){
 const root=document.getElementById('root');
 if(root){
  root.innerHTML='<main class="container wq-page">'+shell.header({home:true,bookId,unit:Number.isInteger(unit)&&unit>0?unit:0})+
   '<section class="panel pad" role="alert"><h2>Unit content unavailable · 无法加载单元内容</h2>'+
   '<p>This unit could not be loaded. Your saved progress was not changed. <span lang="zh-CN">本单元内容未能加载，存档未被改动。</span></p>'+
   '<div class="actions"><button type="button" class="btn" id="unit-retry-btn">Retry · 重新加载</button>'+
   '<a class="btn ghost" href="index.html">Return to units <span lang="zh-CN">返回首页</span></a></div></section>'+
   shell.footer()+'</main>';
  root.querySelector('#unit-retry-btn')?.addEventListener('click',()=>window.location.reload());
 }
 return;
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaults=()=>({current:0,unlocked:0,completed:{},mistakes:{},drafts:{},zh:false,tab:'play'});
const audioIcon='🔊';
const sentenceSpeak=text=>'<button type="button" class="speak-sentence" data-speak-sentence="'+esc(text)+'" aria-label="Listen to English" aria-pressed="false" title="Listen to English">'+audioIcon+'</button>';
const vaultSpeak=w=>'<button type="button" class="speak-word" data-speak-word="'+esc(w)+'" aria-label="Hear pronunciation" aria-pressed="false" title="Hear pronunciation">'+audioIcon+'</button>';

const validRecord=v=>v&&typeof v==='object'&&!Array.isArray(v);
const validOutcome=v=>v==='solved'||v==='revealed'||v==='unknown';
const progressFields=['unlocked','completed','mistakes','drafts'];
const legacyFields={current:'current',unlocked:'maxUnlocked',completed:'completed',
 mistakes:'misses',drafts:'drafts',zh:'zh',tab:'view'};
function migrateCompleted(rawMap){
 const out={};
 for(const [k,v] of Object.entries(rawMap)){
  if(validOutcome(v))out[k]=v;
  else if(typeof v==='number'&&Number.isFinite(v)&&v>=0)out[k]=v>0?'solved':'unknown';
  else throw new Error('Invalid unit progress');
 }
 return out;
}
function normalizeDrafts(rawDrafts){
 const out={};
 if(!validRecord(rawDrafts))return out;
 for(const [k,v] of Object.entries(rawDrafts)){
  if(!/^(0|[1-9]\d*)$/.test(k)||!validRecord(v))continue;
  const tries=Number.isInteger(v.tries)&&v.tries>=0&&v.tries<=3?v.tries:0;
  const hint=Number.isInteger(v.hint)&&v.hint>=0&&v.hint<=2?v.hint:0;
  const wrongChoices=Array.isArray(v.wrongChoices)?v.wrongChoices.filter(x=>Number.isInteger(x)&&x>=0):[];
  const feedback=v.feedback==='wrong'?'wrong':'';
  if(tries>0||hint>0||wrongChoices.length||feedback)out[k]={tries,hint,wrongChoices,feedback};
 }
 return out;
}
function buildStoredRecord(baseRecord,desiredState){
 const next={...baseRecord};
 delete next.earned;delete next.score;delete next.points;
 next.schema=2;
 for(const key of Object.keys(desiredState)){
  next[first?legacyFields[key]:key]=first&&key==='tab'&&desiredState[key]==='results'?'result':desiredState[key];
 }
 return next;
}
function readSave(){
 const raw=localStorage.getItem(KEY);
 const record=raw===null?{}:JSON.parse(raw);
 if(!validRecord(record))throw new Error('Invalid unit save');
 if(record.schema!==undefined&&record.schema!==2)throw new Error('Unsupported unit save schema');
 if(first&&record.score!==undefined&&(typeof record.score!=='number'||!Number.isFinite(record.score)||record.score<0))
  throw new Error('Invalid unit score');
 if(!first&&record.points!==undefined&&(typeof record.points!=='number'||!Number.isFinite(record.points)||record.points<0))
  throw new Error('Invalid unit points');
 const data=defaults();
 for(const key of Object.keys(data)){
  let stored;
  if(first&&key==='completed'){
   if(record.completed!==undefined&&!validRecord(record.completed))throw new Error('Invalid unit progress');
   if(record.earned!==undefined&&!validRecord(record.earned))throw new Error('Invalid unit progress');
   stored=record.completed!==undefined&&record.earned!==undefined
    ?{...record.earned,...record.completed}
    :(record.completed!==undefined?record.completed:record.earned);
  }else{
   stored=record[first?legacyFields[key]:key];
  }
  if(stored!==undefined)data[key]=stored;
 }
 if(!validRecord(data.completed)||!validRecord(data.mistakes)||!validRecord(data.drafts))throw new Error('Invalid unit progress');
 data.completed=migrateCompleted(data.completed);
 data.drafts=normalizeDrafts(data.drafts);
 data.zh=Boolean(data.zh);
 if(first&&data.tab==='result')data.tab='results';
 data.unlocked=Math.max(0,Math.min(puzzles.length,data.unlocked||0));
 data.current=Math.max(0,Math.min(puzzles.length-1,data.current||0));
 const needsMigration=raw!==null&&(record.schema!==2||Object.hasOwn(record,'earned')||
  Object.hasOwn(record,'score')||Object.hasOwn(record,'points'));
 return {raw,record,data,needsMigration};
}
let state=defaults(),openedSave;
try{
 openedSave=readSave();
 state=openedSave.data;
 if(openedSave.needsMigration){
  try{
   const migrated=buildStoredRecord(openedSave.record,openedSave.data);
   const nextRaw=JSON.stringify(migrated);
   if(localStorage.getItem(KEY)===openedSave.raw){
    localStorage.setItem(KEY,nextRaw);
    openedSave={raw:nextRaw,record:migrated,data:openedSave.data,needsMigration:false};
   }
  }catch(_e){/* Keep legacy save untouched on write failure; retry on next save. */}
 }
}catch(_e){/* Keep unreadable saves untouched. */}
const requestedEntry=window.location?.search?new URLSearchParams(window.location.search).get('entry'):null;
const hasEntry=(requestedEntry==='next'||requestedEntry==='map')&&Boolean(window.WordQuestShell.unitNavigation);
const entryTabs=['play','map','vault','results'];
let entryUnavailable=false;
if(hasEntry){
 const target=window.WordQuestShell.bookUnitNavigation(openedSave?.raw,bookId,unit,puzzles.length);
 if(target.kind==='unavailable')entryUnavailable=true;
 else{
   const previous=window.history?.state?.wordQuestEntry;
   if(previous?.bookId===bookId&&previous?.unit===unit&&Number.isInteger(previous.index)&&previous.index>=0&&
      previous.index<puzzles.length&&previous.index<=target.unlocked&&entryTabs.includes(previous.tab)){
     // A refresh stays on the opened question or view, even before a save.
     state.current=previous.index;state.tab=previous.tab;
   }else if(requestedEntry==='map'||target.kind==='complete')state.tab='map';
   else {state.current=target.index;state.tab='play';}
 }
}
function rememberEntryView(){
 if(!hasEntry||entryUnavailable||!window.history?.replaceState)return;
 const prior=window.history.state, saved=prior?.wordQuestEntry;
 if(saved?.bookId===bookId&&saved?.unit===unit&&saved.index===state.current&&saved.tab===state.tab)return;
 try{window.history.replaceState({...prior,wordQuestEntry:{bookId,unit,index:state.current,tab:state.tab}},'');}
 catch(_){/* No persistent progress write for a navigation hint. */}
}
// Stable per-mission shuffle: hints and translation redraws never move options.
function optionOrder(p,index){
 const indices=p.options.map((_,i)=>i);
 const uNum=typeof unit==='number'?unit:Array.from(String(unit)).reduce((a,c)=>a*31+c.charCodeAt(0),7);
 let seed=(((uNum*73856093)^((index+1)*19349663))>>>0)||1;
 for(let i=indices.length-1;i>0;i--){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const j=(seed>>>0)%(i+1);
  [indices[i],indices[j]]=[indices[j],indices[i]];
 }
 return indices;
}
const freshAttempt=()=>({hint:0,tries:0,feedback:'',selected:[],wrongChoices:[],
 answer:false,practice:false,revealedSolution:false,revealed:{},query:'',mode:'all'});
let rt=freshAttempt();
function syncDraft(n){
 if(state.completed[n]!==undefined||rt.practice)return;
 const d=state.drafts[n];
 if(!d)return;
 rt.tries=Math.max(rt.tries,d.tries);
 rt.hint=Math.max(rt.hint,d.hint);
 for(const c of d.wrongChoices)if(!rt.wrongChoices.includes(c))rt.wrongChoices.push(c);
 if(!rt.feedback&&d.feedback)rt.feedback=d.feedback;
}
syncDraft(state.current);
const $=document.getElementById('root');
let activeSave=null,saveWarning='',choiceTurn=0;
function store(...fields){
 const {raw,record,data}=activeSave;
 const desired={...data};
 for(const key of fields)desired[key]=state[key];
 const next=buildStoredRecord(record,desired);
 // Also detect a non-cooperating write before replacing the record.
 if(localStorage.getItem(KEY)!==raw)throw new Error('Unit save changed');
 localStorage.setItem(KEY,JSON.stringify(next));
 return true;
}
const preferenceActions=['view','jump','zh','next'];
function storePreferences(...fields){
 if(activeSave){
   try{store(...fields);return}catch(_e){/* Preferences are optional. */}
 }
 saveWarning='Preferences not saved. You can keep browsing in this tab. / 设置未保存，仍可在本标签页浏览。';
}
function progressReduced(fresh){
 return fresh.unlocked<state.unlocked||
  Object.keys(state.completed).some(key=>fresh.completed[key]!==state.completed[key])||
  Object.keys(state.mistakes).some(key=>(fresh.mistakes[key]||0)<state.mistakes[key]);
}
function applyLatestProgress(fresh){
 const reset=progressReduced(fresh);
 for(const field of progressFields)state[field]=fresh[field];
 if(reset||state.current>state.unlocked){
   state.current=Math.min(fresh.current,fresh.unlocked);
   if(state.tab==='results')state.tab='play';
   rt=freshAttempt();
 }
 syncDraft(state.current);
 return reset;
}
function saveAction(button,perform,confirmedRecord){
 const action=button.dataset.action;
 const answerAction=['choose','check','reveal'].includes(action);
 const preferenceOnly=preferenceActions.includes(action);
 // Keep the ordered commands admitted on an unanswered choice through a
 // wrong-feedback redraw. In particular, an already queued departure or clue
 // must run before a later choice, even if its old button was replaced.
 // Executing any such command uses an ordinary draw and ends this turn.
 const admittedTurn=choiceTurn,admittedMission=state.current;
 const carryChoiceCommand=state.tab==='play'&&puzzles[admittedMission].mode==='choice'&&
   !rt.answer&&(rt.practice||state.completed[admittedMission]===undefined)&&
   ['choose','hint','jump','view','zh'].includes(action);
 const isStale=()=>carryChoiceCommand
   ?choiceTurn!==admittedTurn||state.current!==admittedMission||state.tab!=='play'
   :button.isConnected===false;
 const run=()=>{
   if(isStale())return;
   let restoreState={...state},restoreAttempt=copyAttempt();
   try{
     try{activeSave=readSave()}catch(error){
       if(!preferenceOnly)throw error;
       perform();return; // navigation only; durable state cannot be read
     }
     // This tab keeps its place, but all persisted mutations start from
     // current shared progress, never its page-load snapshot.
     const oldMission=state.current;
     const reset=applyLatestProgress(activeSave.data);
     restoreState={...state,completed:{...state.completed},mistakes:{...state.mistakes},drafts:{...state.drafts}};
     restoreAttempt=copyAttempt();
     saveWarning='';
     if(action==='restart'&&activeSave.raw!==confirmedRecord){
       saveWarning='Progress changed. Check the latest progress before resetting. / 进度已变化，请核对后再重置。';
       draw();return;
     }
     if((answerAction||(carryChoiceCommand&&action==='hint'))&&
        (reset||oldMission!==state.current||state.completed[state.current]!==undefined)){
       draw();return;
     }
     // A peer reset may leave a queued destination locked. Refresh instead
     // of leaving controls from the obsolete mission attached.
     if(reset&&carryChoiceCommand&&action==='jump'&&Number(button.dataset.n)>state.unlocked){
       draw();return;
     }
     perform();
   }catch(_e){
     state=restoreState;
     rt=restoreAttempt;
     saveWarning='Could not save. Try again. / 未保存，请重试。';
     draw();
   }finally{activeSave=null;}
 };
 const locks=window.navigator?.locks;
 // Supported browsers serialize read/mutate/write across tabs. Older
 // browsers still re-read synchronously and never write a cached snapshot.
 if(locks?.request){
   locks.request('wordquest-unit-progress',{mode:'exclusive'},run).catch(()=>{
     if(isStale())return;
     if(preferenceOnly){perform();return;}
     saveWarning='Could not access saved progress. Reload and try again. / 无法读取进度，请刷新重试。';
     draw();
   });
 }else run();
}
function copyAttempt(){
 return {...rt,selected:[...rt.selected],wrongChoices:[...rt.wrongChoices],revealed:{...rt.revealed}};
}
function completeCount(){return Object.keys(state.completed).length}
function progress(){return Math.round(100*completeCount()/puzzles.length)}
function wordText(en,zh,id){
 const visible=state.zh||rt.revealed[id];
 const english=`<div class="spoken-english"><div class="en" lang="en">${esc(en)}</div>${sentenceSpeak(en)}</div>`;
 return english+(zh?(visible?`<div class="cn" lang="zh-CN" data-solution-translation="${esc(id)}">${esc(zh)}</div>`:
   `<button class="tr" data-action="translate" data-id="${esc(id)}">译 · 查看中文</button>`):'');
}
function header(){return window.WordQuestShell.header({
  bookId,bookLabel:book?.shortTitle||'',
  unit:typeof unit==='number'?unit:0,
  unitLabel:typeof unit==='number'?('U'+unit):String(unit).toUpperCase(),
  active:state.tab,chinese:first&&state.zh
})}
function hero(){const uTitle=typeof unit==='number'?('UNIT '+unit):String(unit).toUpperCase();const bTitle=bookId==='g7a'?'Shanghai Five-Four System · Grade 7':(book?.title||bookId);return `<section class="hero"><div class="mobile-summary"><div class="mobile-summary-head"><div class="mobile-summary-text"><div class="mobile-summary-kicker">${esc(book?.shortTitle||'GRADE 7')} · ${esc(uTitle)}</div><div class="mobile-summary-title">${esc(info.title)}</div></div><span class="mobile-summary-xp">${esc(typeof unit==='number'?'Unit '+unit:uTitle)}</span></div><div class="mobile-summary-progress"><div class="mobile-summary-track" role="progressbar" aria-label="Completed missions" aria-valuemin="0" aria-valuemax="${puzzles.length}" aria-valuenow="${completeCount()}"><div class="mobile-summary-fill" style="width:${progress()}%"></div></div><span class="mobile-summary-count">${completeCount()} / ${puzzles.length}</span></div></div><div class="kicker">${esc(bTitle)} · ${esc(typeof unit==='number'?'Unit '+unit:uTitle)}</div><h1>${esc(info.title)}</h1><div class="subtitle">${esc(info.tagline)}</div><p>${esc(info.focus)}</p>${state.zh?`<p style="font-size:12px">${esc(info.focusZh)}</p>`:''}<div class="stats"><div class="stat"><span>Missions</span>${completeCount()} / ${puzzles.length}</div><div class="stat"><span>Progress</span>${progress()}%</div><div class="stat"><span>Word Vault</span>${glossary.length} textbook entries</div></div></section>`}
function side(){let start=Math.max(0,Math.min(puzzles.length-8,state.current-3));const chapters=Array.isArray(info.chapters)?info.chapters:[];return `<aside class="sidebar"><section class="panel sidepad"><h3>Your progress · 学习进度</h3><div class="progressbar"><div style="width:${progress()}%"></div></div><div class="progress-row">${completeCount()} / ${puzzles.length} missions finished · ${progress()}%</div><div class="divider"></div><div class="list">${puzzles.slice(start,start+8).map((p,j)=>{const n=start+j;return `<button class="mission-link ${state.current===n?'current':''}" ${n>state.unlocked?'disabled':''} data-action="jump" data-n="${n}"><span>${state.completed[n]!==undefined?'✓':n>state.unlocked?'🔒':'▶'}</span><strong>${esc(p.title)}</strong><small>${n+1}</small></button>`}).join('')}</div><p class="sidefoot">You can replay any unlocked mission. Each unit saves progress independently in this browser.</p>${chapters.length?`<div class="divider"></div><h3>Inventor's Lab · Chapters</h3><div class="list">${chapters.map(ch=>{
 const indexes=puzzles.map((p,i)=>p.chapter===ch.id?i:-1).filter(i=>i>=0);
 const done=indexes.filter(i=>state.completed[i]!==undefined).length;
 const initial=indexes[0];
 return `<button class="mission-link" data-action="jump" data-n="${initial}" ${initial>state.unlocked?'disabled':''}>
 <span>${ch.icon}</span><strong>${esc(ch.id+' · '+ch.name)}</strong><small>${done}/${indexes.length}</small></button>`;
}).join('')}</div>`:''}</section><section class="panel sidepad"><h3>Learning controls · 学习设置</h3><button class="btn ${state.zh?'':'ghost'} small" data-action="zh">${state.zh?'🇨🇳 中文辅助 ON':'🇬🇧 中文辅助 OFF'}</button><p class="sidefoot">English first. Chinese is available for the story, question, hints and explanation. Answers stay in English.</p><div class="divider"></div><details class="guide"><summary>Word Origin Language Guide</summary><p><b>can be traced back to</b><span>可追溯到 · historical evidence</span></p><p><b>entered English through</b><span>经由……传入英语 · borrowing route</span></p><p><b>formed from</b><span>由……构成 · word formation</span></p><p><b>shares a common origin with</b><span>与……同源 · related etymology</span></p></details></section></aside>`}
function choices(p){return `<div class="options" role="group" aria-label="Answer choices">${optionOrder(p,state.current).map((i,position)=>`<button class="option ${rt.answer&&i===p.answer?'correct':rt.wrongChoices.includes(i)?'wrong':''}" data-action="choose" data-n="${i}" ${rt.answer||rt.tries>=3||rt.wrongChoices.includes(i)?'disabled':''}><span class="choice-letter">${'ABCDEF'[position]}</span><span>${esc(p.options[i])}</span></button>`).join('')}</div>`}
function emptyBuildMessage(){
  return 'Select word parts before checking.'+(state.zh?'<div lang="zh-CN">请先选择词块，再检查答案。</div>':'');
}
function build(p){return `<div><div class="board" aria-label="Selected word parts">${rt.selected.length?rt.selected.map((i,j)=>`<button class="answer-token" data-action="remove" data-n="${j}" title="Remove this part">${esc(p.parts[i])} ×</button>`).join(''):'<span class="empty">Tap word parts in order / 按顺序点击词块</span>'}</div><div class="tokens">${p.parts.map((part,i)=>`<button class="token ${rt.selected.includes(i)?'selected':''}" data-action="part" data-n="${i}" ${rt.answer||rt.tries>=3||rt.selected.includes(i)?'disabled':''}>${esc(part)}</button>`).join('')}</div><div class="actions"><button class="btn" data-action="check" ${rt.answer||rt.tries>=3?'disabled':''}>Check the word</button><button class="btn ghost" data-action="clear" ${rt.answer?'disabled':''}>Clear</button></div><div class="build-prompt ${rt.feedback==='empty'?'warn':''}" role="status">${rt.feedback==='empty'?emptyBuildMessage():''}</div></div>`}
function solved(p){
 // A completed card stores an outcome, not a history of attempts. A fresh
 // page's zeroed counters are not evidence of independent recall.
 const historical=!rt.answer;
 const outcome=state.completed[state.current];
 const revealed=historical?outcome==='revealed':rt.revealedSolution;
 const unknown=historical&&outcome==='unknown';
 const actions=`<div class="actions"><button class="btn" data-action="next">${state.current===puzzles.length-1?'See my results':'Next mission →'}</button><button class="btn ghost" data-action="replay">Replay</button></div>`;
 const attemptNote=(!historical&&!rt.practice&&!revealed)
  ?`<p class="attempt-summary">${rt.tries===0&&rt.hint===0
     ?'First try, no clues'+(state.zh?' · <span lang="zh-CN">一次通过，未使用提示</span>':'')
     :`${rt.tries} ${rt.tries===1?'wrong try':'wrong tries'} · ${rt.hint} ${rt.hint===1?'clue':'clues'} used`+
      (state.zh?` · <span lang="zh-CN">答错 ${rt.tries} 次，使用 ${rt.hint} 次提示</span>`:'')}</p>`:'';
 return `<div class="feedback"><div role="status"><h3 tabindex="-1">${rt.practice?'✓ Practice complete':revealed?'🔍 Solution unlocked':unknown?'✓ Mission completed':'✓ Discovery unlocked!'}</h3>${attemptNote}${rt.practice?'<p class="practice-note">Practice only — mission progress is unchanged.</p>':''}${revealed&&!rt.practice?`<div class="practice-note reveal-note" role="note">Solution revealed. Tap Replay to try it on your own.${state.zh?'<div class="cn" lang="zh-CN" style="border:0;padding-left:0">已查看答案。点击 Replay 可以自己再试一次。</div>':''}</div>`:''}<p class="explanation"><strong>${esc(p.word)}</strong> · ${revealed?'Learn from this example.':historical?'Review this discovery.':'Nice reasoning.'}</p></div>
 ${actions}
 <details class="solution-details"><summary>Full explanation${state.zh?' · 完整解析':''}</summary>
 <div class="label">Explanation · 答题解释</div>${wordText(p.explain,p.explainZh,'exp')}<div class="storynote"><div class="note-title">✧ ${esc(p.tag.toUpperCase())} · HOW IT WORKS</div>${wordText(p.connection,p.connectionZh,'connection')}</div>
 ${first&&p.formation?`<div class="storynote"><div class="note-title">◈ Word Formation</div>${wordText(p.formation,p.formationZh,'formation')}</div>`:''}
 ${first&&p.grammar?`<div class="storynote"><div class="note-title">▣ Grammar in Context</div>${wordText(p.grammar,p.grammarZh,'grammar')}</div>`:''}
 ${first&&p.history?`<div class="storynote word-history"><div class="note-title">✧ Word Discovery · ${esc(p.tag)}</div>
 ${wordText(p.history,p.historyZh,'history')}
 ${p.url&&/^https:\/\/www\.etymonline\.com\//.test(p.url)?`<p><a href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Check on Etymonline ↗</a></p>`:''}</div>`:''}</details></div>`;
}
function choiceDiagnosis(p){
 if(p.mode!=='choice'||!p.distractorFeedback)return '';
 const selected=rt.wrongChoices[rt.wrongChoices.length-1];
 if(!Number.isInteger(selected)||selected===p.answer)return '';
 const option=p.options[selected];
 // Match the canonical option text, never its letter in the shuffled UI.
 if(!Object.hasOwn(p.distractorFeedback,option))return '';
 const feedback=p.distractorFeedback[option];
 if(!feedback?.en)return '';
 return `<div class="distractor-feedback"><div lang="en">${esc(feedback.en)}</div>`+
  (state.zh&&feedback.zh?`<div class="cn" lang="zh-CN">${esc(feedback.zh)}</div>`:'')+'</div>';
}
function play(){const p=puzzles[state.current],n=state.current;const passed=state.completed[n]!==undefined;const answerVisible=rt.answer||(passed&&!rt.practice);return `<section class="panel pad"><div class="stage-title"><div class="eyebrow">MISSION ${n+1} / ${puzzles.length}</div><span class="pill">${first?esc((p.chapter?'CHAPTER '+p.chapter+' · ':'')+info.theme):esc(info.theme)}</span></div><h2 class="mission-title">${esc(p.title)}</h2>${state.zh?`<div class="cn-title" lang="zh-CN">${esc(p.titleZh)}</div>`:''}${rt.practice?'<div class="practice-note" role="status">Practice mode · You can try this mission again. Your completion record is safe.</div>':''}<div class="story">${first&&p.icon&&(!p.iconAfterAnswer||answerVisible)?`<span class="mission-emoji" aria-hidden="true">${p.icon}</span>`:''}<div class="label">YOUR MISSION ${state.zh?'· 任务背景':''}</div>${wordText(p.scene,p.sceneZh,'scene')}</div><div style="margin-top:19px"><div class="label">YOUR QUESTION ${state.zh?'· 任务问题':''}</div><div class="question">${wordText(p.question,p.questionZh,'question')}</div></div>${!answerVisible?(p.mode==='build'?build(p):choices(p)):''}${rt.feedback==='wrong'&&!answerVisible?`<div class="warn attempt-warning" role="status">${rt.tries>=3?'Three tries used. Reveal the answer to learn from it.':'Not quite. Try again or use a clue.'}${state.zh?'<div class="cn" style="border:0;padding-left:0">答案还不对。可以使用提示；尝试三次后可查看正确解法。</div>':''}${choiceDiagnosis(p)}</div>`:''}${!answerVisible?`<div class="actions"><button class="btn alt" data-action="hint" ${rt.hint>=2?'disabled':''}>💡 ${rt.hint===0?'Give me a clue':rt.hint===1?'Another clue':'Clues unlocked'}</button>${rt.tries>=3?'<button class="btn" data-action="reveal">Reveal solution</button>':''}</div>${rt.hint?`<div class="hints"><div class="label">CLUE ${rt.hint}</div>${wordText(p.hints[rt.hint-1],p.hintsZh[rt.hint-1],'hint')}</div>`:''}`:solved(p)}<div class="divider"></div><div class="actions"><button class="btn ghost small" data-action="view" data-view="map">🗺️ All missions</button><button class="btn ghost small" data-action="zh">${state.zh?'中文辅助 ON':'中文辅助 OFF'}</button></div></section>`}
function map(){
  const tiles=items=>`<div class="mapgrid" style="margin-top:16px">${items.map(([p,i])=>`<button class="maptile ${state.current===i?'current':''}" data-action="jump" data-n="${i}" ${i>state.unlocked?'disabled':''}><span class="pill">${state.completed[i]!==undefined?'✓ Completed':i>state.unlocked?'🔒 Locked':'▶ Available'} · ${i+1}</span><b>${p.icon&&(!p.iconAfterAnswer||state.completed[i]!==undefined)?p.icon+' ':''}${esc(p.title)}</b><small>${state.completed[i]!==undefined?esc(p.word):'Solve to reveal'}</small></button>`).join('')}</div>`;
  const items=puzzles.map((p,i)=>[p,i]);
  const chapters=Array.isArray(info.chapters)?info.chapters:[];
  const groups=chapters.length?chapters.map(ch=>`<section aria-label="Chapter ${esc(ch.id)}"><h3 class="chapter-heading">${ch.icon} Chapter ${esc(ch.id)} · ${esc(ch.name)}</h3>${tiles(items.filter(([p])=>p.chapter===ch.id))}</section>`).join(''):tiles(items);
  return `<section class="panel pad"><div class="row"><h2 style="margin:0">Mission map · 闯关地图</h2><span class="pill">${completeCount()}/${puzzles.length}</span></div><p class="footnote">Solve missions in order. Finished missions can be replayed. / 按顺序通关，已完成的任务可以重玩。</p>${groups}<div class="divider"></div><button class="btn ghost" data-action="restart">Restart this unit / 重置本单元</button></section>`;
}
const vaultKey=value=>String(value).normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
// Unit 1 uses two mission phrases for shorter textbook headwords.
const vaultAliases=new Map([['windsurfing','windsurf'],['traffic light','traffic']]);
function vaultEntries(){
  const attempted=index=>Object.hasOwn(state.completed||{},index)&&validOutcome(state.completed[index]);
  if(puzzles.every((_,index)=>attempted(index)))return glossary;
  const words=new Map();
  puzzles.forEach((mission,index)=>{
    const target=vaultKey(mission.word);
    const key=first?(vaultAliases.get(target)??target):target;
    words.set(key,(words.get(key)??true)&&attempted(index));
  });
  return glossary.filter(([word])=>words.get(vaultKey(word))===true);
}
// Search only: aliases can match an existing unlocked Unit 1 card, never unlock it.
const vaultSearchAliases=new Map([['camping','camp']]);
function vaultCards(entries,query){
  const q=vaultKey(query),alias=first?vaultSearchAliases.get(q):undefined;
  const matches=entries.filter(([word,meaning])=>!q||vaultKey(`${word} ${meaning}`).includes(q)||vaultKey(word)===alias);
  return matches.map(([word,meaning])=>`<div class="vword"><div class="vault-pron-row"><b lang="en">${esc(word)}</b>${vaultSpeak(word)}</div><small lang="zh-CN">${esc(meaning)}</small></div>`).join('')||
    (entries.length?'<p>No matches among unlocked words. / 已解锁的词汇中没有匹配项。</p>':'<p>Play a mission to start unlocking words. / 完成关卡，开始解锁词汇。</p>');
}
function vault(){
  const entries=vaultEntries(), locked=glossary.length-entries.length;
  return `<section class="panel pad"><div class="row"><h2 style="margin:0">Word Vault · Unit ${unit}</h2><span class="pill">${entries.length} unlocked · ${glossary.length} entries</span></div><p class="footnote"><span lang="en">Mission words unlock after their missions. Extra words unlock after the unit.</span> <span lang="zh-CN">完成对应关卡可解锁词汇；完成本单元后可查看补充词汇。</span></p>${locked?`<p class="footnote">${locked} locked / ${locked} 个未解锁</p>`:''}<input type="search" class="search" id="search" placeholder="Search unlocked words or Chinese meanings..." value="${esc(rt.query)}" aria-label="Search unlocked vocabulary" aria-controls="vault-results"><div class="vaultgrid" id="vault-results" aria-live="polite">${vaultCards(entries,rt.query)}</div></section>`;
}
function results(){const missed=Object.keys(state.mistakes).map(Number).filter(x=>state.mistakes[x]>0);return `<section class="panel pad"><div class="success-banner"><div style="font-size:57px">🏆</div><div class="eyebrow">UNIT ${unit} COMPLETE</div><h2>You're a Word Explorer!</h2><p>${puzzles.length} missions completed. / 本单元 ${puzzles.length} 关完成。</p><div class="stats" style="justify-content:center"><div class="pill">✓ ${completeCount()} completed</div><div class="pill">📖 ${glossary.length} textbook terms</div></div></div><div class="divider"></div><h3>Words to revisit · 值得复习</h3>${missed.length?`<div class="recap">${missed.map(n=>`<button class="btn ghost small" data-action="jump" data-n="${n}">${esc(puzzles[n].word)} ↺</button>`).join('')}</div>`:'<p class="footnote">No mistakes recorded. Try again with fewer clues!</p>'}<div class="actions">${missed.length?'<a class="btn alt" href="review.html?mode=mistakes&amp;auto=1">↺ Review my mistakes</a>':''}<a class="btn" href="index.html">Explore other units</a><button class="btn alt" data-action="view" data-view="map">Replay missions</button><button class="btn ghost" data-action="view" data-view="vault">Open vocabulary</button></div></section>`}
function draw(sameChoiceTurn=false){
 if(!sameChoiceTurn)choiceTurn++;
 document.title='Word Quest · Unit '+unit+' · '+info.title;
 if(entryUnavailable){
   $.innerHTML='<main class="container wq-page">'+window.WordQuestShell.header({home:true,unit})+
     '<section class="panel pad" role="alert"><h2 id="entry-unavailable">Check saved progress · 核对存档</h2>'+
     '<p>We could not verify which mission is unlocked. Your saved progress was not changed. '+
     '<span lang="zh-CN">无法核对已解锁关卡，存档未被改动。</span></p>'+
     '<a class="btn" href="index.html#cards">Choose a unit <span lang="zh-CN">选择单元</span></a></section>'+
     window.WordQuestShell.footer()+'</main>';
   return;
 }
 rememberEntryView();
 $.innerHTML=`<main class="container wq-page">${header()}${hero()}${saveWarning?'<p class="warn" role="alert">'+saveWarning+'</p>':''}<div class="main-grid"><div>${state.tab==='vault'?vault():state.tab==='map'?map():state.tab==='results'?results():play()}</div>${side()}</div>${window.WordQuestShell.footer()}</main>`;
 if(state.tab==='vault'){const input=$.querySelector('#search');input.addEventListener('input',()=>{rt.query=input.value;$.querySelector('#vault-results').innerHTML=vaultCards(vaultEntries(),rt.query);});}
}
function mark(revealed=false){
 const n=state.current;
 const firstCompletion=!rt.practice&&state.completed[n]===undefined;
 if(firstCompletion){
   state.completed[n]=revealed?'revealed':'solved';
   state.unlocked=Math.max(state.unlocked,n+1);
   delete state.drafts[n];
 }
 rt.answer=true;
 rt.revealedSolution=Boolean(revealed);
 if(!rt.practice){
   const saved=firstCompletion&&store(...progressFields);
   // Only a NEW original completion seeds FSRS. Replay and revisits do not
   // create extra ratings or change original completion status / mistakes.
   if(saved&&firstCompletion&&window.WordQuestReviewMemory){
     try{
       window.WordQuestReviewMemory.seedFirstCompletion(localStorage,{
         bookId,unit,index:n,id:puzzles[n].missionId,word:puzzles[n].word,outcome:state.completed[n],
         misses:state.mistakes[n]||0,finished:true,correct:!revealed,
         revealed:Boolean(revealed),wrongCount:rt.tries,hintsUsed:rt.hint
       },new Date());
     }catch(_e){/* game completion must never depend on optional review data */}
   }
 }
 draw();
 // The answered control was removed by draw(). Announce its result, then let
 // Tab reach Next. If the summary is off-screen, reveal it without a long scroll.
 const result=$.querySelector('.feedback h3');
 const next=$.querySelector('.feedback [data-action="next"]');
 result?.focus?.({preventScroll:true});
 window.requestAnimationFrame?.(()=>{
   if(!result?.isConnected||!next?.isConnected||document.activeElement!==result)return;
   const viewport=window.visualViewport;
   const top=viewport?.offsetTop??0, bottom=top+(viewport?.height??window.innerHeight);
   // Measure after the new result has participated in layout and scroll
   // anchoring; fractional CSS pixels still count as outside the viewport.
   if(result.getBoundingClientRect().top<top||next.getBoundingClientRect().bottom>bottom){
     result.scrollIntoView({block:'start',behavior:'instant'});
   }
 });
}
function wrong(){
 rt.feedback='wrong';
 rt.tries++;
 if(!rt.practice){
   state.mistakes[state.current]=(state.mistakes[state.current]||0)+1;
   state.drafts[state.current]={tries:rt.tries,hint:rt.hint,wrongChoices:[...rt.wrongChoices],feedback:'wrong'};
 }
 rt.selected=[];
 if(!rt.practice)store('mistakes','drafts');
 drawChoiceFeedback(true);
}
function drawChoiceFeedback(keepTurn){
 const isChoice=puzzles[state.current].mode==='choice';
 const focused=isChoice?document.activeElement:null;
 const focusIndex=focused?.dataset?.action==='choose'?Number(focused.dataset.n):null;
 draw(isChoice&&keepTurn);
 if(Number.isInteger(focusIndex)){
   const stillAvailable=$.querySelector('.options [data-action="choose"][data-n="'+focusIndex+'"]:not(:disabled)');
   if(stillAvailable)stillAvailable.focus({preventScroll:true});
   else{
     // Keep the keyboard near the feedback; do not choose a new answer for the learner.
     const feedback=$.querySelector('.attempt-warning');
     if(feedback){feedback.tabIndex=-1;feedback.focus({preventScroll:true});}
   }
 }
}
function go(n){if(n>state.unlocked||n<0||n>=puzzles.length)return;state.current=n;state.tab='play';rt=freshAttempt();syncDraft(n);storePreferences('current','tab');draw();window.scrollTo({top:0,behavior:'smooth'})}
function revealTranslation(button){
 const {id}=button.dataset;
 const inSolution=Boolean(button.closest('.solution-details'));
 rt.revealed[id]=!rt.revealed[id];
 draw();
 if(!inSolution)return;
 const detail=$.querySelector('.solution-details');
 detail.open=true;
 // Re-rendering translation must not collapse the explanation or lose the
 // learner's place. Focus its newly displayed line if the old button is gone.
 const copy=Array.from(detail.querySelectorAll('[data-solution-translation]'))
  .find(line=>line.dataset.solutionTranslation===id);
 if(copy){
   copy.tabIndex=-1;
   copy.focus();
 }
}
function handleClick(b){const a=b.dataset.action,p=puzzles[state.current],n=Number(b.dataset.n);switch(a){case'view':state.tab=b.dataset.view;storePreferences('tab');draw();break;case'jump':go(n);break;case'zh':state.zh=!state.zh;storePreferences('zh');draw();break;case'translate':revealTranslation(b);break;case'hint':rt.hint=Math.min(2,rt.hint+1);if(!rt.practice&&state.completed[state.current]===undefined){state.drafts[state.current]={tries:rt.tries,hint:rt.hint,wrongChoices:[...rt.wrongChoices],feedback:rt.feedback};storePreferences('drafts');}drawChoiceFeedback(false);break;case'choose':if(rt.answer||rt.tries>=3||!Number.isInteger(n)||n<0||n>=p.options.length||rt.wrongChoices.includes(n))break;if(n===p.answer)mark();else{rt.wrongChoices.push(n);wrong();}break;case'part':if(!rt.selected.includes(n)){rt.feedback='';rt.selected.push(n);}draw();break;case'remove':rt.selected.splice(n,1);draw();break;case'clear':rt.selected=[];draw();break;case'check':{if(p.mode!=='build'||rt.answer||rt.tries>=3)break;
 if(!rt.selected.length){
   rt.feedback='empty';
   $.querySelector('.attempt-warning')?.remove();
   const prompt=$.querySelector('.build-prompt');
   prompt.classList.add('warn');
   prompt.innerHTML=emptyBuildMessage();
   break;
 }
 const parts=rt.selected.map(i=>p.parts[i]);
 const valid=p.answerParts?JSON.stringify(parts)===JSON.stringify(p.answerParts):
 parts.join('').replace(/\s+/g,'').toLowerCase()===p.word.replace(/\s+/g,'').toLowerCase();
 if(valid)mark();else wrong();break;}case'reveal':if(!rt.answer&&rt.tries>=3)mark(true);break;case'next':if(state.current>=puzzles.length-1){state.tab='results';storePreferences('tab');draw();window.scrollTo({top:0,behavior:'smooth'})}else go(state.current+1);break;case'replay':if(state.completed[state.current]!==undefined){
 rt={...rt,hint:0,tries:0,feedback:'',selected:[],wrongChoices:[],answer:false,practice:true,revealedSolution:false,revealed:{}};
 draw();
}break;case'restart':state=defaults();rt=freshAttempt();store(...Object.keys(state));draw();break;}}
$.addEventListener('click',ev=>{
 const button=ev.target.closest('[data-action]');
 if(!button)return;
 const action=button.dataset.action;
 const answerAction=['choose','check','reveal'].includes(action);
 const saves=preferenceActions.includes(action)||
  (action==='hint'&&!rt.practice&&state.completed[state.current]===undefined)||
  (answerAction&&!rt.practice&&(action!=='check'||rt.selected.length));
 if(action==='restart'){
   // Confirm during the click, not inside an asynchronous lock callback.
   let expected;
   try{expected=localStorage.getItem(KEY)}catch(_e){
     saveWarning='Could not access saved progress. Reload and try again. / 无法读取进度，请刷新重试。';
     draw();return;
   }
   if(window.confirm('Clear progress for '+(bookId==='g7a'?'Unit '+unit:(book?.shortTitle||bookId)+' '+String(unit).toUpperCase())+'? / 确定重置本单元进度？'))
     saveAction(button,()=>handleClick(button),expected);
 }else if(saves)saveAction(button,()=>handleClick(button));
 else handleClick(button);
 if(state.tab==='play'&&['choose','check','reveal','hint','jump','replay','next','view'].includes(action)){
  shell.setActiveBook?.(bookId,{includeSynthetic:bookId==='synthetic-b'});
 }
});
if(!entryUnavailable&&state.tab==='play'){
 shell.setActiveBook?.(bookId,{includeSynthetic:bookId==='synthetic-b'});
}
draw();
if(hasEntry){
 const heading=$.querySelector(entryUnavailable?'#entry-unavailable':state.tab==='play'?'.mission-title':'.main-grid h2');
 heading?.setAttribute('tabindex','-1');
 heading?.focus({preventScroll:true});
}
})();
