import React, { useState } from 'react';

const FOUNDER_IMAGE_SRC = '/images/harish-founder.jpg?v=20261205';

export default function FounderImage({ alt, className }) {
  const [imageFailed, setImageFailed] = useState(false);

  if (imageFailed) {
    return <span role="status" className="sr-only">The founder photograph could not be loaded.</span>;
  }

  return (
    <img
      src={FOUNDER_IMAGE_SRC}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        console.error(`Unable to load founder photograph: ${FOUNDER_IMAGE_SRC}`);
        setImageFailed(true);
      }}
      className={className}
    />
  );
}
