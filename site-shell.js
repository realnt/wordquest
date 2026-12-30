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
  const ACTIVE_BOOK_KEY='wordquest_active_book_v1';
  const DEMO_BOOKS_KEY='wordquest_books_demo_v1';
  function header({home=false,unit=0,bookId='g7a',bookLabel='',unitLabel='',active='play',chinese=false}={}){
    const nav=home
      ?'<a class="wq-navbtn navbtn" href="https://www.etymonline.com/" target="_blank" rel="noopener noreferrer">Etymonline ↗</a>'
      :sections.map(([view,title,zh])=>
          '<button type="button" class="wq-navbtn navbtn nav '+(active===view?'active':'')+
          '" data-action="view" data-view="'+view+'" data-val="'+view+'">'+
          title+(chinese?' · '+zh:'')+'</button>').join('');
    const gradeTag=bookLabel||(bookId&&bookId!=='g7a'?String(bookId).toUpperCase():'G7A');
    const unitTag=unitLabel||(unit?'U'+unit:'');
    return '<header class="wq-header navline top">'+
      '<a href="index.html" class="wq-brand brand">'+
        '<span class="wq-brand-icon logo brandmark" aria-hidden="true">✦</span>'+
        '<span class="wq-brand-text">WORD QUEST</span>'+
        '<small class="wq-grade">'+esc(gradeTag)+(unitTag?' · '+esc(unitTag):'')+'</small>'+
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
  // Read-only unit & multi-book catalog contract shared by Home, unit entries, engine and review.
  function unitKey(unit){
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return '';
    return n===1?'wordquest_g7u1_v1':'wordquest_g7u'+n+'_semester_v1';
  }
  function bookUnitKey(bookId,unitId){
    if(!bookId||bookId==='g7a')return unitKey(unitId);
    const b=String(bookId),u=String(unitId);
    if(!/^[a-z0-9_-]+$/i.test(b)||!/^[a-z0-9_-]+$/i.test(u))return '';
    return 'wordquest_book_'+b+'_'+u+'_v1';
  }
  function syntheticEnabled(opts){
    if(opts?.includeSynthetic)return true;
    if(root?.WORDQUEST_ENABLE_SYNTHETIC_B===true)return true;
    try{
      const search=root?.location?.search;
      if(search){
        const params=new URLSearchParams(search);
        if(params.get('book')==='synthetic-b'||params.get('books')==='synthetic-b')return true;
      }
    }catch(_){}
    try{
      const ls=root?.localStorage;
      if(ls){
        if(ls.getItem(DEMO_BOOKS_KEY)==='1'||ls.getItem(ACTIVE_BOOK_KEY)==='synthetic-b')return true;
        for(const u of ['u1','u2']){
          if(ls.getItem('wordquest_book_synthetic-b_'+u+'_v1')!==null)return true;
        }
      }
    }catch(_){}
    return false;
  }
  function catalog(opts){
    const list=[];
    const c=opts?.content!==undefined?opts.content:root?.WORDQUEST_CONTENT;
    list.push({
      bookId:'g7a',
      title:'Grade 7 · Semester 1',
      shortTitle:'G7A',
      units:[...UNIT_IDS],
      meta:c?.meta||{},
      missions:c?.missions||{},
      glossaries:c?.glossaries||{},
      legacy:true,
      rawContent:c
    });
    const extra=opts?.books!==undefined?opts.books:root?.WORDQUEST_BOOKS;
    if(record(extra)){
      for(const [id,book] of Object.entries(extra)){
        if(!record(book))continue;
        const bookId=book.bookId||id;
        if(bookId==='g7a')continue;
        if(bookId==='synthetic-b'&&!syntheticEnabled(opts))continue;
        list.push({
          bookId,
          title:book.title||bookId,
          shortTitle:book.shortTitle||book.title||bookId,
          units:Array.isArray(book.units)?book.units:[],
          meta:book.meta||{},
          missions:book.missions||{},
          glossaries:book.glossaries||{},
          legacy:false,
          rawContent:book
        });
      }
    }
    return list;
  }
  function findBook(bookId,opts){
    return catalog(opts).find(b=>b.bookId===bookId)||null;
  }
  function missionIdFor(bookId,unitId,index,missionObj){
    if(!bookId||bookId==='g7a'){
      const n=Number(unitId);
      if(!UNIT_IDS.includes(n)||!Number.isInteger(index)||index<0)return '';
      return 'u'+n+':m'+index;
    }
    if(!Number.isInteger(index)||index<0)return '';
    if(missionObj&&typeof missionObj.missionId==='string'&&missionObj.missionId.trim())
      return missionObj.missionId;
    return String(bookId)+':'+String(unitId)+':m'+index;
  }
  function parseMissionRef(id,opts){
    const raw=String(id||'');
    const legacy=/^u([1-6]):m(0|[1-9]\d*)$/.exec(raw);
    if(legacy)return {bookId:'g7a',unitId:Number(legacy[1]),index:Number(legacy[2])};
    const scoped=/^([a-z0-9_-]+):([a-z0-9_-]+):m(0|[1-9]\d*)$/i.exec(raw);
    if(scoped)return {bookId:scoped[1],unitId:scoped[2],index:Number(scoped[3])};
    for(const book of catalog(opts)){
      if(book.legacy)continue;
      for(const u of book.units){
        const ms=book.missions?.[u];
        if(!Array.isArray(ms))continue;
        const idx=ms.findIndex((m,i)=>missionIdFor(book.bookId,u,i,m)===raw);
        if(idx>=0)return {bookId:book.bookId,unitId:u,index:idx};
      }
    }
    return null;
  }
  function unitMeta(unit,content=root?.WORDQUEST_CONTENT,bookId='g7a'){
    if(bookId&&bookId!=='g7a'){
      const b=findBook(bookId,{includeSynthetic:true});
      return b?.meta?.[unit]||null;
    }
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return null;
    return content?.meta?.[n]||null;
  }
  function unitMission(unit,index,{content=root?.WORDQUEST_CONTENT,bookId='g7a'}={}){
    if(!Number.isInteger(index)||index<0)return null;
    if(bookId&&bookId!=='g7a'){
      const b=findBook(bookId,{includeSynthetic:true});
      const list=b?.missions?.[unit];
      return Array.isArray(list)&&list[index]?list[index]:null;
    }
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return null;
    const list=content?.missions?.[n];
    return Array.isArray(list)&&list[index]?list[index]:null;
  }
  function unitMissions(unit,{content=root?.WORDQUEST_CONTENT,bookId='g7a'}={}){
    if(bookId&&bookId!=='g7a'){
      const b=findBook(bookId,{includeSynthetic:true});
      const list=b?.missions?.[unit];
      return Array.isArray(list)?list:[];
    }
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return [];
    const list=content?.missions?.[n];
    return Array.isArray(list)?list:[];
  }
  function unitGlossary(unit,{content=root?.WORDQUEST_CONTENT,bookId='g7a'}={}){
    if(bookId&&bookId!=='g7a'){
      const b=findBook(bookId,{includeSynthetic:true});
      const list=b?.glossaries?.[String(unit)];
      return Array.isArray(list)?list:[];
    }
    const n=Number(unit);
    if(!UNIT_IDS.includes(n))return [];
    const list=content?.glossaries?.[String(n)];
    return Array.isArray(list)?list:[];
  }
  function unitCount(unit,{content=root?.WORDQUEST_CONTENT,bookId='g7a'}={}){
    return unitMissions(unit,{content,bookId}).length;
  }
  const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  const validOutcome=v=>v==='solved'||v==='revealed'||v==='unknown';
  const validDone=v=>validOutcome(v)||(typeof v==='number'&&Number.isFinite(v)&&v>=0);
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
  function catalogStatus(opts){
    const books=catalog(opts);
    const seenBooks=new Set(),missing=[],errors=[];
    for(const b of books){
      if(!b.bookId||seenBooks.has(b.bookId)){errors.push('duplicate-or-empty-book:'+b.bookId);continue;}
      seenBooks.add(b.bookId);
      if(!Array.isArray(b.units)||!b.units.length){errors.push('missing-units:'+b.bookId);continue;}
      const seenUnits=new Set(),seenMissions=new Set();
      for(const u of b.units){
        const uk=String(u);
        if(seenUnits.has(uk)){errors.push('duplicate-unit:'+b.bookId+':'+uk);continue;}
        seenUnits.add(uk);
        if(!validUnitContent(u,b.rawContent)){
          if(b.bookId==='g7a')missing.push(u);
          errors.push('invalid-unit:'+b.bookId+':'+uk);
          continue;
        }
        const ms=b.missions[u];
        for(let i=0;i<ms.length;i++){
          const mid=missionIdFor(b.bookId,u,i,ms[i]);
          if(!mid||seenMissions.has(mid))errors.push('duplicate-mission-id:'+mid);
          seenMissions.add(mid);
        }
      }
    }
    return {ok:errors.length===0&&missing.length===0,missing,errors,books};
  }
  function unitNavigation(raw,unit,count){
    const unavailable={kind:'unavailable',bookId:'g7a',unitId:unit,unit,count,done:null,started:false};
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
      if(total===count)return {kind:'complete',bookId:'g7a',unitId:unit,unit,count,done:total,started,unlocked};
      for(let index=0;index<count&&index<=unlocked;index++){
        if(!Object.hasOwn(done,index))return {kind:'mission',bookId:'g7a',unitId:unit,unit,index,count,done:total,started,unlocked};
      }
    }catch(_){/* Unreadable or inconsistent records are never rewritten here. */}
    return unavailable;
  }
  function bookUnitNavigation(raw,bookId,unitId,count){
    if(!bookId||bookId==='g7a')return unitNavigation(raw,Number(unitId),count);
    const unavailable={kind:'unavailable',bookId,unitId,unit:unitId,count,done:null,started:false};
    if(!Number.isInteger(count)||count<1||raw===undefined)return unavailable;
    const pick=(obj,key,fallback)=>obj[key]===undefined?fallback:obj[key];
    try{
      const save=raw===null?{}:JSON.parse(raw);
      if(!record(save))return unavailable;
      if(save.schema!==undefined&&save.schema!==2)return unavailable;
      const unlocked=pick(save,'unlocked',0);
      const current=pick(save,'current',0);
      const done=pick(save,'completed',{});
      const misses=pick(save,'mistakes',{});
      if(!Number.isInteger(unlocked)||unlocked<0||unlocked>count||
        !Number.isInteger(current)||current<0||current>=count||current>unlocked||
        !record(done)||!record(misses))return unavailable;
      const indexes=(rows,amount)=>Object.entries(rows).every(([index,value])=>
        /^(0|[1-9]\d*)$/.test(index)&&Number(index)<count&&Number(index)<=unlocked&&amount(value));
      if(!indexes(done,validDone)||!indexes(misses,v=>Number.isInteger(v)&&v>=0))return unavailable;
      const total=Object.keys(done).length;
      const started=total>0||unlocked>0||Object.values(misses).some(n=>n>0);
      if(total===count)return {kind:'complete',bookId,unitId,unit:unitId,count,done:total,started,unlocked};
      for(let index=0;index<count&&index<=unlocked;index++){
        if(!Object.hasOwn(done,index))return {kind:'mission',bookId,unitId,unit:unitId,index,count,done:total,started,unlocked};
      }
    }catch(_){}
    return unavailable;
  }
  function activeBook(opts){
    try{
      const id=root?.localStorage?.getItem(ACTIVE_BOOK_KEY);
      if(id&&findBook(id,opts))return id;
    }catch(_){}
    return null;
  }
  function setActiveBook(bookId,opts){
    if(!bookId||!findBook(bookId,opts))return false;
    try{root?.localStorage?.setItem(ACTIVE_BOOK_KEY,String(bookId));return true;}catch(_){return false;}
  }
  function navigation(opts){
    const cStatus=catalogStatus(opts);
    const books=cStatus.books;
    const allUnits=[];
    const bookSummaries=[];
    for(const book of books){
      const bUnits=book.units.map(u=>{
        const count=Array.isArray(book.missions?.[u])?book.missions[u].length:0;
        let raw;
        try{raw=root.localStorage.getItem(bookUnitKey(book.bookId,u));}catch(_){}
        return bookUnitNavigation(raw,book.bookId,u,count);
      });
      allUnits.push(...bUnits);
      bookSummaries.push({
        bookId:book.bookId,
        title:book.title,
        shortTitle:book.shortTitle,
        units:bUnits,
        started:bUnits.some(u=>u.started),
        unavailable:bUnits.some(u=>u.kind==='unavailable')
      });
    }
    const g7aUnits=bookSummaries[0]?.units||[];
    if(!cStatus.ok||allUnits.some(u=>u.kind==='unavailable'))
      return {kind:'choose',units:g7aUnits,books:bookSummaries,contentOk:cStatus.ok,missing:cStatus.missing};
    if(books.length===1){
      const next=g7aUnits.find(u=>u.kind==='mission'&&u.started)||g7aUnits.find(u=>u.kind==='mission');
      return next
        ?{kind:'mission',next,continuing:g7aUnits.some(u=>u.started),units:g7aUnits,books:bookSummaries,contentOk:true,missing:[]}
        :{kind:'review',units:g7aUnits,books:bookSummaries,contentOk:true,missing:[]};
    }
    const preferredId=activeBook(opts);
    const ordered=preferredId
      ?[bookSummaries.find(b=>b.bookId===preferredId),...bookSummaries.filter(b=>b.bookId!==preferredId)].filter(Boolean)
      :bookSummaries;
    let next=null;
    if(preferredId){
      const pref=ordered[0];
      next=pref.units.find(u=>u.kind==='mission'&&u.started)||pref.units.find(u=>u.kind==='mission')||null;
    }
    if(!next){
      const startedBook=ordered.find(b=>b.started&&b.units.some(u=>u.kind==='mission'));
      if(startedBook)next=startedBook.units.find(u=>u.kind==='mission'&&u.started)||startedBook.units.find(u=>u.kind==='mission');
    }
    if(!next){
      const firstAvail=ordered.find(b=>b.units.some(u=>u.kind==='mission'));
      if(firstAvail)next=firstAvail.units.find(u=>u.kind==='mission');
    }
    return next
      ?{kind:'mission',next,continuing:bookSummaries.some(b=>b.started),units:g7aUnits,books:bookSummaries,contentOk:true,missing:[]}
      :{kind:'review',units:g7aUnits,books:bookSummaries,contentOk:true,missing:[]};
  }
  const entryHref=target=>{
    const mode=target.kind==='complete'?'map':'next';
    if(!target.bookId||target.bookId==='g7a')return 'unit'+(target.unitId??target.unit)+'.html?entry='+mode;
    return 'unit.html?book='+encodeURIComponent(target.bookId)+'&unit='+encodeURIComponent(target.unitId)+'&entry='+mode;
  };
  return Object.freeze({
    UNIT_IDS,ACTIVE_BOOK_KEY,header,footer,unitKey,bookUnitKey,catalog,findBook,
    missionIdFor,parseMissionRef,unitMeta,unitMission,unitMissions,unitGlossary,
    contentStatus,catalogStatus,unitNavigation,bookUnitNavigation,
    activeBook,setActiveBook,navigation,entryHref
  });
});
