import mongoose from 'mongoose';
import Review from '../models/Review.js';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { createNotifications } from '../services/notifications.js';
import { refreshReviewStats } from '../services/reviewStats.js';

export const createReview = asyncHandler(async (req, res) => {
  const { bookingId, rating, comment = '' } = req.body || {};
  if (!mongoose.isValidObjectId(bookingId) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ success: false, message: 'Choose a booking and a whole-number rating from 1 to 5.' });
  }
  if (typeof comment !== 'string' || comment.trim().length > 2000) {
    return res.status(400).json({ success: false, message: 'Review text cannot exceed 2,000 characters.' });
  }

  const booking = await Booking.findById(bookingId);
  if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
  if (booking.customerId.toString() !== req.user.id) {
    return res.status(403).json({ success: false, message: 'Only the customer on this booking can submit its review.' });
  }
  if (booking.status !== 'Completed' || !booking.providerId) {
    return res.status(409).json({ success: false, message: 'A review is available only after the assigned provider completes the service.' });
  }

  const review = new Review({
    bookingId,
    customerId: req.user.id,
    providerId: booking.providerId,
    serviceId: booking.serviceId,
    rating,
    comment: comment.trim(),
  });

  try {
    await review.save();
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: 'This completed booking already has a review.' });
    }
    throw error;
  }

  booking.rating = rating;
  booking.review = comment.trim();
  await booking.save();
  await refreshReviewStats(booking.serviceId, booking.providerId);
  const provider = await Provider.findById(booking.providerId).select('userId');
  if (provider) {
    await createNotifications([{
      userId: provider.userId,
      type: 'New Review',
      title: 'New customer review',
      message: `A customer left a ${rating}-star review for booking ${booking.bookingId}.`,
      bookingId: booking._id,
    }]);
  }

  return res.status(201).json({
    success: true,
    message: 'Review created successfully',
    review,
  });
});

export const getReviewsByService = asyncHandler(async (req, res) => {
  const { serviceId } = req.params;

  const reviews = await Review.find({
    serviceId,
    isApproved: true,
  })
    .populate('customerId', 'name profilePhoto')
    .populate('bookingId', 'bookingId completedAt status customerId providerId serviceId')
    .sort({ createdAt: -1 });
  const verifiedReviews = reviews.filter((review) => (
    review.bookingId?.status === 'Completed' &&
    String(review.bookingId.customerId) === String(review.customerId?._id) &&
    String(review.bookingId.providerId) === String(review.providerId) &&
    String(review.bookingId.serviceId) === String(review.serviceId)
  ));

  res.status(200).json({
    success: true,
    count: verifiedReviews.length,
    reviews: verifiedReviews,
  });
});

export const getReviewsByProvider = asyncHandler(async (req, res) => {
  const { providerId } = req.params;

  const reviews = await Review.find({
    providerId,
    isApproved: true,
  })
    .populate('customerId', 'name profilePhoto')
    .populate('bookingId', 'bookingId completedAt status customerId providerId serviceId')
    .sort({ createdAt: -1 });
  const verifiedReviews = reviews.filter((review) => (
    review.bookingId?.status === 'Completed' &&
    String(review.bookingId.customerId) === String(review.customerId?._id) &&
    String(review.bookingId.providerId) === String(review.providerId) &&
    String(review.bookingId.serviceId) === String(review.serviceId)
  ));

  res.status(200).json({
    success: true,
    count: verifiedReviews.length,
    reviews: verifiedReviews,
  });
});

export const getAllReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find()
    .populate('customerId', 'name')
    .populate('serviceId', 'name')
    .populate({ path: 'providerId', populate: { path: 'userId', select: 'name' } })
    .populate('bookingId', 'bookingId completedAt status')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: reviews.length,
    reviews,
  });
});

export const approveReview = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const review = await Review.findByIdAndUpdate(
    id,
    { isApproved: true },
    { returnDocument: 'after' }
  );

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found',
    });
  }

  await refreshReviewStats(review.serviceId, review.providerId);

  res.status(200).json({
    success: true,
    message: 'Review approved',
    review,
  });
});

export const deleteReview = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const review = await Review.findByIdAndUpdate(id, { isApproved: false }, { returnDocument: 'after' });

  if (!review) {
    return res.status(404).json({
      success: false,
      message: 'Review not found',
    });
  }

  await refreshReviewStats(review.serviceId, review.providerId);

  res.status(200).json({
    success: true,
    message: 'Review moderated and hidden from public listings.',
    review,
  });
});
