import Service, { SERVICE_CATEGORIES } from '../models/Service.js';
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
