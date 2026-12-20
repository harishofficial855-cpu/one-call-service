import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import CategoryLandingPage from '../models/CategoryLandingPage.js';
import ShowcaseService from '../models/ShowcaseService.js';
import categoryLandingRoutes from '../routes/categoryLandingRoutes.js';
import {
  validateCategoryLandingInput,
  validateShowcaseServiceInput,
} from '../controllers/categoryLandingController.js';
import {
  isSafeShowcaseImageUrl,
  isValidCategorySlug,
  slugifyCategory,
} from '../utils/categoryLanding.js';

test('category slugs are URL-safe and preserve readable category names', () => {
  assert.equal(slugifyCategory('Beauty Parlour & Spa'), 'beauty-parlour-and-spa');
  assert.equal(isValidCategorySlug('beauty-parlour'), true);
  assert.equal(isValidCategorySlug('../beauty-parlour'), false);
});

test('category input defaults to an unpublished page and rejects unsafe banner URLs', () => {
  const parsed = validateCategoryLandingInput({ name: 'Beauty Parlour' });
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.value.slug, 'beauty-parlour');
  assert.equal(parsed.value.published, undefined);
  assert.equal(validateCategoryLandingInput({
    name: 'Beauty Parlour',
    bannerImage: 'javascript:alert(1)',
  }).error, 'Banner image must use HTTPS or an uploaded category image.');
});

test('category partial updates preserve fields that were not submitted', () => {
  assert.deepEqual(validateCategoryLandingInput({ published: true }, true).value, { published: true });
});

test('showcase services validate price, gender section, and partial updates', () => {
  const invalidPrice = validateShowcaseServiceInput({ name: 'Haircut', price: -1 });
  assert.match(invalidPrice.error, /non-negative INR/);
  const invalidSection = validateShowcaseServiceInput({ name: 'Haircut', price: 250, gender: 'providers' });
  assert.match(invalidSection.error, /boys, girls, or all/);
  assert.deepEqual(validateShowcaseServiceInput({ isActive: false }, true).value, { isActive: false });
});

test('category content uses isolated collections without provider ownership fields', () => {
  assert.equal(CategoryLandingPage.collection.collectionName, 'categorylandingpages');
  assert.equal(ShowcaseService.collection.collectionName, 'showcaseservices');
  assert.equal(ShowcaseService.schema.path('createdBy'), undefined);
  assert.equal(ShowcaseService.schema.path('providerName'), undefined);
});

test('only HTTPS and uploaded showcase image paths are accepted', () => {
  assert.equal(isSafeShowcaseImageUrl('https://images.example.com/banner.webp'), true);
  assert.equal(isSafeShowcaseImageUrl('/api/category-landings/media/507f1f77bcf86cd799439011'), true);
  assert.equal(isSafeShowcaseImageUrl('data:image/png;base64,abc'), false);
});

test('category content management routes reject unauthenticated requests', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/category-landings', categoryLandingRoutes);
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/category-landings/admin/all`);
    assert.equal(response.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
