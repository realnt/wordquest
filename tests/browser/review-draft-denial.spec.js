const {test,expect}=require('@playwright/test');

const unit='wordquest_g7u2_semester_v1',key='wordquest_review_v1',id='u2:m0';
const legacy=JSON.stringify({current:0,unlocked:1,completed:{0:100},mistakes:{0:1},points:100,tab:'play',keep:'old'});
const pick=n=>'[data-action="choose"][data-n="'+n+'"]';
const click=(p,a)=>p.locator('[data-action="'+a+'"]').click();
const raw=p=>p.evaluate(k=>localStorage.getItem(k),key);
async function open(p,mode){
 await p.goto('/index.html');
 await p.evaluate(([k,v])=>localStorage.setItem(k,v),[unit,legacy]);
 await p.goto('/review.html?mode='+mode+'&auto=1');
 await expect(p.locator(pick(0))).toBeEnabled();
}
async function deny(p,n){
 await p.evaluate(([k,n])=>{
   window.rejectReviewWrites=n;
   if(window.installedDenial)return;
   window.installedDenial=true;
   const write=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,v){
     if(this===localStorage&&key===k&&window.rejectReviewWrites>0){
       window.rejectReviewWrites--;throw new DOMException('synthetic quota','QuotaExceededError');
     }
     return write.call(this,key,v);
   };
 },[key,n]);
}
for(const mode of ['today','mistakes'])for(const action of ['wrong','hint']){
 test('QA-08 '+mode+' '+action+': denied draft, Save & exit, refresh, one honest rating',async({page})=>{
   await open(page,mode);const before=await raw(page);
   await deny(page,1);
   if(action==='hint')await click(page,'hint');else await page.locator(pick(1)).click();
   await expect(page.getByRole('alert')).toContainText('Attempt not saved');
   expect(await raw(page)).toBe(before);
   await click(page,'exit');
   await expect(page.locator('.review-landing')).toBeVisible();
   await page.reload();
   const slot=mode==='today'?'session':'mistakesSession';
   const resumed=JSON.parse(await raw(page))[slot];
   expect(resumed.cursor).toBe(0);
   expect(resumed.draft).toMatchObject({id,tries:action==='wrong'?1:0,hint:action==='hint'?1:0});
   await page.locator(pick(0)).click();
   await expect(page.locator('.review-note')).toContainText(action==='wrong'?'FSRS result: Again':'FSRS result: Hard');
   const result=JSON.parse(await raw(page));
   expect(result.cards[id].lastLog.rating).toBe(action==='wrong'?1:2);
   expect(result.cards[id].reviewCount).toBe(1);expect(result[slot].cursor).toBe(1);
   expect(Object.keys(result.attempts)).toHaveLength(1);
   expect(await page.evaluate(k=>localStorage.getItem(k),unit)).toBe(legacy);
 });
}
test('QA-08 prolonged denial blocks exit, clean completion and peer grading until retry succeeds',async({page,context})=>{
 await open(page,'today');const other=await context.newPage();await other.goto('/review.html?mode=today&auto=1');
 await expect(other.locator(pick(0))).toBeEnabled();
 const before=await raw(page);await deny(page,100);
 await page.locator(pick(1)).click();await expect(page.getByRole('alert')).toContainText('Attempt not saved');
 await click(page,'exit');await click(page,'retry-draft');await page.locator(pick(0)).click();
 await expect(page.getByRole('alert')).toContainText('Attempt not saved');
 await expect(page.locator('.review-note')).toHaveCount(0);await expect(page.locator(pick(1))).toBeDisabled();
 expect(await raw(page)).toBe(before);
 if(await page.evaluate(()=>!!navigator.locks)){
   await other.locator(pick(0)).click();
   await expect(other.getByRole('alert')).toContainText('Another tab has unsaved attempts');
   expect(await raw(other)).toBe(before);
 }
 await deny(page,0);await click(page,'retry-draft');
 await expect(page.getByRole('alert')).toHaveCount(0);
 await other.locator(pick(0)).click();
 await expect(other.locator('.review-note')).toContainText('FSRS result: Again');
 const final=await raw(other);const state=JSON.parse(final);
 expect(state.session.cursor).toBe(1);expect(state.cards[id].reviewCount).toBe(1);
 expect(Object.keys(state.attempts)).toHaveLength(1);
 await page.locator(pick(0)).click();await expect(page.getByRole('alert')).toContainText('another tab');
 expect(await raw(page)).toBe(final);
});
test('QA-08 a replaced mistakes turn with the same word never receives an old unsaved attempt',async({page})=>{
 await open(page,'mistakes');await deny(page,1);
 await click(page,'hint');await expect(page.getByRole('alert')).toContainText('Attempt not saved');
 // Simulate an older tab replacing the queue outside the modern lock.
 const replacement=await page.evaluate(k=>{
   const s=JSON.parse(localStorage.getItem(k));s.mistakesSession.token+=':replacement';
   const newer=JSON.stringify(s);localStorage.setItem(k,newer);return newer;
 },key);
 await click(page,'exit');
 await expect(page.getByText('Return without saving · 不保存并返回')).toBeVisible();
 expect(await raw(page)).toBe(replacement);
 await click(page,'leave-stale');await expect(page.locator('.review-landing')).toBeVisible();
 expect(await raw(page)).toBe(replacement);
});

test('QA-08 an old tab clears mistakes between UI validation and the atomic rating snapshot',async({page})=>{
 await open(page,'mistakes');
 await page.evaluate(k=>{
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem;let reads=0;
   Storage.prototype.getItem=function(key){
     if(this===localStorage&&key===k&&++reads===3){
       const newer=JSON.parse(get.call(this,key));newer.mistakesSession=null;
       window.replacedReview=JSON.stringify(newer);set.call(this,key,window.replacedReview);
     }
     return get.call(this,key);
   };
 },key);
 await page.locator(pick(0)).click();
 await expect(page.getByRole('alert')).toContainText('Nothing was marked complete');
 await expect(page.locator('.review-note')).toHaveCount(0);
 expect(await raw(page)).toBe(await page.evaluate(()=>window.replacedReview));
 const state=JSON.parse(await raw(page));
 expect(state.mistakesSession).toBeNull();expect(Object.keys(state.attempts)).toHaveLength(0);
 expect(state.cards[id]).toBeUndefined();
});
