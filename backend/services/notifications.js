import Notification from '../models/Notification.js';
import { emitToUser } from './realtime.js';

export const createNotifications = async (entries) => {
  if (!entries.length) return [];
  const notifications = await Notification.insertMany(entries);
  notifications.forEach((notification) => {
    emitToUser(notification.userId, 'notification:new', {
      _id: notification._id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      bookingId: notification.bookingId,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    });
  });
  return notifications;
};
