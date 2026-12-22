import mongoose from 'mongoose';
import ServiceCategory from '../models/ServiceCategory.js';
import Service from '../models/Service.js';
import Provider from '../models/Provider.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const normalizeName = (value) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
const slugFor = (value) => {
  const slug = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return slug || `category-${Buffer.from(value).toString('hex')}`;
};

export const getAdminCategories = asyncHandler(async (_req, res) => {
  const categories = await ServiceCategory.find().sort({ name: 1 }).lean();
  res.status(200).json({ success: true, count: categories.length, categories });
});

export const createCategory = asyncHandler(async (req, res) => {
  const name = normalizeName(req.body?.name);
  const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
  if (name.length < 2 || name.length > 80 || description.length > 500) {
    return res.status(400).json({ success: false, message: 'Enter a category name (2–80 characters) and a description up to 500 characters.' });
  }
  try {
    const category = await ServiceCategory.create({ name, slug: slugFor(name), description });
    return res.status(201).json({ success: true, category });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'A category with this name already exists.' });
    throw error;
  }
});

export const updateCategory = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Category ID is invalid.' });
  }
  const name = req.body?.name === undefined ? undefined : normalizeName(req.body.name);
  const description = req.body?.description;
  const isActive = req.body?.isActive;
  if (name !== undefined && (name.length < 2 || name.length > 80)) {
    return res.status(400).json({ success: false, message: 'Category name must be 2–80 characters.' });
  }
  if (description !== undefined && (typeof description !== 'string' || description.length > 500)) {
    return res.status(400).json({ success: false, message: 'Category description cannot exceed 500 characters.' });
  }
  if (isActive !== undefined && typeof isActive !== 'boolean') {
    return res.status(400).json({ success: false, message: 'Category active state must be a boolean.' });
  }
  const updates = {};
  if (name !== undefined) {
    updates.name = name;
    updates.slug = slugFor(name);
  }
  if (description !== undefined) updates.description = description.trim();
  if (isActive !== undefined) updates.isActive = isActive;
  const session = await mongoose.startSession();
  let category;
  try {
    await session.withTransaction(async () => {
      const current = await ServiceCategory.findById(req.params.id).session(session);
      if (!current) return;
      category = await ServiceCategory.findByIdAndUpdate(
        req.params.id,
        updates,
        { returnDocument: 'after', runValidators: true, session }
      );
      if (name !== undefined && name !== current.name) {
        await Service.updateMany({ category: current.name }, { $set: { category: name } }, { session });
        await Provider.updateMany({ serviceCategory: current.name }, { $set: { serviceCategory: name } }, { session });
      }
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'A category with this name already exists.' });
    throw error;
  } finally {
    await session.endSession();
  }
  if (!category) return res.status(404).json({ success: false, message: 'Category not found.' });
  return res.status(200).json({ success: true, category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Category ID is invalid.' });
  }
  const category = await ServiceCategory.findById(req.params.id);
  if (!category) return res.status(404).json({ success: false, message: 'Category not found.' });
  const [serviceInUse, providerInUse] = await Promise.all([
    Service.exists({ category: category.name }),
    Provider.exists({ serviceCategory: category.name }),
  ]);
  if (serviceInUse || providerInUse) {
    return res.status(409).json({ success: false, message: 'This category is in use. Disable it instead of deleting it.' });
  }
  await category.deleteOne();
  return res.status(200).json({ success: true, message: 'Category deleted.' });
});
