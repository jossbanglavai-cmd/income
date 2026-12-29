import React, { useState } from 'react';
import { Layers } from 'lucide-react';
import { cn, sanitizeUrl } from '../lib/utils';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  className,
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeUrl(src);

  if (!safeSrc || failed) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F172F] via-[#1B1D42] to-[#11254A] text-indigo-200/80',
          className
        )}
        role="img"
        aria-label={alt}
      >
        <Layers className="w-7 h-7 opacity-60" />
        {fallbackLabel && (
          <span className="text-xs font-medium px-3 text-center truncate max-w-full opacity-75">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={cn('object-cover', className)}
    />
  );
};
