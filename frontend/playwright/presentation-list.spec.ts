import { test, expect } from '@playwright/test';
import { loadAllImages } from './utils';

test.describe('Presentation-list tests', () => {
  // Visual regression: capture the full page and diff future runs against
  // this baseline. Playwright disables CSS animations/transitions, but its
  // stability check only needs two matching captures, which a Suspense fallback
  // can satisfy. Wait for the real content before capturing.
  // The small maxDiffPixelRatio tolerates sub-pixel antialiasing/font-rendering
  // noise without masking genuine layout changes.
  test(
    'presentation list matches the visual baseline',
    { tag: '@regression' },
    async ({ page }) => {
      await page.goto('/presentation-list/2024');
      // Capture the post-hydration (viewer-local) timestamps, not whichever
      // phase happens to be on screen. The viewer zone is pinned to UTC in
      // playwright.config.ts; timezone behaviour itself is covered by
      // timestamps.spec.ts, so the baseline doesn't need to tolerate it.
      await expect(page.locator('[data-zone]').first()).toHaveAttribute(
        'data-zone',
        'local'
      );
      // The sign-in button streams in separately, with no fallback.
      await expect(page.locator('#user')).toBeVisible();
      await loadAllImages(page);
      await expect(page).toHaveScreenshot('presentation-list.png', {
        fullPage: true,
        maxDiffPixelRatio: 0.02
      });
    }
  );
});
