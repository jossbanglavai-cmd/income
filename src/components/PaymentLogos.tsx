import React from 'react';
import { cn, sanitizeUrl } from '../lib/utils';

export const BkashMark: React.FC<{ logoUrl?: string; className?: string }> = ({
  logoUrl,
  className,
}) => {
  const safe = sanitizeUrl(logoUrl);
  if (safe) {
    return (
      <img
        src={safe}
        alt="bKash"
        referrerPolicy="no-referrer"
        className={cn('w-9 h-9 rounded-lg object-contain', className)}
      />
    );
  }
  return (
    <div
      className={cn(
        'w-9 h-9 rounded-lg bg-[#E2136E] flex items-center justify-center shrink-0 text-white font-bold text-xs tracking-tight',
        className
      )}
      aria-label="bKash"
    >
      bK
    </div>
  );
};

export const NagadMark: React.FC<{ logoUrl?: string; className?: string }> = ({
  logoUrl,
  className,
}) => {
  const safe = sanitizeUrl(logoUrl);
  if (safe) {
    return (
      <img
        src={safe}
        alt="Nagad"
        referrerPolicy="no-referrer"
        className={cn('w-9 h-9 rounded-lg object-contain', className)}
      />
    );
  }
  return (
    <div
      className={cn(
        'w-9 h-9 rounded-lg bg-[#F7941D] flex items-center justify-center shrink-0 text-white font-bold text-xs tracking-tight',
        className
      )}
      aria-label="Nagad"
    >
      Ng
    </div>
  );
};
