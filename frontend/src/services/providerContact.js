const digitsOnly = (value) => (
  typeof value === 'string' ? value.replace(/\D/g, '') : ''
);

const phoneDigits = (value) => {
  const digits = digitsOnly(value);
  return digits.length >= 10 && digits.length <= 15 ? digits : '';
};

export const getProviderContactLinks = ({ phoneNumber, whatsappNumber }) => {
  const callDigits = phoneDigits(phoneNumber);
  const callPrefix = typeof phoneNumber === 'string' && phoneNumber.trim().startsWith('+') ? '+' : '';
  const whatsappDigits = phoneDigits(whatsappNumber) || callDigits;
  const whatsappInternationalNumber = whatsappDigits.length === 10
    ? `91${whatsappDigits}`
    : whatsappDigits;

  return {
    callHref: callDigits ? `tel:${callPrefix}${callDigits}` : '',
    whatsappHref: whatsappInternationalNumber ? `https://wa.me/${whatsappInternationalNumber}` : '',
  };
};
