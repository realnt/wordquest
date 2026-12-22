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
 const rev=await page.evaluate(()=>JSON.parse(localStorage.getItem('wordquest_review_v1')));
 expect(rev.schema).toBe(2);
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
