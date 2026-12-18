const {test,expect}=require('@playwright/test');

const unitKey=n=>n===1?'wordquest_g7u1_v1':'wordquest_g7u'+n+'_semester_v1';
const homeEntry=page=>page.locator('#home-entry-link');
const card=(page,n)=>page.locator('#cards .unitcard').nth(n-1);
const title=page=>page.locator('.mission-title');
const stored=page=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).sort()));
const question=(page,n)=>expect(page.locator('.stage-title .eyebrow')).toContainText('MISSION '+n+' /');
const option=page=>page.locator('.token:not([disabled]),.option:not([disabled])').first();
const progress=(n,complete,view='vault')=>{
 const records=Object.fromEntries(Array.from({length:complete},(_,i)=>[i,i===2?0:100]));
 const score=Object.values(records).reduce((a,b)=>a+b,0),current=Math.max(0,complete-1);
 return n===1?{current,maxUnlocked:complete,earned:records,misses:{},score,view,zh:true,legacy:'keep'}
 :{current,unlocked:complete,completed:records,mistakes:{},points:score,tab:view,zh:true,legacy:'keep'};
};
async function seed(page,units={},options={}){
 const raw=Object.fromEntries(Object.entries(units).map(([n,x])=>[unitKey(Number(n)),typeof x==='string'?x:JSON.stringify(x)]));
 await page.addInitScript(({raw,options})=>{
   const read=Storage.prototype.getItem;
   const review='wordquest_review_v1';
   const date=new Date(),day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
   const session=options.emptyToday?{kind:'today',day,ids:[],cursor:0,results:[]}:null;
   if(options.review)raw[review]=JSON.stringify({schema:1,cards:{},session,
     bonus:{awardedByWord:{},total:0},lastObservedAt:null});
   for(const [key,value] of Object.entries(raw))if(read.call(localStorage,key)===null)localStorage.setItem(key,value);
   if(options.denyUnit1)Storage.prototype.getItem=function(key){
     if(key==='wordquest_g7u1_v1')throw new DOMException('Synthetic denied read','SecurityError');
     return read.call(this,key);
   };
 },{raw,options});
}
async function keyboardOpen(page,link){
 await link.focus();
 await expect(link).toBeFocused();
 await page.keyboard.press('Enter');
}

test('fresh Start is a single keyboard action with an answerable first mission and no writes',async({page})=>{
 if(page.viewportSize().width<600)await page.setViewportSize({width:375,height:667});
 await page.goto('/index.html');
 const existing=await stored(page),link=homeEntry(page);
 await expect(link).toHaveText(/Start Adventure.*开始冒险/);
 await expect(page.locator('#home-entry-target')).toHaveText('Unit 1 · Mission 1');
 await expect(link).toHaveAttribute('aria-describedby','home-entry-target');
 const box=await link.boundingBox(),height=page.viewportSize().height;
 expect(box.y+box.height).toBeLessThanOrEqual(height);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await expect(page.locator('.wq-today-link')).toHaveAttribute('href','review.html?mode=today&auto=1');
 await keyboardOpen(page,link);
 await expect(title(page)).toHaveText('Catch the Wind');
 await expect(title(page)).toBeFocused();
 await expect(option(page)).toBeEnabled();
 expect(await stored(page)).toEqual(existing);
 await page.reload();
 await question(page,1);
 expect(await stored(page)).toEqual(existing);
});

test('unit card opens the next question rather than restoring the saved Vault',async({page})=>{
 await seed(page,{1:progress(1,9,'vault')},{review:true});
 await page.goto('/index.html');
 const saved=await stored(page);
 await card(page,1).click();
 await question(page,10);
 await expect(option(page)).toBeEnabled();
 await expect(page.locator('#vault-results')).toHaveCount(0);
 expect(await stored(page)).toEqual(saved);
});

for(const view of ['vault','map','result','play']){
 test('legacy '+view+' is preserved on its own, but home and unit card continue at Mission 10',async({page})=>{
   await seed(page,{1:progress(1,9,view),2:progress(2,1)},{review:true,emptyToday:true});
   await page.goto('/unit1.html');
   const viewMarker=page.locator({vault:'#vault-results',map:'.maptile',result:'.success-banner',play:'.feedback'}[view]).first();
   await expect(viewMarker).toBeVisible();
   const saved=await stored(page);
   await page.reload();
   await expect(viewMarker).toBeVisible();
   await page.locator('.wq-brand').click();
   await expect(homeEntry(page)).toHaveText(/Continue.*继续闯关/);
   await expect(page.locator('#home-entry-target')).toHaveText('Unit 1 · Mission 10');
   await expect(homeEntry(page)).toHaveAttribute('href','unit1.html?entry=next');
   await homeEntry(page).click();
   await question(page,10);
   await expect(option(page)).toBeEnabled();
   await expect(page.locator('.feedback')).toHaveCount(0);
   await expect(page.locator('.cn-title')).toBeVisible();
   expect(await stored(page)).toEqual(saved);
   await page.reload();
   await question(page,10);
   await expect(option(page)).toBeEnabled();
   expect(await stored(page)).toEqual(saved);
   await page.locator('.wq-brand').click();
   await card(page,1).click();
   await question(page,10);
   expect(await stored(page)).toEqual(saved);
 });
}

test('a genuine completion after entering stays on that mission after refresh; replay does not award twice',async({page})=>{
 await seed(page,{1:progress(1,9),2:progress(2,1)},{review:true});
 await page.goto('/index.html');
 await homeEntry(page).click();
 await question(page,10);
 for(const n of [0,2])await page.locator('[data-action="part"][data-n="'+n+'"]').click();
 await page.locator('[data-action="check"]').click();
 await expect(page.locator('.mission-xp')).toContainText('+100 Mission XP');
 const saved=await stored(page);
 expect(JSON.parse(saved[unitKey(1)]).earned[9]).toBe(100);
 expect(Object.keys(JSON.parse(saved.wordquest_review_v1).cards)).toEqual(['u1:m9']);
 await page.reload();
 await question(page,10);
 await expect(page.locator('[data-action="replay"]')).toBeVisible();
 expect(await stored(page)).toEqual(saved);
 await page.locator('[data-action="replay"]').click();
 for(const n of [0,2])await page.locator('[data-action="part"][data-n="'+n+'"]').click();
 await page.locator('[data-action="check"]').click();
 await expect(page.locator('.feedback')).toContainText('Practice complete');
 expect(await stored(page)).toEqual(saved);
});

test('started units outrank new units; choose the lowest started unit or explicitly switch to another',async({page})=>{
 await seed(page,{2:progress(2,1),4:progress(4,3)},{review:true,emptyToday:true});
 await page.goto('/index.html');
 const saved=await stored(page);
 await expect(page.locator('#home-entry-target')).toHaveText('Unit 2 · Mission 2');
 await expect(homeEntry(page)).toHaveAttribute('href','unit2.html?entry=next');
 await page.locator('.wq-today-link').click();
 const next=page.getByRole('link',{name:/Continue · Unit 2 · Mission 2/});
 await expect(next).toHaveAttribute('href','unit2.html?entry=next');
 const afterToday=await stored(page);
 expect(afterToday).toEqual(saved);
 await next.click();
 await question(page,2);
 await expect(option(page)).toBeEnabled();
 expect(await stored(page)).toEqual(saved);
 await page.locator('.wq-brand').click();
 await card(page,4).click();
 await question(page,4);
 await expect(option(page)).toBeEnabled();
 expect(await stored(page)).toEqual(saved);
});

for(const problem of ['denied','inconsistent']){
 test(problem+' progress warns, enables unit selection, and never opens the locked mission',async({page})=>{
   const bad=problem==='denied'?progress(1,9):{...progress(1,1),current:13};
   await seed(page,{1:bad,2:progress(2,1)},{denyUnit1:problem==='denied',review:true});
   await page.goto('/index.html');
   const before=await stored(page);
   await expect(homeEntry(page)).toHaveText(/Choose a unit.*选择单元/);
   await expect(page.locator('#home-entry-warning')).toBeVisible();
   await keyboardOpen(page,homeEntry(page));
   await expect(page).toHaveURL(/#cards$/);
   await card(page,1).click();
   await expect(page.getByRole('alert')).toContainText('Your saved progress was not changed');
   await expect(page.locator('#entry-unavailable')).toBeFocused();
   await expect(title(page)).toHaveCount(0);
   await expect(option(page)).toHaveCount(0);
   expect(await stored(page)).toEqual(before);
   await page.getByRole('link',{name:/Choose a unit/}).click();
   await card(page,2).click();
   await question(page,2);
   expect(await stored(page)).toEqual(before);
 });
}

test('all complete opens review overview and links to a replay without starting another review',async({page})=>{
 const counts=[23,17,17,17,17,18];
 await seed(page,Object.fromEntries(counts.map((n,i)=>[i+1,progress(i+1,n)])),{review:true,emptyToday:true});
 await page.goto('/index.html');
 const saved=await stored(page);
 await expect(homeEntry(page)).toHaveText(/Review overview.*复习总览/);
 await expect(homeEntry(page)).toHaveAttribute('href','review.html');
 await homeEntry(page).click();
 await expect(page.getByRole('heading',{name:'Keep your discoveries alive'})).toBeVisible();
 expect(await stored(page)).toEqual(saved);
 await page.getByRole('button',{name:'View today’s practice'}).click();
 await expect(page.getByRole('heading',{name:/Nothing due today/})).toBeVisible();
 await page.getByRole('link',{name:/Choose a unit to replay/}).click();
 await card(page,1).click();
 await expect(page.locator('.maptile').first()).toBeVisible();
 expect(await stored(page)).toEqual(saved);
});

for(const problem of ['corrupt','denied']){
 test('Today zero-due '+problem+' unit data warns and links directly to unit selection',async({page})=>{
   await seed(page,{1:problem==='corrupt'?'not JSON':progress(1,9),2:progress(2,1)},
     {review:true,emptyToday:true,denyUnit1:problem==='denied'});
   await page.goto('/review.html?mode=today&auto=1');
   await expect(page.getByRole('heading',{name:/Nothing due today/})).toBeVisible();
   const result=page.locator('.review-finish'),before=await stored(page);
   const warning=result.getByRole('status');
   await expect(warning).toContainText('Saved mission progress could not be verified');
   await expect(warning.locator('[lang="zh-CN"]')).toHaveText('无法核对闯关存档。');
   await expect(result.getByRole('link',{name:/Continue/})).toHaveCount(0);
   const choose=result.getByRole('link',{name:/Choose a unit.*选择单元/});
   await expect(choose).toHaveAttribute('href','index.html#cards');
   await keyboardOpen(page,choose);
   await expect(page).toHaveURL(/index\.html#cards$/);
   await card(page,2).click();
   await question(page,2);
   await expect(option(page)).toBeEnabled();
   expect(await stored(page)).toEqual(before);
 });
}

test('a stale Today Continue re-reads progress and never opens the newly answered mission',async({page,context})=>{
 await seed(page,{1:progress(1,9)},{review:true,emptyToday:true});
 await page.goto('/review.html?mode=today&auto=1');
 const link=page.getByRole('link',{name:/Continue · Unit 1 · Mission 10/});
 await expect(link).toHaveAttribute('href','unit1.html?entry=next');
 const another=await context.newPage();
 await another.goto('/index.html');
 const advanced=progress(1,10,'play');
 await another.evaluate(({key,save})=>localStorage.setItem(key,save),
   {key:unitKey(1),save:JSON.stringify(advanced)});
 await another.close();
 const before=await stored(page);
 await expect(link).toBeVisible();
 await keyboardOpen(page,link);
 await question(page,11);
 await expect(option(page)).toBeEnabled();
 await expect(page.locator('.feedback')).toHaveCount(0);
 expect(await stored(page)).toEqual(before);
 await page.reload();
 await question(page,11);
 expect(await stored(page)).toEqual(before);
});
