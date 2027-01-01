import { test, expect, type Browser, type Page } from '@playwright/test';

async function openSheet(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    locale: 'en-US',
  });
  const page = await context.newPage();
  await page.goto('/app');
  await page.getByTestId('create-room').click();
  await page.getByTestId('role-parent').click();
  await page.getByTestId('device-name').fill('Sheet');
  await page.getByTestId('submit-room').click();
  await expect(page.getByTestId('connection-status')).toHaveAttribute('data-status', 'connected');
  await page.getByTestId('nav-settings').click();
  await page.getByTestId('open-privacy').click();
  await expect(page.getByTestId('privacy-modal')).toBeVisible();
  return { context, page, sheet: page.getByTestId('privacy-modal') };
}

test('moving within a sheet button cancels its click but leaves keyboard activation intact', async ({
  browser,
}) => {
  const { context, page, sheet } = await openSheet(browser);
  const close = sheet.getByTestId('close-dialog');
  await close.hover();
  const box = (await close.boundingBox())!;
  await page.mouse.move(box.x + 14, box.y + 22);
  await page.mouse.down();
  await page.mouse.move(box.x + 30, box.y + 22);
  await page.mouse.up();
  await expect(sheet).toBeVisible();
  await close.press('Enter');
  await expect(sheet).toBeHidden();
  await context.close();
});

test('a trailing click after touch cancellation cannot activate a sheet control', async ({
  browser,
}) => {
  const { context, sheet } = await openSheet(browser);
  const close = sheet.getByTestId('close-dialog');
  await close.evaluate((button) => {
    const touch = { bubbles: true, isPrimary: true, pointerId: 7, pointerType: 'touch' };
    button.dispatchEvent(new PointerEvent('pointerdown', touch));
    button.dispatchEvent(new PointerEvent('pointercancel', touch));
    button.dispatchEvent(new PointerEvent('click', { ...touch, detail: 1, cancelable: true }));
  });
  await expect(sheet).toBeVisible();
  await close.tap();
  await expect(sheet).toBeHidden();
  await context.close();
});

/** Samples the sheet's translateY every frame for `durationMs`. */
function sampleTranslateY(page: Page, durationMs: number) {
  return page.evaluate((duration) => {
    const sheet = document.querySelector('[data-slot="privacy-modal"]') as HTMLElement;
    return new Promise<number[]>((resolve) => {
      const values: number[] = [];
      const until = performance.now() + duration;
      const sample = () => {
        values.push(new DOMMatrixReadOnly(getComputedStyle(sheet).transform).m42);
        if (performance.now() < until) requestAnimationFrame(sample);
        else resolve(values);
      };
      requestAnimationFrame(sample);
    });
  }, durationMs);
}

test('a released swipe glides the sheet back from where the finger left it', async ({
  browser,
}) => {
  const { context, page, sheet } = await openSheet(browser);
  await page.waitForTimeout(600); // let the entry animation finish
  const box = (await sheet.boundingBox())!;
  const startY = box.y + 20;
  const releaseOffset = 40;
  await page.mouse.move(box.x + box.width / 2, startY);
  await page.mouse.down();
  for (const step of [10, 20, 30, releaseOffset]) {
    await page.mouse.move(box.x + box.width / 2, startY + step);
    await page.waitForTimeout(120); // a slow drag, so the release is not read as a flick
  }
  const samples = sampleTranslateY(page, 700);
  await page.mouse.up();
  const values = await samples;

  // Re-running the entry animation would send it to the full sheet height first.
  expect(Math.max(...values)).toBeLessThanOrEqual(releaseOffset + 4);
  expect(Math.round(values.at(-1)!)).toBe(0);
  await expect(sheet).toBeVisible();
  await context.close();
});

test('a gesture the browser claims leaves the entry animation alone', async ({ browser }) => {
  const { context, page, sheet } = await openSheet(browser);
  // iOS cancels the pointer once it decides the gesture is a scroll, before any drag threshold.
  const values = await page.evaluate(() => {
    const dialog = document.querySelector('[data-slot="privacy-modal"]')!;
    // Sample the actual CSS animation at fixed times. A 60 Hz display has only
    // 22 frames in 380 ms, including the frames before Playwright gets here.
    const entry = dialog
      .getAnimations()
      .find(
        (animation) => animation instanceof CSSAnimation && animation.animationName === 'sheet-in',
      );
    if (!entry || entry.playState !== 'running') throw new Error('Sheet entry did not start');
    entry.pause();
    const box = dialog.getBoundingClientRect();
    const touch = {
      bubbles: true,
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      clientX: box.x + box.width / 2,
      clientY: box.y + 20,
    };
    dialog.dispatchEvent(new PointerEvent('pointerdown', touch));
    dialog.dispatchEvent(new PointerEvent('pointercancel', touch));
    if (!dialog.getAnimations().includes(entry) || dialog.hasAttribute('data-swiping'))
      throw new Error('Gesture replaced the entry animation');
    const samples = Array.from({ length: 39 }, (_, i) => {
      entry.currentTime = i * 10;
      return new DOMMatrixReadOnly(getComputedStyle(dialog).transform).m42;
    });
    entry.finish();
    return samples;
  });

  // Settling a sheet that never moved would cut the slide short instead of letting it play out.
  const midSlide = values.filter((value) => value > 1 && value < values[0]! - 1);
  expect(midSlide.length).toBeGreaterThan(20);
  expect(Math.round(values.at(-1)!)).toBe(0);
  await expect(sheet).toBeVisible();
  await context.close();
});
