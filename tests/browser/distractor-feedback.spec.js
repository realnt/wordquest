const {test,expect}=require('@playwright/test');

// Allow slow mobile browser startup without changing any individual state assertion.
test.describe.configure({timeout:60_000});

const unit='wordquest_g7u1_v1',review='wordquest_review_v1';
const snapshot=page=>page.evaluate(([unit,review])=>[
 localStorage.getItem(unit),localStorage.getItem(review)
],[unit,review]);
const choose=(page,word)=>page.locator('.options [data-action="choose"]').filter({hasText:word});
const diagnosis=page=>page.locator('.attempt-warning .distractor-feedback');
const name=page=>page.locator('.mission-title');
const chinese=page=>page.locator('.main-grid > div [data-action="zh"]');
const keys=async(page,option,key='Enter')=>{
 await option.focus();
 await page.keyboard.press(key);
};
async function seedMission(page,index,zh=false){
 await page.addInitScript(({unit,index,zh})=>{
   if(localStorage.getItem(unit))return;
   const earned=Object.fromEntries(Array.from({length:index},(_,i)=>[i,100]));
   localStorage.setItem(unit,JSON.stringify({current:index,maxUnlocked:index,
     earned,misses:{},score:index*100,view:'play',zh}));
 },{unit,index,zh});
 await page.goto('/unit1.html');
}
async function setChinese(page,on){
 await chinese(page).click();
 await expect(chinese(page)).toHaveText('中文辅助 '+(on?'ON':'OFF'));
 await expect.poll(async()=>JSON.parse((await snapshot(page))[0])?.zh).toBe(on);
}

test('Authored diagnosis follows the actual choice on retry and Chinese-help switches',async({page})=>{
 await seedMission(page,3);
 await expect(name(page)).toHaveText('The Strange New Machine');
 // The first visual option is the distractor at canonical index 1.
 await expect(page.locator('.options [data-action="choose"]').first()).toHaveAttribute('data-n','1');
 const feedback=diagnosis(page),trouble=choose(page,'troublesome'),proud=choose(page,'proud');
 await expect(feedback).toHaveCount(0);
 await keys(page,trouble);
 await expect(feedback.locator('[lang="en"]')).toHaveText(
   'Troublesome describes someone who causes problems, but Mia only asks questions.');
 await expect(feedback.locator('[lang="zh-CN"]')).toHaveCount(0);
 await expect(trouble).toBeDisabled();
 const [rawAfterFirst,reviewAfterFirst]=await snapshot(page);
 expect(JSON.parse(rawAfterFirst).misses).toEqual({3:1});
 expect('score' in JSON.parse(rawAfterFirst)).toBe(false);
 expect(reviewAfterFirst).toBeNull();

 await setChinese(page,true);
 await expect(feedback.locator('[lang="zh-CN"]')).toHaveText('troublesome 形容会惹麻烦的人，可米娅只是在提问。');
 expect(JSON.parse((await snapshot(page))[0]).misses).toEqual({3:1});
 await keys(page,proud,'Space');
 await expect(feedback.locator('[lang="en"]')).toHaveText(
   'Proud can mean pleased with an achievement, but the story does not mention one.');
 await expect(feedback.locator('[lang="zh-CN"]')).toHaveText('proud 可以表示为某项成就而自豪，但故事里没有提到这样的成就。');
 await expect(feedback).not.toContainText(/troublesome|curious|好奇/i);
 await expect(proud).toBeDisabled();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await setChinese(page,false);
 await expect(feedback.locator('[lang="zh-CN"]')).toHaveCount(0);
 await expect(feedback.locator('[lang="en"]')).toContainText('Proud');
 expect(JSON.parse((await snapshot(page))[0]).misses).toEqual({3:2});

 await keys(page,choose(page,'curious'));
 await expect(page.locator('.feedback')).toBeVisible();
 await expect(page.locator('.mission-xp')).toHaveCount(0);
 await expect(feedback).toHaveCount(0);
 await expect.poll(async()=>JSON.parse((await snapshot(page))[1])?.cards?.['u1:m3']?.reviewCount).toBe(0);
 const saved=await snapshot(page),game=JSON.parse(saved[0]),memory=JSON.parse(saved[1]);
 expect(game.completed).toEqual({0:'solved',1:'solved',2:'solved',3:'solved'});
 expect('score' in game || 'earned' in game).toBe(false);
 expect(game.misses).toEqual({3:2});
 expect(Object.keys(memory.cards)).toEqual(['u1:m3']);

 await page.locator('[data-action="replay"]').click();
 await expect(feedback).toHaveCount(0);
 await keys(page,trouble);
 await expect(feedback.locator('[lang="en"]')).toContainText('Troublesome');
 await keys(page,choose(page,'curious'));
 await expect(page.locator('.feedback')).toContainText('Practice complete');
 await expect(feedback).toHaveCount(0);
 expect(await snapshot(page)).toEqual(saved);
});

test('Unmapped choice and word-building missions retain existing generic feedback',async({page})=>{
 await seedMission(page,20,true);
 await expect(name(page)).toHaveText('Grandma’s Words');
 await keys(page,choose(page,'countless'));
 await expect(page.locator('.attempt-warning')).toContainText('Not quite. Try again or use a clue.');
 await expect(page.locator('.attempt-warning')).toContainText('答案还不对。');
 await expect(diagnosis(page)).toHaveCount(0);
 await page.locator('.main-grid > div [data-action="view"][data-view="map"]').click();
 await page.locator('.maptile[data-n="0"]').click();
 await expect(name(page)).toHaveText('Catch the Wind');
 await page.locator('[data-action="replay"]').click();
 await page.locator('[data-action="part"][data-n="0"]').click();
 await keys(page,page.locator('[data-action="check"]'));
 await expect(page.locator('.attempt-warning')).toContainText('Not quite. Try again or use a clue.');
 await expect(diagnosis(page)).toHaveCount(0);
});

// Use real displayed choices rather than option letters, which are shuffled.
const authoredBatch=[
 [4,"A Word Warehouse",["machine","board"]],
 [6,"The School Garden",["print","fail"]],
 [7,"Robot Test",["copy it","replace it"]],
 [8,"Club Weekend",["hiking","cycling"]],
 [14,"The Pizza Box Trick",["discuss","grow"]],
 [16,"At Last, It Works!",["fail","give up"]],
 [17,"Smiles and Nerves",["challenge","power"]]
];
for(const [index,title,wrongOptions] of authoredBatch){
 test('Both authored diagnoses match their selected choices: '+title,async({page})=>{
   await seedMission(page,index,true);
   await expect(name(page)).toHaveText(title);
   const expected=await page.evaluate(i=>window.WORDQUEST_CONTENT.missions[1][i].distractorFeedback,index);
   for(const [i,word] of wrongOptions.entries()){
     const option=choose(page,word);
     await keys(page,option,i===0?'Enter':'Space');
     const feedback=diagnosis(page);
     await expect(feedback).toHaveCount(1);
     await expect(feedback.locator('[lang="en"]')).toHaveText(expected[word].en);
     await expect(feedback.locator('[lang="zh-CN"]')).toHaveText(expected[word].zh);
     await expect(option).toBeDisabled();
   }
   const [game,memory]=await snapshot(page),saved=JSON.parse(game);
   expect(saved.completed[index]).toBeUndefined();
   expect(saved.misses[index]).toBe(2);
   expect('score' in saved).toBe(false);
   expect(memory).toBeNull();
 });
}

for(const [index,title,wrong,correct] of [[7,'Robot Test',['copy it','replace it'],'improve it'],[8,'Club Weekend',['hiking','cycling'],'camping']]){
 test('Context revision preserves correct answer and completion state: '+title,async({page})=>{
   await seedMission(page,index,false);
   const expected=await page.evaluate(i=>window.WORDQUEST_CONTENT.missions[1][i].distractorFeedback,index);
   for(const [offset,word] of wrong.entries()){
     const option=choose(page,word);
     await keys(page,option);
     await expect(option).toBeDisabled();
     await expect(diagnosis(page).locator('[lang="en"]')).toHaveText(expected[word].en);
     await expect.poll(async()=>JSON.parse((await snapshot(page))[0]).misses[index]).toBe(offset+1);
   }
   await keys(page,choose(page,correct));
   await expect(page.locator('.mission-xp')).toHaveCount(0);
   await expect.poll(async()=>JSON.parse((await snapshot(page))[0]).completed[index]).toBe('solved');
 });
}

for(const zh of [false,true]){
 test('Club Weekend withholds answer art until solved, including map and practice (Chinese '+zh+')',async({page})=>{
   await seedMission(page,8,zh);
   const story=page.locator('.story'),icon=story.locator('.mission-emoji');
   await expect(story).toContainText('puts up tents to sleep in');
   await expect(icon).toHaveCount(0);
   await page.locator('.main-grid > div [data-action="view"][data-view="map"]').click();
   const tile=page.locator('.maptile[data-n="8"]');
   await expect(tile).toContainText('Club Weekend');
   await expect(tile).not.toContainText('⛺');
   await expect(page.locator('.maptile[data-n="7"]')).toContainText('🛠');
   await tile.click();
   await keys(page,choose(page,'hiking'));
   await expect(icon).toHaveCount(0);
   await keys(page,choose(page,'camping'));
   await expect(icon).toHaveText('⛺');
   await expect.poll(async()=>JSON.parse((await snapshot(page))[1])?.cards?.['u1:m8']?.reviewCount).toBe(0);
   const saved=await snapshot(page);
   await page.locator('[data-action="replay"]').click();
   await expect(icon).toHaveCount(0);
   await keys(page,choose(page,'camping'));
   await expect(icon).toHaveText('⛺');
   expect(await snapshot(page)).toEqual(saved);
 });
}
