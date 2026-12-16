import Location from '../models/Location.js';
import User from '../models/User.js';
import mongoose from 'mongoose';
import { asyncHandler } from '../middleware/errorHandler.js';

const EARTH_RADIUS_KM = 6371;
const MAX_SERVICE_DISTANCE_KM = 25;

const parseCoordinates = (latitude, longitude) => {
  if (
    latitude === undefined || latitude === null || latitude === '' ||
    longitude === undefined || longitude === null || longitude === ''
  ) {
    return null;
  }
  const parsedLatitude = Number(latitude);
  const parsedLongitude = Number(longitude);
  if (
    !Number.isFinite(parsedLatitude) || parsedLatitude < -90 || parsedLatitude > 90 ||
    !Number.isFinite(parsedLongitude) || parsedLongitude < -180 || parsedLongitude > 180
  ) {
    return null;
  }
  return { latitude: parsedLatitude, longitude: parsedLongitude };
};

const hasCoordinateInput = (latitude, longitude) =>
  latitude !== undefined || longitude !== undefined;

const getLocationCoordinates = (location) => {
  const geoCoordinates = location?.coordinates?.coordinates;
  if (Array.isArray(geoCoordinates) && geoCoordinates.length >= 2) {
    const coordinates = parseCoordinates(geoCoordinates[1], geoCoordinates[0]);
    if (coordinates) return coordinates;
  }
  return parseCoordinates(location?.latitude, location?.longitude);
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
    area: location.area || location.locality || location.name,
    locality: location.locality || location.area || location.name,
    address: location.address,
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
      { area: searchPattern },
      { locality: searchPattern },
      { address: searchPattern },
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

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ success: false, message: 'Invalid location ID' });
  }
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
      { area: searchPattern },
      { locality: searchPattern },
      { address: searchPattern },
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
  const coordinates = parseCoordinates(
    req.query.latitude ?? req.query.lat,
    req.query.longitude ?? req.query.lng
  );
  if (!coordinates) {
    return res.status(400).json({
      success: false,
      message: 'Valid latitude and longitude are required',
    });
  }

  const locations = await Location.find({ isActive: true });
  let nearest = null;
  let nearestDistance = Infinity;

  for (const location of locations) {
    const locationCoordinates = getLocationCoordinates(location);
    if (!locationCoordinates) continue;
    const distance = distanceKm(
      coordinates.latitude,
      coordinates.longitude,
      locationCoordinates.latitude,
      locationCoordinates.longitude
    );
    if (distance < nearestDistance) {
      nearest = location;
      nearestDistance = distance;
    }
  }

  if (!nearest) {
    return res.status(404).json({
      success: false,
      message: 'Service areas are temporarily unavailable. Please search for an area or try again later.',
    });
  }

  if (nearestDistance > MAX_SERVICE_DISTANCE_KM) {
    return res.status(404).json({
      success: false,
      message: 'Your current location is outside our service areas. Please search for a supported area.',
    });
  }

  res.status(200).json({
    success: true,
    location: serializeLocation(nearest, coordinates.latitude, coordinates.longitude),
    coordinates,
    address: {
      area: nearest.area || nearest.locality || nearest.name,
      city: nearest.city,
      state: nearest.state,
      pincode: nearest.pincode,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      locationId: String(nearest._id),
    },
  });
});

export const nearbyLocations = asyncHandler(async (req, res) => {
  const coordinates = parseCoordinates(
    req.query.latitude ?? req.query.lat,
    req.query.longitude ?? req.query.lng
  );
  const radiusKm = Math.min(Math.max(Number(req.query.radiusKm) || 25, 1), 100);

  if (!coordinates) {
    return res.status(400).json({
      success: false,
      message: 'Valid latitude and longitude are required',
    });
  }

  const locations = await Location.find({ isActive: true });
  const nearby = locations
    .map((location) => ({
      location,
      data: serializeLocation(location, coordinates.latitude, coordinates.longitude),
    }))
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
  const coordinatesWereProvided = hasCoordinateInput(latitude, longitude);
  const coordinates = coordinatesWereProvided ? parseCoordinates(latitude, longitude) : null;
  if (coordinatesWereProvided && !coordinates) {
    return res.status(400).json({
      success: false,
      message: 'Valid latitude and longitude are required',
    });
  }

  let location = null;

  if (locationId) {
    if (!mongoose.isObjectIdOrHexString(locationId)) {
      return res.status(400).json({ success: false, message: 'Invalid location ID' });
    }
    location = await Location.findOne({ _id: locationId, isActive: true });
    if (!location) {
      return res.status(404).json({ success: false, message: 'Location not found' });
    }
  } else if (coordinates) {
    const resolved = await resolveLocationForCoordinates(coordinates.latitude, coordinates.longitude);
    location = resolved;
    if (!location) {
      return res.status(404).json({
        success: false,
        message: 'No configured service location is available',
      });
    }
  }

  if (!location && (
    typeof name !== 'string' || !name.trim() ||
    typeof city !== 'string' || !city.trim()
  )) {
    return res.status(400).json({
      success: false,
      message: 'Choose a location or provide name and city',
    });
  }

  const selectedCoordinates = coordinates || (location ? getLocationCoordinates(location) : null);

  const address = {
    area: location?.area || location?.locality || location?.name || area || '',
    city: location?.city || (typeof city === 'string' ? city.trim() : ''),
    state: state || location?.state || '',
    pincode: location?.pincode || pincode || '',
    latitude: selectedCoordinates?.latitude,
    longitude: selectedCoordinates?.longitude,
    locationId: location ? String(location._id) : '',
  };

  const user = await User.findByIdAndUpdate(
    req.user.id,
    { address, updatedAt: new Date() },
    { returnDocument: 'after', runValidators: true }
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
  const { name, area, locality, address, city, state, pincode, latitude, longitude } = req.body;

  if (!name || !city) {
    return res.status(400).json({
      success: false,
      message: 'Name and city are required',
    });
  }

  const coordinatesWereProvided = hasCoordinateInput(latitude, longitude);
  const coordinates = coordinatesWereProvided ? parseCoordinates(latitude, longitude) : null;
  if (coordinatesWereProvided && !coordinates) {
    return res.status(400).json({
      success: false,
      message: 'Valid latitude and longitude are required',
    });
  }

  const location = new Location({
    name,
    area,
    locality,
    address,
    city,
    state,
    pincode,
    latitude: coordinates?.latitude,
    longitude: coordinates?.longitude,
    coordinates: coordinates
      ? { type: 'Point', coordinates: [coordinates.longitude, coordinates.latitude] }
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
  const { name, area, locality, address, city, state, pincode, latitude, longitude, isActive } = req.body;
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ success: false, message: 'Invalid location ID' });
  }

  const coordinatesWereProvided = hasCoordinateInput(latitude, longitude);
  const coordinates = coordinatesWereProvided ? parseCoordinates(latitude, longitude) : null;
  if (coordinatesWereProvided && !coordinates) {
    return res.status(400).json({
      success: false,
      message: 'Valid latitude and longitude are required',
    });
  }

  const location = await Location.findByIdAndUpdate(
    id,
    {
      name,
      area,
      locality,
      address,
      city,
      state,
      pincode,
      ...(coordinates
        ? {
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          coordinates: { type: 'Point', coordinates: [coordinates.longitude, coordinates.latitude] },
        }
        : {}),
      isActive,
      updatedAt: Date.now(),
    },
    { returnDocument: 'after', runValidators: true }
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

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({ success: false, message: 'Invalid location ID' });
  }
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
