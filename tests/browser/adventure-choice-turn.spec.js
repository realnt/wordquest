const {test,expect}=require('@playwright/test');

const progress='wordquest_g7u1_v1',memory='wordquest_review_v1',lock='wordquest-unit-progress';
const choice=(p,word)=>p.locator('.options [data-action="choose"]').filter({hasText:word});
const action=(p,id)=>p.locator('.main-grid > div [data-action="'+id+'"]').first();
const drain=p=>p.evaluate(k=>navigator.locks.request(k,()=>{}),lock);
const stored=p=>p.evaluate(([u,r])=>[localStorage.getItem(u),localStorage.getItem(r)],[progress,memory]);
async function setup(page,context,zh,draft=false){
 // Start both isolated fixture tabs before seeding; do not race the browser's
 // first read of a new storage area against the learner interaction under test.
 const peer=await context.newPage();
 await page.goto('/unit1.html');
 await peer.goto('/unit1.html');
 const completed=Object.fromEntries(Array.from({length:8},(_,i)=>[i,'solved']));
 // An older draft can contain an attempt count without all wrong option IDs.
 const raw=JSON.stringify({schema:2,current:8,maxUnlocked:8,completed,
   misses:draft?{8:2}:{},drafts:draft?{8:{tries:2,wrongChoices:[2],feedback:'wrong'}}:{},
   view:'play',zh,legacyMeta:'keep'});
 await page.evaluate(([k,v])=>localStorage.setItem(k,v),[progress,raw]);
 await expect.poll(async()=>(await stored(peer))[0]).toBe(raw);
 await page.reload();await peer.reload();
 await expect(choice(page,'camping')).toBeVisible();
 await expect(choice(peer,'camping')).toBeVisible();
 await action(page,'view').click();
 const tile=page.locator('.maptile[data-n="8"]');
 await expect(tile).not.toContainText('⛺');
 await tile.click();
 await expect(choice(page,'camping')).toBeVisible();
 await expect(page.locator('.story .mission-emoji')).toHaveCount(0);
 await drain(page);
 return peer;
}
async function hold(peer){
 await peer.evaluate(k=>new Promise(ok=>navigator.locks.request(k,()=>new Promise(done=>{
   window.releaseTestLock=done;ok();
 }))),lock);
}
async function release(peer,pending){
 expect(await peer.evaluate(async k=>(await navigator.locks.query()).pending.filter(x=>x.name===k).length,lock)).toBe(pending);
 await peer.evaluate(()=>window.releaseTestLock());
 await drain(peer);
}
async function enter(page,c){await c.focus();await page.keyboard.press('Enter');}
for(const mode of ['queued-key','queued-click','focus-between']){
 test('Club Weekend: a still-valid second answer survives wrong feedback ('+mode+')',async({page,context,isMobile})=>{
   const peer=await setup(page,context,isMobile);
   await hold(peer);
   const wrong=choice(page,'hiking'),right=choice(page,'camping');
   if(mode==='queued-click')await wrong.click();else await enter(page,wrong);
   if(mode==='focus-between'){
     await right.focus();await release(peer,1);
     await expect(right).toBeFocused();
     await expect(page.locator('.story .mission-emoji')).toHaveCount(0);
     await page.keyboard.press('Enter');
   }else{
     if(mode==='queued-click')await right.click();else await enter(page,right);
     await release(peer,2);
   }
   await drain(page);
   await expect(page.locator('.story .mission-emoji')).toHaveText('⛺');
   const raw=await stored(page),[u,r]=raw.map(JSON.parse);
   expect(u).toMatchObject({completed:{8:'solved'},misses:{8:1},legacyMeta:'keep'});
   expect(u.score).toBeUndefined();
   expect(Object.keys(r.cards)).toEqual(['u1:m8']);
   expect(r.cards['u1:m8'].reviewCount).toBe(0);
   expect(Object.keys(r.attempts)).toHaveLength(0);
   await action(page,'replay').click();
   await wrong.click();await right.click();
   await expect(page.locator('.feedback')).toContainText('Practice complete');
   expect(await stored(page)).toEqual(raw);
 });
}
test('Third wrong answer ends the choice turn even with the correct answer queued',async({page,context,isMobile})=>{
 const peer=await setup(page,context,isMobile,true);
 await hold(peer);await choice(page,'hiking').click();await choice(page,'camping').click();await release(peer,2);
 await expect(action(page,'reveal')).toBeVisible();
 await expect(choice(page,'camping')).toBeDisabled();
 await expect(page.locator('.story .mission-emoji')).toHaveCount(0);
 const [u,r]=await stored(page);
 expect(JSON.parse(u).misses[8]).toBe(3);expect(JSON.parse(u).completed[8]).toBeUndefined();expect(r).toBeNull();
});
for(const leave of ['jump','peer-reset','peer-solve']){
 test('A stale choice cannot cross '+leave,async({page,context,isMobile})=>{
   const peer=await setup(page,context,isMobile);
   if(leave==='peer-reset'){await action(peer,'view').click();await expect(action(peer,'restart')).toBeVisible();}
   await hold(peer);
   if(leave==='jump')await page.locator('.sidebar [data-action="jump"][data-n="7"]').click();
   else if(leave==='peer-solve')await choice(peer,'camping').click();
   else{
     peer.once('dialog',dialog=>dialog.accept());await action(peer,'restart').click();
   }
   await choice(page,'hiking').click();await choice(page,'camping').click();await release(peer,3);
   const [u,r]=(await stored(page)).map(JSON.parse);
   expect(u.misses).toEqual({});
   if(leave==='peer-solve'){
     expect(u.completed[8]).toBe('solved');expect(Object.keys(r.cards)).toEqual(['u1:m8']);
     expect(r.cards['u1:m8'].reviewCount).toBe(0);
   }else{
     expect(u.current).toBe(leave==='jump'?7:0);
     expect(u.completed[8]).toBeUndefined();expect(r).toBeNull();
   }
 });
}

// An intervening accepted command has priority over the old displayed answer.
// Drive actual Enter/click input while a sibling holds the shared lock.
for(const mode of ['key','click']){
 for(const command of ['jump','map','hint']){
  test('Wrong → '+command+' → old answer respects input order ('+mode+')',async({page,context,isMobile})=>{
    const peer=await setup(page,context,isMobile);
    const wrong=choice(page,'hiking'),right=choice(page,'camping');
    const middle=command==='jump'?page.locator('.sidebar [data-action="jump"][data-n="7"]'):
      command==='map'?action(page,'view'):action(page,'hint');
    const activate=el=>mode==='key'?enter(page,el):el.click();
    await hold(peer);
    await activate(wrong);await activate(middle);await activate(right);
    await release(peer,3);
    let [u,r]=(await stored(page)).map(JSON.parse);
    expect(u.misses).toEqual({8:1});
    expect(u.completed[8]).toBeUndefined();
    expect(r).toBeNull();
    const mission=page.locator('.mission-title');
    if(command==='jump'){
      expect(u.current).toBe(7);
      await expect(mission).toHaveText('Robot Test');
      await expect(page.locator('.sidebar [data-action="jump"][data-n="7"]')).toHaveClass(/current/);
    }else if(command==='map'){
      expect(u.view).toBe('map');
      await expect(page.locator('.maptile[data-n="8"]')).not.toContainText('⛺');
    }else{
      await expect(mission).toHaveText('Club Weekend');
      await expect(page.locator('.hints')).toContainText('CLUE 1');
      await expect(page.locator('.story .mission-emoji')).toHaveCount(0);
      expect(u.drafts[8]).toMatchObject({tries:1,hint:1,wrongChoices:[0]});
      if(mode==='key')await expect(right).toBeFocused();
    }
    // A *new* explicit correct answer after the intervening command is valid.
    // Go back if we left the mission; do not count the earlier queued click.
    if(command==='jump')await page.locator('.sidebar [data-action="jump"][data-n="8"]').click();
    if(command==='map')await page.locator('.maptile[data-n="8"]').click();
    await expect(right).toBeEnabled();
    await activate(right);await drain(page);
    await expect(page.locator('.story .mission-emoji')).toHaveText('⛺');
    await expect(page.locator('.attempt-summary')).toContainText(command==='hint'?'1 clue used':'0 clues used');
    [u,r]=(await stored(page)).map(JSON.parse);
    expect(u.misses).toEqual({8:1});
    expect(u.completed[8]).toBe('solved');
    expect(Object.keys(r.cards)).toEqual(['u1:m8']);
    expect(r.cards['u1:m8'].reviewCount).toBe(0);
    expect(Object.keys(r.attempts)).toHaveLength(0);
  });
 }
}
test('A queued duplicate wrong choice does not count twice',async({page,context,isMobile})=>{
 const peer=await setup(page,context,isMobile);
 await hold(peer);
 await enter(page,choice(page,'hiking'));await enter(page,choice(page,'hiking'));await enter(page,choice(page,'camping'));
 await release(peer,3);
 await expect(page.locator('.story .mission-emoji')).toHaveText('⛺');
 const [u,r]=(await stored(page)).map(JSON.parse);
 expect(u.misses).toEqual({8:1});expect(u.completed[8]).toBe('solved');expect(Object.keys(r.cards)).toEqual(['u1:m8']);
});
