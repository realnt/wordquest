/* Validate every Word Quest puzzle and glossary without external dependencies. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const ctx={window:{}};
vm.createContext(ctx);
vm.runInContext(read('content.js'),ctx);

const shared=ctx.window.WORDQUEST_CONTENT;
const normalize=s=>String(s).replace(/\s+/g,'').toLowerCase();
function reachable(target,parts){
 const expected=normalize(target);
 function search(word,left){
   if(word===expected)return true;
   if(word.length>=expected.length||!expected.startsWith(word))return false;
   return left.some((part,i)=>search(word+normalize(part),left.filter((_,j)=>j!==i)));
 }
 return search('',parts);
}
function validateDistractorFeedback(m,mode,context){
 const feedback=m.distractorFeedback;
 if(feedback===undefined)return;
 assert.equal(mode,'choice',context+' distractor feedback requires a multiple-choice mission');
 assert.ok(feedback&&typeof feedback==='object'&&!Array.isArray(feedback),
   context+' distractor feedback must be keyed by option text');
 const wrong=Array.from(m.options).filter((_,i)=>i!==m.answer).sort();
 assert.deepEqual(Object.keys(feedback).sort(),wrong,
   context+' diagnose every wrong option and never the correct answer');
 for(const [option,copy] of Object.entries(feedback)){
   for(const lang of ['en','zh']){
     assert.ok(typeof copy?.[lang]==='string'&&copy[lang].trim(),
       context+' missing '+lang+' diagnosis for '+option);
   }
 }
}
let checked=0,builds=0,choices=0;
for(let unit=1;unit<=6;unit++){
 const puzzles=shared.missions[unit];
 const glossary=shared.glossaries[unit];
 assert.ok(Array.isArray(glossary)&&glossary.length>0,'Missing Unit '+unit+' glossary');
 assert.ok(puzzles.length>0,'Missing Unit '+unit+' missions');
 for(const [word,zh] of glossary){
   assert.ok(String(word).trim()&&String(zh).trim(),'Empty glossary entry in Unit '+unit);
 }
 for(let i=0;i<puzzles.length;i++){
   const m=puzzles[i],context='Unit '+unit+' mission '+(i+1);
   assert.ok(m.word&&m.title&&m.scene&&m.question&&m.explain,context+' missing text');
   assert.ok(Array.isArray(m.hints)&&m.hints.length>=2&&m.hints.every(x=>x?.trim()),context+' invalid clues');
   assert.ok(m.titleZh&&m.sceneZh&&m.questionZh,context+' missing Chinese');
   assert.ok(m.explainZh&&m.hintsZh?.length>=2,context+' missing translated explanation');
   const mode=m.mode;
   if(mode==='choice'){
     assert.ok(Array.isArray(m.options)&&m.options.length>=2,context+' empty choices');
     assert.ok(Number.isInteger(m.answer)&&m.answer>=0&&m.answer<m.options.length,context+' invalid answer');
     choices++;
   }else if(mode==='build'){
     assert.ok(m.parts?.length>=2,context+' missing parts');
     if(Array.isArray(m.answerParts)){
       assert.ok(m.answerParts.length>0&&m.answerParts.every(part=>m.parts.includes(part)),
         context+' impossible build answerParts');
     }else assert.ok(reachable(m.word,m.parts),context+' has no correct build path');
     builds++;
   }else assert.fail(context+' unknown mission mode: '+mode);
   validateDistractorFeedback(m,mode,context);
   checked++;
 }
}
assert.equal(checked,109,'Unexpected total mission count');
assert.equal(builds+choices,checked);
assert.equal(shared.missions[1].length,23);
assert.equal(shared.meta[1].chapters.length,5);
console.log('Content checks passed:',checked,'missions,',builds,'word builds,',choices,'choices.');

// Stable authored missions must retain both diagnoses without showing the target or its Chinese gloss.
const authoredUnit1=[
 {number:4,word:'curious',answer:'curious',en:/\bcurious\b/i,zh:/好奇/},
 {number:5,word:'magazine',answer:'magazine',en:/\bmagazines?\b/i,zh:/杂志/},
 {number:7,word:'grow',answer:'grow',en:/\b(grow|grows|growing|grown|grew)\b/i,zh:/生长|栽种|种植/},
 {number:8,word:'improve',answer:'improve it',en:/\bimprov(e|es|ed|ing|ement|ements)\b/i,zh:/改善|改进/},
 {number:9,word:'camp',answer:'camping',en:/\b(camp|camps|camping|camped|campsite|campsites)\b/i,zh:/露营|营地/},
 {number:15,word:'separate',answer:'separate',en:/\bseparat(e|es|ed|ing|ion)\b/i,zh:/分开|隔开/},
 {number:17,word:'succeed',answer:'succeed',en:/\b(succeed(s|ed|ing)?|success(ful(ly)?)?)\b/i,zh:/成功/},
 {number:18,word:'feeling',answer:'feeling',en:/\bfeelings?\b/i,zh:/感受|情感|感觉/}
];
for(const {number,word,answer,en,zh} of authoredUnit1){
 const mission=shared.missions[1][number-1],context='Unit 1 mission '+number;
 assert.equal(mission.word,word,context+' target changed');
 assert.equal(mission.options[mission.answer],answer,context+' answer changed');
 assert.ok(mission.distractorFeedback,context+' is missing authored diagnoses');
 for(const note of Object.values(mission.distractorFeedback)){
   assert.doesNotMatch(note.en,en,context+' diagnosis leaks the English answer');
   assert.doesNotMatch(note.zh,zh,context+' diagnosis leaks the Chinese answer');
 }
}
console.log('Distractor feedback checks passed: paired diagnoses for Unit 1 missions 4, 5, 7, 8, 9, 15, 17 and 18.');

/* v1.5.3: Chinese question and scene text must not contain the Chinese gloss of the answer for U2 M10 (preparation → 准备). */
{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  const ctx={window:{}};vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','content.js'),'utf8'),ctx);
  const m=ctx.window.WORDQUEST_CONTENT.missions[2][9];
  if(m.word!=='preparation')throw new Error('Unit 2 mission 10 is expected to be PREPARATION');
  for(const field of ['questionZh','sceneZh'])
    if(String(m[field]).includes('准备'))throw new Error('Unit 2 mission 10 '+field+' reveals the answer (准备)');
  console.log('Spoiler check passed: Unit 2 mission 10 Chinese text does not reveal the answer.');
}

/* v1.5.4 (#16): answer integrity and no spoilers in mission titles, across all six units. */
{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  const ctx={window:{}};vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','content.js'),'utf8'),ctx);
  const D=ctx.window.WORDQUEST_CONTENT,all=[];
  for(let u=1;u<=6;u++)D.missions[u].forEach((m,i)=>all.push({...m,tag:'U'+u+' M'+(i+1)}));
  // Missions whose correct option legitimately differs from the target word (inflection, or the question asks for a meaning).
  const optionExceptions=new Set(['U4 M15','U6 M6']);
  // U6 M6 asks what BANK means, so naming the word in the title is intended.
  const titleExceptions=new Set(['U6 M6']);
  const norm=s=>String(s).toLowerCase().replace(/^(a|an|the) /,'');
  let checked=0;
  for(const m of all){
    if(m.options&&m.options.length){
      if(new Set(m.options.map(norm)).size!==m.options.length)throw new Error(m.tag+': options must be unique');
      if(!Number.isInteger(m.answer)||m.answer<0||m.answer>=m.options.length)throw new Error(m.tag+': answer index out of range');
      if(!m.word.includes('/')&&!optionExceptions.has(m.tag)&&!norm(m.options[m.answer]).includes(norm(m.word)))
        throw new Error(m.tag+': answer index points to "'+m.options[m.answer]+'", not the target word "'+m.word+'"');
      checked++;
    }
    if(!titleExceptions.has(m.tag)){
      const parts=m.word.toLowerCase().split(/[ \/]+/).filter(p=>p.length>3);
      for(const t of [m.title,m.titleZh])
        if(t&&parts.some(p=>t.toLowerCase().includes(p)))throw new Error(m.tag+': title "'+t+'" gives away the answer');
    }
  }
  console.log('Answer-integrity checks passed: '+checked+' missions with options (77 multiple-choice + 21 word-building in Units 2–6) point to their target word; no English title reveals its answer.');
}

/* v1.5.4 (#16, review on PR #21): Chinese text must not spoil the answer with its textbook gloss.
   Titles: no exceptions. Questions/scenes: only where the English text already gives the same
   meaning, or where the match is accidental. Each exception states why. */
{
  const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
  const ctx={window:{}};vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','content.js'),'utf8'),ctx);
  const D=ctx.window.WORDQUEST_CONTENT,all=[];
  for(let u=1;u<=6;u++)D.missions[u].forEach((m,i)=>all.push({...m,tag:'U'+u+' M'+(i+1),gl:D.glossaries[u]}));
  const allowed={
    'U1 M6 questionZh':'名词 is a grammar label from the gloss note, not the meaning',
    'U1 M12 questionZh':'English question itself gives the meaning ("not possible")',
    'U4 M12 sceneZh':'English scene itself says "medical services"',
    'U4 M14 questionZh':'English question itself names both meanings',
    'U4 M14 sceneZh':'English scene itself says "studies the words again"',
    'U5 M4 sceneZh':'accidental substring: 指导 + 演员, not 导演',
    'U5 M5 questionZh':'制作 (making) is generic, as in the English "process"',
    'U5 M14 sceneZh':'English scene itself says "comes back"',
    'U6 M14 questionZh':'English question itself gives the meaning ("supply")',
    'U6 M18 questionZh':'English question itself gives the meaning ("most important")'
  };
  let checked=0;const used=new Set();
  for(const m of all){
    const words=m.word.toLowerCase().split(/\s*\/\s*/),segs=new Set();
    for(const [w,z] of m.gl){const lw=w.toLowerCase();
      if(words.some(x=>lw===x||lw.split(/\s*\/\s*/).includes(x)))
        for(const s of String(z).split(/[；;，,、（）()]/))if(s.trim().length>=2)segs.add(s.trim());}
    if(!segs.size)continue;checked++;
    for(const f of ['titleZh','questionZh','sceneZh']){
      const hit=[...segs].filter(s=>String(m[f]||'').includes(s));
      if(!hit.length)continue;
      const key=m.tag+' '+f;
      if(f!=='titleZh'&&allowed[key]){used.add(key);continue;}
      throw new Error(key+' contains the Chinese meaning of the answer ('+hit.join(', ')+'): '+m[f]);
    }
  }
  for(const key of Object.keys(allowed))if(!used.has(key))throw new Error('Stale Chinese-spoiler exception, remove it: '+key);
  console.log('Chinese spoiler checks passed: '+checked+' missions checked against their textbook glosses; '+used.size+' documented exceptions.');
}
