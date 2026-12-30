const { test, expect } = require('@playwright/test');

const U2_SAVE = JSON.stringify({
  schema: 2, current: 0, unlocked: 1, completed: { 0: 'solved' }, mistakes: {}
});

const REVIEW_SAVE = JSON.stringify({
  schema: 2,
  cards: {
    'u1:m0': {
      id: 'u1:m0', wordKey: 'creative', initialOutcome: 'solved',
      fsrs: {
        due: '2026-12-20T00:00:00.000Z', stability: 3.2, difficulty: 5,
        elapsed_days: 1, scheduled_days: 3, learning_steps: 0, reps: 1, lapses: 0, state: 2
      },
      due: '2026-12-20T00:00:00.000Z',
      firstSeenAt: '2026-12-18T00:00:00.000Z',
      lastReviewAt: '2026-12-19T00:00:00.000Z',
      lastRatedLocalDay: '2026-12-19',
      lastIndependentRecallAt: null,
      remembered: false,
      reviewCount: 1
    }
  },
  session: null,
  mistakesSession: null,
  lastObservedAt: '2026-12-19T00:00:00.000Z'
});

test('Home, Unit 1, and Review degrade safely on missing/corrupt content.js and recover same-day', async ({ page }) => {
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));

  await page.addInitScript(({ u2, rev }) => {
    if (!localStorage.getItem('wordquest_g7u2_semester_v1')) {
      localStorage.setItem('wordquest_g7u2_semester_v1', u2);
      localStorage.setItem('wordquest_review_v1', rev);
    }
  }, { u2: U2_SAVE, rev: REVIEW_SAVE });

  // 1. Blocked content.js on Home
  await page.route('**/content.js', route => route.abort());
  await page.goto('/index.html');
  await expect(page.locator('#home-entry-warning')).toBeVisible();
  await expect(page.locator('#home-retry-btn')).toBeVisible();
  await expect(page.locator('#count')).toHaveText('— / 109');
  await expect(page.locator('[data-review-count]')).toHaveText('—');

  // 2. Corrupted partial content.js on Unit 1
  await page.unroute('**/content.js');
  await page.route('**/content.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: 'window.WORDQUEST_CONTENT = { meta: {}, missions: {}, glossaries: {} };'
  }));
  await page.goto('/unit1.html');
  await expect(page.getByRole('alert')).toContainText('Unit content unavailable');
  await expect(page.locator('#unit-retry-btn')).toBeVisible();

  // 3. Blocked content.js on Today review: must NOT freeze empty session or alter FSRS
  await page.unroute('**/content.js');
  await page.route('**/content.js', route => route.abort());
  await page.goto('/review.html?mode=today&auto=1');
  await expect(page.getByRole('alert')).toContainText('Unit content unavailable');
  await expect(page.getByRole('heading', { name: /Nothing due today/ })).toHaveCount(0);

  const duringFailure = await page.evaluate(() => ({
    u2: localStorage.getItem('wordquest_g7u2_semester_v1'),
    rev: localStorage.getItem('wordquest_review_v1')
  }));
  expect(duringFailure.u2).toBe(U2_SAVE);
  expect(duringFailure.rev).toBe(REVIEW_SAVE);

  // 4. Same-day recovery: restore content.js and click Retry
  await page.unroute('**/content.js');
  await page.getByRole('button', { name: /Retry/ }).click();
  await expect(page.locator('.review-step')).toContainText('1 / 1');
  await expect(page.locator('.mission-title')).toBeVisible();

  const afterRecovery = await page.evaluate(() => ({
    u2: localStorage.getItem('wordquest_g7u2_semester_v1'),
    rev: JSON.parse(localStorage.getItem('wordquest_review_v1'))
  }));
  expect(afterRecovery.u2).toBe(U2_SAVE);
  expect(afterRecovery.rev.session.ids).toEqual(['u2:m0']);
  expect(afterRecovery.rev.cards['u1:m0'].due).toBe('2026-12-20T00:00:00.000Z');
  expect(errors).toEqual([]);
});

test('Works with all external network requests blocked (offline/local-only check)', async ({ page }) => {
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost') || url.startsWith('data:')) {
      return route.continue();
    }
    return route.abort();
  });
  await page.goto('/index.html');
  await expect(page.locator('#cards .unitcard')).toHaveCount(6);
  await page.goto('/unit1.html');
  await expect(page.locator('.mission-title')).toBeVisible();
  await page.goto('/review.html');
  await expect(page.locator('.review-landing')).toBeVisible();
});
