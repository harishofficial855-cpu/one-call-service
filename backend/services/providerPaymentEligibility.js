export const PROVIDER_REGISTRATION_PAYMENT_ELIGIBLE_STATUSES = Object.freeze([
  'Paid',
  'NotRequired',
]);

export const isProviderRegistrationPaymentSatisfied = (provider) => {
  if (!provider) return false;

  const { registrationPaymentStatus } = provider;
  return registrationPaymentStatus === undefined ||
    PROVIDER_REGISTRATION_PAYMENT_ELIGIBLE_STATUSES.includes(registrationPaymentStatus);
};
