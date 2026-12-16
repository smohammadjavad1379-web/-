import React, { useState } from 'react';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className = '',
  fallbackLabel = 'کارت عروسی برتر',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F4EDE2] via-[#EFE5D5] to-[#E6D9C5] text-[#143D33] p-6 text-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg
          width="40"
          height="40"
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
          className="mb-2 opacity-75"
        >
          <rect x="6" y="9" width="28" height="22" rx="2" stroke="#143D33" strokeWidth="1.4" />
          <path d="M6 12L20 22L34 12" stroke="#B89146" strokeWidth="1.4" />
        </svg>
        <span className="font-display text-sm text-[#143D33]/80">{fallbackLabel}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
