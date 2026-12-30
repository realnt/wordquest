/* Shared, read-only review inventory. Never edits mission content or progress. */
(function(root,factory){
 'use strict';
 const shell=root.WordQuestShell||(typeof require==='function'?require('./site-shell.js'):null);
 const api=factory(root.WordQuestReviewCore,root.WORDQUEST_CONTENT,shell);
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.WordQuestReviewData=api;
})(typeof globalThis==='object'?globalThis:this,function(core,content,shell){
 'use strict';
 if(!core||!shell)throw Error('Review core and shell are required');
 const units=shell.UNIT_IDS;
 function puzzles(unit){
   return shell.unitMissions(unit,{content});
 }
 function unavailableUnits(){
   return shell.contentStatus(content).missing;
 }
 function contentReady(){
   return shell.contentStatus(content).ok;
 }
 function key(unit){
   return shell.unitKey(unit);
 }
 function raw(storage,unit){
   const k=key(unit);
   if(!k)return null;
   try{return storage.getItem(k);}catch(_){return null;}
 }
 function candidates(storage){
   if(!contentReady())return [];
   const all=[];
   for(const unit of units){
     all.push(...core.missionCandidates(unit,raw(storage,unit),puzzles(unit)));
   }
   return all;
 }
 function mission(id){
   if(!contentReady())return null;
   const match=/^u([1-6]):m(0|[1-9]\d*)$/.exec(String(id));
   if(!match)return null;
   const unit=Number(match[1]),index=Number(match[2]);
   const m=shell.unitMission(unit,index,{content});
   if(!m)return null;
   return {
     id,unit,index,
     word:m.word,title:m.title,titleZh:m.titleZh,
     scene:m.scene,sceneZh:m.sceneZh,question:m.question,questionZh:m.questionZh,
     mode:m.mode,options:m.options||[],answer:m.answer??null,
     parts:m.parts||[],answerParts:m.answerParts||null,
     hints:m.hints,hintsZh:m.hintsZh,explain:m.explain,explainZh:m.explainZh,
     connection:m.connection,connectionZh:m.connectionZh,tag:m.tag,
     formation:m.formation,formationZh:m.formationZh,
     grammar:m.grammar,grammarZh:m.grammarZh,
     history:m.history,historyZh:m.historyZh,url:m.url,
     chapter:m.chapter,icon:m.icon
   };
 }
 function missed(candidatesList){
   return candidatesList.filter(c=>c.misses>0).sort((a,b)=>b.misses-a.misses||a.id.localeCompare(b.id));
 }
 return Object.freeze({key,candidates,mission,missed,unavailableUnits,contentReady});
});
