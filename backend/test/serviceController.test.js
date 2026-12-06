import test from 'node:test';
import assert from 'node:assert/strict';
import Service from '../models/Service.js';
import { createService } from '../controllers/serviceController.js';

test('admin service creation does not store the environment admin ID as an ObjectId', async () => {
  const originalCreate = Service.create;
  let createdService;
  Service.create = async (attributes) => {
    createdService = attributes;
    return attributes;
  };

  try {
    const response = await new Promise((resolve, reject) => {
      const res = {
        status(statusCode) {
          this.statusCode = statusCode;
          return this;
        },
        json(body) {
          resolve({ statusCode: this.statusCode, body });
          return this;
        },
      };

      createService(
        {
          body: { name: 'Admin service', category: 'Plumber' },
          user: { id: 'environment-admin', role: 'admin' },
        },
        res,
        reject
      );
    });

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.success, true);
    assert.equal(createdService.createdBy, null);
  } finally {
    Service.create = originalCreate;
  }
});
