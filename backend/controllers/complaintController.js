import Complaint from '../models/Complaint.js';
import Booking from '../models/Booking.js';
import Provider from '../models/Provider.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const createComplaint = asyncHandler(async (req, res) => {
  const { bookingId, title, description, category = 'Other' } = req.body;

  if (
    !['Quality', 'Behavior', 'Delay', 'Payment', 'Other'].includes(category) ||
    typeof title !== 'string' || !title.trim() || title.length > 200 ||
    typeof description !== 'string' || !description.trim() || description.length > 5000
  ) {
    return res.status(400).json({
      success: false,
      message: 'Title and description are required',
    });
  }

  let booking = null;
  if (bookingId !== undefined) {
    if (!/^[a-f\d]{24}$/i.test(String(bookingId))) {
      return res.status(400).json({ success: false, message: 'A valid booking ID is required.' });
    }
    booking = await Booking.findById(bookingId).select('customerId providerId');
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found.' });
    if (req.user.role !== 'admin' && String(booking.customerId) !== req.user.id) {
      return res.status(403).json({ success: false, message: 'You can only complain about your own booking.' });
    }
  }

  const complaint = new Complaint({
    customerId: req.user.id,
    bookingId,
    title: title.trim(),
    description: description.trim(),
    category,
  });

  await complaint.save();

  res.status(201).json({
    success: true,
    message: 'Complaint created successfully',
    complaintId: complaint.complaintId,
    complaint,
  });
});

export const getMyComplaints = asyncHandler(async (req, res) => {
  let filter;
  if (req.user.role === 'customer') {
    filter = { customerId: req.user.id };
  } else if (req.user.role === 'provider') {
    const provider = await Provider.findOne({ userId: req.user.id }).select('_id');
    const bookings = provider
      ? await Booking.distinct('_id', { providerId: provider._id })
      : [];
    filter = { bookingId: { $in: bookings } };
  } else {
    return res.status(403).json({ success: false, message: 'Only customers and providers can use this endpoint.' });
  }

  const complaints = await Complaint.find(filter)
    .populate('bookingId', 'bookingId serviceName')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: complaints.length,
    complaints,
  });
});

export const getComplaintById = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const complaint = await Complaint.findById(id)
    .populate('bookingId', 'bookingId serviceName');

  if (!complaint) {
    return res.status(404).json({
      success: false,
      message: 'Complaint not found',
    });
  }

  const isCustomer = String(complaint.customerId) === req.user.id;
  let isAssignedProvider = false;
  if (req.user.role === 'provider' && complaint.bookingId) {
    const provider = await Provider.findOne({ userId: req.user.id }).select('_id');
    isAssignedProvider = Boolean(
      provider && await Booking.exists({ _id: complaint.bookingId._id, providerId: provider._id })
    );
  }
  if (req.user.role !== 'admin' && !isCustomer && !isAssignedProvider) {
    return res.status(403).json({ success: false, message: 'You are not authorized to view this complaint.' });
  }

  await complaint.populate('customerId', 'name email phone');
  res.status(200).json({
    success: true,
    complaint,
  });
});

export const updateComplaintStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, resolution } = req.body;

  const validStatuses = ['Open', 'In Progress', 'Resolved', 'Closed'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid status',
    });
  }

  const existingComplaint = await Complaint.findById(id);
  if (!existingComplaint) {
    return res.status(404).json({
      success: false,
      message: 'Complaint not found',
    });
  }

  const update = {
    status,
    resolvedAt: status === 'Resolved' ? new Date() : null,
    updatedAt: new Date(),
  };
  if (resolution !== undefined) {
    if (typeof resolution !== 'string' || resolution.length > 2000) {
      return res.status(400).json({ success: false, message: 'Resolution cannot exceed 2,000 characters.' });
    }
    update.resolution = resolution.trim();
  }

  const complaint = await Complaint.findByIdAndUpdate(
    id,
    update,
    { returnDocument: 'after', runValidators: true }
  );

  res.status(200).json({
    success: true,
    message: 'Complaint status updated',
    complaint,
  });
});

export const addReply = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { message, attachments = [] } = req.body;

  if (typeof message !== 'string' || !message.trim() || message.length > 5000 ||
      !Array.isArray(attachments) || attachments.length > 5 ||
      attachments.some((item) => typeof item !== 'string' || item.length > 500)) {
    return res.status(400).json({
      success: false,
      message: 'Provide a reply message and up to five valid attachment references.',
    });
  }

  const complaint = await Complaint.findById(id);
  if (!complaint) {
    return res.status(404).json({
      success: false,
      message: 'Complaint not found',
    });
  }

  const isCustomer = String(complaint.customerId) === req.user.id;
  let isAssignedProvider = false;
  if (req.user.role === 'provider' && complaint.bookingId) {
    const provider = await Provider.findOne({ userId: req.user.id }).select('_id');
    isAssignedProvider = Boolean(
      provider && await Booking.exists({ _id: complaint.bookingId, providerId: provider._id })
    );
  }
  if (req.user.role !== 'admin' && !isCustomer && !isAssignedProvider) {
    return res.status(403).json({ success: false, message: 'You are not authorized to reply to this complaint.' });
  }

  complaint.replies.push({
    user: req.user.id,
    role: req.user.role,
    message: message.trim(),
    attachments,
  });
  complaint.updatedAt = new Date();
  await complaint.save();

  res.status(200).json({
    success: true,
    message: 'Reply added successfully',
    complaint,
  });
});

export const getAllComplaints = asyncHandler(async (req, res) => {
  const { status, category } = req.query;

  let filter = {};

  if (status) {
    filter.status = status;
  }

  if (category) {
    filter.category = category;
  }

  const complaints = await Complaint.find(filter)
    .populate('customerId', 'name email phone')
    .populate('bookingId', 'bookingId serviceName')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: complaints.length,
    complaints,
  });
});
