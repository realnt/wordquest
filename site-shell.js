/* Shared header/footer template for homepage and all six units.
   Game engines retain their own state and event handlers. */
(function(){
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const sections=[['play','🎮 Play','游戏'],['map','🗺️ Map','地图'],['vault','📚 Word Vault','词汇库']];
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
  // Read-only navigation contract shared by Home, unit entries and Today.
  const unitKey=unit=>unit===1?'wordquest_g7u1_v1':'wordquest_g7u'+unit+'_semester_v1';
  const unitCount=unit=>(unit===1?window.WordQuestUnit1?.missions:window.WORDQUEST_CONTENT?.missions?.[unit])?.length||0;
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
  function navigation(){
    const units=Array.from({length:6},(_,i)=>{
      const unit=i+1,count=unitCount(unit);
      let raw;
      try{raw=window.localStorage.getItem(unitKey(unit))}catch(_){}
      return unitNavigation(raw,unit,count);
    });
    if(units.some(u=>u.kind==='unavailable'))return {kind:'choose',units};
    const next=units.find(u=>u.kind==='mission'&&u.started)||units.find(u=>u.kind==='mission');
    return next?{kind:'mission',next,continuing:units.some(u=>u.started),units}:{kind:'review',units};
  }
  const entryHref=target=>'unit'+target.unit+'.html?entry='+(target.kind==='complete'?'map':'next');
  window.WordQuestShell=Object.freeze({header,footer,unitNavigation,navigation,entryHref});
})();
