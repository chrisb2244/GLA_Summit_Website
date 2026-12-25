import type { Page } from '@playwright/test';

// Load and decode every image on the page before a screenshot.
//
// next/image lazy-loads by default, and a full-page screenshot does not scroll,
// so an image far enough below the fold is never requested (Firefox has a
// shorter lazy-load distance than Chromium). toBeVisible() does not help: it
// only needs a non-empty box, which an unloaded image can have.
//
// Rejects if an image is broken. Call it after waiting for the page's content,
// because images that have not been rendered yet are not covered.
export const loadAllImages = (page: Page) =>
  page.evaluate(async () => {
    await Promise.all(
      Array.from(document.images, (img) => {
        img.loading = 'eager';
        return img.decode();
      })
    );
  });
