import { expect, test } from '@playwright/test';

test('a completed registration survives Back while its response is in flight', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('create-room').click();
  await page.getByTestId('room-name').fill('Evening');
  const ready = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  await page.route('**/api/register', async (route) => {
    const response = await route.fetch();
    ready.resolve();
    await release.promise;
    await route.fulfill({ response });
  });
  await page.getByTestId('submit-room').click();
  await ready.promise;
  try {
    await page.goBack();
    await expect(page.getByTestId('create-room')).toBeVisible();
  } finally {
    release.resolve();
  }
  await expect(page.getByTestId('room-title')).toHaveAttribute('data-room-name', 'Evening');
  await page.reload();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
});

test('entering a saved room after another tab deactivates it uses the saved credentials', async ({
  page,
}) => {
  await page.goto('/app/create');
  await page.getByTestId('submit-room').click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
  await page.goto('/');
  await expect(page.getByTestId('create-room')).toBeVisible();
  await page.evaluate(() => localStorage.removeItem('kueki-session'));
  await page.getByTestId('create-room').click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
  await page.goBack();
  await expect(page.getByTestId('create-room')).toBeVisible();
  await page.evaluate(() => localStorage.removeItem('kueki-rooms'));
  await page.getByTestId('create-room').click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute(
    'data-status',
    'accessRemoved',
  );
});

test('room and device editors keep separate drafts and discard a closed dialog', async ({
  page,
}) => {
  await page.goto('/app/create');
  await page.getByTestId('room-name').fill('Nursery');
  await page.getByTestId('device-name').fill('Nursery');
  await page.getByTestId('submit-room').click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
  await page.getByTestId('nav-settings').click();
  const room = page.getByTestId('rename-room-input');
  const device = page.getByTestId('rename-own-device-input');
  await room.fill('Room draft');
  await page.getByTestId('manage-device').click();
  await expect(device).toHaveValue('Nursery');
  await device.fill('Phone draft');
  await device.press('Escape');
  await expect(device).toHaveCount(0);
  await expect(room).toHaveValue('Room draft');
  await page.getByTestId('manage-device').click();
  await expect(device).toHaveValue('Nursery');
  await page.getByTestId('close-dialog').click();
  await page.getByTestId('nav-monitor').click();
  await page.getByTestId('nav-settings').click();
  await expect(room).toHaveValue('Nursery');
});

test('composition leaves ArrowDown to the IME and ordinary ArrowDown changes the native select', async ({
  page,
}) => {
  await page.goto('/');
  const language = page.getByTestId('language-select');
  await language.focus();
  for (const composition of [{ isComposing: true }, { keyCode: 229 }]) {
    expect(
      await language.evaluate(
        (element, init) =>
          element.dispatchEvent(
            new KeyboardEvent('keydown', {
              bubbles: true,
              cancelable: true,
              key: 'ArrowDown',
              ...init,
            }),
          ),
        composition,
      ),
    ).toBe(true);
    await expect(language).toBeFocused();
    await expect(language).toHaveValue('en');
  }
  await language.press('ArrowDown');
  await expect(language).toHaveValue('de');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
});

test('language and browser history survive setup and a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByTestId('create-room'))
    .toBeVisible({ timeout: 4000 })
    .catch((e) => {
      throw new Error(errors.join('\n') || e.message);
    });
  await page.getByTestId('language-select').selectOption('de');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('h1 em')).toHaveText('dem Nebenzimmer.');
  await page.getByTestId('create-room').click();
  await expect(page).toHaveURL(/\/app\/create$/);
  await page.goBack();
  await page.reload();
  await expect(page.getByTestId('language-select')).toHaveValue('de');
  expect(errors).toEqual([]);
});
