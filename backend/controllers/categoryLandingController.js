import mongoose from 'mongoose';
import CategoryLandingPage from '../models/CategoryLandingPage.js';
import ShowcaseService from '../models/ShowcaseService.js';
import { isSafeShowcaseImageUrl, isValidCategorySlug, slugifyCategory } from '../utils/categoryLanding.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const sendInvalid = (res, message) => res.status(400).json({ success: false, message });
const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

const readText = (body, key, { required = false, max = 500, fallback } = {}) => {
  if (!has(body, key)) return required ? null : fallback;
  if (typeof body[key] !== 'string') return null;
  const value = body[key].trim();
  if ((required && !value) || value.length > max) return null;
  return value;
};

const readOrder = (body, key, fallback = 0) => {
  if (!has(body, key)) return fallback;
  const value = Number(body[key]);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
};

const readBoolean = (body, key, fallback) => {
  if (!has(body, key)) return fallback;
  return typeof body[key] === 'boolean' ? body[key] : null;
};

export const validateCategoryLandingInput = (body, partial = false) => {
  const name = readText(body, 'name', { required: !partial, max: 100 });
  const requestedSlug = readText(body, 'slug', { max: 120, fallback: '' });
  const defaultText = partial ? undefined : '';
  const description = readText(body, 'description', { max: 2000, fallback: defaultText });
  const heroTitle = readText(body, 'heroTitle', { max: 140, fallback: defaultText });
  const heroDescription = readText(body, 'heroDescription', { max: 500, fallback: defaultText });
  const bannerImage = readText(body, 'bannerImage', { max: 500, fallback: defaultText });
  const icon = readText(body, 'icon', { max: 40, fallback: defaultText });
  const displayOrder = readOrder(body, 'displayOrder');
  const published = readBoolean(body, 'published', false);
  const result = {};

  if (name === null || (has(body, 'name') && name.length < 2)) return { error: 'Category name must contain 2 to 100 characters.' };
  if (requestedSlug === null) return { error: 'Category slug must be a string.' };
  if (description === null || heroTitle === null || heroDescription === null || bannerImage === null || icon === null) {
    return { error: 'Category text fields must be valid strings within their allowed lengths.' };
  }
  if (displayOrder === null) return { error: 'Display order must be a non-negative integer.' };
  if (published === null) return { error: 'Published must be a boolean.' };
  if (bannerImage !== undefined && !isSafeShowcaseImageUrl(bannerImage)) return { error: 'Banner image must use HTTPS or an uploaded category image.' };

  if (name !== undefined) result.name = name;
  if (requestedSlug || name !== undefined) {
    const slug = requestedSlug || slugifyCategory(name);
    if (!isValidCategorySlug(slug)) return { error: 'Category slug must contain only lowercase letters, numbers, and hyphens.' };
    result.slug = slug;
  }
  if (description !== undefined) result.description = description;
  if (heroTitle !== undefined) result.heroTitle = heroTitle;
  if (heroDescription !== undefined) result.heroDescription = heroDescription;
  if (bannerImage !== undefined) result.bannerImage = bannerImage;
  if (icon !== undefined) result.icon = icon;
  if (has(body, 'displayOrder')) result.displayOrder = displayOrder;
  if (has(body, 'published')) result.published = published;
  return { value: result };
};

export const validateShowcaseServiceInput = (body, partial = false) => {
  const name = readText(body, 'name', { required: !partial, max: 120 });
  const defaultText = partial ? undefined : '';
  const description = readText(body, 'description', { max: 4000, fallback: defaultText });
  const serviceCategory = readText(body, 'serviceCategory', { max: 80, fallback: partial ? undefined : 'Other' });
  const image = readText(body, 'image', { max: 500, fallback: defaultText });
  const gender = readText(body, 'gender', { max: 16, fallback: partial ? undefined : 'all' });
  const result = {};
  if (name === null || (has(body, 'name') && name.length < 2)) return { error: 'Service name must contain 2 to 120 characters.' };
  if (description === null || serviceCategory === null || image === null || gender === null) {
    return { error: 'Service text fields must be valid strings within their allowed lengths.' };
  }
  if (has(body, 'price') || !partial) {
    if (body.price === '' || body.price === null || body.price === undefined) {
      return { error: 'Price must be a valid non-negative INR amount.' };
    }
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 10000000) return { error: 'Price must be a valid non-negative INR amount.' };
    result.price = price;
  }
  if (image !== undefined && !isSafeShowcaseImageUrl(image)) return { error: 'Service image must use HTTPS or an uploaded category image.' };
  if (gender !== undefined) {
    if (!['boys', 'girls', 'all'].includes(gender)) return { error: 'Service section must be boys, girls, or all.' };
    result.gender = gender;
  }
  if (name !== undefined) result.name = name;
  if (description !== undefined) result.description = description;
  if (serviceCategory !== undefined) result.serviceCategory = serviceCategory;
  if (image !== undefined) result.image = image;
  const displayOrder = readOrder(body, 'displayOrder');
  if (displayOrder === null) return { error: 'Display order must be a non-negative integer.' };
  if (has(body, 'displayOrder')) result.displayOrder = displayOrder;
  const isActive = readBoolean(body, 'isActive', true);
  if (isActive === null) return { error: 'Active status must be a boolean.' };
  if (has(body, 'isActive')) result.isActive = isActive;
  return { value: result };
};

export const listPublishedCategoryLandingPages = asyncHandler(async (req, res) => {
  const categories = await CategoryLandingPage.find({ published: true })
    .sort({ displayOrder: 1, name: 1 })
    .lean();
  res.status(200).json({ success: true, categories });
});

export const getPublishedCategoryLandingPage = asyncHandler(async (req, res) => {
  if (req.query.gender && !['boys', 'girls'].includes(req.query.gender)) {
    return sendInvalid(res, 'Service section must be boys or girls.');
  }
  const category = await CategoryLandingPage.findOne({ slug: req.params.slug, published: true }).lean();
  if (!category) return res.status(404).json({ success: false, message: 'Category landing page not found.' });
  const serviceFilter = { categoryPage: category._id, isActive: true };
  if (req.query.gender) serviceFilter.gender = { $in: [req.query.gender, 'all'] };
  const services = await ShowcaseService.find(serviceFilter)
    .sort({ displayOrder: 1, name: 1 })
    .lean();
  res.status(200).json({ success: true, category, services });
});

export const getPublishedCategoryServices = asyncHandler(async (req, res) => {
  if (req.query.gender && !['boys', 'girls'].includes(req.query.gender)) {
    return sendInvalid(res, 'Service section must be boys or girls.');
  }
  const category = await CategoryLandingPage.findOne({ slug: req.params.slug, published: true }).select('_id').lean();
  if (!category) return res.status(404).json({ success: false, message: 'Category landing page not found.' });
  const filter = { categoryPage: category._id, isActive: true };
  if (['boys', 'girls'].includes(req.query.gender)) filter.gender = { $in: [req.query.gender, 'all'] };
  const services = await ShowcaseService.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
  res.status(200).json({ success: true, services });
});

export const getPublishedShowcaseService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) return sendInvalid(res, 'Invalid service id.');
  const service = await ShowcaseService.findOne({ _id: req.params.serviceId, isActive: true }).lean();
  if (!service) return res.status(404).json({ success: false, message: 'Showcase service not found.' });
  const category = await CategoryLandingPage.findOne({ _id: service.categoryPage, published: true }).lean();
  if (!category) return res.status(404).json({ success: false, message: 'Showcase service not found.' });
  const relatedServices = await ShowcaseService.find({
    categoryPage: category._id,
    isActive: true,
    _id: { $ne: service._id },
  }).sort({ displayOrder: 1 }).limit(4).lean();
  res.status(200).json({ success: true, service, category, relatedServices });
});

export const listAdminCategoryLandingPages = asyncHandler(async (req, res) => {
  const categories = await CategoryLandingPage.find().sort({ displayOrder: 1, name: 1 }).lean();
  const serviceRows = await ShowcaseService.find({
    categoryPage: { $in: categories.map((category) => category._id) },
  }).sort({ displayOrder: 1, name: 1 }).lean();
  const servicesByCategory = new Map();
  for (const service of serviceRows) {
    const key = String(service.categoryPage);
    if (!servicesByCategory.has(key)) servicesByCategory.set(key, []);
    servicesByCategory.get(key).push(service);
  }
  res.status(200).json({
    success: true,
    categories: categories.map((category) => ({
      ...category,
      services: servicesByCategory.get(String(category._id)) || [],
    })),
  });
});

export const createCategoryLandingPage = asyncHandler(async (req, res) => {
  const parsed = validateCategoryLandingInput(req.body);
  if (parsed.error) return sendInvalid(res, parsed.error);
  const category = await CategoryLandingPage.create(parsed.value);
  res.status(201).json({ success: true, category: category.toObject() });
});

export const updateCategoryLandingPage = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.categoryId)) return sendInvalid(res, 'Invalid category id.');
  const parsed = validateCategoryLandingInput(req.body, true);
  if (parsed.error) return sendInvalid(res, parsed.error);
  if (!Object.keys(parsed.value).length) return sendInvalid(res, 'No category changes were provided.');
  const category = await CategoryLandingPage.findByIdAndUpdate(
    req.params.categoryId,
    { $set: parsed.value },
    { returnDocument: 'after', runValidators: true }
  ).lean();
  if (!category) return res.status(404).json({ success: false, message: 'Category landing page not found.' });
  res.status(200).json({ success: true, category });
});

export const createShowcaseService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.categoryId)) return sendInvalid(res, 'Invalid category id.');
  const category = await CategoryLandingPage.findById(req.params.categoryId).select('_id').lean();
  if (!category) return res.status(404).json({ success: false, message: 'Category landing page not found.' });
  const parsed = validateShowcaseServiceInput(req.body);
  if (parsed.error) return sendInvalid(res, parsed.error);
  const service = await ShowcaseService.create({ ...parsed.value, categoryPage: category._id });
  res.status(201).json({ success: true, service: service.toObject() });
});

export const updateShowcaseService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) return sendInvalid(res, 'Invalid service id.');
  const parsed = validateShowcaseServiceInput(req.body, true);
  if (parsed.error) return sendInvalid(res, parsed.error);
  if (!Object.keys(parsed.value).length) return sendInvalid(res, 'No service changes were provided.');
  const service = await ShowcaseService.findByIdAndUpdate(
    req.params.serviceId,
    { $set: parsed.value },
    { returnDocument: 'after', runValidators: true }
  ).lean();
  if (!service) return res.status(404).json({ success: false, message: 'Showcase service not found.' });
  res.status(200).json({ success: true, service });
});

export const deleteShowcaseService = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.serviceId)) return sendInvalid(res, 'Invalid service id.');
  const service = await ShowcaseService.findByIdAndDelete(req.params.serviceId);
  if (!service) return res.status(404).json({ success: false, message: 'Showcase service not found.' });
  res.status(200).json({ success: true, message: 'Showcase service deleted.' });
});
