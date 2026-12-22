import Service from '../models/Service.js';
import User from '../models/User.js';
import Lead from '../models/Lead.js';
import TrackingEvent from '../models/TrackingEvent.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { sendAdminLeadNotification } from '../services/leadNotifications.js';
import { generateLeadSummary } from '../services/leadAi.js';
import { sendProviderLeadNotification } from '../services/providerLeadEmail.js';
import { publicServiceFilter } from '../services/serviceVisibility.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;
const PAGE_PATH_PATTERN = /^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?\/?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isCalendarDate = (value) => {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const createTrackingEvent = asyncHandler(async (req, res) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ success: false, message: 'Invalid tracking event' });
  }

  const { eventId, eventType, action, providerId, pagePath, sessionId } = req.body;
  const allowedKeys = new Set(['eventId', 'eventType', 'action', 'providerId', 'pagePath', 'sessionId', 'location']);
  const hasUnexpectedKey = Object.keys(req.body || {}).some((key) => !allowedKeys.has(key));

  if (
    hasUnexpectedKey ||
    typeof eventId !== 'string' ||
    !UUID_PATTERN.test(eventId) ||
    typeof pagePath !== 'string' ||
    pagePath.length > 200 ||
    !PAGE_PATH_PATTERN.test(pagePath)
  ) {
    return res.status(400).json({ success: false, message: 'Invalid tracking event' });
  }

  const event = { eventId, eventType, pagePath, occurredAt: new Date() };

  if (eventType === 'page_view') {
    if (action !== undefined || providerId !== undefined || sessionId !== undefined || req.body.location !== undefined) {
      return res.status(400).json({ success: false, message: 'Invalid page view event' });
    }
  } else if (eventType === 'provider_click') {
    if (
      !['call', 'whatsapp'].includes(action) ||
      typeof providerId !== 'string' ||
      !OBJECT_ID_PATTERN.test(providerId) ||
      (sessionId !== undefined && (typeof sessionId !== 'string' || !UUID_PATTERN.test(sessionId))) ||
      (req.body.location !== undefined &&
        (typeof req.body.location !== 'string' || req.body.location.length > 200))
    ) {
      return res.status(400).json({ success: false, message: 'Invalid provider click event' });
    }
    event.action = action;
    event.providerId = providerId;
  } else {
    return res.status(400).json({ success: false, message: 'Unsupported tracking event' });
  }

  if (eventType === 'provider_click') {
    const service = await Service.findOne(publicServiceFilter({ _id: providerId }))
      .select('providerName category serviceLocation address createdBy');
    if (!service) {
      return res.status(404).json({ success: false, message: 'Service provider listing not found' });
    }

    let lead;
    try {
      lead = await Lead.create({
        eventId,
        serviceId: service._id,
        providerName: service.providerName || 'Service provider',
        serviceCategory: service.category,
        location: req.body.location?.trim() || service.serviceLocation || service.address || '',
        sessionId: sessionId || `anonymous:${eventId}`,
        action: action === 'call' ? 'CALL_CLICK' : 'WHATSAPP_CLICK',
        occurredAt: event.occurredAt,
        sourcePage: pagePath,
      });
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.eventId) {
        try {
          await TrackingEvent.create(event);
        } catch (trackingError) {
          if (!(trackingError.code === 11000 && trackingError.keyPattern?.eventId)) throw trackingError;
        }
        return res.status(200).json({ success: true, duplicate: true });
      }
      throw error;
    }

    let notificationStatus = 'failed';
    try {
      await sendAdminLeadNotification(lead);
      notificationStatus = 'sent';
    } catch (error) {
      console.error('Lead notification could not be sent.', error.code || 'WHATSAPP_NOTIFICATION_FAILED');
    }
    lead.notificationStatus = notificationStatus;
    let providerNotificationStatus = 'skipped';
    if (process.env.PROVIDER_LEAD_EMAIL_NOTIFICATIONS?.trim().toLowerCase() === 'true' && service.createdBy) {
      providerNotificationStatus = 'pending';
      try {
        const provider = await User.findOne({
          _id: service.createdBy,
          role: 'provider',
          approvalStatus: 'Approved',
          isActive: true,
        }).select('email');
        if (provider?.email) {
          await sendProviderLeadNotification(provider.email, lead);
          providerNotificationStatus = 'sent';
        } else {
          providerNotificationStatus = 'skipped';
        }
      } catch (error) {
        providerNotificationStatus = 'failed';
        console.error('Provider lead email could not be sent.', error.code || 'PROVIDER_EMAIL_NOTIFICATION_FAILED');
      }
    }
    lead.providerNotificationStatus = providerNotificationStatus;
    await lead.save();

    try {
      await TrackingEvent.create(event);
    } catch (error) {
      if (!(error.code === 11000 && error.keyPattern?.eventId)) throw error;
    }
    return res.status(201).json({
      success: true,
      notificationStatus,
      providerNotificationStatus,
      notificationMessage: notificationStatus === 'sent'
        ? undefined
        : 'Lead saved, but admin WhatsApp notification could not be sent.',
    });
  }

  try {
    await TrackingEvent.create(event);
    return res.status(201).json({ success: true });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.eventId) {
      return res.status(200).json({ success: true, duplicate: true });
    }
    throw error;
  }
});

export const getLeadAnalytics = asyncHandler(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const defaultStart = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const from = req.query.from || defaultStart;
  const to = req.query.to || today;
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
    return res.status(400).json({ success: false, message: 'Provide a valid date range' });
  }
  const start = new Date(`${from}T00:00:00.000Z`);
  const endExclusive = new Date(`${to}T00:00:00.000Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  if (endExclusive - start > 366 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ success: false, message: 'Date range cannot exceed 366 days' });
  }
  const filter = { occurredAt: { $gte: start, $lt: endExclusive } };
  if (req.query.action !== undefined) {
    if (!['CALL_CLICK', 'WHATSAPP_CLICK'].includes(req.query.action)) {
      return res.status(400).json({ success: false, message: 'Select a valid lead action' });
    }
    filter.action = req.query.action;
  }
  if (req.query.location !== undefined) {
    if (typeof req.query.location !== 'string' || req.query.location.length > 100) {
      return res.status(400).json({ success: false, message: 'Location filter cannot exceed 100 characters' });
    }
    if (req.query.location.trim()) {
      filter.location = { $regex: escapeRegex(req.query.location.trim()), $options: 'i' };
    }
  }
  const [totals, byService, byProvider, byLocation, daily, repeatPatterns, recent] = await Promise.all([
    Lead.aggregate([
      { $match: filter },
      { $group: { _id: '$action', count: { $sum: 1 } } },
    ]),
    Lead.aggregate([
      { $match: filter },
      { $group: { _id: '$serviceCategory', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Lead.aggregate([
      { $match: filter },
      { $group: { _id: { serviceId: '$serviceId', providerName: '$providerName', serviceCategory: '$serviceCategory' }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 100 },
    ]),
    Lead.aggregate([
      { $match: filter },
      { $group: { _id: '$location', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$occurredAt', timezone: 'UTC' } },
          calls: { $sum: { $cond: [{ $eq: ['$action', 'CALL_CLICK'] }, 1, 0] } },
          whatsapp: { $sum: { $cond: [{ $eq: ['$action', 'WHATSAPP_CLICK'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Lead.aggregate([
      { $match: filter },
      {
        $group: {
          _id: {
            sessionId: '$sessionId',
            serviceCategory: '$serviceCategory',
            providerName: '$providerName',
            action: '$action',
          },
          clicks: { $sum: 1 },
        },
      },
      { $match: { clicks: { $gt: 1 } } },
      {
        $group: {
          _id: {
            serviceCategory: '$_id.serviceCategory',
            providerName: '$_id.providerName',
            action: '$_id.action',
          },
          repeatedSessions: { $sum: 1 },
          clicks: { $sum: '$clicks' },
        },
      },
      { $sort: { repeatedSessions: -1, clicks: -1 } },
      { $limit: 100 },
    ]),
    Lead.find(filter).sort({ occurredAt: -1 }).limit(100).lean(),
  ]);
  const totalCallClicks = totals.find(({ _id }) => _id === 'CALL_CLICK')?.count || 0;
  const totalWhatsAppClicks = totals.find(({ _id }) => _id === 'WHATSAPP_CLICK')?.count || 0;

  return res.status(200).json({
    success: true,
    range: { from, to },
    totals: {
      calls: totalCallClicks,
      whatsapp: totalWhatsAppClicks,
      interestEvents: totalCallClicks + totalWhatsAppClicks,
    },
    byService: byService.map(({ _id, count }) => ({ serviceCategory: _id, count })),
    byProvider: byProvider.map(({ _id, count }) => ({
      serviceId: _id.serviceId,
      providerName: _id.providerName,
      serviceCategory: _id.serviceCategory,
      count,
    })),
    byLocation: byLocation.map(({ _id, count }) => ({ location: _id || 'Not provided', count })),
    daily: daily.map(({ _id, calls, whatsapp }) => ({ date: _id, calls, whatsapp, total: calls + whatsapp })),
    repeatPatterns: repeatPatterns.map(({ _id, repeatedSessions, clicks }) => ({
      serviceCategory: _id.serviceCategory,
      providerName: _id.providerName,
      action: _id.action,
      repeatedSessions,
      clicks,
    })),
    recent,
  });
});

export const getLeadAiSummary = asyncHandler(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const from = req.query.from || today;
  const to = req.query.to || today;
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
    return res.status(400).json({ success: false, message: 'Provide a valid date range' });
  }
  const start = new Date(`${from}T00:00:00.000Z`);
  const endExclusive = new Date(`${to}T00:00:00.000Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  if (endExclusive - start > 31 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ success: false, message: 'AI summaries are limited to 31 days' });
  }
  const dateFilter = { occurredAt: { $gte: start, $lt: endExclusive } };
  const [eventCount, aggregates] = await Promise.all([
    Lead.countDocuments(dateFilter),
    Lead.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$occurredAt', timezone: 'UTC' } },
            serviceCategory: '$serviceCategory',
            providerName: '$providerName',
            location: '$location',
            action: '$action',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 1000 },
    ]),
  ]);
  const summary = await generateLeadSummary(aggregates, eventCount);
  return res.status(200).json({ success: true, range: { from, to }, eventCount, summary });
});

export const getLeadEventDetails = asyncHandler(async (req, res) => {
  if (!OBJECT_ID_PATTERN.test(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid lead event ID' });
  }
  const lead = await Lead.findById(req.params.id).lean();
  if (!lead) return res.status(404).json({ success: false, message: 'Lead event not found' });
  return res.status(200).json({ success: true, lead });
});

export const getAnalyticsReport = asyncHandler(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const defaultStart = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const from = req.query.from || defaultStart;
  const to = req.query.to || today;

  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) {
    return res.status(400).json({ success: false, message: 'Provide a valid date range' });
  }

  const start = new Date(`${from}T00:00:00.000Z`);
  const endExclusive = new Date(`${to}T00:00:00.000Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

  if (endExclusive - start > 366 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ success: false, message: 'Date range cannot exceed 366 days' });
  }

  const dateFilter = { occurredAt: { $gte: start, $lt: endExclusive } };
  const [dailyTotals, providerCounts, pageCounts] = await Promise.all([
    TrackingEvent.aggregate([
      { $match: dateFilter },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$occurredAt', timezone: 'UTC' } },
            eventType: '$eventType',
            action: '$action',
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.date': 1 } },
    ]),
    TrackingEvent.aggregate([
      { $match: { ...dateFilter, eventType: 'provider_click' } },
      {
        $group: {
          _id: { providerId: '$providerId', action: '$action' },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
    ]),
    TrackingEvent.aggregate([
      { $match: { ...dateFilter, eventType: 'page_view', pagePath: /^\/services\/[a-f\d]{24}\/?$/i } },
      { $group: { _id: '$pagePath', views: { $sum: 1 } } },
      { $sort: { views: -1, _id: 1 } },
      { $limit: 20 },
    ]),
  ]);

  const serviceIds = [
    ...pageCounts
      .map(({ _id }) => _id.split('/')[2].toLowerCase())
      .filter((id) => OBJECT_ID_PATTERN.test(id)),
    ...providerCounts
      .map(({ _id }) => _id.providerId?.toString())
      .filter((id) => OBJECT_ID_PATTERN.test(id)),
  ];
  const services = await Service.find({ _id: { $in: serviceIds } }).select('name providerName').lean();
  const serviceById = new Map(services.map((service) => [service._id.toString(), service]));

  const clicks = providerCounts.map(({ _id, count }) => ({
    providerId: _id.providerId?.toString() || null,
    action: _id.action,
    count,
    providerName: serviceById.get(_id.providerId?.toString())?.providerName || '',
    serviceName: serviceById.get(_id.providerId?.toString())?.name || 'Service no longer available',
  }));

  const mostViewedServices = pageCounts.map(({ _id, views }) => {
    const serviceId = _id.split('/')[2].toLowerCase();
    const service = serviceById.get(serviceId);
    return {
      providerId: serviceId,
      pagePath: _id,
      views,
      serviceName: service?.name || 'Service no longer available',
    };
  });

  res.status(200).json({
    success: true,
    range: { from, to },
    dailyTotals: dailyTotals.map(({ _id, count }) => ({
      date: _id.date,
      eventType: _id.eventType,
      action: _id.action || null,
      count,
    })),
    providerClicks: clicks,
    mostViewedServices,
  });
});
