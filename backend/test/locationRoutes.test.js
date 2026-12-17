import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import Location from '../models/Location.js';
import User from '../models/User.js';
import locationRoutes from '../routes/locationRoutes.js';
import { errorMiddleware } from '../middleware/errorHandler.js';
import { signJwtToken } from '../utils/jwt.js';

test('location search, coordinate resolution, and selection use valid location data', async () => {
  const previousSecret = process.env.JWT_SECRET;
  const originalFind = Location.find;
  const originalFindOne = Location.findOne;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const location = {
    _id: new mongoose.Types.ObjectId(),
    name: 'Service area entry',
    area: 'Downtown',
    locality: 'Lake Colony',
    city: 'Warangal',
    state: 'Telangana',
    pincode: '506001',
    latitude: 17.985,
    longitude: 79.137,
    coordinates: { type: 'Point', coordinates: [79.137, 17.985] },
    isActive: true,
  };
  let searchFilter;
  let savedAddress;
  let availableLocations = [location];

  process.env.JWT_SECRET = 'location-route-test-secret';
  Location.find = (filter = {}) => {
    searchFilter = filter;
    const records = filter.$or
      ? [location].filter((record) =>
        filter.$or.some((condition) =>
          Object.entries(condition).some(([field, expression]) =>
            expression.test(String(record[field] || ''))
          )
        )
      )
      : availableLocations;
    return {
      sort() {
        return this;
      },
      limit() {
        return this;
      },
      then(resolve, reject) {
        return Promise.resolve(records).then(resolve, reject);
      },
    };
  };
  Location.findOne = async () => location;
  User.findByIdAndUpdate = async (_id, update) => {
    savedAddress = update.address;
    return { _id, address: savedAddress };
  };

  const app = express();
  app.use(express.json());
  app.use('/api/locations', locationRoutes);
  app.use(errorMiddleware);
  const server = app.listen(0, '127.0.0.1');

  try {
    await new Promise((resolve, reject) => {
      server.once('listening', resolve);
      server.once('error', reject);
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/locations`;

    for (const searchTerm of ['Warangal', 'Downtown', 'Lake Colony']) {
      const searchResponse = await fetch(`${baseUrl}?search=${encodeURIComponent(searchTerm)}`);
      const searchData = await searchResponse.json();
      assert.equal(searchResponse.status, 200);
      assert.equal(searchData.locations.length, 1, `search for ${searchTerm}`);
      assert.equal(searchData.locations[0].name, 'Service area entry');
    }
    assert.deepEqual(
      searchFilter.$or.map((condition) => Object.keys(condition)[0]),
      ['name', 'area', 'locality', 'address', 'city', 'state', 'pincode']
    );

    const latitude = '17.986';
    const longitude = '79.138';
    const resolveResponse = await fetch(
      `${baseUrl}/resolve?latitude=${latitude}&longitude=${longitude}`
    );
    const resolveData = await resolveResponse.json();
    assert.equal(resolveResponse.status, 200);
    assert.equal(resolveData.location.name, 'Service area entry');
    assert.deepEqual(resolveData.coordinates, {
      latitude: Number(latitude),
      longitude: Number(longitude),
    });
    assert.equal(resolveData.address.city, 'Warangal');

    const outsideResponse = await fetch(`${baseUrl}/resolve?latitude=0&longitude=0`);
    const outsideData = await outsideResponse.json();
    assert.equal(outsideResponse.status, 404);
    assert.match(outsideData.message, /outside our service areas/i);

    availableLocations = [];
    const unavailableResponse = await fetch(
      `${baseUrl}/resolve?latitude=${latitude}&longitude=${longitude}`
    );
    const unavailableData = await unavailableResponse.json();
    assert.equal(unavailableResponse.status, 404);
    assert.match(unavailableData.message, /service areas are temporarily unavailable/i);

    availableLocations = [location];
    const token = signJwtToken({ id: 'customer-test', role: 'customer' });
    const selectResponse = await fetch(`${baseUrl}/select`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        locationId: String(location._id),
        latitude,
        longitude,
      }),
    });
    const selectData = await selectResponse.json();
    assert.equal(selectResponse.status, 200);
    assert.equal(selectData.address.area, 'Downtown');
    assert.equal(savedAddress.latitude, Number(latitude));
    assert.equal(savedAddress.longitude, Number(longitude));

    const invalidIdResponse = await fetch(`${baseUrl}/not-an-object-id`);
    const invalidIdData = await invalidIdResponse.json();
    assert.equal(invalidIdResponse.status, 400);
    assert.equal(invalidIdData.message, 'Invalid location ID');
    assert.equal(JSON.stringify(invalidIdData).includes('Cast to ObjectId'), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    Location.find = originalFind;
    Location.findOne = originalFindOne;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});
