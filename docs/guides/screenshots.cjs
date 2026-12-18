/* Takes the pictures for the user guides from a running copy of JPTL that holds demo data.
 * Usage: DEMO_PASSWORD=… ADMIN_EMAIL=… ADMIN_PASSWORD=… node docs/guides/screenshots.cjs
 * Optional: CLIENT_URL, ADMIN_URL, EXE (path to a Chromium binary), ONLY (part of a picture's name).
 * It sends one home inquiry and one reply, so never run it against real data. */
const { chromium } = require('playwright');
const path = require('path');

const WEB = process.env.CLIENT_URL || 'http://localhost:5199';
const ADMIN = process.env.ADMIN_URL || 'http://localhost:5198';
const OUT = path.join(__dirname, 'images');
const only = process.env.ONLY || '';

/** Waits until the text on screen stops changing. The live chat stream keeps the network busy, so "networkidle" never comes. */
const settle = async (page) => {
  let last = '';
  for (let tries = 0, same = 0; tries < 80 && same < 4; tries += 1) {
    await page.waitForTimeout(120);
    const text = await page.evaluate(() => document.body.innerText);
    same = text === last && text.length > 80 && !/Loading|Restoring/.test(text) ? same + 1 : 0;
    last = text;
  }
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.EXE || undefined });
  const problems = [];

  const shoot = async (page, name) => {
    await page.addStyleTag({ content: '[aria-label*="witch account" i],[class*="dev-"]{display:none!important} *{caret-color:transparent!important;animation:none!important;transition:none!important}' });
    await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^switch account/i.test(b.innerText.trim())).forEach((b) => { b.style.display = 'none'; }));
    await page.evaluate(() => Promise.all([...document.images].filter((i) => !i.complete && i.loading !== 'lazy').map((i) => new Promise((done) => { i.onload = done; i.onerror = done; setTimeout(done, 4000); }))));
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 74 });
  };

  /** pages: [picture name, path, ...buttons to click, or functions to run]. */
  const visit = async (email, pages, { base = WEB, signIn } = {}) => {
    const wanted = pages.filter(([name]) => name.includes(only));
    if (!wanted.length) return;
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, colorScheme: 'light' });
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(`${email || 'public'}: ${error.message}`));
    if (email) {
      const response = await page.request.post(`${WEB}/api/auth/login`, { data: { email, password: process.env.DEMO_PASSWORD } });
      const body = await response.json();
      const { token, user } = body.data || body;
      await page.addInitScript(([t, u]) => { sessionStorage.setItem('jptl_token', t); sessionStorage.setItem('jptl_user', u); }, [token, JSON.stringify(user)]);
    }
    if (signIn) await signIn(page);
    for (const [name, url, ...steps] of wanted) {
      try {
        if (url) { await page.goto(base + url); await settle(page); }
        for (const step of steps) {
          if (typeof step === 'function') await step(page);
          else await page.getByRole('button', { name: step }).filter({ visible: true }).first().click({ timeout: 5000 });
          await settle(page);
        }
        await shoot(page, name);
      } catch (error) { problems.push(`${name}: ${error.message.split('\n')[0]}`); }
    }
    await context.close();
  };
  const scrollTo = (text) => (page) => page.getByText(text).filter({ visible: true }).first().evaluate((node) => node.scrollIntoView({ block: 'center' }));

  const conversation = async () => {
    if (!'finding-a-place-conversation landlord-messages staff-messages'.includes(only)) return;
    let link;
    await visit('', [['finding-a-place-conversation', '/homes', async (page) => { await page.locator('a[href^="/homes/"]').first().click(); }, async (page) => {
      await page.getByLabel('Your name').fill('Liza Mercado');
      await page.getByLabel('Email').fill('liza@example.com');
      await page.getByLabel('Message').fill('Hi! Is this still available? I can visit on Saturday morning.');
      await page.getByRole('button', { name: 'Send message' }).click();
      link = await page.getByText(/\/inquiry\//).innerText({ timeout: 8000 });
    }, async (page) => {
      const other = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 }); const owner = await other.newPage();
      const body = await (await owner.request.post(`${WEB}/api/auth/login`, { data: { email: 'landlord@jptl.dev', password: process.env.DEMO_PASSWORD } })).json(); const { token, user } = body.data || body;
      await owner.addInitScript(([t, u]) => { sessionStorage.setItem('jptl_token', t); sessionStorage.setItem('jptl_user', u); }, [token, JSON.stringify(user)]);
      await owner.goto(`${WEB}/dashboard-messages?q=Liza`); await settle(owner);
      await owner.getByText('Liza Mercado').first().click(); await settle(owner);
      await owner.locator('textarea').last().fill('Hello Liza! Yes, it is. Saturday at 10 am works. Please bring a valid ID for the guard.'); await owner.keyboard.press('Enter');
      await owner.getByText('Saturday at 10 am').last().waitFor(); await settle(owner); await shoot(owner, 'landlord-messages');
      await other.close();
      await page.goto(new URL(link, WEB).href); await page.getByText('Saturday at 10 am').waitFor({ timeout: 8000 });
    }]]);
  };
  await conversation();

  const L = (key, view, ...steps) => [`landlord-${key}`, view ? `/dashboard-${view}` : '/dashboard', ...steps];
  const R = (key, view, ...steps) => [`resident-${key}`, view ? `/tenant-${view}` : '/tenant', ...steps];
  const S = (key, ...steps) => [`staff-${key}`, '/staff', ...steps];
  const A = (key, tab) => [`superadmin-${key}`, '', tab];
  await Promise.all([
    visit('landlord@jptl.dev', [
      L('dashboard'), L('units', 'units'), L('listings', 'listings'), L('publish', 'listings', /^Edit/), L('tenants', 'tenants'), L('rentroll', 'payments'),
      L('payoptions', 'payments', /^Payment options/), L('utilities', 'payments', /^Utility bills/), L('tickets', 'tickets'), L('announcements', 'announcements')]),
    visit('landlord@jptl.dev', [
      L('documents', 'documents', /Publish building policy/), L('inventory', 'inventory', /Add item/), L('land', 'land'), L('landinquiries', 'land', /^Inquiries/), L('landbills', 'land', /^Bills/),
      L('reports', 'reports'), L('staff', 'staff'), L('settings', 'settings')]),
    visit('bea@jptl.dev', [R('home'), R('payments', 'payments'), R('payrent', 'payments', /^Pay Rent Now/), R('maintenance', 'maintenance', /^Report Repair/), R('lease', 'lease'), R('documents', 'documents', /Submit Document/), R('settings', 'settings')]),
    visit('pm@jptl.dev', [S('dashboard'), S('rentroll', /^Rent Roll/), S('maintenance', /^Maintenance/), S('requests', /^Tenant Requests/), S('messages', /^Messages/, /Jerome Santos/)]),
    visit('tech@jptl.dev', [S('techjobs', /^Maintenance/)]),
    visit('company@jptl.dev', [
      ['company-bills', '/company'], ['company-leases', '/company', /^Leases/], ['company-account', '/company', /^Account/],
      ['company-proof', '/company', async (page) => { await page.locator('li button').filter({ hasText: 'due' }).filter({ hasNotText: 'Paid' }).first().click(); }, scrollTo('Send proof of payment')]]),
    visit('', [
      ['finding-a-place-homes', '/homes'], ['finding-a-place-home', '/homes', async (page) => { await page.locator('a[href^="/homes/"]').first().click(); }],
      ['finding-a-place-landsearch', '/land']]),
    visit('', [
      A('overview', /^Overview/), A('homes', /^Homes/), A('properties', /^Properties/), A('users', /^User/), A('audit', /^Audit/), A('notices', /^Notices/), A('data', /^Data/)], {
      base: ADMIN,
      signIn: async (page) => {
        await page.goto(ADMIN); await page.locator('input[type=email]').fill(process.env.ADMIN_EMAIL); await page.locator('input[type=password]').fill(process.env.ADMIN_PASSWORD);
        await page.keyboard.press('Enter'); await page.getByRole('button', { name: /Sign Out/ }).waitFor({ timeout: 15000 }); await settle(page);
      } }),
  ]);
  await browser.close();
  console.log(problems.length ? problems.join('\n') : 'All pictures taken.');
  process.exitCode = problems.length ? 1 : 0;
})();
