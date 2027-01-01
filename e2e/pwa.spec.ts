import { test, expect } from '@playwright/test';
import { workerOrigin } from './origins';

test('the static landing page keeps its layout and actions without JavaScript', async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(`${workerOrigin}/`);
    await expect(page.getByTestId('splash')).toBeHidden();
    await expect(page.getByTestId('topbar')).toHaveCSS('display', 'flex');
    await expect(page.getByTestId('welcome')).toHaveCSS('display', 'grid');
    for (const action of ['create', 'join']) {
      await expect(page.locator(`a[href="/app/${action}"]`)).toHaveCSS('min-height', '44px');
    }
  } finally {
    await context.close();
  }
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`app first paint hands off to the local screen with motion: ${reducedMotion}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion, colorScheme: 'dark' });
    const scripts = Promise.withResolvers<void>();
    await page.route('**/*.js', async (route) => {
      await scripts.promise;
      await route.continue();
    });
    const splash = page.getByTestId('splash');
    try {
      await page.goto(`${workerOrigin}/app`, { waitUntil: 'commit' });
      await expect(splash).toBeVisible();
      await expect(splash).toHaveText('kueki');
      await expect(splash).toHaveCSS('background-color', 'rgb(18, 22, 31)');
      await expect
        .poll(() => splash.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      await expect(page.locator('#root')).toBeEmpty();
      expect(
        await splash.evaluate((el) => {
          const icon = el.querySelector('img')!.getBoundingClientRect();
          return (
            Math.abs(icon.x + icon.width / 2 - innerWidth / 2) < 1 &&
            Math.abs(icon.y + icon.height / 2 - innerHeight / 2) < 32
          );
        }),
      ).toBe(true);
    } finally {
      scripts.resolve();
    }
    await expect(page.getByTestId('create-room')).toBeVisible();
    await expect(splash).toBeHidden();
    if (reducedMotion === 'reduce') await expect(splash).toHaveCSS('transition-duration', '0s');
  });
}

test('production shell survives offline reload without claiming monitoring; browser push handler displays an alert', async ({
  browser,
}) => {
  const context = await browser.newContext({ permissions: ['notifications'], locale: 'en-US' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  let registrationId = '';
  cdp.on('ServiceWorker.workerRegistrationUpdated', (event) => {
    registrationId =
      event.registrations.find((r) => r.scopeURL === `${workerOrigin}/`)?.registrationId ||
      registrationId;
  });
  await cdp.send('ServiceWorker.enable');
  await page.goto(`${workerOrigin}/`);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect.poll(() => registrationId).not.toBe('');
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await page.getByTestId('create-room').click();
  await page.getByTestId('submit-room').click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
  await expect(page).toHaveURL(`${workerOrigin}/app`);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('room-title')).toBeVisible();
  await expect(page.getByTestId('connection-notice')).toHaveAttribute('data-status', 'lost');
  await expect(page.getByTestId('connection-status')).not.toHaveAttribute(
    'data-status',
    'connected',
  );
  await context.setOffline(false);
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
  await cdp.send('ServiceWorker.deliverPushMessage', {
    origin: workerOrigin,
    registrationId,
    data: JSON.stringify({
      title: 'Noise detected',
      body: 'Nursery detected a sound.',
      tag: 'test-noise',
    }),
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        return (await reg.getNotifications()).map((n) => ({ title: n.title, body: n.body }));
      }),
    )
    .toContainEqual({ title: 'Noise detected', body: 'Nursery detected a sound.' });
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    (await reg.getNotifications()).forEach((n) => n.close());
  });
  await context.close();
});

test('the Worker serves every precached path, so installation cannot fail on a missing asset', async ({
  request,
}) => {
  const source = await (await request.get(`${workerOrigin}/sw.js`)).text();
  const lists = source.matchAll(/const (?:ESSENTIAL|OPTIONAL)_ASSETS = (\[[^\]]*\]);/g);
  const paths = [...lists].flatMap(([, list]) => JSON.parse(list) as string[]);
  expect(paths).toContain('/app');
  const statuses = await Promise.all(
    paths.map(async (path) => ({
      path,
      status: (await request.get(`${workerOrigin}${path}`, { maxRedirects: 0 })).status(),
    })),
  );
  expect(statuses.filter(({ status }) => status !== 200)).toEqual([]);
});

test('an app route opened offline renders the app, not the landing page', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'en-US' });
  const page = await context.newPage();
  await page.goto(`${workerOrigin}/`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto(`${workerOrigin}/app/settings`);
  await expect(page.getByTestId('create-room')).toBeVisible();
  expect(await page.evaluate(() => !!document.querySelector('meta[name="robots"]'))).toBe(true);
  await context.close();
});
