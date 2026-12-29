import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Timestamp } from 'firebase/firestore';
import { FeeType, PaymentMethod, WithdrawalSettings } from './types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatBDT(amount: number | undefined | null): string {
  const num = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `৳${num.toLocaleString('en-US', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sanitizeUrl(raw?: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/src/assets/images/') ||
    trimmed.startsWith('#')
  ) {
    return trimmed;
  }
  return '';
}

export function generateCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${out}`;
}

export function calculateWithdrawalFee(
  amount: number,
  method: PaymentMethod,
  settings: WithdrawalSettings
): { fee: number; netAmount: number; feeType: FeeType; feeValue: number } {
  const safeAmount = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const methodFeeType = method === 'bkash' ? settings.bkashFeeType : settings.nagadFeeType;
  const methodFeeValue = method === 'bkash' ? settings.bkashFeeValue : settings.nagadFeeValue;

  const useMethodFee = methodFeeValue > 0;
  const feeType: FeeType = useMethodFee ? methodFeeType : settings.globalFeeType;
  const feeValue = useMethodFee ? methodFeeValue : settings.globalFeeValue;

  if (feeValue <= 0 || safeAmount <= 0) {
    return { fee: 0, netAmount: safeAmount, feeType, feeValue: 0 };
  }

  const rawFee = feeType === 'percentage' ? (safeAmount * feeValue) / 100 : feeValue;
  const fee = Math.min(safeAmount, Math.round(rawFee * 100) / 100);
  const netAmount = Math.max(0, Math.round((safeAmount - fee) * 100) / 100);
  return { fee, netAmount, feeType, feeValue };
}

export function compressImageToDataUrl(file: File, maxDim = 640, quality = 0.72): Promise<{ dataUrl: string; mimeType: 'image/webp' | 'image/jpeg' | 'image/png' }> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      reject(new Error('শুধুমাত্র PNG, JPG বা WebP ছবি আপলোড করা যাবে।'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('অকার্যকর ইমেজ ফাইল।'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime: 'image/webp' | 'image/jpeg' = 'image/webp';
        let dataUrl = canvas.toDataURL(mime, quality);
        if (dataUrl.length > 180000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        if (dataUrl.length > 195000) {
          reject(new Error('ছবিটি অনেক বড়, অনুগ্রহ করে ছোট ছবি নির্বাচন করুন বা URL ব্যবহার করুন।'));
          return;
        }
        resolve({ dataUrl, mimeType: dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg' });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const BOOTSTRAP_ADMIN_EMAIL = 'nuhu001nh@gmail.com';
