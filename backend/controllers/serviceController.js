import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import Provider from '../models/Provider.js';
import User from '../models/User.js';
import { getServiceReviewStats } from '../services/reviewStats.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import ServiceCategory from '../models/ServiceCategory.js';
import { publicServiceFilter, toPublicService } from '../services/serviceVisibility.js';

export const getAllServices = asyncHandler(async (req, res) => {
  const { category, search, location } = req.query;
  const disabledCategories = await ServiceCategory.find({ isActive: false }).select('name').lean();
  const disabledNames = disabledCategories.map(({ name }) => name);
  if (category && disabledNames.includes(category)) {
    return res.status(200).json({ success: true, count: 0, services: [] });
  }
  const filter = publicServiceFilter();
  if (!category && disabledNames.length) filter.category = { $nin: disabledNames };

  if (category) filter.category = category;

  const conditions = [];
  if (search) {
    conditions.push(
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
      { providerName: { $regex: search, $options: 'i' } },
      { serviceLocation: { $regex: search, $options: 'i' } }
    );
  }
  if (location) {
    conditions.push(
      { serviceLocation: { $regex: location, $options: 'i' } },
      { address: { $regex: location, $options: 'i' } }
    );
  }
  if (conditions.length) filter.$or = conditions;

  const services = await Service.find(filter).sort({ createdAt: -1 }).lean();
  const stats = await getServiceReviewStats(services.map((service) => service._id));
  const reviewedServices = services.map((service) => ({
    ...toPublicService(service),
    ...(stats.get(String(service._id)) || { rating: 0, reviewCount: 0 }),
  }));
  res.status(200).json({ success: true, count: reviewedServices.length, services: reviewedServices });
});

export const getServiceById = asyncHandler(async (req, res) => {
  const service = await Service.findOne(publicServiceFilter({ _id: req.params.id })).lean();
  if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
  if (await ServiceCategory.exists({ name: service.category, isActive: false })) {
    return res.status(404).json({ success: false, message: 'Service not found' });
  }
  const stats = await getServiceReviewStats([service._id]);
  res.status(200).json({
    success: true,
    service: {
      ...toPublicService(service),
      ...(stats.get(String(service._id)) || { rating: 0, reviewCount: 0 }),
    },
  });
});

// Public registration — any authenticated user (provider) or admin can create
export const createService = asyncHandler(async (req, res) => {
  const {
    name, category, description, basePrice, image, estimatedTime, isActive,
    providerName, phone, experience, serviceLocation, address,
    availableTime, profilePhoto,
    // legacy admin fields
    subservices,
  } = req.body;

  // Validation
  if (!name || !category) {
    return res.status(400).json({ success: false, message: 'Name and category are required' });
  }
  if (!['provider', 'admin'].includes(req.user?.role)) {
    return res.status(403).json({ success: false, message: 'Only service providers and admins can create service listings' });
  }
  let providerOwner = null;
  let providerAccount = null;
  if (req.user.role === 'provider') {
    const user = await User.findById(req.user.id).select('name phone approvalStatus isActive');
    if (!user || !user.isActive || user.approvalStatus !== 'Approved') {
      return res.status(403).json({ success: false, message: 'Provider account must be approved before publishing services' });
    }
    providerOwner = await Provider.findOne({
      userId: user._id,
      isActive: true,
      isVerified: true,
    }).select('serviceCategory experience location');
    if (!providerOwner) {
      return res.status(403).json({ success: false, message: 'An active approved provider profile is required to publish a work.' });
    }
    providerAccount = user;
    if (category !== providerOwner.serviceCategory) {
      return res.status(400).json({ success: false, message: 'Work category must match your approved provider category.' });
    }
  }
  const serviceCategory = providerOwner?.serviceCategory || category;
  if (!SERVICE_CATEGORIES.includes(serviceCategory)) {
    return res.status(400).json({ success: false, message: 'Invalid service category' });
  }
  if (phone && !/^[6-9]\d{9}$/.test(phone.replace(/\s/g, ''))) {
    return res.status(400).json({ success: false, message: 'Enter a valid 10-digit mobile number' });
  }

  const price = basePrice === undefined || basePrice === '' ? 0 : Number(basePrice);
  if (!Number.isFinite(price) || price < (providerOwner ? 0.01 : 0) || price > 10000000) {
    return res.status(400).json({ success: false, message: 'Enter a valid service price.' });
  }
  const service = await Service.create({
    name,
    category: serviceCategory,
    description,
    basePrice: price,
    image: providerOwner ? '' : image || profilePhoto || '',
    estimatedTime: estimatedTime || availableTime || '',
    providerName: providerOwner ? providerAccount.name : providerName || '',
    phone: providerOwner ? providerAccount.phone : phone || '',
    experience: providerOwner ? providerOwner.experience || '' : experience || '',
    serviceLocation: providerOwner ? providerOwner.location || '' : serviceLocation || '',
    address: providerOwner ? providerOwner.location || '' : address || '',
    availableTime: availableTime || '',
    profilePhoto: providerOwner ? '' : profilePhoto || '',
    isActive: isActive !== false,
    createdBy: req.user?.role === 'admin' ? null : req.user?.id || null,
  });

  res.status(201).json({ success: true, message: 'Service registered successfully', service });
});

export const updateService = asyncHandler(async (req, res) => {
  const allowedFields = ['name', 'category', 'description', 'basePrice', 'image', 'estimatedTime', 'isActive'];
  const updates = {};
  for (const [field, value] of Object.entries(req.body || {})) {
    if (!allowedFields.includes(field)) {
      return res.status(400).json({ success: false, message: `The ${field} field cannot be changed through this endpoint.` });
    }
    if (field === 'name') {
      if (typeof value !== 'string' || !value.trim() || value.trim().length > 160) {
        return res.status(400).json({ success: false, message: 'Service name is required and must be 160 characters or fewer.' });
      }
      updates.name = value.trim();
    } else if (field === 'category') {
      if (!SERVICE_CATEGORIES.includes(value)) {
        return res.status(400).json({ success: false, message: 'Select a valid service category.' });
      }
      updates.category = value;
    } else if (field === 'basePrice') {
      const price = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(price) || price < 0 || price > 10000000) {
        return res.status(400).json({ success: false, message: 'Enter a valid service price.' });
      }
      updates.basePrice = price;
    } else if (field === 'isActive') {
      if (typeof value !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Service status must be active or inactive.' });
      }
      updates.isActive = value;
    } else if (field === 'description') {
      if (typeof value !== 'string' || value.length > 9000) {
        return res.status(400).json({ success: false, message: 'Description cannot exceed 9,000 characters.' });
      }
      updates.description = value.trim();
    } else if (field === 'image') {
      if (typeof value !== 'string' || value.length > 2048) {
        return res.status(400).json({ success: false, message: 'Image URL is invalid.' });
      }
      updates.image = value.trim();
    } else if (field === 'estimatedTime') {
      if (typeof value !== 'string' || value.length > 100) {
        return res.status(400).json({ success: false, message: 'Estimated time must be 100 characters or fewer.' });
      }
      updates.estimatedTime = value.trim();
    }
  }
  if (!Object.keys(updates).length) {
    return res.status(400).json({ success: false, message: 'No service changes were provided.' });
  }
  if (updates.category !== undefined) {
    const existing = await Service.findById(req.params.id).select('createdBy category');
    if (!existing) return res.status(404).json({ success: false, message: 'Service not found' });
    if (existing.createdBy && updates.category !== existing.category) {
      return res.status(400).json({ success: false, message: 'A provider work must stay in its provider’s approved service category.' });
    }
  }
  const service = await Service.findByIdAndUpdate(
    req.params.id,
    { $set: updates },
    { returnDocument: 'after', runValidators: true }
  );
  if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
  res.status(200).json({ success: true, message: 'Service updated successfully', service });
});

export const deleteService = asyncHandler(async (req, res) => {
  const service = await Service.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive: false, isDeleted: true, archivedAt: new Date() } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
  res.status(200).json({ success: true, message: 'Service deleted successfully' });
});

export const getServiceCategories = asyncHandler(async (req, res) => {
  const [storedCategories, disabledCategories, serviceCategories] = await Promise.all([
    ServiceCategory.find({ isActive: true }).select('name').lean(),
    ServiceCategory.find({ isActive: false }).select('name').lean(),
    Service.distinct('category', publicServiceFilter()),
  ]);
  const disabledNames = new Set(disabledCategories.map(({ name }) => name));
  const categories = [...new Set([
    ...SERVICE_CATEGORIES,
    ...storedCategories.map(({ name }) => name),
    ...serviceCategories,
  ])].filter((name) => !disabledNames.has(name)).sort((a, b) => a.localeCompare(b));
  res.status(200).json({ success: true, categories });
});
