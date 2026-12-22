import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import User from '../models/User.js';
import { getServiceReviewStats } from '../services/reviewStats.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import ServiceCategory from '../models/ServiceCategory.js';

export const getAllServices = asyncHandler(async (req, res) => {
  const { category, search, location } = req.query;
  const disabledCategories = await ServiceCategory.find({ isActive: false }).select('name').lean();
  const disabledNames = disabledCategories.map(({ name }) => name);
  if (category && disabledNames.includes(category)) {
    return res.status(200).json({ success: true, count: 0, services: [] });
  }
  const filter = { isActive: true };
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
    ...service,
    ...(stats.get(String(service._id)) || { rating: 0, reviewCount: 0 }),
  }));
  res.status(200).json({ success: true, count: reviewedServices.length, services: reviewedServices });
});

export const getServiceById = asyncHandler(async (req, res) => {
  const service = await Service.findOne({ _id: req.params.id, isActive: true }).lean();
  if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
  if (await ServiceCategory.exists({ name: service.category, isActive: false })) {
    return res.status(404).json({ success: false, message: 'Service not found' });
  }
  const stats = await getServiceReviewStats([service._id]);
  res.status(200).json({
    success: true,
    service: { ...service, ...(stats.get(String(service._id)) || { rating: 0, reviewCount: 0 }) },
  });
});

export const getAdminServices = asyncHandler(async (req, res) => {
  const services = await Service.find().sort({ category: 1, name: 1 }).lean();
  res.status(200).json({ success: true, count: services.length, services });
});

// Public registration — any authenticated user (provider) or admin can create
export const createService = asyncHandler(async (req, res) => {
  const {
    name, category, description, basePrice, image, estimatedTime, isActive,
    providerName, phone, experience, serviceLocation, address,
    availableTime, profilePhoto,
    originalPrice, discountPercent, priceType, inspectionCharge, durationMinutes,
    commissionPercent,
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
  if (req.user.role === 'provider') {
    const user = await User.findById(req.user.id).select('approvalStatus isActive');
    if (!user || !user.isActive || user.approvalStatus !== 'Approved') {
      return res.status(403).json({ success: false, message: 'Provider account must be approved before publishing services' });
    }
  }
  const dynamicCategory = !SERVICE_CATEGORIES.includes(category) && typeof category === 'string'
    ? await ServiceCategory.exists({ name: category.trim(), isActive: true })
    : false;
  if (!SERVICE_CATEGORIES.includes(category) && !dynamicCategory) {
    return res.status(400).json({ success: false, message: 'Invalid service category' });
  }
  if (phone && !/^[6-9]\d{9}$/.test(phone.replace(/\s/g, ''))) {
    return res.status(400).json({ success: false, message: 'Enter a valid 10-digit mobile number' });
  }

  const service = await Service.create({
    name, category, description,
    basePrice: basePrice ? Number(basePrice) : 0,
    originalPrice: originalPrice === undefined || originalPrice === '' ? null : Number(originalPrice),
    discountPercent: discountPercent === undefined ? 0 : Number(discountPercent),
    priceType: priceType || 'Starting',
    inspectionCharge: inspectionCharge === undefined ? 0 : Number(inspectionCharge),
    durationMinutes: durationMinutes === undefined ? 60 : Number(durationMinutes),
    commissionPercent: commissionPercent === undefined ? 10 : Number(commissionPercent),
    image: image || profilePhoto || '',
    estimatedTime: estimatedTime || availableTime || '',
    providerName: providerName || '',
    phone: phone || '',
    experience: experience || '',
    serviceLocation: serviceLocation || '',
    address: address || '',
    availableTime: availableTime || '',
    profilePhoto: profilePhoto || '',
    isActive: isActive !== false,
    createdBy: req.user?.role === 'admin' ? null : req.user?.id || null,
  });

  res.status(201).json({ success: true, message: 'Service registered successfully', service });
});

export const updateService = asyncHandler(async (req, res) => {
  const existing = await Service.findById(req.params.id).select('providerName createdBy');
  if (!existing) return res.status(404).json({ success: false, message: 'Service not found' });
  if (existing.providerName || existing.createdBy) {
    return res.status(403).json({
      success: false,
      message: 'Provider-owned services are protected and cannot be modified through this API.',
    });
  }
  const service = await Service.findByIdAndUpdate(
    req.params.id,
    { ...req.body, updatedAt: Date.now() },
    { returnDocument: 'after', runValidators: true }
  );
  if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
  res.status(200).json({ success: true, message: 'Service updated successfully', service });
});

export const deleteService = asyncHandler(async (req, res) => {
  const existing = await Service.findById(req.params.id).select('providerName createdBy');
  if (!existing) return res.status(404).json({ success: false, message: 'Service not found' });
  if (existing.providerName || existing.createdBy) {
    return res.status(403).json({
      success: false,
      message: 'Provider-owned services are protected and cannot be deleted.',
    });
  }
  const service = await Service.findByIdAndDelete(req.params.id);
  res.status(200).json({ success: true, message: 'Service deleted successfully' });
});

export const getServiceCategories = asyncHandler(async (req, res) => {
  const [storedCategories, disabledCategories, serviceCategories] = await Promise.all([
    ServiceCategory.find({ isActive: true }).select('name').lean(),
    ServiceCategory.find({ isActive: false }).select('name').lean(),
    Service.distinct('category', { isActive: true }),
  ]);
  const disabledNames = new Set(disabledCategories.map(({ name }) => name));
  const categories = [...new Set([
    ...SERVICE_CATEGORIES,
    ...storedCategories.map(({ name }) => name),
    ...serviceCategories,
  ])].filter((name) => !disabledNames.has(name)).sort((a, b) => a.localeCompare(b));
  res.status(200).json({ success: true, categories });
});
