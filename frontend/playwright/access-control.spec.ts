import { test, expect } from '@playwright/test';
import { authStatePath } from './utils';

test.describe('restricted pages', () => {
  test.describe('as an attendee', () => {
    test.use({ storageState: authStatePath('attendee') });

    test('/review-submissions redirects to /access-denied', async ({
      page
    }) => {
      await page.goto('/review-submissions');
      await expect(page).toHaveURL(/\/access-denied$/);
    });

    test('/logs redirects to /access-denied', async ({ page }) => {
      await page.goto('/logs');
      await expect(page).toHaveURL(/\/access-denied$/);
    });
  });

  test.describe('as an organizer', () => {
    test.use({ storageState: authStatePath('organizer') });

    test('/review-submissions is reachable', async ({ page }) => {
      await page.goto('/review-submissions');
      await expect(page.getByText(/\d+ submitted presentations/)).toBeVisible();
    });
  });

  test.describe('as a log viewer who is not an organizer', () => {
    test.use({ storageState: authStatePath('log_viewer') });

    test('/logs is reachable', async ({ page }) => {
      await page.goto('/logs');
      await expect(page.getByRole('searchbox')).toBeVisible();
    });
  });
});

test('editing a draft while logged out leads to the login form', async ({
  page
}) => {
  const draftPath =
    '/my-presentations/edit/00000000-0000-4000-8000-000000000001';
  await page.goto(draftPath);
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === '/auth/login' &&
      url.searchParams.get('redirectTo') === draftPath
  );
  await expect(page.getByRole('form', { name: 'Login Form' })).toBeVisible();
});
