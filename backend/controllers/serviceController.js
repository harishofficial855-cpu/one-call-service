import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
import User from '../models/User.js';
import { getServiceReviewStats } from '../services/reviewStats.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const getAllServices = asyncHandler(async (req, res) => {
  const { category, search, location } = req.query;
  const filter = { isActive: true };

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
  const service = await Service.findById(req.params.id).lean();
  if (!service) return res.status(404).json({ success: false, message: 'Service not found' });
  const stats = await getServiceReviewStats([service._id]);
  res.status(200).json({
    success: true,
    service: { ...service, ...(stats.get(String(service._id)) || { rating: 0, reviewCount: 0 }) },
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
  if (req.user.role === 'provider') {
    const user = await User.findById(req.user.id).select('approvalStatus isActive');
    if (!user || !user.isActive || user.approvalStatus !== 'Approved') {
      return res.status(403).json({ success: false, message: 'Provider account must be approved before publishing services' });
    }
  }
  if (!SERVICE_CATEGORIES.includes(category)) {
    return res.status(400).json({ success: false, message: 'Invalid service category' });
  }
  if (phone && !/^[6-9]\d{9}$/.test(phone.replace(/\s/g, ''))) {
    return res.status(400).json({ success: false, message: 'Enter a valid 10-digit mobile number' });
  }

  const service = await Service.create({
    name, category, description,
    basePrice: basePrice ? Number(basePrice) : 0,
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
  res.status(200).json({ success: true, categories: SERVICE_CATEGORIES });
});
