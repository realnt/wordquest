const {test,expect}=require('@playwright/test');

const key='wordquest_g7u1_v1';
const action=(page,name)=>page.locator('[data-action="'+name+'"]');
const next=page=>action(page,'next');
const result=page=>page.locator('.feedback');
const details=page=>result(page).locator('details.solution-details');
const summary=page=>details(page).locator('summary');
const heading=page=>result(page).locator('h3');
const choice=(page,n)=>page.locator('[data-action="choose"][data-n="'+n+'"]');
const snapshot=page=>page.evaluate(()=>Object.entries(localStorage).sort());
const reviewKeys=page=>page.evaluate(()=>Object.entries(localStorage).filter(([name])=>name.includes('review')).sort());
const read=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);

async function openMission(page,current,zh,completed=false){
 await page.goto('/unit1.html');
 await page.evaluate(({k,current,zh,completed})=>{
   const count=current+(completed?1:0);
   const earned=Object.fromEntries(Array.from({length:count},(_,i)=>[i,100]));
   localStorage.setItem(k,JSON.stringify({current,maxUnlocked:count,earned,misses:{},
     score:count*100,zh,view:'play',legacyMeta:'keep'}));
 },{k:key,current,zh,completed});
 await page.reload();
}

async function correctIndex(page,index){
 return page.evaluate(i=>window.WORDQUEST_CONTENT.missions[1][i].answer,index);
}

async function expectCollapsedResult(page){
 await expect(details(page)).toBeVisible();
 await expect(details(page)).toHaveJSProperty('open',false);
 await expect(details(page).locator('.label').first()).toBeHidden();
 expect(await result(page).evaluate(el=>{
   const n=el.querySelector('[data-action=next]'),d=el.querySelector('details.solution-details');
   return Boolean(n.compareDocumentPosition(d)&Node.DOCUMENT_POSITION_FOLLOWING);
 })).toBe(true);
}

for(const viewport of [{width:375,height:667},{width:390,height:844},{width:1280,height:800}]){
 for(const zh of [false,true]){
  test(`M8 long feedback yields visible Next first: ${viewport.width}px, Chinese ${zh?'on':'off'}`,async({page})=>{
   await page.setViewportSize(viewport);
   await openMission(page,7,zh);
   const correct=await correctIndex(page,7);
   const wrong=await action(page,'choose').evaluateAll((nodes,correct)=>nodes
     .map(node=>Number(node.dataset.n)).filter(n=>n!==correct),correct);
   for(const n of wrong.slice(0,2)){
    await choice(page,n).click();
    await expect(choice(page,n)).toBeDisabled();
   }
   await choice(page,correct).click();
   await expect(result(page).locator('.mission-xp')).toHaveCount(0);
   await expect(heading(page)).toBeFocused();
   await expect(next(page)).toBeInViewport({ratio:1});
   await expectCollapsedResult(page);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   const afterSolve=await read(page);
   expect(afterSolve).toMatchObject({schema:2,current:7,completed:{7:'solved'},misses:{7:2},legacyMeta:'keep'});
   expect('score' in afterSolve||'earned' in afterSolve).toBe(false);
   const before=await snapshot(page);
   const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
   if(touch)await summary(page).tap();
   else if(viewport.width<500)await summary(page).click();
   else{
    await page.keyboard.press('Tab');
    await expect(next(page)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(action(page,'replay')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(summary(page)).toBeFocused();
    await page.keyboard.press('Enter');
   }
   await expect(details(page)).toHaveJSProperty('open',true);
   await expect(details(page).getByText('Explanation · 答题解释',{exact:true})).toBeVisible();
   await expect(details(page).getByText(/Word Discovery/,{exact:false})).toBeVisible();
   const explanationZh=details(page).locator('[data-solution-translation="exp"]');
   if(!zh){
    const revealZh=details(page).locator('[data-action="translate"][data-id="exp"]');
    await expect(explanationZh).toHaveCount(0);
    await revealZh.focus();
    await page.keyboard.press('Enter');
    await expect(details(page)).toHaveJSProperty('open',true);
    await expect(explanationZh).toBeVisible();
    await expect(explanationZh).toBeFocused();
   }else await expect(explanationZh).toBeVisible();
   await summary(page).focus();
   await page.keyboard.press('Space');
   await expect(details(page)).toHaveJSProperty('open',false);
   expect(await snapshot(page)).toEqual(before);
   await page.reload();
   await expectCollapsedResult(page);
   expect(await snapshot(page)).toEqual(before);
   await next(page).click();
   await expect(page.locator('.eyebrow').first()).toContainText('MISSION 9');
   expect(await read(page)).toMatchObject({current:8,completed:{7:'solved'},misses:{7:2}});
  });
 }
}

test('Reveal and Replay keep result controls first without XP',async({page})=>{
 await openMission(page,0,true);
 for(let i=0;i<3;i++){
  await page.locator('[data-action="part"][data-n="0"]').click();
  await action(page,'check').click();
  await expect(page.locator('.attempt-warning')).toBeVisible();
 }
 await action(page,'reveal').click();
 await expect(heading(page)).toContainText('Solution unlocked');
 await expect(result(page).locator('.reveal-note')).toContainText('Solution revealed');
 await expect(result(page).locator('.reveal-note')).not.toContainText('XP');
 await expect(next(page)).toBeInViewport({ratio:1});
 await expectCollapsedResult(page);
 const before=await snapshot(page);
 expect(await read(page)).toMatchObject({completed:{0:'revealed'},misses:{0:3}});
 await action(page,'replay').click();
 await expect(result(page)).toHaveCount(0);
 await page.locator('[data-action="part"][data-n="2"]').click();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await action(page,'check').click();
 await expect(heading(page)).toContainText('Practice complete');
 await expectCollapsedResult(page);
 expect(await snapshot(page)).toEqual(before);
});

test('last saved mission keeps See my results above details and does not change review',async({page})=>{
 await openMission(page,22,false,true);
 await expectCollapsedResult(page);
 await expect(next(page)).toHaveText('See my results');
 const before=await reviewKeys(page);
 const saved=await read(page);
 await next(page).click();
 await expect(page.locator('.success-banner')).toBeVisible();
 expect(await read(page)).toEqual({...saved,view:'result'});
 expect(await reviewKeys(page)).toEqual(before);
});


// Units 2–6 share this engine but have simpler notes and a different save schema.
test('shared engine still advances Unit 2 without losing the completed mission',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/unit2.html');
 const {correct,secondTitle}=await page.evaluate(()=>{
  const [first,second]=window.WORDQUEST_CONTENT.missions[2];
  return {correct:first.answer,secondTitle:second.title};
 });
 await choice(page,correct).click();
 await expect(result(page)).toBeVisible();
 await expect(result(page).locator('.mission-xp')).toHaveCount(0);
 await expect(next(page)).toBeInViewport({ratio:1});
 await expectCollapsedResult(page);
 await next(page).click();
 // Navigation uses an asynchronous progress lock when the browser supports it.
 await expect(page.locator('.mission-title')).toHaveText(secondTitle);
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_g7u2_semester_v1'))))
  .toMatchObject({schema:2,current:1,completed:{0:'solved'},unlocked:1});
});
