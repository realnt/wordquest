const {test,expect}=require('@playwright/test');

const unit='wordquest_g7u1_v1', review='wordquest_review_v1';
const clue=page=>page.locator('[data-action="hint"]');
const tap=(page,action,n)=>page.locator('[data-action="'+action+'"]'+
  (n===undefined?'':'[data-n="'+n+'"]')).click();
const snapshot=page=>page.evaluate(([unit,review])=>[
 localStorage.getItem(unit),localStorage.getItem(review)
],[unit,review]);
async function showChinese(page){
 const toggle=page.locator('.main-grid > div [data-action="zh"]');
 await toggle.click();
 await expect(toggle).toHaveText('中文辅助 ON');
 await expect.poll(async()=>JSON.parse((await snapshot(page))[0])?.zh).toBe(true);
}
async function expectMissionAward(page,points){
 await expect(page.locator('.mission-xp')).toContainText('+'+points+' Mission XP');
 await expect.poll(async()=>{
   const [game,memory]=await snapshot(page);
   return {
     points:JSON.parse(game)?.earned?.[0],
     initialReviews:JSON.parse(memory)?.cards?.['u1:m0']?.reviewCount
   };
 }).toEqual({points,initialReviews:0});
}
async function solve(page){
 await tap(page,'part',2);
 await tap(page,'part',0);
 await tap(page,'check');
}
async function miss(page){
 await tap(page,'part',0);
 await tap(page,'check');
 await expect(page.locator('.attempt-warning')).toBeVisible();
}

for(const [clues,points] of [[0,100],[1,80],[2,60]]){
 test('Clue cost is visible before use; '+clues+' clue(s) still yield '+points+' XP',async({page})=>{
   await page.goto('/unit1.html');
   if(clues===2)await showChinese(page);
   const before=await snapshot(page);
   const button=clue(page);
   await expect(button).toHaveAccessibleName(/Give me a clue.*up to −20 XP/);
   if(clues===2)await expect(button.locator('[lang="zh-CN"]')).toHaveText('（最多扣 20 XP）');
   else await expect(button.locator('[lang="zh-CN"]')).toHaveCount(0);
   if(clues>=1){
     await button.focus();
     await page.keyboard.press('Enter');
     await expect(page.locator('.hints .label')).toHaveText('CLUE 1');
     await expect(button).toHaveAccessibleName(/Another clue.*up to −20 XP/);
     expect(await snapshot(page)).toEqual(before);
   }
   if(clues===2){
     await button.focus();
     await page.keyboard.press('Space');
     await expect(page.locator('.hints .label')).toHaveText('CLUE 2');
     await expect(button).toBeDisabled();
     await expect(button).not.toContainText('XP');
     expect(await snapshot(page)).toEqual(before);
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
   await solve(page);
   await expectMissionAward(page,points);
   await expect(button).toHaveCount(0);
   const [game,memory]=await snapshot(page);
   expect(JSON.parse(game).earned).toEqual({0:points});
   const cards=JSON.parse(memory).cards;
   expect(Object.keys(cards)).toEqual(['u1:m0']);
   expect(cards['u1:m0'].reviewCount).toBe(0);
 });
}

test('The next clue shows only the XP still at stake above the floor',async({page})=>{
 await page.goto('/unit1.html');
 await showChinese(page);
 await tap(page,'hint');
 await miss(page);
 await miss(page);
 const button=clue(page);
 await expect(button).toHaveAccessibleName(/Another clue.*up to −10 XP/);
 await expect(button.locator('[lang="zh-CN"]')).toHaveText('（最多扣 10 XP）');
 const before=await snapshot(page);
 await tap(page,'hint');
 expect(await snapshot(page)).toEqual(before);
 await solve(page);
 await expect(page.locator('.mission-xp')).toContainText('+20 Mission XP');
 await expect(page.locator('.mission-xp')).toContainText('20 XP minimum');
});

test('Clue buttons do not show a scoring deduction after the third miss',async({page})=>{
 await page.goto('/unit1.html');
 for(let n=0;n<3;n++)await miss(page);
 await expect(clue(page)).toBeEnabled();
 await expect(clue(page)).not.toContainText('XP');
 await tap(page,'hint');
 await expect(clue(page)).not.toContainText('XP');
 await tap(page,'reveal');
 await expect(page.locator('.feedback')).toContainText('Solution unlocked');
 const [game]=await snapshot(page);
 expect(JSON.parse(game).earned).toEqual({0:0});
 await expect(page.locator('.mission-xp')).toHaveCount(0);
});

test('Replay clues are free and leave the original XP and review unchanged',async({page})=>{
 await page.goto('/unit1.html');
 await showChinese(page);
 await solve(page);
 await expectMissionAward(page,100);
 const saved=await snapshot(page);
 await tap(page,'replay');
 const button=clue(page);
 await expect(button).toHaveAccessibleName(/Give me a clue.*no XP cost in practice/);
 await expect(button.locator('[lang="zh-CN"]')).toHaveText('（重玩不扣 XP）');
 for(let n=0;n<2;n++)await tap(page,'hint');
 await expect(button).toBeDisabled();
 await expect(button).not.toContainText('XP');
 await solve(page);
 await expect(page.locator('.feedback')).toContainText('Practice complete');
 await expect(page.locator('.mission-xp')).toHaveCount(0);
 expect(await snapshot(page)).toEqual(saved);
});
