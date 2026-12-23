import React from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { getProviderContactLinks } from '../services/providerContact';

export default function ProviderContactButtons({
  phoneNumber,
  whatsappNumber,
  serviceName,
  callLabel = 'Call Provider',
  whatsappLabel = 'WhatsApp Provider',
  size = 'regular',
  className,
  onCallClick,
  onWhatsAppClick,
}) {
  const { callHref, whatsappHref } = getProviderContactLinks({ phoneNumber, whatsappNumber });
  if (!callHref && !whatsappHref) return null;

  const buttonSize = size === 'compact'
    ? 'rounded-lg px-3 py-2 text-sm'
    : size === 'tiny'
      ? 'w-full justify-center rounded-lg px-1.5 py-2 text-[10px]'
      : 'rounded-xl px-4 py-2.5 text-sm';
  const containerClass = className || (size === 'compact'
    ? 'flex flex-wrap gap-2'
    : 'mt-6 flex flex-wrap gap-3');
  const message = encodeURIComponent(
    `Hi, I found your service "${serviceName || 'service'}" on One Call Service. I'd like to know more.`
  );

  return (
    <div className={containerClass}>
      {callHref && (
        <a
          href={callHref}
          onClick={onCallClick}
          className={`inline-flex items-center gap-2 border border-blue-200 font-bold text-blue-700 transition hover:bg-blue-50 ${buttonSize}`}
        >
          <Phone className="h-4 w-4" aria-hidden="true" /> {callLabel}
        </a>
      )}
      {whatsappHref && (
        <a
          href={`${whatsappHref}?text=${message}`}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onWhatsAppClick}
          className={`inline-flex items-center gap-2 border border-emerald-200 font-bold text-emerald-700 transition hover:bg-emerald-50 ${buttonSize}`}
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" /> {whatsappLabel}
        </a>
      )}
    </div>
  );
}
