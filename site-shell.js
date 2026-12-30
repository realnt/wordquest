/* Shared header/footer template and read-only unit registry for homepage, units and review.
   Game engines retain their own state and event handlers. */
(function(root,factory){
  'use strict';
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root&&typeof root==='object')root.WordQuestShell=api;
})(typeof window==='object'?window:(typeof globalThis==='object'?globalThis:this),function(root){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sections=[['play','🎮 Play','游戏'],['map','🗺️ Map','地图'],['vault','📚 Word Vault','词汇库']];
  const UNIT_IDS=Object.freeze([1,2,3,4,5,6]);
  function header({home=false,unit=0,active='play',chinese=false}={}){
    const nav=home
      ?'<a class="wq-navbtn navbtn" href="https://www.etymonline.com/" target="_blank" rel="noopener noreferrer">Etymonline ↗</a>'
      :sections.map(([view,title,zh])=>
          '<button type="button" class="wq-navbtn navbtn nav '+(active===view?'active':'')+
          '" data-action="view" data-view="'+view+'" data-val="'+view+'">'+
          title+(chinese?' · '+zh:'')+'</button>').join('');
    return '<header class="wq-header navline top">'+
      '<a href="index.html" class="wq-brand brand">'+
        '<span class="wq-brand-icon logo brandmark" aria-hidden="true">✦</span>'+
        '<span class="wq-brand-text">WORD QUEST</span>'+
        '<small class="wq-grade">G7A'+(unit?' · U'+esc(unit):'')+'</small>'+
      '</a>'+
      '<a class="wq-today-link" href="review.html?mode=today&amp;auto=1" aria-label="Today’s practice">'+
        '<span class="wq-today-long">📅 Today</span><span class="wq-today-short" aria-hidden="true">📅</span>'+
        '<span class="wq-today-count" data-review-count>0</span></a>'+
      '<nav class="wq-nav tools topnav" aria-label="'+(home?'Resources':'Game navigation')+'">'+nav+'</nav>'+
      '</header>';
  }
  function footer(){
    return '<footer class="wq-footer foot footer">'+
      'Word Quest · 2024 Shanghai five-four-system Grade 7A · Unofficial learning game.'+
      '<span class="wq-footer-extra"> Learning content is original. Progress stays in this browser.</span>'+
      '</footer>';
  }
  // Read-only unit registry & navigation contract shared by Home, unit entries, engine and review.
  function unitKey(unit){
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return '';
    return n===1?'wordquest_g7u1_v1':'wordquest_g7u'+n+'_semester_v1';
  }
  function unitMeta(unit,content=root?.WORDQUEST_CONTENT){
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return null;
    return content?.meta?.[n]||null;
  }
  function unitMission(unit,index,{content=root?.WORDQUEST_CONTENT}={}){
    const n=Number(unit);
    if(!UNIT_IDS.includes(n)||!Number.isInteger(index)||index<0)return null;
    const list=content?.missions?.[n];
    return Array.isArray(list)&&list[index]?list[index]:null;
  }
  function unitMissions(unit,{content=root?.WORDQUEST_CONTENT}={}){
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return [];
    const list=content?.missions?.[n];
    return Array.isArray(list)?list:[];
  }
  function unitGlossary(unit,{content=root?.WORDQUEST_CONTENT}={}){
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return [];
    const list=content?.glossaries?.[String(n)];
    return Array.isArray(list)?list:[];
  }
  function unitCount(unit,{content=root?.WORDQUEST_CONTENT}={}){
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return 0;
    const list=content?.missions?.[n];
    return Array.isArray(list)?list.length:0;
  }
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const validOutcome=v=>v==='solved'||v==='revealed'||v==='unknown';
  const validDone=v=>validOutcome(v)||(typeof v==='number'&&Number.isFinite(v)&&v>=0);
  function unitNavigation(raw,unit,count){
    const unavailable={kind:'unavailable',unit,count,done:null,started:false};
    if(!Number.isInteger(unit)||unit<1||unit>6||!Number.isInteger(count)||count<1||raw===undefined)return unavailable;
    const pick=(obj,key,fallback)=>obj[key]===undefined?fallback:obj[key];
    try{
      const save=raw===null?{}:JSON.parse(raw);
      if(!record(save))return unavailable;
      if(save.schema!==undefined&&save.schema!==2)return unavailable;
      const unlocked=pick(save,unit===1?'maxUnlocked':'unlocked',0);
      const current=pick(save,'current',0);
      let done;
      if(unit===1){
        if(save.completed!==undefined&&!record(save.completed))return unavailable;
        if(save.earned!==undefined&&!record(save.earned))return unavailable;
        done=save.completed!==undefined&&save.earned!==undefined
          ?{...save.earned,...save.completed}
          :(save.completed!==undefined?save.completed:pick(save,'earned',{}));
      }else{
        done=pick(save,'completed',{});
      }
      const misses=pick(save,unit===1?'misses':'mistakes',{});
      const points=pick(save,unit===1?'score':'points',0);
      if(!Number.isInteger(unlocked)||unlocked<0||unlocked>count||
        !Number.isInteger(current)||current<0||current>=count||current>unlocked||
        typeof points!=='number'||!Number.isFinite(points)||points<0||!record(done)||!record(misses))return unavailable;
      const indexes=(rows,amount)=>Object.entries(rows).every(([index,value])=>
        /^(0|[1-9]\d*)$/.test(index)&&Number(index)<count&&Number(index)<=unlocked&&amount(value));
      if(!indexes(done,validDone)||!indexes(misses,v=>Number.isInteger(v)&&v>=0))return unavailable;
      const total=Object.keys(done).length;
      const started=total>0||unlocked>0||Object.values(misses).some(n=>n>0);
      if(total===count)return {kind:'complete',unit,count,done:total,started,unlocked};
      for(let index=0;index<count&&index<=unlocked;index++){
        if(!Object.hasOwn(done,index))return {kind:'mission',unit,index,count,done:total,started,unlocked};
      }
    }catch(_){/* Unreadable or inconsistent records are never rewritten here. */}
    return unavailable;
  }
  function validUnitContent(unit,content){
    if(!record(content))return false;
    const meta=content.meta?.[unit];
    if(!record(meta)||typeof meta.title!=='string'||!meta.title.trim()||
       typeof meta.tagline!=='string'||typeof meta.focus!=='string')return false;
    const missions=content.missions?.[unit];
    if(!Array.isArray(missions)||!missions.length)return false;
    for(const m of missions){
      if(!record(m)||typeof m.word!=='string'||!m.word.trim()||
         typeof m.title!=='string'||!m.title.trim()||
         (m.mode!=='choice'&&m.mode!=='build'))return false;
    }
    const glossary=content.glossaries?.[String(unit)];
    if(!Array.isArray(glossary)||!glossary.length)return false;
    return true;
  }
  function contentStatus(content=root?.WORDQUEST_CONTENT){
    const missing=UNIT_IDS.filter(u=>!validUnitContent(u,content));
    return {ok:missing.length===0,missing};
  }
  function navigation(){
    const status=contentStatus();
    const units=UNIT_IDS.map(unit=>{
      const count=unitCount(unit);
      let raw;
      try{raw=root.localStorage.getItem(unitKey(unit))}catch(_){}
      return unitNavigation(raw,unit,count);
    });
    if(!status.ok||units.some(u=>u.kind==='unavailable'))
      return {kind:'choose',units,contentOk:status.ok,missing:status.missing};
    const next=units.find(u=>u.kind==='mission'&&u.started)||units.find(u=>u.kind==='mission');
    return next
      ?{kind:'mission',next,continuing:units.some(u=>u.started),units,contentOk:true,missing:[]}
      :{kind:'review',units,contentOk:true,missing:[]};
  }
  const entryHref=target=>'unit'+target.unit+'.html?entry='+(target.kind==='complete'?'map':'next');
  return Object.freeze({
    UNIT_IDS,header,footer,unitKey,unitMeta,unitMission,unitMissions,unitGlossary,
    contentStatus,unitNavigation,navigation,entryHref
  });
});
