import React from 'react';
import { cn, sanitizeUrl } from '../lib/utils';

interface BrandMarkProps {
  logoUrl?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  logoUrl,
  name,
  size = 'md',
  className,
}) => {
  const safeLogo = sanitizeUrl(logoUrl);
  const dim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-12 h-12' : 'w-8 h-8';

  if (safeLogo) {
    return (
      <img
        src={safeLogo}
        alt={name}
        referrerPolicy="no-referrer"
        className={cn(dim, 'rounded-lg object-contain shrink-0', className)}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={cn(dim, 'shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="avb-grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#avb-grad)" />
      <path
        d="M11 24.5L18 9.5L25 24.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.2 19.8H21.8"
        stroke="#34D399"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
};
