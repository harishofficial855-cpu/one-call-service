export const publicServiceFilter = (filter = {}) => ({
  ...filter,
  isActive: true,
  isDeleted: { $ne: true },
  archivedAt: null,
  deletedAt: null,
  moderationStatus: { $ne: 'Suspended' },
  $and: [
    ...(filter.$and || []),
    {
      $or: [
        { approvalStatus: 'Approved' },
        { approvalStatus: null },
        { approvalStatus: { $exists: false } },
      ],
    },
  ],
});

export const verifiedPublishedServiceFilter = (filter = {}) => ({
  ...filter,
  isDeleted: { $ne: true },
  archivedAt: null,
  deletedAt: null,
  moderationStatus: { $ne: 'Suspended' },
});

export const toPublicService = (service) => {
  const {
    createdBy,
    approvalStatus,
    moderationStatus,
    rejectionReason,
    suspensionReason,
    reviewedByAdminId,
    reviewedAt,
    deletedAt,
    deletedByAdminId,
    ...publicFields
  } = service;
  return publicFields;
};
