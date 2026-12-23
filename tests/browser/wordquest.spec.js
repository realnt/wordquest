const {test,expect}=require('@playwright/test');

const progressKey=unit=>unit===1?'wordquest_g7u1_v1':'wordquest_g7u'+unit+'_semester_v1';
const storage=async(page,key)=>page.evaluate(k=>localStorage.getItem(k),key);

for(let unit=1;unit<=6;unit++){
  test('Unit '+unit+': navigation, vault, map and version',async({page})=>{
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto('/unit'+unit+'.html');
    await expect(page.locator('.wq-header')).toBeVisible();
    await expect(page.locator('[data-wordquest-version]')).toHaveText('v1.6.0');
    await expect(page.locator('.mission-title')).toBeVisible();
    await expect(page.locator('.speech-settings-trigger')).toBeVisible();
    await page.locator('.wq-nav [data-view="map"]').click();
    await expect(page.locator('.maptile').first()).toBeVisible();
    await page.locator('.wq-nav [data-view="vault"]').click();
    await expect(page.locator('#vault-results')).toContainText('Play a mission');
    await expect(page.locator('#vault-results .speak-word')).toHaveCount(0);
    await page.locator('.wq-nav [data-view="play"]').click();
    await expect(page.locator('.mission-title')).toBeVisible();
    expect(errors).toEqual([]);
  });
}

test('Vault search excludes both terms and translations of locked missions',async({page})=>{
  await page.goto('/unit1.html');
  await page.locator('.wq-nav [data-view="vault"]').click();
  const search=page.locator('#search');
  await search.focus();
  await search.pressSequentially('windsurf');
  await expect(search).toBeFocused();
  await expect(page.locator('#vault-results')).not.toContainText('windsurf');
  await expect(page.locator('#vault-results [data-speak-word]')).toHaveCount(0);
  await expect(search).toHaveAccessibleName('Search unlocked vocabulary');

  await page.locator('.wq-nav [data-view="play"]').click();
  await page.locator('[data-action="part"][data-n="2"]').click();
  await page.locator('[data-action="part"][data-n="0"]').click();
  await page.locator('[data-action="check"]').click();
  await expect(page.locator('.feedback')).toBeVisible();
  await expect(page.locator('.mission-xp')).toHaveCount(0);
  await page.locator('.wq-nav [data-view="vault"]').click();
  await expect(page.locator('#vault-results b')).toHaveText('windsurf');
  await search.fill('帆板');
  await expect(page.locator('#vault-results [data-speak-word]')).toHaveAttribute('data-speak-word','windsurf');
  await search.fill('好奇');
  await expect(page.locator('#vault-results')).toContainText('No matches among unlocked words');
  await expect(page.locator('#vault-results [data-speak-word]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#vault-results b')).toHaveText('windsurf');
  await expect(page.locator('#vault-results')).not.toContainText('curious');
  const savedU1=JSON.parse(await storage(page,progressKey(1)));
  expect(savedU1.completed['0']).toBe('solved');
  expect('score' in savedU1).toBe(false);
});

test('Unit 1 Vault finds camp by its curated inflection only after Mission 9',async({page})=>{
  const key=progressKey(1),reviewKey='wordquest_review_v1';
  const saved=()=>Promise.all([storage(page,key),storage(page,reviewKey)]);
  const seed={
    schema:2,current:8,maxUnlocked:8,completed:Object.fromEntries(Array.from({length:8},(_,i)=>[i,'solved'])),
    misses:{},zh:false,view:'vault'
  };
  await page.goto('/unit1.html');
  await page.evaluate(([k,data])=>localStorage.setItem(k,JSON.stringify(data)),[key,seed]);
  await page.reload();

  const results=page.locator('#vault-results'),search=page.locator('#search');
  const cards=results.locator('.vword'),voice=results.locator('[data-speak-word]');
  const queries=['camp','camping','露营'];
  const before=await saved();
  await expect(cards).toHaveCount(7);
  await expect(page.locator('.progress-row')).toContainText('8 / 23 missions finished');
  await expect(page.locator('.pill',{hasText:'7 unlocked · 43 entries'})).toBeVisible();
  for(const query of queries){
    await search.fill(query);
    await expect(cards).toHaveCount(0);
    await expect(voice).toHaveCount(0);
  }
  expect(await saved()).toEqual(before);

  await page.locator('.wq-nav [data-view="play"]').click();
  await expect(page.locator('.stage-title .eyebrow')).toHaveText('MISSION 9 / 23');
  await page.locator('[data-action="choose"][data-n="1"]').click();
  await expect(page.locator('.feedback')).toContainText('Discovery unlocked!');
  await page.locator('.wq-nav [data-view="vault"]').click();
  await search.fill('');
  await expect(cards).toHaveCount(8);
  await expect(page.locator('.progress-row')).toContainText('9 / 23 missions finished');
  await expect(page.locator('.pill',{hasText:'8 unlocked · 43 entries'})).toBeVisible();
  const after=await saved();
  expect(after[1]).toBeTruthy();
  for(const query of queries){
    await search.fill(query);
    await expect(cards).toHaveCount(1);
    await expect(cards.locator('b')).toHaveText('camp');
    await expect(cards.locator('small')).toHaveText('露营；营地');
    await expect(voice).toHaveCount(1);
    await expect(voice).toHaveAttribute('data-speak-word','camp');
  }
  await page.reload();
  await search.fill('camping');
  await expect(cards.locator('b')).toHaveText('camp');
  expect(await saved()).toEqual(after);
});

test('Vault migrates legacy zero-XP completion to unknown and unlocks extra words after the unit',async({page})=>{
  await page.goto('/unit2.html');
  const key=progressKey(2);
  await page.evaluate(({key})=>{
    const record={current:0,unlocked:1,completed:{0:0},mistakes:{0:3},points:0,zh:false,tab:'vault'};
    localStorage.setItem(key,JSON.stringify(record));
  },{key});
  await page.reload();
  await expect(page.locator('#vault-results b')).toHaveText('weak');
  await expect(page.locator('#vault-results')).not.toContainText('honest');
  await expect(page.locator('#vault-results')).not.toContainText('radio');
  const migrated=JSON.parse(await storage(page,key));
  expect(migrated.schema).toBe(2);
  expect(migrated.completed).toEqual({0:'unknown'});
  expect(migrated.mistakes).toEqual({0:3});
  expect('points' in migrated).toBe(false);
  await page.evaluate(({key})=>{
    const data=JSON.parse(localStorage.getItem(key));
    data.completed=Object.fromEntries(Array.from({length:17},(_,i)=>[i,'unknown']));
    localStorage.setItem(key,JSON.stringify(data));
  },{key});
  await page.reload();
  await expect(page.locator('#vault-results .vword')).toHaveCount(48);
  await expect(page.locator('#vault-results')).toContainText('radio');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('Unit 1: replay word-building and protect saved completion state',async({page})=>{
  await page.goto('/unit1.html');
  await page.locator('[data-action="part"][data-n="2"]').click();
  await page.locator('[data-action="part"][data-n="0"]').click();
  await page.locator('[data-action="check"]').click();
  await expect(page.locator('.feedback')).toBeVisible();
  const original=await storage(page,progressKey(1));
  expect(JSON.parse(original).completed['0']).toBe('solved');
  await expect(page.locator('.mission-xp')).toHaveCount(0);
  await page.locator('[data-action="replay"]').click();
  await expect(page.locator('.practice-note').first()).toBeVisible();
  await expect(page.locator('[data-action="part"][data-n="2"]')).toBeEnabled();
  expect(await storage(page,progressKey(1))).toBe(original);
  await page.locator('[data-action="part"][data-n="2"]').click();
  await page.locator('[data-action="part"][data-n="0"]').click();
  await page.locator('[data-action="check"]').click();
  await expect(page.locator('.feedback')).toContainText('Practice complete');
  expect(await storage(page,progressKey(1))).toBe(original);
  await page.locator('[data-action="replay"]').click();
  for(let i=0;i<3;i++){
    await page.locator('[data-action="part"][data-n="0"]').click();
    await page.locator('[data-action="check"]').click();
  }
  await expect(page.locator('[data-action="reveal"]')).toBeVisible();
  await page.locator('[data-action="reveal"]').click();
  await expect(page.locator('.feedback')).toContainText('Practice complete');
  expect(await storage(page,progressKey(1))).toBe(original);
  await page.reload();
  await expect(page.locator('[data-action="replay"]')).toBeVisible();
});

test('empty word build in a mission prompts without spending a try or moving focus',async({page})=>{
  await page.goto('/unit1.html');
  const check=page.getByRole('button',{name:'Check the word'});
  const prompt=page.locator('.build-prompt');
  const original=await storage(page,progressKey(1));
  await check.press('Enter');
  await expect(prompt).toBeVisible();
  await expect(prompt).toHaveAttribute('role','status');
  await expect(prompt).toHaveText('Select word parts before checking.');
  await expect(check).toBeFocused();
  await check.press('Enter');
  expect(await storage(page,progressKey(1))).toBe(original);
  await expect(page.locator('[data-action="reveal"]')).toHaveCount(0);
  await page.locator('[data-action="part"][data-n="2"]').click();
  await expect(prompt).toBeEmpty();
  await page.locator('[data-action="part"][data-n="0"]').click();
  await check.click();
  await expect(page.locator('.feedback')).toBeVisible();
  await expect(page.locator('.mission-xp')).toHaveCount(0);
  expect(JSON.parse(await storage(page,progressKey(1))).completed['0']).toBe('solved');
  await page.locator('[data-action="replay"]').click();
  await check.click();
  await expect(prompt).toBeVisible();
  expect(JSON.parse(await storage(page,progressKey(1))).completed['0']).toBe('solved');
});

test('Unit 2: retry choice, reveal solution and maintain original completion state',async({page})=>{
  await page.goto('/unit2.html');
  await page.locator('[data-action="choose"][data-n="0"]').click();
  await expect(page.locator('.feedback')).toBeVisible();
  await expect(page.locator('.mission-xp')).toHaveCount(0);
  const saved=await storage(page,progressKey(2));
  expect(JSON.parse(saved).completed['0']).toBe('solved');
  await page.locator('[data-action="replay"]').click();
  await expect(page.locator('.practice-note').first()).toBeVisible();
  await page.locator('[data-action="choose"][data-n="1"]').click();
  expect(await storage(page,progressKey(2))).toBe(saved);
  await page.locator('[data-action="choose"][data-n="0"]').click();
  await expect(page.locator('.feedback')).toContainText('Practice complete');
  expect(await storage(page,progressKey(2))).toBe(saved);
  await page.locator('[data-action="replay"]').click();
  await page.locator('[data-action="choose"][data-n="1"]').click();
  await expect(page.locator('[data-action="choose"][data-n="1"]')).toBeDisabled();
  await page.locator('[data-action="choose"][data-n="2"]').click();
  await page.locator('[data-action="choose"][data-n="0"]').click();
  expect(await storage(page,progressKey(2))).toBe(saved);
});

test('voice settings remain compact and preferences persist',async({page})=>{
  await page.goto('/unit1.html');
  const trigger=page.locator('.speech-settings-trigger');
  const panel=page.locator('.speech-accent-control');
  await expect(panel).toBeHidden();
  await trigger.click();
  await expect(panel).toBeVisible();
  await panel.locator('.speech-accent-select').selectOption('en-US');
  await expect.poll(()=>storage(page,'wordquest_speech_accent_v1')).toBe('en-US');
  const speed=panel.locator('.speech-speed-range');
  await speed.focus();
  await speed.press('End');
  await expect.poll(()=>storage(page,'wordquest_speech_speed_v1')).toBe('1.20');
  await panel.locator('.speech-settings-confirm').click();
  await expect(panel).toBeHidden();
  await page.reload();
  await expect(panel).toBeHidden();
  await trigger.click();
  await expect(panel.locator('.speech-accent-select')).toHaveValue('en-US');
  await expect(panel.locator('.speech-speed-range')).toHaveValue('1.2');
  await expect.poll(()=>storage(page,'wordquest_speech_speed_v1')).toBe('1.20');
});

test('homepage: six units and version displayed',async({page})=>{
  await page.goto('/index.html');
  await expect(page.locator('[data-wordquest-version]')).toHaveText('v1.6.0');
  await expect(page.locator('.unitcard')).toHaveCount(6);
  await expect(page.locator('#home-progress-count')).toContainText('0 / 109');
});


test('learning integrity: stable choices, no map spoilers, fair retries',async({page})=>{
 await page.goto('/unit2.html');
 await expect(page.locator('html')).toHaveAttribute('lang','en');
 const order=()=>page.locator('.option').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-n')));
 const before=await order();
 await page.locator('[data-action="hint"]').click();
 expect(await order()).toEqual(before);
 await page.locator('[data-action="choose"][data-n="1"]').click();
 await expect(page.locator('[data-action="choose"][data-n="1"]')).toBeDisabled();
 const saved=await storage(page,progressKey(2));
 expect(JSON.parse(saved).mistakes['0']).toBe(1);
 await page.locator('[data-action="choose"][data-n="1"]').dispatchEvent('click');
 expect(await storage(page,progressKey(2))).toBe(saved);
 expect(await order()).toEqual(before);
 await page.locator('.wq-nav [data-view="map"]').click();
 await expect(page.locator('.maptile').first()).toContainText('Solve to reveal');
 await expect(page.locator('.maptile').first()).not.toContainText('weak');
 await page.locator('.wq-nav [data-view="play"]').click();
 await page.locator('[data-action="choose"][data-n="0"]').click();
 await expect(page.locator('.feedback')).toBeVisible();
 await expect(page.locator('.mission-xp')).toHaveCount(0);
 expect(JSON.parse(await storage(page,progressKey(2))).completed['0']).toBe('solved');
 await page.locator('.wq-nav [data-view="map"]').click();
 await expect(page.locator('.maptile').first()).toContainText('weak');
});
for(const name of ['index.html','unit1.html','unit2.html','unit3.html','unit4.html','unit5.html','unit6.html']){
 test('document language: '+name,async({page})=>{
  await page.goto('/'+name);
  await expect(page.locator('html')).toHaveAttribute('lang','en');
 });
}

test('First solve records learning state without XP and Replay leaves saved state untouched', async ({page})=>{
  await page.goto('/unit2.html');
  const note=page.locator('.mission-xp');
  const choose=n=>page.locator('[data-action="choose"][data-n="'+n+'"]').click();
  await choose(1);
  await page.locator('[data-action="hint"]').click();
  await expect(note).toHaveCount(0);
  await choose(0);
  await expect(page.locator('.feedback')).toContainText('Discovery unlocked!');
  await expect(note).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/\bXP\b/);
  const saved=await storage(page,progressKey(2));
  const parsed=JSON.parse(saved);
  expect(parsed.completed['0']).toBe('solved');
  expect(parsed.mistakes['0']).toBe(1);
  expect('points' in parsed).toBe(false);
  await page.locator('[data-action="replay"]').click();
  await choose(0);
  await expect(page.locator('.feedback')).toContainText('Practice complete');
  await expect(note).toHaveCount(0);
  expect(await storage(page,progressKey(2))).toBe(saved);
  await page.reload();
  await expect(page.locator('[data-action="replay"]')).toBeVisible();
  await expect(note).toHaveCount(0);
  expect(await storage(page,progressKey(2))).toBe(saved);
});

test('Reveal unlocks next mission and records revealed state without XP', async ({page})=>{
  await page.goto('/unit1.html');
  for(let i=0;i<3;i++){
    await page.locator('[data-action="part"][data-n="0"]').click();
    await page.locator('[data-action="check"]').click();
  }
  await page.locator('[data-action="reveal"]').click();
  await expect(page.locator('.reveal-note')).toContainText('Solution revealed');
  await expect(page.locator('.reveal-note')).not.toContainText('XP');
  await expect(page.locator('.mission-xp')).toHaveCount(0);
  const saved=JSON.parse(await storage(page,progressKey(1)));
  expect(saved.completed['0']).toBe('revealed');
  expect(saved.maxUnlocked).toBe(1);
  expect('score' in saved || 'earned' in saved).toBe(false);
});

for(const unit of [1,2]){
 test('Unit '+unit+': a stale tab cannot overwrite saved progress or undo a reset',async({page,context})=>{
  const key=progressKey(unit),other=progressKey(unit===1?2:1);
  const review='wordquest_review_v1',legacy=unit===1;
  const b=await context.newPage();
  await page.goto('/unit'+unit+'.html');
  await b.goto('/unit'+unit+'.html');
  const read=async()=>JSON.parse(await storage(page,key));
  const solve=async p=>{
   if(legacy){
    await p.locator('[data-action="part"][data-n="2"]').click();
    await p.locator('[data-action="part"][data-n="0"]').click();
    await p.locator('[data-action="check"]').click();
   }else await p.locator('[data-action="choose"][data-n="0"]').click();
  };
  if(legacy){
   await page.locator('[data-action="part"][data-n="0"]').click();
   await page.locator('[data-action="check"]').click();
  }else await page.locator('[data-action="choose"][data-n="1"]').click();
  await expect(page.locator('.attempt-warning')).toBeVisible();
  await solve(page);
  await expect(page.locator('.feedback')).toContainText('Discovery unlocked!');
  const before=await read(),beforeReview=await storage(page,review);
  const misses=legacy?'misses':'mistakes',unlocked=legacy?'maxUnlocked':'unlocked';
  expect(before.completed['0']).toBe('solved');
  expect('score' in before || 'points' in before || 'earned' in before).toBe(false);
  expect(beforeReview).toBeTruthy();
  await b.locator('.wq-nav [data-view="vault"]').click();
  await expect(b.locator('#search')).toBeVisible();
  await b.locator('.wq-nav [data-view="map"]').click();
  await expect(b.locator('.maptile[data-n="1"]')).toBeEnabled();
  await b.locator('.sidebar [data-action="zh"]').click();
  await expect(b.locator('.sidebar [data-action="zh"]')).toContainText('中文辅助 ON');
  for(const field of ['completed',misses,unlocked]){
   expect((await read())[field]).toEqual(before[field]);
  }
  const unrelated='{"unchanged":true}';
  await page.evaluate(([k,v])=>localStorage.setItem(k,v),[other,unrelated]);
  const beforeCancel=await storage(page,key);
  let acceptReset=false,dialogCount=0;
  b.on('dialog',async dialog=>{
   dialogCount++;
   await (acceptReset?dialog.accept():dialog.dismiss());
  });
  await b.locator('[data-action="restart"]').click();
  await expect.poll(()=>dialogCount).toBe(1);
  expect(await storage(page,key)).toBe(beforeCancel);
  acceptReset=true;
  await b.locator('[data-action="restart"]').click();
  await expect.poll(()=>dialogCount).toBe(2);
  await expect(b.locator('.mission-title')).toBeVisible();
  await page.locator('.wq-nav [data-view="vault"]').click();
  await expect(page.locator('#search')).toBeVisible();
  const after=await read();
  expect(after.completed).toEqual({});
  expect(after[misses]).toEqual({});
  expect('score' in after || 'points' in after || 'earned' in after).toBe(false);
  expect(after[unlocked]).toBe(0);
  expect(await storage(page,other)).toBe(unrelated);
  expect(await storage(page,review)).toBe(beforeReview);
 });
}

test('same mission answered in two tabs records completion and seeds review only once',async({page,context})=>{
 const b=await context.newPage(),key=progressKey(2);
 await Promise.all([page.goto('/unit2.html'),b.goto('/unit2.html')]);
 expect(await page.evaluate(()=>Boolean(navigator.locks))).toBe(true);
 await Promise.all([page,b].map(p=>p.locator('[data-action="choose"][data-n="0"]').click()));
 for(const tab of [page,b])await expect(tab.locator('.feedback')).toBeVisible();
 const save=JSON.parse(await storage(page,key));
 expect(save.completed).toEqual({0:'solved'});
 expect('points' in save).toBe(false);
 expect(save.unlocked).toBe(1);
 const review=JSON.parse(await storage(page,'wordquest_review_v1'));
 expect(Object.keys(review.cards)).toEqual(['u2:m0']);
});

test('rejected unit progress write leaves storage unchanged and allows a retry',async({page})=>{
 const key=progressKey(2);
 await page.addInitScript(progress=>{
  const native=Storage.prototype.setItem;
  let reject=true;
  Storage.prototype.setItem=function(k,v){
   if(reject&&k===progress){
    reject=false;
    throw new DOMException('Synthetic quota error','QuotaExceededError');
   }
   return native.call(this,k,v);
  };
 },key);
 await page.goto('/unit2.html');
 const answer=page.locator('[data-action="choose"][data-n="0"]');
 await answer.click();
 await expect(page.getByRole('alert')).toContainText('Could not save');
 await expect(page.locator('.mission-xp')).toHaveCount(0);
 expect(await storage(page,key)).toBeNull();
 expect(await storage(page,'wordquest_review_v1')).toBeNull();
 await answer.click();
 await expect(page.locator('.feedback')).toContainText('Discovery unlocked!');
 await expect(page.getByRole('alert')).toHaveCount(0);
 expect(JSON.parse(await storage(page,key)).completed['0']).toBe('solved');
});

test('a persistently full unit store permits browsing but not saving or reset',async({page})=>{
 const key=progressKey(2);
 const before=JSON.stringify({schema:2,current:0,unlocked:1,completed:{0:'solved'},mistakes:{},tab:'play',zh:false});
 await page.addInitScript(({key,before})=>{
  const native=Storage.prototype.setItem;
  native.call(localStorage,key,before);
  Storage.prototype.setItem=function(k,v){
   if(k===key)throw new DOMException('Synthetic quota error','QuotaExceededError');
   return native.call(this,k,v);
  };
 },{key,before});
 await page.goto('/unit2.html');
 await page.locator('.wq-nav [data-view="map"]').click();
 const reset=page.locator('[data-action="restart"]');
 await expect(reset).toBeVisible();
 await expect(page.getByRole('alert')).toContainText('Preferences not saved');
 await page.locator('.wq-nav [data-view="vault"]').click();
 await expect(page.locator('#search')).toBeVisible();
 await page.locator('.sidebar [data-action="zh"]').click();
 await expect(page.locator('.sidebar [data-action="zh"]')).toContainText('中文辅助 ON');
 await page.locator('.sidebar [data-action="jump"][data-n="1"]').click();
 await expect(page.locator('.stage-title')).toContainText('MISSION 2');
 await page.locator('[data-action="choose"][data-n="1"]').click();
 await expect(page.getByRole('alert')).toContainText('Could not save');
 await expect(page.locator('.mission-xp')).toHaveCount(0);
 expect(await storage(page,key)).toBe(before);
 await page.locator('.wq-nav [data-view="map"]').click();
 page.once('dialog',d=>d.accept());
 await reset.click();
 await expect(page.getByRole('alert')).toContainText('Could not save');
 await expect(reset).toBeVisible();
 expect(await storage(page,key)).toBe(before);
 expect(await storage(page,'wordquest_review_v1')).toBeNull();
});

test('Vault rereads progress in another tab without writing over completion or review',async({page,context})=>{
  const second=await context.newPage();
  await Promise.all([page.goto('/unit1.html'),second.goto('/unit1.html')]);
  const vault=tab=>tab.locator('.wq-nav [data-view="vault"]');
  const search=second.locator('#search'),cards=second.locator('#vault-results');
  await vault(second).click();
  await search.fill('帆板');
  await expect(cards).not.toContainText('windsurf');
  await expect(cards.locator('[data-speak-word]')).toHaveCount(0);
  await page.locator('[data-action="part"][data-n="2"]').click();
  await page.locator('[data-action="part"][data-n="0"]').click();
  await page.locator('[data-action="check"]').click();
  await expect(page.locator('.feedback')).toContainText('Discovery unlocked!');
  const key=progressKey(1),review='wordquest_review_v1';
  const savedReview=await storage(page,review);
  const saved=JSON.parse(await storage(page,key));
  expect('score' in saved || 'earned' in saved).toBe(false);
  expect(saved.completed).toEqual({0:'solved'});
  expect(Object.keys(JSON.parse(savedReview).cards)).toEqual(['u1:m0']);
  await second.locator('.wq-nav [data-view="map"]').click();
  await expect(second.locator('.maptile[data-n="1"]')).toBeEnabled();
  await vault(second).click();
  await expect(search).toHaveValue('帆板');
  await expect(cards.locator('[data-speak-word]')).toHaveAttribute('data-speak-word','windsurf');
  await second.reload();
  await expect(cards.locator('b')).toHaveText('windsurf');
  const {view,...rest}=JSON.parse(await storage(second,key));
  const {view:beforeView,...before}=saved;
  expect(rest).toEqual(before);
  expect(await storage(second,review)).toBe(savedReview);
});

test('Vault remains browsable when refused storage prevents an unlock',async({page})=>{
  const key=progressKey(2);
  await page.addInitScript(progress=>{
    const native=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key===progress)throw new DOMException('Synthetic quota error','QuotaExceededError');
      return native.call(this,key,value);
    };
  },key);
  await page.goto('/unit2.html');
  await page.locator('[data-action="choose"][data-n="0"]').click();
  await expect(page.getByRole('alert')).toContainText('Could not save');
  await expect(page.locator('.mission-xp')).toHaveCount(0);
  await page.locator('.wq-nav [data-view="vault"]').click();
  await expect(page.locator('#search')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('Preferences not saved');
  await page.locator('#search').fill('weak');
  await expect(page.locator('#vault-results')).toContainText('Play a mission');
  await expect(page.locator('#vault-results [data-speak-word]')).toHaveCount(0);
  expect(await storage(page,key)).toBeNull();
  expect(await storage(page,'wordquest_review_v1')).toBeNull();
});
