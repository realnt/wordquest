const {test,expect}=require('@playwright/test');

async function setLegacy(page,unit,index=0,score=100,misses=0){
 await page.goto('/index.html');
 await page.evaluate(({unit,index,score,misses})=>{
   const key=unit===1?'wordquest_g7u1_v1':'wordquest_g7u'+unit+'_semester_v1';
   const data=unit===1
    ?{current:index,maxUnlocked:index+1,earned:{[index]:score},
       misses:{[index]:misses},score,view:'play',zh:false}
    :{current:index,unlocked:index+1,completed:{[index]:score},
       mistakes:{[index]:misses},points:score,zh:false,tab:'play'};
   localStorage.setItem(key,JSON.stringify(data));
 },{unit,index,score,misses});
}
async function firstCorrect(page){
 const answer=await page.evaluate(()=>window.WORDQUEST_CONTENT.missions[2][0].answer);
 await page.locator('[data-action="choose"][data-n="'+answer+'"]').click();
}

test('main-game Unit 1 completion seeds exactly one FSRS card without XP',async({page})=>{
 await page.goto('/unit1.html');
 await page.locator('[data-action="part"][data-n="2"]').click();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await page.locator('[data-action="check"]').click();
 await expect(page.locator('.feedback')).toBeVisible();
 await expect(page.locator('.mission-xp')).toHaveCount(0);
 const saved=await page.evaluate(()=>({
  game:localStorage.getItem('wordquest_g7u1_v1'),
  review:JSON.parse(localStorage.getItem('wordquest_review_v1'))
 }));
 expect(JSON.parse(saved.game).completed['0']).toBe('solved');
 expect('score' in JSON.parse(saved.game)).toBe(false);
 expect(saved.review.schema).toBe(2);
 expect('bonus' in saved.review).toBe(false);
 expect(saved.review.cards['u1:m0'].fsrs).toBeTruthy();
 expect(saved.review.cards['u1:m0'].reviewCount).toBe(0);
 await page.locator('[data-action="replay"]').click();
 await page.locator('[data-action="part"][data-n="2"]').click();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await page.locator('[data-action="check"]').click();
 const final=await page.evaluate(()=>({
  game:localStorage.getItem('wordquest_g7u1_v1'),
  review:JSON.parse(localStorage.getItem('wordquest_review_v1'))
 }));
 expect(final.game).toEqual(saved.game);
 expect(final.review).toEqual(saved.review);
});

test('empty word build in review prompts in both languages without recording a mistake',async({page})=>{
 await setLegacy(page,1,0,100);
 await page.goto('/review.html?mode=today&auto=1');
 await page.getByRole('button',{name:'中文辅助 OFF'}).click();
 const check=page.getByRole('button',{name:'Check the word'});
 const prompt=page.locator('.build-prompt');
 const snapshot=()=>page.evaluate(()=>[
   localStorage.getItem('wordquest_g7u1_v1'),
   localStorage.getItem('wordquest_review_v1')
 ]);
 const original=await snapshot();
 await check.click();
 await expect(prompt).toBeVisible();
 await expect(prompt).toContainText('Select word parts before checking.');
 await expect(prompt.locator('[lang="zh-CN"]')).toHaveText('请先选择词块，再检查答案。');
 expect(await snapshot()).toEqual(original);
 await page.locator('[data-action="part"][data-n="2"]').click();
 await expect(prompt).toBeEmpty();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await check.click();
 await expect(page.locator('.review-note')).toContainText('FSRS result: Good');
 expect((await snapshot())[0]).toBe(original[0]);
});

test('Today: previously completed mission opens a question and resumes after refresh',async({page})=>{
 await setLegacy(page,2,0,100,0);
 await page.goto('/review.html?mode=today&auto=1');
 await expect(page.locator('.mission-title')).toBeVisible();
 await expect(page.locator('.review-step')).toContainText('1 / 1');
 await expect(page.locator('.feedback')).toHaveCount(0);
 await page.reload();
 await expect(page.locator('.mission-title')).toBeVisible();
 await firstCorrect(page);
 await expect(page.locator('.review-note')).toContainText('FSRS result: Good');
 await page.locator('[data-action="next"]').click();
 await expect(page.getByText('Review finished')).toBeVisible();
 const state=await page.evaluate(()=>({
  review:JSON.parse(localStorage.getItem('wordquest_review_v1')),
  unit:JSON.parse(localStorage.getItem('wordquest_g7u2_semester_v1'))
 }));
 expect(state.review.cards['u2:m0'].reviewCount).toBe(1);
 expect(state.review.session.cursor).toBe(1);
 expect(state.review.session.ids).toEqual(['u2:m0']);
 expect(state.unit.completed['0']).toBe(100);
 await page.goto('/review.html?mode=today&auto=1');
 await expect(page.getByText('Review finished')).toBeVisible();
 const again=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_review_v1')));
 expect(again.session.ids).toEqual(['u2:m0']);
 expect(again.session.cursor).toBe(1);
 expect(again.cards['u2:m0'].reviewCount).toBe(1);
 await expect(page.locator('[data-review-count]')).toHaveText('0');
});

test('Review my mistakes: same-day repeat is practice-only and preserves original mistakes',async({page})=>{
 await page.goto('/unit1.html');
 await page.locator('[data-action="part"][data-n="0"]').click();
 await page.locator('[data-action="check"]').click();
 await expect(page.locator('.attempt-warning')).toBeVisible();
 await page.locator('[data-action="part"][data-n="2"]').click();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await page.locator('[data-action="check"]').click();
 await expect(page.locator('.feedback')).toContainText('Discovery unlocked!');
 const original=await page.evaluate(()=>localStorage.getItem('wordquest_g7u1_v1'));
 await page.goto('/review.html?mode=mistakes&auto=1');
 await expect(page.locator('.mission-title')).toBeVisible();
 await expect(page.locator('[data-action="part"][data-n="2"]')).toBeEnabled();
 await page.locator('[data-action="part"][data-n="2"]').click();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await page.locator('[data-action="check"]').click();
 await expect(page.locator('.review-note')).toContainText('Same-day retry');
 const after=await page.evaluate(()=>({
  game:localStorage.getItem('wordquest_g7u1_v1'),
  review:JSON.parse(localStorage.getItem('wordquest_review_v1'))
 }));
 expect(after.game).toBe(original);
 expect(after.review.cards['u1:m0'].reviewCount).toBe(0);
 expect(after.review.mistakesSession.cursor).toBe(1);
});

test('Delayed recall of a revealed word updates FSRS without Review XP or bonus ledger',async({page})=>{
 await setLegacy(page,1,0,0,3);
 await page.goto('/review.html');
 await page.evaluate(()=>{
   const when=new Date(Date.now()-4*86400000);
   window.WordQuestReviewMemory.seedFirstCompletion(localStorage,{
     unit:1,index:0,word:'windsurfing',outcome:'revealed',misses:3,
     finished:true,correct:false,revealed:true,wrongCount:3
   },when);
 });
 const original=await page.evaluate(()=>localStorage.getItem('wordquest_g7u1_v1'));
 await page.goto('/review.html?mode=mistakes&auto=1');
 await page.locator('[data-action="part"][data-n="2"]').click();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await page.locator('[data-action="check"]').click();
 await expect(page.locator('.review-bonus')).toHaveCount(0);
 await expect(page.locator('.review-note')).toContainText('FSRS result: Good');
 const saved=await page.evaluate(()=>({
  game:localStorage.getItem('wordquest_g7u1_v1'),
  review:JSON.parse(localStorage.getItem('wordquest_review_v1'))
 }));
 expect(saved.game).toBe(original);
 expect(saved.review.schema).toBe(2);
 expect('bonus' in saved.review).toBe(false);
 expect(saved.review.cards['u1:m0'].initialOutcome).toBe('revealed');
 expect(saved.review.cards['u1:m0'].reviewCount).toBe(1);
});

test('Review: bilingual hint and 3-error reveal work on unit 1 build',async({page})=>{
 await setLegacy(page,1,0,100,1);
 await page.goto('/review.html?mode=mistakes&auto=1');
 await page.locator('[data-action="zh"]').click();
 await expect(page.locator('.cn-title')).toBeVisible();
 await page.locator('[data-action="hint"]').click();
 await expect(page.locator('.hints .cn')).toBeVisible();
 for(let n=0;n<3;n++){
   await page.locator('[data-action="part"][data-n="0"]').click();
   await page.locator('[data-action="check"]').click();
 }
 await page.locator('[data-action="reveal"]').click();
 await expect(page.locator('.review-note')).toContainText('FSRS result: Again');
 const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_review_v1')));
 expect(state.cards['u1:m0'].remembered).toBe(false);
});

test('Header shows compact Today badge and review page fits small viewport',async({page,isMobile})=>{
 await setLegacy(page,2,0,100,0);
 await page.goto('/index.html');
 const badge=page.locator('.wq-today-link');
 await expect(badge).toBeVisible();
 await expect(page.locator('[data-review-count]')).toHaveText('1');
 await badge.click();
 await expect(page.locator('.mission-title')).toBeVisible();
 if(isMobile){
   const dimensions=await page.evaluate(()=>({
     scroll:document.documentElement.scrollWidth,inner:window.innerWidth
   }));
   expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.inner+1);
 }
});

for(const review of [false,true]){
 test((review?'Review':'Mission')+': an empty retry replaces stale feedback without another penalty',async({page})=>{
   if(review)await setLegacy(page,1);
   await page.goto(review?'/review.html?mode=today&auto=1':'/unit1.html');
   const check=page.getByRole('button',{name:'Check the word'});
   const part=i=>page.locator('[data-action="part"][data-n="'+i+'"]');
   const snapshot=()=>page.evaluate(()=>[
     localStorage.getItem('wordquest_g7u1_v1'),localStorage.getItem('wordquest_review_v1')
   ]);
   await part(0).click();
   await check.click();
   await expect(page.getByText(/Not quite/)).toBeVisible();
   await page.locator('[data-action="clear"]').click();
   const afterMiss=await snapshot();
   await check.press('Enter');
   await expect(page.locator('.build-prompt')).toHaveText('Select word parts before checking.');
   await expect(page.getByText(/Not quite/)).not.toBeVisible();
   await expect(check).toBeFocused();
   expect(await snapshot()).toEqual(afterMiss);
   await page.getByRole('button',{name:'中文辅助 OFF',exact:true}).click();
   await expect(page.getByText(/Not quite/)).not.toBeVisible();
   await expect(page.locator('.build-prompt')).toContainText('请先选择词块，再检查答案。');
   await page.getByRole('button',{name:'中文辅助 ON',exact:true}).click();
   await part(2).click();
   await expect(page.locator('.build-prompt')).toBeEmpty();
   await expect(page.getByText(/Not quite/)).not.toBeVisible();
   await part(0).click();
   await expect(page.getByText(/Not quite/)).not.toBeVisible();
   expect(await snapshot()).toEqual(afterMiss);
   await check.click();
   if(review)await expect(page.locator('.review-note')).toContainText('FSRS result: Again');
   else{
    await expect(page.locator('.feedback')).toBeVisible();
    await expect(page.locator('.mission-xp')).toHaveCount(0);
    expect(JSON.parse((await snapshot())[0]).completed['0']).toBe('solved');
   }
 });
}


test('Review: empty Clear preserves a queued keyboard check on the same turn',async({page,context})=>{
 await setLegacy(page,1);
 await page.goto('/review.html?mode=today&auto=1');
 const check=page.getByRole('button',{name:'Check the word'});
 const clear=page.locator('[data-action="clear"]');
 const part=page.locator('[data-action="part"][data-n="0"]');
 const snapshot=()=>page.evaluate(()=>[
   localStorage.getItem('wordquest_g7u1_v1'),localStorage.getItem('wordquest_review_v1')
 ]);
 await part.click();
 await check.click();
 await expect(page.getByText(/Not quite/)).toBeVisible();
 const afterMiss=await snapshot();
 test.skip(!await page.evaluate(()=>Boolean(navigator.locks)),'Requires native Web Locks for same-origin contention');
 const peer=await context.newPage();
 await peer.goto('/index.html');
 await peer.evaluate(()=>new Promise(ready=>{
   navigator.locks.request('wordquest-unit-progress',async()=>{
     await new Promise(release=>{window.releaseReviewLock=release;ready();});
   });
 }));
 try{
   await clear.click();
   await check.press('Enter');
   // Both real user actions are queued while the other tab holds the lock.
   expect(await page.evaluate(async()=>
     (await navigator.locks.query()).pending.filter(l=>l.name==='wordquest-unit-progress').length
   )).toBe(2);
 }finally{await peer.evaluate(()=>window.releaseReviewLock());}
 await expect(page.locator('.build-prompt')).toHaveText('Select word parts before checking.');
 await expect(page.getByText(/Not quite/)).not.toBeVisible();
 await expect(check).toBeFocused();
 expect(await snapshot()).toEqual(afterMiss);
 // A non-empty Clear must still clear the board and cost no extra try.
 await part.click();
 await expect(page.locator('.board .answer-token')).toHaveCount(1);
 await clear.click();
 await expect(page.locator('.board .empty')).toBeVisible();
 expect(await snapshot()).toEqual(afterMiss);
});
