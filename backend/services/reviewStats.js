import Review from '../models/Review.js';
import Service from '../models/Service.js';
import Provider from '../models/Provider.js';
import Booking from '../models/Booking.js';

const getStats = async (field, ids) => {
  if (!ids.length) return new Map();
  const rows = await Review.aggregate([
    { $match: { [field]: { $in: ids }, isApproved: { $ne: false } } },
    {
      $lookup: {
        from: Booking.collection.name,
        localField: 'bookingId',
        foreignField: '_id',
        as: 'booking',
      },
    },
    { $unwind: '$booking' },
    {
      $match: {
        'booking.status': 'Completed',
        $expr: {
          $and: [
            { $eq: ['$booking.customerId', '$customerId'] },
            { $eq: ['$booking.providerId', '$providerId'] },
            { $eq: ['$booking.serviceId', '$serviceId'] },
          ],
        },
      },
    },
    { $group: { _id: `$${field}`, rating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), {
    rating: Number(row.rating.toFixed(2)),
    reviewCount: row.reviewCount,
  }]));
};

export const getServiceReviewStats = (ids) => getStats('serviceId', ids);
export const getProviderReviewStats = (ids) => getStats('providerId', ids);

export const refreshReviewStats = async (serviceId, providerId) => {
  const [serviceStats, providerStats] = await Promise.all([
    getServiceReviewStats([serviceId]),
    getProviderReviewStats([providerId]),
  ]);
  const service = serviceStats.get(String(serviceId)) || { rating: 0, reviewCount: 0 };
  const provider = providerStats.get(String(providerId)) || { rating: 0, reviewCount: 0 };
  await Promise.all([
    Service.findByIdAndUpdate(serviceId, service),
    Provider.findByIdAndUpdate(providerId, provider),
  ]);
};
