/* Word Quest v1.6 — student review UI.
 * Browser-local questions reused from the original six-unit content.
 * All review results go to wordquest_review_v1 only.
 */
(function(){
 'use strict';
 const core=window.WordQuestReviewCore, memory=window.WordQuestReviewMemory;
 const data=window.WordQuestReviewData, shell=window.WordQuestShell;
 const node=document.getElementById('review-root');
 if(!core||!memory||!data||!shell||!node)throw Error('Review dependencies missing');
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({
   '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
 })[c]);
 const all=data.candidates(localStorage),byId=new Map(all.map(x=>[x.id,x]));
 const args=new URLSearchParams(window.location.search);
 let mode=args.get('mode')==='mistakes'?'mistakes':'today';
 let stage='overview',currentId=null,zh=false,error='',rt=attempt();
 function attempt(){return {tries:0,feedback:'',hint:0,selected:[],wrongChoices:[],revealed:{},
   answer:false,result:null,busy:false};}
 function state(){return memory.read(localStorage);}
 function session(reviewState){
   return mode==='today'?reviewState.session:reviewState.mistakesSession;
 }
 function allowedSession(s){
   return s && s.kind===mode && Array.isArray(s.ids) &&
     Number.isInteger(s.cursor) && s.cursor>=0 && s.cursor<=s.ids.length;
 }
 function todaySession(s){
   return core.makeDailySession({candidates:all,cards:s.cards,wordDays:s.wordDays,now:new Date(),
     previous:s.session});
 }
 function summaryStats(s){
   if(!data.contentReady()){
     const remembered=Object.values(s.cards).filter(card=>card&&card.remembered).length;
     return {remembered,today:'—',mistakes:'—'};
   }
   const eligible=new Set(all.map(c=>c.id));
   const remembered=Object.entries(s.cards).filter(([id,card])=>
     eligible.has(id)&&card&&card.remembered).length;
   return {remembered,today:todaySession(s).ids.length-
     todaySession(s).cursor, mistakes:data.missed(all).length};
 }
 function wordText(en,cn,id){
   const spoken=esc(en||'');
   return `<div class="spoken-english"><div class="en" lang="en">`+spoken+
     `</div><button type="button" class="speak-sentence" data-speak-sentence="`+
     spoken+`" aria-label="Listen to English" aria-pressed="false">🔊</button></div>`+
     (!cn?'':(zh||rt.revealed[id]
       ?`<div class="cn" lang="zh-CN">`+esc(cn)+`</div>`
       :`<button class="tr" data-action="translate" data-id="`+esc(id)+
         `">译 · 查看中文</button>`));
 }
 function order(p){
   const list=p.options.map((_,i)=>i);
   const uNum=typeof p.unit==='number'?p.unit:Array.from(String(p.unit)).reduce((a,c)=>a*31+c.charCodeAt(0),7);
   let seed=(((uNum*73856093)^((p.index+1)*19349663))>>>0)||1;
   for(let i=list.length-1;i>0;i--){
     seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
     const j=(seed>>>0)%(i+1);
     [list[i],list[j]]=[list[j],list[i]];
   }
   return list;
 }
 function options(p){
   return `<div class="options" role="group" aria-label="Answer choices">`+
     order(p).map((i,n)=>`<button type="button" class="option `+
       (rt.wrongChoices.includes(i)?'wrong':'')+
       `" data-action="choose" data-n="`+i+`" `+
       (rt.tries>=3||rt.wrongChoices.includes(i)?'disabled':'')+
       `><span class="choice-letter">`+'ABCDEF'[n]+
       `</span><span>`+esc(p.options[i])+`</span></button>`).join('')+
     `</div>`;
 }
 function emptyBuildMessage(){
   return 'Select word parts before checking.'+(zh?'<div lang="zh-CN">请先选择词块，再检查答案。</div>':'');
 }
 function build(p){
   const selected=rt.selected.map((idx,n)=>
     `<button type="button" class="answer-token" data-action="remove" data-n="`+
     n+`">`+esc(p.parts[idx])+` ×</button>`).join('');
   const parts=p.parts.map((part,i)=>`<button type="button" class="token `+
     (rt.selected.includes(i)?'selected':'')+`" data-action="part" data-n="`+i+
     `" `+(rt.selected.includes(i)||rt.tries>=3?'disabled':'')+`>`+esc(part)+
     `</button>`).join('');
   return `<div><div class="board" aria-label="Selected word parts">`+
     (selected||'<span class="empty">Tap word parts in order / 按顺序点击词块</span>')+
     `</div><div class="tokens">`+parts+`</div><div class="actions">`+
     `<button class="btn" data-action="check" `+(rt.tries>=3?'disabled':'')+
     `>Check the word</button><button class="btn ghost" data-action="clear">Clear</button>`+
     `</div><div class="build-prompt ${rt.feedback==='empty'?'warn':''}" role="status">${rt.feedback==='empty'?emptyBuildMessage():''}</div></div>`;
 }
 function start(which){
   mode=which;error='';rt=attempt();currentId=null;
   if(!data.contentReady()){
     stage='unavailable';draw();return;
   }
   const r=mode==='today'
     ?memory.startToday(localStorage,all,new Date(),{contentReady:true})
     :memory.startMistakes(localStorage,all,new Date(),{contentReady:true});
   if(!r.ok){error='Review progress cannot be saved ('+r.reason+
     '). Your existing mission progress is safe.';stage='overview';}
   else stage='session';
   draw();window.scrollTo({top:0,behavior:'smooth'});
 }
 function missionReturn(onlyReplay=false){
   const plan=shell.navigation?.();
   if(plan?.kind==='review')return '<a class="btn ghost" href="index.html#cards">Choose a unit to replay <span lang="zh-CN">选单元重玩</span></a>';
   if(!onlyReplay&&plan?.kind==='choose'){
     return '<div class="warn"><p role="status">Saved mission progress could not be verified. '+
       '<span lang="zh-CN">无法核对闯关存档。</span></p>'+
       '<a class="btn ghost" href="index.html#cards">Choose a unit <span lang="zh-CN">选择单元</span></a></div>';
   }
   if(!onlyReplay&&plan?.kind==='mission'){
     const target=plan.next;
     const bookPrefix=target.bookId&&target.bookId!=='g7a'?(esc(target.bookId)+' · '):'';
     const unitText=typeof target.unit==='number'?('Unit '+target.unit):esc(String(target.unitId||target.unit).toUpperCase());
     return '<a class="btn ghost" href="'+shell.entryHref(target)+'">Continue · '+bookPrefix+unitText+
       ' · Mission '+(target.index+1)+' <span lang="zh-CN">继续闯关</span></a>';
   }
   return '';
 }
 function unavailableNotice(){
   const missing=data.unavailableUnits?.()||[];
   if(!missing.length)return '';
   return `<div class="warn" role="alert">Content for Unit `+esc(missing.join(', '))+` could not be loaded. `+
     `Review is paused and your saved progress & FSRS data are untouched. `+
     `<span lang="zh-CN">第 `+esc(missing.join('、'))+` 单元内容未能加载，复习已暂停，存档与复习记录未被改动。</span> `+
     `<button type="button" class="btn ghost small" data-action="reload">Retry · 重试</button></div>`;
 }
 function unavailablePanel(){
   const missing=data.unavailableUnits?.()||[];
   return `<section class="panel pad" role="alert"><h2>Unit content unavailable · 教材内容未能加载</h2>`+
     `<p>Textbook content for Unit `+esc(missing.join(', '))+` could not be loaded. No empty Today queue was saved, and your existing progress and FSRS records are safe.</p>`+
     `<p lang="zh-CN">第 `+esc(missing.join('、'))+` 单元教材内容未能加载。本次未保存空复习队列，原有进度与复习记录安全。</p>`+
     `<div class="actions"><button type="button" class="btn" data-action="reload">Retry · 重新加载</button>`+
     `<button type="button" class="btn ghost" data-action="exit">Review overview</button>`+
     `<a class="btn ghost" href="index.html">All units · 返回首页</a></div></section>`;
 }
 function overview(s){
   const stats=summaryStats(s),ready=data.contentReady();
   return `<section class="panel pad review-landing"><h2>Keep your discoveries alive</h2>`+
     unavailableNotice()+
     `<p class="footnote">Your mission progress and review schedule are separate. Each review opens the question again.</p>`+
     `<div class="review-statgrid">`+
     `<div><strong>`+stats.today+`</strong><span>Today's words</span></div>`+
     `<div><strong>`+stats.remembered+`</strong><span>Remembered · 已记住</span></div>`+
     `<div><strong>`+stats.mistakes+`</strong><span>Mistakes · 错题</span></div></div>`+
     `<div class="review-start-grid"><div class="review-start-card"><h3>📅 Today's practice</h3>`+
     `<p>Up to five due words each local day. Unfinished words come first.</p>`+
     `<button class="btn" data-action="begin-today" `+(ready?'':'disabled')+`>`+
     (ready?(stats.today?'Start / Resume · '+stats.today:'View today’s practice'):'Content unavailable')+
     `</button></div>`+
     `<div class="review-start-card"><h3>↺ Review my mistakes</h3>`+
     `<p>Retry completed missions that once had wrong answers. Your mission history stays safe.</p>`+
     `<button class="btn alt" data-action="begin-mistakes" `+(ready?'':'disabled')+`>Review mistakes · `+
     stats.mistakes+`</button></div></div>`+missionReturn(true)+
     `<p class="sidefoot">Remembered means you recalled a word on a later day without a hint and FSRS estimates ≥ 7-day stability. It can change after mistakes.</p>`+
     `</section>`;
 }
 function finished(s){
   const completed=s.results.length;
   const missing=data.unavailableUnits?.()||[];
   const [title,titleZh,detail,detailZh]=completed
     ?['🏆 Review finished','复习已完成',completed+(completed===1?' activity completed.':' activities completed.'),
       '已完成 '+completed+' 项练习。']
     :mode==='today'
       ?(missing.length
         ?['Unit content unavailable','部分单元内容未能加载',
           'Cannot check due words for Unit '+missing.join(', ')+'. Your saved data was not overwritten.',
           '无法核对第 '+missing.join('、')+' 单元的到期词汇，存档未被改动。']
         :['Nothing due today','今天没有待复习的词','You can keep playing missions and return later.',
           '你可以继续闯关，之后再回来复习。'])
       :['No mistakes to review','暂无可复习的错题','Completed missions with mistakes appear here.',
         '答错过的已完成关卡会出现在这里。'];
   return `<section class="panel pad review-finish"><h2>`+title+
     ` · <span lang="zh-CN">`+titleZh+`</span></h2><p>`+detail+
     ` <span lang="zh-CN">`+detailZh+`</span></p>`+
     (completed?`<p class="footnote">Mission history is unchanged. <span lang="zh-CN">闯关记录保持不变。</span></p>`:'')+
     `<div class="actions"><button class="btn" data-action="exit">Review overview</button>`+
     (mode==='today'&&!completed?missionReturn():'')+
     `<a class="btn ghost" href="index.html">All units</a></div></section>`;
 }
 const turnKey=memory.turnKey;
 let pending=false,releasePending=null;
 function warnOnLeave(e){e.preventDefault();e.returnValue='';}
 function setPending(value){
   if(pending===value)return;
   pending=value;
   if(value)window.addEventListener('beforeunload',warnOnLeave);
   else{
     window.removeEventListener('beforeunload',warnOnLeave);
     if(releasePending){releasePending();releasePending=null;}
   }
 }
 function syncDraft(d){
   if(!d||d.id!==currentId)return false;
   const tries=rt.tries,hint=rt.hint,wrongCount=rt.wrongChoices.length;
   rt.tries=Math.max(rt.tries,Number.isInteger(d.tries)?d.tries:0);
   rt.hint=Math.max(rt.hint,Number.isInteger(d.hint)?d.hint:0);
   if(Array.isArray(d.wrongChoices))rt.wrongChoices=[...new Set([...rt.wrongChoices,...d.wrongChoices])];
   return tries!==rt.tries||hint!==rt.hint||wrongCount!==rt.wrongChoices.length;
 }
 function current(s){
   if(!allowedSession(s))return `<section class="panel pad"><h2>No review session</h2>`+
     `<p>Select a practice mode to begin.</p><button class="btn" data-action="exit">Review menu</button></section>`;
   if(s.cursor>=s.ids.length)return finished(s);
   const id=s.ids[s.cursor],p=data.mission(id),candidate=byId.get(id);
   if(!p||!candidate) return `<section class="panel pad"><h2>Content changed</h2>`+
     `<p>Review item is no longer available. Your saved data was not overwritten.</p>`+
     `<button class="btn" data-action="exit">Review overview</button></section>`;
   if(currentId!==id||rt.turn!==turnKey(s)){
     rt=attempt();
     currentId=id;
     if(s.draft&&s.draft.id===id){
       syncDraft(s.draft);
       rt.feedback=s.draft.feedback==='wrong'?'wrong':'';
     }
   }
   rt.turn=turnKey(s);
   return question(p,candidate,s);
 }
 function question(p,c,s){
   const info=`<div class="review-step"><span>`+
     (mode==='today'?"📅 Today's practice":"↺ Review my mistakes")+
     `</span><span>`+(s.cursor+1)+` / `+s.ids.length+
     `</span></div><div class="review-progress"><div style="width:`+
     Math.round(100*s.cursor/s.ids.length)+`%"></div></div>`;
   const clue=rt.hint?`<div class="hints"><div class="label">CLUE `+rt.hint+
     `</div>`+wordText(p.hints[rt.hint-1],p.hintsZh[rt.hint-1],'hint')+
     `</div>`:'';
   const warning=rt.feedback==='wrong'?`<div class="warn attempt-warning" role="status">`+
     (rt.tries>=3?'Three tries used. Reveal the answer to continue.':'Not quite. Try again or use a clue.')+
     `</div>`:'';
   const eyebrowPrefix=p.bookId&&p.bookId!=='g7a'
     ?(esc(String(p.bookTitle||p.bookId).toUpperCase())+' · '+esc(String(p.unit).toUpperCase()))
     :('UNIT '+p.unit);
   return `<section class="panel pad">`+info+
     `<div class="stage-title"><div class="eyebrow">`+eyebrowPrefix+` · MISSION `+
     (p.index+1)+`</div><span class="pill">Review · 复习</span></div>`+
     `<h2 class="mission-title">`+esc(p.title)+`</h2>`+
     (zh&&p.titleZh?`<div class="cn-title" lang="zh-CN">`+esc(p.titleZh)+`</div>`:'')+
     `<div class="story"><div class="label">YOUR MISSION</div>`+
     wordText(p.scene,p.sceneZh,'scene')+`</div>`+
     `<div class="question"><div class="label">YOUR QUESTION</div>`+
     wordText(p.question,p.questionZh,'question')+`</div>`+
     (p.mode==='build'?build(p):options(p))+warning+
     `<div class="actions"><button class="btn alt" data-action="hint" `+
     (rt.hint>=2?'disabled':'')+`>💡 `+
     (rt.hint===0?'Give me a clue':rt.hint===1?'Another clue':'Clues unlocked')+
     `</button>`+
     (rt.tries>=3?`<button class="btn" data-action="reveal">Reveal solution</button>`:'')+
     `</div>`+clue+
     `<div class="divider"></div><div class="actions">`+
     `<button class="btn ghost small" data-action="zh">`+
     (zh?'中文辅助 ON':'中文辅助 OFF')+`</button>`+
     `<button class="btn ghost small" data-action="exit">Save & exit</button>`+
     `</div></section>`;
 }
 function solved(){
   const p=data.mission(currentId),r=rt.result;
   if(!p||!r)return '';
   const notice=r.practiceOnly?
     `<p class="review-note">Same-day retry: practice completed, without an additional FSRS rating.</p>`:
     `<p class="review-note">FSRS result: `+esc(r.rating)+
       `. Next review is scheduled automatically.</p>`;
   const unitHref=!p.bookId||p.bookId==='g7a'
     ?('unit'+p.unit+'.html')
     :('unit.html?book='+encodeURIComponent(p.bookId)+'&unit='+encodeURIComponent(p.unit));
   const unitLabel=!p.bookId||p.bookId==='g7a'
     ?('Unit '+p.unit)
     :(esc(p.bookTitle||p.bookId)+' · '+esc(String(p.unit).toUpperCase()));
   return `<section class="panel pad"><h2>✓ Discovery reviewed</h2>`+
     notice+
     `<h3 class="mission-title">`+esc(p.word)+`</h3>`+
     `<div class="label">Explanation · 解题解释</div>`+
     wordText(p.explain,p.explainZh,'explained')+
     (p.connection?`<div class="storynote"><div class="note-title">HOW IT WORKS</div>`+
       wordText(p.connection,p.connectionZh,'connection')+`</div>`:'')+
     (p.formation?`<div class="storynote"><div class="note-title">Word formation</div>`+
       wordText(p.formation,p.formationZh,'formation')+`</div>`:'')+
     (p.grammar?`<div class="storynote"><div class="note-title">Grammar</div>`+
       wordText(p.grammar,p.grammarZh,'grammar')+`</div>`:'')+
     (p.history?`<div class="storynote"><div class="note-title">Word discovery</div>`+
       wordText(p.history,p.historyZh,'history')+`</div>`:'')+
     `<div class="actions"><button class="btn" data-action="next">Next review →</button>`+
     `<a class="btn ghost" href="`+unitHref+`">`+unitLabel+`</a></div>`+
     `</section>`;
 }
 function draw(){
   const loaded=state();
   const queue=loaded.ok&&session(loaded.state);
   const stale=pending&&loaded.ok&&(!allowedSession(queue)||turnKey(queue)!==rt.turn);
   const body=stale?
     '<section class="panel pad"><p>This review turn has changed. Your unsaved attempt cannot be added to a different turn. <span lang="zh-CN">这道复习题已切换，本页未保存的尝试不会记入另一题。</span></p>'+
     '<button class="btn" data-action="leave-stale">Return without saving · 不保存并返回</button></section>':
     !loaded.ok?
     `<section class="panel pad"><h2>Review storage unavailable</h2><p>`+
     esc(loaded.reason)+`. We will not overwrite it. Existing mission progress is safe.</p>`+
     `<a href="index.html">Return to units</a></section>`:
     stage==='unavailable'?unavailablePanel():
       stage==='overview'?overview(loaded.state):
         stage==='solved'?solved():current(session(loaded.state));
   node.innerHTML=`<main class="container wq-page review-page">`+
     shell.header({home:true})+
     `<section class="review-banner"><span class="eyebrow">WORD QUEST · REVIEW LAB</span>`+
     `<h1>Today's practice · 每日复习</h1><p>Small steps, stronger memory.</p></section>`+
     (error?`<div class="warn" role="alert">`+esc(error)+
       (pending&&!stale?' <button type="button" data-action="retry-draft">Retry save · 重试保存</button>':'')+`</div>`:'')+
     body+shell.footer()+`</main>`;
   document.title='Word Quest · Review';
 }
 function submit(revealed){
   if(rt.answer||rt.busy)return;
   const p=data.mission(currentId),candidate=byId.get(currentId),loaded=state();
   if(!p||!candidate||!loaded.ok){error='Review data unavailable.';draw();return;}
   const s=session(loaded.state);
   if(!allowedSession(s)||turnKey(s)!==rt.turn){error='Session changed in another tab. Reload to continue.';draw();return;}
   rt.busy=true;
   const attemptId=rt.turn;
   const outcome=memory.recordReview(localStorage,{...candidate,finished:true,
     correct:!revealed,revealed,wrongCount:rt.tries,hintsUsed:rt.hint,
     attemptId,expectedTurn:rt.turn,mode},new Date());
   rt.busy=false;
   if(!outcome.ok||!outcome.saved){
     error='Could not save review ('+(outcome.reason||'unknown')+
       '). Nothing was marked complete. Reload if this tab is outdated.';
     draw();return;
   }
   rt.answer=true;rt.result=outcome;stage='solved';error='';draw();
 }
 function checkBuild(p){
   const parts=rt.selected.map(i=>p.parts[i]);
   return p.answerParts?
     JSON.stringify(parts)===JSON.stringify(p.answerParts):
     parts.join('').replace(/\s+/g,'').toLowerCase()===
       p.word.replace(/\s+/g,'').toLowerCase();
 }
 function persistDraft(){
   let result;
   try{result=memory.saveDraft(localStorage,mode,currentId,{tries:rt.tries,hint:rt.hint,
     wrongChoices:[...rt.wrongChoices],feedback:rt.feedback},rt.turn);}catch(_){}
   if(!result?.ok||!result.saved){
     setPending(true);
     error='Attempt not saved. Keep this tab open and retry. This tab has not marked the review complete. 本次尝试未保存，请保留本页并重试，尚未记为完成。';
     return false;
   }
   syncDraft(session(result.state).draft);
   setPending(false);error='';return true;
 }
 function wrong(){
   if(rt.tries>=3)return;
   rt.feedback='wrong';
   rt.tries++;rt.selected=[];persistDraft();draw();
 }
 function handle(b){
   const action=b.dataset.action,idx=Number(b.dataset.n);
   if(action==='reload'){window.location?.reload?.();return;}
   if(action==='leave-stale'&&pending){
     const shared=state(),s=shared.ok&&session(shared.state);
     if(shared.ok&&(!allowedSession(s)||turnKey(s)!==rt.turn)){
       setPending(false);stage='overview';currentId=null;rt=attempt();error='';draw();
     }
     return;
   }
   // Never clear this turn or accept a new answer while its evidence exists only in memory.
   const recoveringDraft=pending;
   if(pending&&!persistDraft()){draw();return;}
   if(action==='retry-draft'){draw();return;}
   if(action==='begin-today'){start('today');return;}
   if(action==='begin-mistakes'){start('mistakes');return;}
   if(action==='exit'){stage='overview';currentId=null;rt=attempt();error='';draw();return;}
   if(action==='next'){stage='session';currentId=null;rt=attempt();draw();return;}
   if(action==='zh'){zh=!zh;draw();return;}
   if(action==='translate'){
     rt.revealed[b.dataset.id]=!rt.revealed[b.dataset.id];draw();return;
   }
   if(stage!=='session'||rt.answer||rt.busy)return;
   const shared=state(), s=shared.ok&&session(shared.state);
   if(!allowedSession(s)||turnKey(s)!==rt.turn){
     error='The review changed in another tab. Check the current question.';
     currentId=null;rt=attempt();draw();return;
   }
   const sharedChanged=syncDraft(s.draft);
   // A previously enabled control may now be exhausted or already tried.
   if((action==='hint'&&rt.hint>=2)||(['choose','check'].includes(action)&&rt.tries>=3)||
      (action==='choose'&&rt.wrongChoices.includes(idx))){draw();return;}
   const p=data.mission(currentId);if(!p)return;
   if(action==='hint'){rt.hint=Math.min(2,rt.hint+1);persistDraft();draw();return;}
   if(action==='choose'){
     if(p.mode!=='choice'||!Number.isInteger(idx)||idx<0||
       idx>=p.options.length||rt.tries>=3||rt.wrongChoices.includes(idx))return;
     if(idx===p.answer)submit(false);
     else {rt.wrongChoices.push(idx);wrong();}
     return;
   }
   if(action==='part'){
     if(p.mode==='build'&&Number.isInteger(idx)&&idx>=0&&idx<p.parts.length&&
       !rt.selected.includes(idx)&&rt.tries<3){rt.feedback='';rt.selected.push(idx);draw();}
     return;
   }
   if(action==='remove'&&Number.isInteger(idx)&&idx>=0&&idx<rt.selected.length){
     rt.selected.splice(idx,1);draw();return;
   }
   if(action==='clear'){
     // An empty board needs no repaint. Keep the current Check control alive
     // for a keyboard/click action already queued on this same review turn.
     if(rt.selected.length||recoveringDraft||sharedChanged){rt.selected=[];draw();}
     return;
   }
   if(action==='check'&&p.mode==='build'&&rt.tries<3){
     if(!rt.selected.length){
       rt.feedback='empty';
       node.querySelector('.attempt-warning')?.remove();
       const prompt=node.querySelector('.build-prompt');
       prompt.classList.add('warn');
       prompt.innerHTML=emptyBuildMessage();
       return;
     }
     if(checkBuild(p))submit(false);else wrong();return;
   }
   if(action==='reveal'&&rt.tries>=3)submit(true);
 }
 function withProgressLock(run){
   if(!navigator.locks?.request){run();return;}
   // Use the mission writer's lock: seeding and reviewing share the same key.
   navigator.locks.request('wordquest-unit-progress',{mode:'exclusive'},async()=>{
     const name=rt.turn&&'wordquest-pending:'+rt.turn;
     if(name&&!pending&&(await navigator.locks.query()).held.some(lock=>lock.name===name)){
       error='Another tab has unsaved attempts on this question. Retry saving there first. 另一标签页有未保存的尝试，请先在那里重试保存。';
       draw();return;
     }
     run();
     // Protect only the affected turn. Other tabs cannot rate it clean while the
     // failed writer is open, but unrelated reviews and mission saves can continue.
     if(pending&&!releasePending){
       await new Promise((ready,reject)=>{
         navigator.locks.request('wordquest-pending:'+rt.turn,()=>new Promise(release=>{
           releasePending=release;ready();
         })).catch(reject);
       });
     }
   }).catch(()=>{
     error='Could not access review progress. Reload and try again.';draw();
   });
 }
 node.addEventListener('click',event=>{
   const b=event.target.closest('[data-action]');if(!b)return;
   withProgressLock(()=>{if(b.isConnected)handle(b);});
 });
 if(args.get('auto')==='1')withProgressLock(()=>start(mode));else draw();
})();
