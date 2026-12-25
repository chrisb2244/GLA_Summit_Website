import { test, expect } from '@playwright/test';
import { loadAllImages } from './utils';

test.describe('Presenter-list tests', () => {
  // Visual regression: capture the full page and diff future runs against
  // this baseline. Playwright disables CSS animations/transitions, but its
  // stability check only needs two matching captures, which a Suspense fallback
  // can satisfy. Wait for the real content before capturing.
  // The small maxDiffPixelRatio tolerates sub-pixel antialiasing/font-rendering
  // noise without masking genuine layout changes.
  test(
    'presenter list matches the visual baseline',
    { tag: '@regression' },
    async ({ page }) => {
      await page.goto('/presenter-list/2024');
      // The list can replace its Suspense fallback after the load event.
      await expect(
        page.getByRole('heading', { name: '2024 Presenters' })
      ).toBeVisible();
      // The sign-in button streams in separately, with no fallback.
      await expect(page.locator('#user')).toBeVisible();
      await loadAllImages(page);
      await expect(page).toHaveScreenshot('presenter-list.png', {
        fullPage: true,
        maxDiffPixelRatio: 0.02
      });
    }
  );
});
