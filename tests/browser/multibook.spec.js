const { test, expect } = require('@playwright/test');

test('Multi-book: Book B namespace, Continue preference, invalid route fail-closed, and cross-book same-day protection', async ({ page }) => {
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));

  // 1. Open Book B Unit 1 directly via unit.html?book=synthetic-b&unit=u1
  await page.goto('/unit.html?book=synthetic-b&unit=u1&entry=next');
  await expect(page.locator('.wq-grade')).toHaveText(/Book B · U1/i);
  await expect(page.locator('.mission-title')).toHaveText('Design the Rover');

  // Solve synthetic-b:u1:m0 ('creative') -> seeds synthetic-b:u1:m0 and sets activeBook = synthetic-b
  await page.getByRole('button', { name: /creative/i }).click();
  await expect(page.locator('.feedback h3')).toContainText('Discovery unlocked');

  // 2. Return Home -> both G7A and Synthetic Book B render, Continue points to synthetic-b u1 mission 2
  await page.goto('/index.html');
  await expect(page.locator('#cards .unitcard')).toHaveCount(6);
  await expect(page.locator('#extra-books .unitcard')).toHaveCount(2);
  await expect(page.locator('#home-entry-target')).toContainText('Book B · U1 · Mission 2');
  await expect(page.locator('#home-entry-link')).toHaveAttribute('href', 'unit.html?book=synthetic-b&unit=u1&entry=next');

  // 3. Invalid book route fails closed without touching saves
  const beforeInvalid = await page.evaluate(() => ({
    b1: localStorage.getItem('wordquest_book_synthetic-b_u1_v1'),
    rev: localStorage.getItem('wordquest_review_v1'),
    active: localStorage.getItem('wordquest_active_book_v1')
  }));
  await page.goto('/unit.html?book=unknown-book&unit=u1');
  await expect(page.getByRole('alert')).toContainText('Unit content unavailable');
  const afterInvalid = await page.evaluate(() => ({
    b1: localStorage.getItem('wordquest_book_synthetic-b_u1_v1'),
    rev: localStorage.getItem('wordquest_review_v1'),
    active: localStorage.getItem('wordquest_active_book_v1')
  }));
  expect(afterInvalid).toEqual(beforeInvalid);

  // 4. Switch to G7A Unit 1 Mission 19 (creative) -> misses once then solves -> activeBook becomes g7a
  await page.evaluate(() => {
    localStorage.setItem('wordquest_g7u1_v1', JSON.stringify({
      schema: 2, current: 18, maxUnlocked: 19, completed: {}, misses: {}, view: 'play', zh: false
    }));
  });
  await page.goto('/unit1.html');
  await expect(page.locator('.mission-title')).toHaveText('A New Kind of Idea');
  await page.getByRole('button', { name: 'ness', exact: true }).click();
  await page.getByRole('button', { name: 'Check the word' }).click();
  await page.getByRole('button', { name: 'create', exact: true }).click();
  await page.getByRole('button', { name: 'ive', exact: true }).click();
  await page.getByRole('button', { name: 'Check the word' }).click();
  await expect(page.locator('.feedback h3')).toContainText('Discovery unlocked');

  // 5. Same-day cross-book protection in Mistakes: creative was already seeded today -> practice-only!
  await page.goto('/review.html?mode=mistakes&auto=1');
  await expect(page.locator('.mission-title')).toHaveText('A New Kind of Idea');
  await page.getByRole('button', { name: 'create', exact: true }).click();
  await page.getByRole('button', { name: 'ive', exact: true }).click();
  await page.getByRole('button', { name: 'Check the word' }).click();
  await expect(page.locator('.review-note')).toContainText('Same-day retry: practice completed, without an additional FSRS rating');

  const revState = await page.evaluate(() => JSON.parse(localStorage.getItem('wordquest_review_v1')));
  expect(revState.schema).toBe(3);
  expect(revState.cards['synthetic-b:u1:m0'].reviewCount).toBe(0);
  expect(revState.cards['u1:m18'].reviewCount).toBe(0);
  expect(revState.wordDays.creative).toBeTruthy();

  // 6. No horizontal overflow on current viewport
  await page.goto('/index.html');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(errors).toEqual([]);
});
