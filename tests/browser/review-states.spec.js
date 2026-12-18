const {test,expect}=require('@playwright/test');

const review='wordquest_review_v1',unit='wordquest_g7u2_semester_v1';
const today='/review.html?mode=today&auto=1';
const mistakes='/review.html?mode=mistakes&auto=1';
const saved=(page,key)=>page.evaluate(k=>localStorage.getItem(k),key);

async function legacyCompletion(page){
 await page.goto('/review.html');
 return page.evaluate(key=>{
   const raw=JSON.stringify({current:0,unlocked:1,completed:{0:100},
     mistakes:{},points:100,zh:false,tab:'play'});
   localStorage.setItem(key,raw);
   return raw;
 },unit);
}
async function expectHeading(page,en,zh){
 const h=page.locator('.review-finish h2');
 await expect(h).toContainText(en);
 await expect(h.locator('[lang="zh-CN"]')).toHaveText(zh);
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

test('Today: no due card is not a completed review',async({page})=>{
 const game=await legacyCompletion(page);
 await page.evaluate(()=>{
   window.WordQuestReviewMemory.seedFirstCompletion(localStorage,{
     unit:2,index:0,word:'weak',originalXP:100,misses:0,
     finished:true,correct:true,revealed:false,wrongCount:0,hintsUsed:0
   },new Date());
 });
 const before=JSON.parse(await saved(page,review));
 expect(before.cards['u2:m0'].reviewCount).toBe(0);
 await page.goto(today);
 await expectHeading(page,'Nothing due today','今天没有待复习的词');
 await expect(page.getByRole('heading',{name:/Review finished/})).toHaveCount(0);
 const open=await saved(page,review),state=JSON.parse(open);
 expect(state.session.ids).toEqual([]);
 expect(state.session.results).toEqual([]);
 expect(state.cards).toEqual(before.cards);
 expect(state.bonus).toEqual(before.bonus);
 expect(await saved(page,unit)).toBe(game);
 await page.reload();
 await expectHeading(page,'Nothing due today','今天没有待复习的词');
 await page.getByRole('button',{name:'Review overview'}).focus();
 await page.keyboard.press('Enter');
 await expect(page.getByRole('heading',{name:'Keep your discoveries alive'})).toBeVisible();
 expect(await saved(page,review)).toBe(open);
 expect(await saved(page,unit)).toBe(game);
});

test('Today: a genuinely completed session retains its bilingual finish and count on reload',async({page})=>{
 const game=await legacyCompletion(page);
 await page.goto(today);
 const answer=await page.evaluate(()=>window.WORDQUEST_CONTENT.missions[2][0].answer);
 await page.locator('[data-action="choose"][data-n="'+answer+'"]').click();
 await expect(page.locator('.review-note')).toContainText('FSRS result: Good');
 await page.getByRole('button',{name:'Next review →'}).click();
 await expectHeading(page,'Review finished','复习已完成');
 await expect(page.locator('.review-finish')).toContainText('1 activity completed.');
 await expect(page.locator('.review-finish')).toContainText('已完成 1 项练习。');
 const done=await saved(page,review),state=JSON.parse(done);
 expect(state.session.results).toHaveLength(1);
 expect(state.cards['u2:m0'].reviewCount).toBe(1);
 await page.reload();
 await expectHeading(page,'Review finished','复习已完成');
 expect(await saved(page,review)).toBe(done);
 expect(await saved(page,unit)).toBe(game);
});

test('Review mistakes: the empty state does not claim completion or affect Today',async({page})=>{
 const game=await legacyCompletion(page);
 await page.goto(today);
 await expect(page.locator('.review-step')).toContainText('1 / 1');
 const before=JSON.parse(await saved(page,review));
 await page.goto(mistakes);
 await expectHeading(page,'No mistakes to review','暂无可复习的错题');
 await expect(page.getByRole('heading',{name:/Review finished|Nothing due today/})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'All units'})).toHaveAttribute('href','index.html');
 const state=JSON.parse(await saved(page,review));
 expect(state.mistakesSession.ids).toEqual([]);
 expect(state.mistakesSession.results).toEqual([]);
 expect(state.session).toEqual(before.session);
 expect(state.cards).toEqual(before.cards);
 expect(state.bonus).toEqual(before.bonus);
 expect(await saved(page,unit)).toBe(game);
});
