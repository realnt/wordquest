const {test,expect}=require('@playwright/test');

test('X01/X02/X03: legacy unit and review saves migrate to schema 2 without XP, bonus, or data loss',async({page})=>{
 await page.goto('/index.html');
 await page.evaluate(()=>{
  const now=new Date().toISOString();
  localStorage.setItem('wordquest_g7u1_v1',JSON.stringify({
   current:1,maxUnlocked:2,earned:{0:100,1:0},misses:{1:3},score:100,
   view:'play',zh:false,legacyMeta:'keep-u1'
  }));
  localStorage.setItem('wordquest_g7u2_semester_v1',JSON.stringify({
   current:1,unlocked:2,completed:{0:80,1:0},mistakes:{0:1},points:80,
   tab:'play',zh:false,legacyMeta:'keep-u2'
  }));
  localStorage.setItem('wordquest_review_v1',JSON.stringify({
   schema:1,
   cards:{
    'u1:m0':{id:'u1:m0',wordKey:'windsurfing',originalXP:100,misses:0,due:now,firstSeenAt:now,lastReviewAt:now,lastRatedLocalDay:'2026-12-20',remembered:false,revealedForZero:false,reviewCount:1},
    'u1:m1':{id:'u1:m1',wordKey:'solar panel',originalXP:0,misses:3,due:now,firstSeenAt:now,lastReviewAt:now,lastRatedLocalDay:'2026-12-20',remembered:false,revealedForZero:true,reviewCount:0}
   },
   session:null,mistakesSession:null,attempts:{},
   bonus:{awardedByWord:{'solar panel':{at:now,sourceMission:'u1:m1',amount:25}},total:25},
   lastObservedAt:now
  }));
 });

 await page.goto('/unit1.html');
 await expect(page.locator('.hero')).not.toContainText(/\bXP\b/);
 await expect(page.locator('.mobile-summary')).not.toContainText(/\bXP\b/);
 const u1=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_g7u1_v1')));
 expect(u1.schema).toBe(2);
 expect(u1.completed).toEqual({0:'solved',1:'unknown'});
 expect(u1.misses).toEqual({1:3});
 expect(u1.maxUnlocked).toBe(2);
 expect(u1.legacyMeta).toBe('keep-u1');
 expect('score' in u1 || 'earned' in u1).toBe(false);

 await page.goto('/unit2.html');
 await expect(page.locator('.hero')).not.toContainText(/\bXP\b/);
 const u2=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_g7u2_semester_v1')));
 expect(u2.schema).toBe(2);
 expect(u2.completed).toEqual({0:'solved',1:'unknown'});
 expect(u2.mistakes).toEqual({0:1});
 expect(u2.legacyMeta).toBe('keep-u2');
 expect('points' in u2).toBe(false);

 await page.goto('/review.html');
 await expect(page.locator('body')).not.toContainText(/\bXP\b/);
 await page.locator('[data-action="begin-today"]').click();
 // The click queues an async Web Lock; the question renders only after migration and session setup.
 await expect(page.locator('.review-step')).toBeVisible();
 const rev=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_review_v1')));
 expect(rev.schema).toBe(3);
 expect('bonus' in rev).toBe(false);
 expect(rev.cards['u1:m0'].initialOutcome).toBe('solved');
 expect(rev.cards['u1:m1'].initialOutcome).toBe('revealed');
 expect('originalXP' in rev.cards['u1:m1'] || 'revealedForZero' in rev.cards['u1:m1']).toBe(false);
});

test('X05: failed migration write and future schema never overwrite or treat as empty',async({page})=>{
 const legacy=JSON.stringify({current:0,unlocked:1,completed:{0:100},mistakes:{},points:100,tab:'play',zh:false});
 const future=JSON.stringify({schema:99,cards:{'u1:m0':{}},session:null});
 await page.addInitScript(({legacy,future})=>{
  const native=Storage.prototype.setItem;
  native.call(localStorage,'wordquest_g7u2_semester_v1',legacy);
  native.call(localStorage,'wordquest_review_v1',future);
  Storage.prototype.setItem=function(k,v){
   if(k==='wordquest_g7u2_semester_v1'||k==='wordquest_review_v1')
    throw new DOMException('QuotaExceededError','QuotaExceededError');
   return native.call(this,k,v);
  };
 },{legacy,future});
 await page.goto('/unit2.html');
 await expect(page.locator('.feedback')).toContainText('Discovery unlocked!');
 expect(await page.evaluate(()=>localStorage.getItem('wordquest_g7u2_semester_v1'))).toBe(legacy);
 await page.goto('/review.html');
 await expect(page.getByText('Review storage unavailable')).toBeVisible();
 expect(await page.evaluate(()=>localStorage.getItem('wordquest_review_v1'))).toBe(future);
});

test('Mixed-path Unit 1: old-tab earned M2 alongside migrated completed M1 is preserved',async({page})=>{
 await page.goto('/index.html');
 await page.evaluate(()=>{
  localStorage.setItem('wordquest_g7u1_v1',JSON.stringify({
   schema:2,current:1,maxUnlocked:2,
   completed:{0:'solved'},
   earned:{1:100},
   misses:{},view:'play',zh:false
  }));
 });
 await page.goto('/index.html');
 await expect(page.locator('.unitcard').first()).toContainText('2 / 23');
 await expect(page.locator('#home-entry-target')).toHaveText('Unit 1 · Mission 3');
 await page.goto('/unit1.html');
 const u1=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_g7u1_v1')));
 expect(u1.schema).toBe(2);
 expect(u1.completed).toEqual({0:'solved',1:'solved'});
 expect('earned' in u1).toBe(false);
});

test('P1 Today badge reads legacy schema 1 future due date accurately without opening review.html',async({page})=>{
 await page.goto('/index.html');
 await page.evaluate(()=>{
  const now=new Date();
  const tomorrow=new Date(now.getTime()+86400000).toISOString();
  const pad=n=>String(n).padStart(2,'0');
  const today=now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate());
  localStorage.setItem('wordquest_g7u1_v1',JSON.stringify({
   current:0,maxUnlocked:1,earned:{0:100},misses:{},score:100,view:'play',zh:false
  }));
  localStorage.setItem('wordquest_review_v1',JSON.stringify({
   schema:1,
   cards:{'u1:m0':{id:'u1:m0',wordKey:'windsurf',originalXP:100,misses:0,due:tomorrow,firstSeenAt:now.toISOString(),lastReviewAt:now.toISOString(),lastRatedLocalDay:today,remembered:false,revealedForZero:false,reviewCount:0}},
   session:null,bonus:{awardedByWord:{},total:0},lastObservedAt:now.toISOString()
  }));
 });
 await page.reload();
 await expect(page.locator('[data-review-count]')).toHaveText('0');
 const rawBefore=await page.evaluate(()=>localStorage.getItem('wordquest_review_v1'));
 await page.goto('/review.html');
 await expect(page.locator('.review-statgrid')).toContainText('0Today\'s words');
 expect(await page.evaluate(()=>localStorage.getItem('wordquest_review_v1'))).toBe(rawBefore);
});

test('In-progress wrong attempt and hint persist across refresh in mission and review',async({page})=>{
 // 1. Mission: wrong attempt + hint -> refresh -> solve -> summary shows 1 wrong try · 1 clue used & FSRS grades Again
 await page.goto('/unit2.html');
 await page.locator('[data-action="choose"][data-n="1"]').click();
 await expect(page.locator('.attempt-warning')).toBeVisible();
 await page.locator('[data-action="hint"]').click();
 await expect(page.locator('.hints .label')).toHaveText('CLUE 1');
 await page.reload();
 await expect(page.locator('[data-action="choose"][data-n="1"]')).toBeDisabled();
 await expect(page.locator('.hints .label')).toHaveText('CLUE 1');
 await page.locator('[data-action="choose"][data-n="0"]').click();
 await expect(page.locator('.attempt-summary')).toContainText('1 wrong try · 1 clue used');
 await expect(page.locator('.attempt-summary')).not.toContainText('First try');
 const revAfterMission=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_review_v1')));
 expect(revAfterMission.cards['u2:m0'].lastLog.rating).toBe(1); // FSRS Rating.Again = 1

 // 2. Review: wrong attempt + hint -> refresh -> solve -> FSRS grades Again (not Good)
 await page.evaluate(()=>{
  const now=new Date(Date.now()-2*86400000);
  const rev=JSON.parse(localStorage.getItem('wordquest_review_v1'));
  rev.cards['u2:m0'].due=now.toISOString();
  rev.cards['u2:m0'].firstSeenAt=now.toISOString();
  rev.cards['u2:m0'].lastReviewAt=now.toISOString();
  rev.cards['u2:m0'].lastRatedLocalDay='2026-12-19';
  if(rev.wordDays)Object.keys(rev.wordDays).forEach(k=>{rev.wordDays[k]='2026-12-19';});
  localStorage.setItem('wordquest_review_v1',JSON.stringify(rev));
 });
 await page.goto('/review.html?mode=today&auto=1');
 await page.locator('[data-action="choose"][data-n="1"]').click();
 await expect(page.locator('.attempt-warning')).toBeVisible();
 await page.locator('[data-action="hint"]').click();
 await expect(page.locator('.hints .label')).toHaveText('CLUE 1');
 await page.reload();
 await expect(page.locator('[data-action="choose"][data-n="1"]')).toBeDisabled();
 await expect(page.locator('.hints .label')).toHaveText('CLUE 1');
 await page.locator('[data-action="choose"][data-n="0"]').click();
 await expect(page.locator('.review-note')).toContainText('FSRS result: Again');
});


test('reopening a completion never invents first-try evidence or changes review history',async({page})=>{
 await page.goto('/unit2.html');
 await page.locator('[data-action="hint"]').click();
 await page.locator('[data-action="choose"][data-n="1"]').click();
 await page.locator('[data-action="choose"][data-n="0"]').click();
 await expect(page.locator('.attempt-summary')).toContainText('1 wrong try · 1 clue used');
 await page.reload();
 await expect(page.locator('.feedback')).toBeVisible();
 await expect(page.locator('.attempt-summary')).toHaveCount(0);
 await expect(page.locator('.feedback')).not.toContainText('First try');
 for(const outcome of ['revealed','unknown']){
  await page.evaluate(outcome=>{
    const k='wordquest_g7u2_semester_v1', s=JSON.parse(localStorage.getItem(k));
    s.completed[0]=outcome;s.zh=true;localStorage.setItem(k,JSON.stringify(s));
  },outcome);
  const before=await page.evaluate(()=>localStorage.getItem('wordquest_review_v1'));
  await page.reload();
  await expect(page.locator('.feedback h3')).toHaveText(outcome==='revealed'?'🔍 Solution unlocked':'✓ Mission completed');
  await expect(page.locator('.feedback')).not.toContainText(/First try|一次通过|Nice reasoning/);
  await expect(page.locator('.reveal-note')).toHaveCount(outcome==='revealed'?1:0);
  expect(await page.evaluate(()=>localStorage.getItem('wordquest_review_v1'))).toBe(before);
 }
});

test('two Today tabs share attempt evidence and cannot schedule a second rating',async({page,context})=>{
 await page.goto('/index.html');
 await page.evaluate(()=>localStorage.setItem('wordquest_g7u2_semester_v1',JSON.stringify({
   schema:2,current:0,completed:{0:'solved'},unlocked:1,mistakes:{},tab:'play'
 })));
 const url='/review.html?mode=today&auto=1';
 await page.goto(url);
 const second=await context.newPage();await second.goto(url);
 const correct='[data-action="choose"][data-n="0"]';
 await expect(second.locator(correct)).toBeEnabled();
 await page.locator('[data-action="hint"]').click();
 await page.locator('[data-action="choose"][data-n="1"]').click();
 await expect(page.locator('.attempt-warning')).toBeVisible();
 await second.locator(correct).click();
 await expect(second.locator('.review-note')).toContainText('FSRS result: Again');
 const saved=await second.evaluate(()=>localStorage.getItem('wordquest_review_v1'));
 const s=JSON.parse(saved);expect(s.cards['u2:m0'].lastLog.rating).toBe(1);
 expect(s.session.cursor).toBe(1);expect(Object.keys(s.attempts)).toHaveLength(1);
 await page.locator(correct).click();
 await expect(page.getByRole('alert')).toContainText('another tab');
 expect(await page.evaluate(()=>localStorage.getItem('wordquest_review_v1'))).toBe(saved);
});
