import { test, expect } from '@playwright/test';

/*
 * JPTL Market end-to-end flows. Needs the API and client running with demo data:
 *   cd apps/server && npm run seed:full && npm run seed:market
 * Accounts: landlord@jptl.dev (host), guest@jptl.dev (Market tenant), andrea@jptl.dev (resident).
 * Tests that create data use unique names or dates so they can be re-run against the same database.
 * There is no Business account type yet, so its flows aren't covered (see docs/modules/market.md).
 */

const PASSWORD = 'Password123!';
const suffix = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const dayFromNow = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

async function signInOnLoginPage(page, email) {
  await page.goto('/login');
  await page.fill('#login-email', email);
  await page.fill('#login-password', PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL(/\/market/, { timeout: 15000 });
}

async function signInThroughGate(page, email) {
  const gate = page.getByRole('dialog').filter({ has: page.locator('#gate-email') });
  await expect(gate).toBeVisible();
  await page.fill('#gate-email', email);
  await page.fill('#gate-password', PASSWORD);
  await gate.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(gate).toBeHidden({ timeout: 15000 });
}

async function createTenantThroughGate(page, lastName) {
  const gate = page.getByRole('dialog').filter({ has: page.locator('#gate-email') });
  await expect(gate).toBeVisible();
  await gate.getByRole('radio', { name: 'Create account' }).click();
  await gate.getByLabel('First name').fill('Market');
  await gate.getByLabel('Last name').fill(lastName);
  await gate.getByLabel('Email').fill(`market.${lastName.toLowerCase()}@example.test`);
  await page.locator('#gate-new-password').fill('Password123');
  await gate.getByRole('button', { name: 'Create account' }).click();
  await expect(gate).toBeHidden({ timeout: 15000 });
}

/** The "N unread" count in the Messages panel heading (0 when there's no badge). */
async function unreadTotal(page) {
  const match = /(\d+) unread/.exec(await page.locator('#market-chat-heading').innerText());
  return match ? Number(match[1]) : 0;
}

test.describe('Market: guests', () => {
  test('the landing page Market tab opens the public Market', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Market' }).click();
    await expect(page).toHaveURL(/\/market/);
    await expect(page.getByRole('heading', { name: 'Stays & Rentals' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' }).first()).toBeVisible();
    await page.getByRole('tab', { name: 'Feed' }).click();
    await expect(page.getByRole('heading', { name: 'Feed' })).toBeVisible();
    await expect(page.locator('article').first()).toBeVisible();
    // No public comments anywhere on feed cards.
    await expect(page.getByRole('button', { name: /comment/i })).toHaveCount(0);
  });

  test('bookmarking as a guest opens the sign-in modal and saves the post after signing in', async ({ page }) => {
    await page.goto('/market?tab=feed');
    const card = page.locator('article', { hasText: 'Corner 1BR at Alta Vista Tower' });
    await card.getByRole('button', { name: 'Bookmark', exact: true }).click();
    await signInThroughGate(page, 'guest@jptl.dev');
    await expect(page).toHaveURL(/\/market/);
    await expect(card.getByRole('button', { name: 'Bookmarked' })).toBeVisible();
    await expect(page.locator('section[aria-labelledby="market-saved-heading"]')).toContainText('Corner 1BR at Alta Vista Tower');
  });

  test('creating an account from the modal replays the upvote', async ({ page }) => {
    await page.goto('/market?tab=feed');
    const card = page.locator('article', { hasText: 'Bayview Suites 2BR for sale' });
    const score = card.getByRole('group', { name: /Votes for/ }).locator('span');
    const before = Number(await score.innerText());
    await card.getByRole('button', { name: 'Upvote' }).click();
    await createTenantThroughGate(page, `Voter${suffix()}`);
    await expect(card.getByRole('button', { name: 'Upvote' })).toHaveAttribute('aria-pressed', 'true', { timeout: 15000 });
    await expect(score).toHaveText(String(before + 1));
    await expect(page.getByRole('button', { name: 'Dashboard', exact: true })).toBeVisible();
  });
});

test.describe('Market: tenants', () => {
  test('Request to Book as a guest is sent once the tenant signs in', async ({ page }) => {
    const checkIn = dayFromNow(45 + Math.floor(Math.random() * 300));
    const [year, month, day] = checkIn.split('-').map(Number);
    const checkOut = new Date(Date.UTC(year, month - 1, day + 2)).toISOString().slice(0, 10);
    await page.goto('/market');
    await page.getByRole('heading', { name: /Harbor View Hotel: Deluxe King/ }).first().click();
    const stay = page.getByRole('dialog').filter({ hasText: 'Request to book' });
    await stay.locator('input[type="date"]').nth(0).fill(checkIn);
    await stay.locator('input[type="date"]').nth(1).fill(checkOut);
    await stay.getByRole('button', { name: 'Request to book' }).click();
    await signInThroughGate(page, 'andrea@jptl.dev');
    await expect(page.getByText('Request sent.', { exact: false })).toBeVisible({ timeout: 15000 });
    await expect(stay.getByText('Your requests')).toBeVisible();
  });

  test('a tenant messages a host, gets the auto-reply, and has no photo upload', async ({ page }) => {
    await page.goto('/market?tab=feed');
    const card = page.locator('article', { hasText: 'Studio at Lumina Heights' });
    await card.getByRole('button', { name: 'Message' }).click();
    await createTenantThroughGate(page, `Asker${suffix()}`);
    const input = page.locator('#market-chat-input');
    await expect(input).toBeVisible({ timeout: 15000 });
    await input.fill('Hi! Is the studio available in February?');
    await input.press('Enter');
    await expect(page.getByText('Auto-reply')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /Attach a photo/ })).toHaveCount(0);
  });
});

test.describe('Market: landlords', () => {
  test('land on the Market after login and switch to the dashboard and back', async ({ page }) => {
    await signInOnLoginPage(page, 'landlord@jptl.dev');
    await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.getByRole('button', { name: 'Market', exact: true }).click();
    await expect(page).toHaveURL(/\/market/);
  });

  test('publish a post from the feed and delete it from its menu', async ({ page }) => {
    const title = `E2E post ${suffix()}`;
    await signInOnLoginPage(page, 'landlord@jptl.dev');
    await page.getByRole('tab', { name: 'Feed' }).click();
    await page.getByRole('button', { name: 'Share a listing or update…' }).click();
    const composer = page.getByRole('dialog');
    await composer.getByLabel(/^Title/).fill(title);
    await composer.getByLabel('Description').fill('Created by the Market end-to-end test.');
    await composer.getByRole('button', { name: 'Publish post' }).click();
    const card = page.locator('article', { hasText: title });
    await expect(card).toBeVisible({ timeout: 15000 });
    await expect(card.getByRole('button', { name: 'Message' })).toHaveCount(0);

    await card.getByRole('button', { name: /More options/ }).click();
    await page.getByRole('menuitem', { name: 'Delete post' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete post' }).click();
    await expect(card).toHaveCount(0, { timeout: 15000 });
  });

  test('switch between Bookmarks and My Listings', async ({ page }) => {
    await signInOnLoginPage(page, 'landlord@jptl.dev');
    const panel = page.locator('section[aria-labelledby="market-saved-heading"]');
    await panel.getByRole('radio', { name: 'My Listings' }).click();
    await expect(panel.getByText('Quick Stays')).toBeVisible();
    await expect(panel.getByText('Alta Vista Tower studio with city view')).toBeVisible();
    await panel.getByRole('radio', { name: 'Bookmarks' }).click();
    await expect(panel.getByText('Alta Vista Tower studio with city view')).toHaveCount(0);
  });

  test('cannot book a stay and are asked to use a tenant account', async ({ page }) => {
    await signInOnLoginPage(page, 'landlord@jptl.dev');
    await page.getByRole('heading', { name: /Harbor View Hotel: Deluxe King/ }).first().click();
    const stay = page.getByRole('dialog');
    await stay.locator('input[type="date"]').nth(0).fill(dayFromNow(40));
    await stay.locator('input[type="date"]').nth(1).fill(dayFromNow(41));
    await stay.getByRole('button', { name: 'Request to book' }).click();
    await expect(stay.getByText(/needs a tenant account/)).toBeVisible();
    await expect(stay.getByRole('button', { name: 'Sign out and use a tenant account' })).toBeVisible();
  });

  test('an auto-replied inquiry stays unread for the host until they open it', async ({ browser }) => {
    const hostPage = await (await browser.newContext()).newPage();
    await signInOnLoginPage(hostPage, 'landlord@jptl.dev');
    await expect(hostPage.locator('section[aria-labelledby="market-chat-heading"]')).toBeVisible();
    await hostPage.waitForTimeout(1500);
    const before = await unreadTotal(hostPage);

    const lastName = `Inquirer${suffix()}`;
    const tenantPage = await (await browser.newContext()).newPage();
    await tenantPage.goto('/market?tab=feed');
    await tenantPage.locator('article', { hasText: 'Studio at Lumina Heights' }).getByRole('button', { name: 'Message' }).click();
    await createTenantThroughGate(tenantPage, lastName);
    await tenantPage.locator('#market-chat-input').fill('Is the studio still available?');
    await tenantPage.locator('#market-chat-input').press('Enter');
    await expect(tenantPage.getByText('Auto-reply')).toBeVisible({ timeout: 15000 });

    await hostPage.reload();
    await expect.poll(() => unreadTotal(hostPage), { timeout: 15000 }).toBe(before + 1);
    await hostPage.getByRole('button', { name: new RegExp(lastName) }).click();
    await expect(hostPage.getByText('Is the studio still available?')).toBeVisible();
    await hostPage.getByRole('button', { name: 'Back to all messages' }).click();
    await expect.poll(() => unreadTotal(hostPage), { timeout: 15000 }).toBe(before);
  });
});
