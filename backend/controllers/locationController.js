import Location from '../models/Location.js';
import User from '../models/User.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const EARTH_RADIUS_KM = 6371;

const getLocationCoordinates = (location) => {
  const longitude = location?.coordinates?.coordinates?.[0] ?? location?.longitude;
  const latitude = location?.coordinates?.coordinates?.[1] ?? location?.latitude;
  return Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))
    ? { latitude: Number(latitude), longitude: Number(longitude) }
    : null;
};

const distanceKm = (latitudeA, longitudeA, latitudeB, longitudeB) => {
  const toRadians = (degrees) => degrees * (Math.PI / 180);
  const latitudeDelta = toRadians(latitudeB - latitudeA);
  const longitudeDelta = toRadians(longitudeB - longitudeA);
  const startLatitude = toRadians(latitudeA);
  const endLatitude = toRadians(latitudeB);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(startLatitude) * Math.cos(endLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
};

const serializeLocation = (location, latitude, longitude) => {
  const coordinates = getLocationCoordinates(location);
  return {
    id: location._id,
    name: location.name,
    city: location.city,
    state: location.state,
    pincode: location.pincode,
    latitude: coordinates?.latitude,
    longitude: coordinates?.longitude,
    distanceKm:
      coordinates && Number.isFinite(latitude) && Number.isFinite(longitude)
        ? Number(distanceKm(latitude, longitude, coordinates.latitude, coordinates.longitude).toFixed(2))
        : undefined,
  };
};

export const getAllLocations = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const filter = { isActive: true };
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchPattern = new RegExp(escapedSearch, 'i');
    filter.$or = [
      { name: searchPattern },
      { city: searchPattern },
      { state: searchPattern },
      { pincode: searchPattern },
    ];
  }
  const locations = await Location.find(filter).sort({ name: 1 }).limit(100);

  res.status(200).json({
    success: true,
    count: locations.length,
    locations: locations.map((location) => serializeLocation(location)),
  });
});

export const getLocationById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const location = await Location.findById(id);

  if (!location) {
    return res.status(404).json({
      success: false,
      message: 'Location not found',
    });
  }

  res.status(200).json({
    success: true,
    location,
  });
});

export const searchLocations = asyncHandler(async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  if (!search) {
    return getAllLocations(req, res);
  }

  const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const searchPattern = new RegExp(escapedSearch, 'i');
  const locations = await Location.find({
    isActive: true,
    $or: [
      { name: searchPattern },
      { city: searchPattern },
      { state: searchPattern },
      { pincode: searchPattern },
    ],
  }).sort({ name: 1 }).limit(20);

  res.status(200).json({
    success: true,
    count: locations.length,
    locations: locations.map((location) => serializeLocation(location)),
  });
});

export const resolveLocation = asyncHandler(async (req, res) => {
  const latitude = Number(req.query.latitude ?? req.query.lat);
  const longitude = Number(req.query.longitude ?? req.query.lng);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return res.status(400).json({
      success: false,
      message: 'Valid latitude and longitude are required',
    });
  }

  const locations = await Location.find({ isActive: true });
  let nearest = null;
  let nearestDistance = Infinity;

  for (const location of locations) {
    const coordinates = getLocationCoordinates(location);
    if (!coordinates) continue;
    const distance = distanceKm(latitude, longitude, coordinates.latitude, coordinates.longitude);
    if (distance < nearestDistance) {
      nearest = location;
      nearestDistance = distance;
    }
  }

  if (!nearest) {
    return res.status(404).json({
      success: false,
      message: 'No configured service location is available',
    });
  }

  res.status(200).json({
    success: true,
    location: serializeLocation(nearest, latitude, longitude),
  });
});

export const nearbyLocations = asyncHandler(async (req, res) => {
  const latitude = Number(req.query.latitude ?? req.query.lat);
  const longitude = Number(req.query.longitude ?? req.query.lng);
  const radiusKm = Math.min(Math.max(Number(req.query.radiusKm) || 25, 1), 100);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return res.status(400).json({
      success: false,
      message: 'Valid latitude and longitude are required',
    });
  }

  const locations = await Location.find({ isActive: true });
  const nearby = locations
    .map((location) => ({ location, data: serializeLocation(location, latitude, longitude) }))
    .filter(({ data }) => data.distanceKm !== undefined && data.distanceKm <= radiusKm)
    .sort((a, b) => a.data.distanceKm - b.data.distanceKm)
    .map(({ data }) => data);

  res.status(200).json({
    success: true,
    count: nearby.length,
    radiusKm,
    locations: nearby,
  });
});

export const selectLocation = asyncHandler(async (req, res) => {
  const { locationId, latitude, longitude, name, city, state, pincode, area } = req.body || {};
  let location = null;

  if (locationId) {
    location = await Location.findOne({ _id: locationId, isActive: true });
    if (!location) {
      return res.status(404).json({ success: false, message: 'Location not found' });
    }
  } else if (Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))) {
    const resolved = await resolveLocationForCoordinates(Number(latitude), Number(longitude));
    location = resolved;
  }

  if (!location && (!name || !city)) {
    return res.status(400).json({
      success: false,
      message: 'Choose a location or provide name and city',
    });
  }

  const selectedCoordinates = location
    ? getLocationCoordinates(location)
    : { latitude: Number(latitude), longitude: Number(longitude) };

  const address = {
    area: location?.name || area || '',
    city: location?.city || city || '',
    state: state || location?.state || '',
    pincode: location?.pincode || pincode || '',
    latitude: selectedCoordinates?.latitude,
    longitude: selectedCoordinates?.longitude,
    locationId: location ? String(location._id) : '',
  };

  const user = await User.findByIdAndUpdate(
    req.user.id,
    { address, updatedAt: new Date() },
    { new: true, runValidators: true }
  );

  res.status(200).json({
    success: true,
    message: 'Location selected successfully',
    address,
    user,
  });
});

const resolveLocationForCoordinates = async (latitude, longitude) => {
  const locations = await Location.find({ isActive: true });
  let nearest = null;
  let nearestDistance = Infinity;
  for (const location of locations) {
    const coordinates = getLocationCoordinates(location);
    if (!coordinates) continue;
    const distance = distanceKm(latitude, longitude, coordinates.latitude, coordinates.longitude);
    if (distance < nearestDistance) {
      nearest = location;
      nearestDistance = distance;
    }
  }
  return nearest;
};

export const createLocation = asyncHandler(async (req, res) => {
  const { name, city, state, pincode, latitude, longitude } = req.body;

  if (!name || !city) {
    return res.status(400).json({
      success: false,
      message: 'Name and city are required',
    });
  }

  const location = new Location({
    name,
    city,
    state,
    pincode,
    latitude,
    longitude,
    coordinates:
      Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))
        ? { type: 'Point', coordinates: [Number(longitude), Number(latitude)] }
        : undefined,
  });

  await location.save();

  res.status(201).json({
    success: true,
    message: 'Location created successfully',
    location,
  });
});

export const updateLocation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { name, city, state, pincode, latitude, longitude, isActive } = req.body;

  const location = await Location.findByIdAndUpdate(
    id,
    {
      name,
      city,
      state,
      pincode,
      latitude,
      longitude,
      ...(Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude))
        ? { coordinates: { type: 'Point', coordinates: [Number(longitude), Number(latitude)] } }
        : {}),
      isActive,
      updatedAt: Date.now(),
    },
    { new: true, runValidators: true }
  );

  if (!location) {
    return res.status(404).json({
      success: false,
      message: 'Location not found',
    });
  }

  res.status(200).json({
    success: true,
    message: 'Location updated successfully',
    location,
  });
});

export const deleteLocation = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const location = await Location.findByIdAndDelete(id);

  if (!location) {
    return res.status(404).json({
      success: false,
      message: 'Location not found',
    });
  }

  res.status(200).json({
    success: true,
    message: 'Location deleted successfully',
  });
});
