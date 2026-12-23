import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import serviceRoutes from '../routes/serviceRoutes.js';

test('service routes match /categories before /:id', () => {
  const app = express();
  app.use('/api/services', serviceRoutes);

  const routes = [];
  app._router.stack.forEach((middleware) => {
    if (middleware.route) {
      routes.push(middleware.route.path);
    } else if (middleware.name === 'router') {
      middleware.handle.stack.forEach((handler) => {
        if (handler.route) {
          routes.push(handler.route.path);
        }
      });
    }
  });

  const categoriesIndex = routes.indexOf('/categories');
  const providerIndex = routes.indexOf('/provider');
  const idIndex = routes.indexOf('/:id');

  assert.ok(categoriesIndex !== -1, '/categories route should exist');
  assert.ok(providerIndex !== -1, '/provider route should exist');
  assert.ok(idIndex !== -1, '/:id route should exist');
  assert.ok(categoriesIndex < idIndex, '/categories should be defined before /:id to match first');
  assert.ok(providerIndex < idIndex, '/provider should be defined before /:id to match first');
});
