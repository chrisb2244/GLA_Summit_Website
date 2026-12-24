import { test, expect } from '@playwright/test';
import { CAN_SUBMIT_PRESENTATION } from '@/app/configConstants';
import { loadAllImages } from './utils';

const homepageBaseline = CAN_SUBMIT_PRESENTATION
  ? 'homepage.png'
  : 'homepage-submissions-closed.png';

test.describe('Homepage tests', () => {
  test('GLA homepage has title with GLA Summit', { tag: ['@smoke', '@synthetic'] }, async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/GLA Summit/);
  });

  test('GLA homepage has link to ni.com', async ({ page }) => {
    await page.goto('/');
    const niText = page.locator('text=Sponsored by NI');

    await niText.click();
    await expect(page).toHaveURL(/https:\/\/www.ni.com\/.*/);
  });

  // Visual regression: capture the full homepage and diff future runs against
  // this baseline. Playwright disables CSS animations/transitions, but its
  // stability check only needs two matching captures, which a Suspense fallback
  // can satisfy. Wait for the real content before capturing.
  // The small maxDiffPixelRatio tolerates sub-pixel antialiasing/font-rendering
  // noise without masking genuine layout changes. First run writes the baseline
  // (homepage-chromium-linux.png etc.); subsequent runs compare against it.
  test(
    'homepage matches the visual baseline',
    { tag: '@regression' },
    async ({ page }) => {
      await page.goto('/');
      // Ensure the hero/sponsor content along with the login button have painted before capturing.
      await expect(page).toHaveTitle(/GLA Summit/);
      await expect(page.locator('text=Sponsored by NI')).toBeVisible();
      await expect(page.locator('#user')).toBeVisible();
      await loadAllImages(page);
      await expect(page).toHaveScreenshot(homepageBaseline, {
        fullPage: true,
        maxDiffPixelRatio: 0.02
      });
    }
  );

  // The following test is skipped because the "Our Team" link was removed from the homepage
  test.skip('Clicking "our team" link navigates to the our-team page', async ({
    page
  }) => {
    await page.goto('/');
    const our_team_button = page.locator('role=menuitem[name="Our Team"]');

    await our_team_button.click();
    await expect(page).toHaveURL(/.*\/our\-team/);
  });
});
