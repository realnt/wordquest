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
  expect(JSON.parse(await storage(page,progressKey(1))).score).toBe(100);
});

test('Vault respects legacy zero-XP completion and unlocks extra words after the unit',async({page})=>{
  await page.goto('/unit2.html');
  const key=progressKey(2);
  const legacy=await page.evaluate(({key})=>{
    const record={current:0,unlocked:1,completed:{0:0},mistakes:{0:3},points:0,zh:false,tab:'vault'};
    const raw=JSON.stringify(record);
    localStorage.setItem(key,raw);
    return raw;
  },{key});
  await page.reload();
  await expect(page.locator('#vault-results b')).toHaveText('weak');
  await expect(page.locator('#vault-results')).not.toContainText('honest');
  await expect(page.locator('#vault-results')).not.toContainText('radio');
  expect(await storage(page,key)).toBe(legacy);
  await page.evaluate(({key})=>{
    const data=JSON.parse(localStorage.getItem(key));
    data.completed=Object.fromEntries(Array.from({length:17},(_,i)=>[i,0]));
    localStorage.setItem(key,JSON.stringify(data));
  },{key});
  await page.reload();
  await expect(page.locator('#vault-results .vword')).toHaveCount(48);
  await expect(page.locator('#vault-results')).toContainText('radio');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('Unit 1: replay word-building and protect earned XP',async({page})=>{
  await page.goto('/unit1.html');
  await page.locator('[data-action="part"][data-n="2"]').click();
  await page.locator('[data-action="part"][data-n="0"]').click();
  await page.locator('[data-action="check"]').click();
  await expect(page.locator('.feedback')).toBeVisible();
  const original=await storage(page,progressKey(1));
  expect(JSON.parse(original).earned['0']).toBe(100);
  await expect(page.locator('.mission-xp')).toContainText('+100 Mission XP · First try, no clues');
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
  expect(JSON.parse(await storage(page,progressKey(1))).earned['0']).toBe(100);
  await page.locator('[data-action="replay"]').click();
  await check.click();
  await expect(prompt).toBeVisible();
  expect(JSON.parse(await storage(page,progressKey(1))).earned['0']).toBe(100);
});

test('Unit 2: retry choice, reveal solution and maintain original score',async({page})=>{
  await page.goto('/unit2.html');
  await page.locator('[data-action="choose"][data-n="0"]').click();
  const earned=await storage(page,progressKey(2));
  expect(JSON.parse(earned).points).toBe(100);
  await page.locator('[data-action="replay"]').click();
  await expect(page.locator('.practice-note').first()).toBeVisible();
  await page.locator('[data-action="choose"][data-n="1"]').click();
  expect(await storage(page,progressKey(2))).toBe(earned);
  await page.locator('[data-action="choose"][data-n="0"]').click();
  await expect(page.locator('.feedback')).toContainText('Practice complete');
  expect(await storage(page,progressKey(2))).toBe(earned);
  await page.locator('[data-action="replay"]').click();
  await page.locator('[data-action="choose"][data-n="1"]').click();
  await expect(page.locator('[data-action="choose"][data-n="1"]')).toBeDisabled();
  await page.locator('[data-action="choose"][data-n="2"]').click();
  await page.locator('[data-action="choose"][data-n="0"]').click();
  expect(await storage(page,progressKey(2))).toBe(earned);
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
 const saved=await storage(page,progressKey(2));
 expect(JSON.parse(saved).mistakes['0']).toBe(1);
 await expect(page.locator('[data-action="choose"][data-n="1"]')).toBeDisabled();
 await page.locator('[data-action="choose"][data-n="1"]').dispatchEvent('click');
 expect(await storage(page,progressKey(2))).toBe(saved);
 expect(await order()).toEqual(before);
 await page.locator('.wq-nav [data-view="map"]').click();
 await expect(page.locator('.maptile').first()).toContainText('Solve to reveal');
 await expect(page.locator('.maptile').first()).not.toContainText('weak');
 await page.locator('.wq-nav [data-view="play"]').click();
 await page.locator('[data-action="choose"][data-n="0"]').click();
 expect(JSON.parse(await storage(page,progressKey(2))).completed['0']).toBe(55);
 await page.locator('.wq-nav [data-view="map"]').click();
 await expect(page.locator('.maptile').first()).toContainText('weak');
});
for(const name of ['index.html','unit1.html','unit2.html','unit3.html','unit4.html','unit5.html','unit6.html']){
 test('document language: '+name,async({page})=>{
  await page.goto('/'+name);
  await expect(page.locator('html')).toHaveAttribute('lang','en');
 });
}

test('Mission XP explains wrong tries and clues without awarding points again', async ({page})=>{
  await page.goto('/unit2.html');
  const note=page.locator('.mission-xp');
  const choose=n=>page.locator('[data-action="choose"][data-n="'+n+'"]').click();
  await choose(1);
  await page.locator('[data-action="hint"]').click();
  await expect(note).toHaveCount(0);
  await choose(0);
  await expect(note).toContainText('+55 Mission XP');
  await expect(note).toContainText('100 − 25 (1 miss) − 20 (1 clue)');
  await expect(note.locator('[lang="zh-CN"]')).toHaveCount(0);
  await page.locator('[data-action="zh"]').first().click();
  await expect(note.locator('[lang="zh-CN"]')).toContainText('答错 1 次，使用 1 次提示');
  const saved=await storage(page,progressKey(2));
  expect(JSON.parse(saved).points).toBe(55);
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

test('Mission XP shows the minimum for a difficult solve', async ({page})=>{
  await page.goto('/unit1.html');
  const part=n=>page.locator('[data-action="part"][data-n="'+n+'"]').click();
  const check=()=>page.locator('[data-action="check"]').click();
  for(let i=0;i<2;i++){
    await part(0);
    await check();
    await page.locator('[data-action="hint"]').click();
  }
  await part(2);
  await part(0);
  await check();
  const note=page.locator('.mission-xp');
  await expect(note).toContainText('+20 Mission XP');
  await expect(note).toContainText('100 − 50 (2 misses) − 40 (2 clues)');
  await expect(note).toContainText('20 XP minimum');
  expect(JSON.parse(await storage(page,progressKey(1))).earned[0]).toBe(20);
});

test('Mission XP does not award the minimum on Reveal', async ({page})=>{
  await page.goto('/unit1.html');
  for(let i=0;i<3;i++){
    await page.locator('[data-action="part"][data-n="0"]').click();
    await page.locator('[data-action="check"]').click();
  }
  await page.locator('[data-action="reveal"]').click();
  await expect(page.locator('.reveal-note')).toContainText('No XP this time');
  await expect(page.locator('.mission-xp')).toHaveCount(0);
  expect(JSON.parse(await storage(page,progressKey(1))).earned[0]).toBe(0);
});
