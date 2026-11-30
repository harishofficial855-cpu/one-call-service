import test from 'node:test';
import assert from 'node:assert/strict';
import Location from '../models/Location.js';
import { ensureConfiguredServiceLocations, serviceLocations } from '../services/locationBootstrap.js';

test('configured service locations are idempotently upserted without deleting existing data', async () => {
  const originalBulkWrite = Location.bulkWrite;
  const originalUpdateMany = Location.updateMany;
  const batches = [];
  const activeFlagBackfills = [];
  Location.bulkWrite = async (operations, options) => {
    batches.push({ operations, options });
    return { upsertedCount: operations.length };
  };
  Location.updateMany = async (filter, update) => {
    activeFlagBackfills.push({ filter, update });
    return { modifiedCount: 0 };
  };

  try {
    await ensureConfiguredServiceLocations();
    await ensureConfiguredServiceLocations();
    assert.equal(batches.length, 2);
    assert.equal(activeFlagBackfills.length, 2);
    for (const { filter, update } of activeFlagBackfills) {
      assert.deepEqual(filter, {
        name: { $in: serviceLocations.map(({ name }) => name) },
        isActive: { $exists: false },
      });
      assert.deepEqual(update, { $set: { isActive: true } });
    }

    for (const { operations, options } of batches) {
      assert.equal(options.ordered, true);
      assert.equal(operations.length, serviceLocations.length);
      for (const operation of operations) {
        const { filter, update, upsert } = operation.updateOne;
        const location = serviceLocations.find(({ name }) => name === filter.name);
        assert.ok(location);
        assert.equal(upsert, true);
        assert.equal(update.$set.isActive, undefined);
        assert.equal(update.$setOnInsert.isActive, true);
        assert.deepEqual(update.$set.coordinates, {
          type: 'Point',
          coordinates: [location.longitude, location.latitude],
        });
      }
    }

    assert.ok(serviceLocations.some(({ area }) => area === 'Warangal'));
    assert.ok(serviceLocations.some(({ area }) => area === 'Hanamkonda'));
    assert.ok(serviceLocations.some(({ locality }) => locality === 'Bhemmaram'));
    assert.ok(serviceLocations.some(({ area }) => area === 'Kukatpally'));
    assert.ok(serviceLocations.some(({ area }) => area === 'Jubilee Hills'));
  } finally {
    Location.bulkWrite = originalBulkWrite;
    Location.updateMany = originalUpdateMany;
  }
});
