import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, MapPin, RefreshCw, Timer } from 'lucide-react';

interface PrayerTimings {
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Maghrib: string;
  Isha: string;
}

interface PrayerCachePayload {
  dateKey: string;
  city: string;
  timings: PrayerTimings;
}

type PrayerKey = keyof PrayerTimings;

interface PrayerSlotMeta {
  key: PrayerKey;
  label: string;
  en: string;
}

const BD_CITIES: { value: string; label: string }[] = [
  { value: 'Dhaka', label: 'ঢাকা' },
  { value: 'Chittagong', label: 'চট্টগ্রাম' },
  { value: 'Sylhet', label: 'সিলেট' },
  { value: 'Rajshahi', label: 'রাজশাহী' },
  { value: 'Khulna', label: 'খুলনা' },
  { value: 'Barisal', label: 'বরিশাল' },
  { value: 'Rangpur', label: 'রংপুর' },
  { value: 'Mymensingh', label: 'ময়মনসিংহ' },
];

// 3 pairs of 2 waqts each: (Fajr + Sunrise) -> (Dhuhr + Asr) -> (Maghrib + Isha)
const PRAYER_PAIRS: [PrayerSlotMeta, PrayerSlotMeta][] = [
  [
    { key: 'Fajr', label: 'ফজর', en: 'Fajr' },
    { key: 'Sunrise', label: 'সূর্যোদয়', en: 'Sunrise' },
  ],
  [
    { key: 'Dhuhr', label: 'যোহর', en: 'Dhuhr' },
    { key: 'Asr', label: 'আসর', en: 'Asr' },
  ],
  [
    { key: 'Maghrib', label: 'মাগরিব', en: 'Maghrib' },
    { key: 'Isha', label: 'ইশা', en: 'Isha' },
  ],
];

// Unique atmospheric card gradient & accent per waqt
const WAQT_THEME: Record<
  PrayerKey,
  { bg: string; hairline: string; timeColor: string; timerIcon: string }
> = {
  Fajr: {
    bg: 'from-[#0C1830] via-[#152447] to-[#202F58]',
    hairline: 'via-sky-300/60',
    timeColor: 'text-sky-100',
    timerIcon: 'text-sky-300',
  },
  Sunrise: {
    bg: 'from-[#1D1B38] via-[#2F2848] to-[#563535]',
    hairline: 'via-amber-300/65',
    timeColor: 'text-amber-100',
    timerIcon: 'text-amber-300',
  },
  Dhuhr: {
    bg: 'from-[#0F2746] via-[#163861] to-[#1A4B7B]',
    hairline: 'via-yellow-200/65',
    timeColor: 'text-yellow-50',
    timerIcon: 'text-yellow-300',
  },
  Asr: {
    bg: 'from-[#1A2538] via-[#273142] to-[#43332B]',
    hairline: 'via-orange-300/60',
    timeColor: 'text-orange-100',
    timerIcon: 'text-orange-300',
  },
  Maghrib: {
    bg: 'from-[#1D1530] via-[#311D3B] to-[#4F2530]',
    hairline: 'via-rose-300/65',
    timeColor: 'text-rose-100',
    timerIcon: 'text-rose-300',
  },
  Isha: {
    bg: 'from-[#0E1E26] via-[#10222B] to-[#0D1E28]',
    hairline: 'via-emerald-300/60',
    timeColor: 'text-white',
    timerIcon: 'text-emerald-300',
  },
};

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const CITY_STORAGE_KEY = 'avbd_prayer_city';

function toBnDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
}

function cleanTime(raw: string): string {
  return (raw || '').trim().split(' ')[0];
}

function parseSeconds(hhmm: string): number {
  const [h, m] = cleanTime(hhmm).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return (h * 60 + m) * 60;
}

function getBanglaPeriod(hour24: number): string {
  if (hour24 >= 4 && hour24 < 6) return 'ভোর';
  if (hour24 >= 6 && hour24 < 12) return 'সকাল';
  if (hour24 >= 12 && hour24 < 15) return 'দুপুর';
  if (hour24 >= 15 && hour24 < 18) return 'বিকেল';
  if (hour24 >= 18 && hour24 < 20) return 'সন্ধ্যা';
  return 'রাত';
}

function formatScheduledTimeBn(raw: string): string {
  const [hRaw, mRaw] = cleanTime(raw).split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return '--:--';
  const period = getBanglaPeriod(hRaw);
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  const mm = String(mRaw).padStart(2, '0');
  return `${toBnDigits(`${h12}:${mm}`)} ${period}`;
}

function getDhakaNow(): {
  dateKey: string;
  apiDate: string;
  secondsOfDay: number;
  liveClock: string;
  livePeriod: string;
} {
  const now = new Date();
  const dateParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (parts: Intl.DateTimeFormatPart[], type: string) =>
    parts.find((p) => p.type === type)?.value || '00';

  const dd = get(dateParts, 'day');
  const mm = get(dateParts, 'month');
  const yyyy = get(dateParts, 'year');

  const hNum = Number(get(timeParts, 'hour')) % 24;
  const mNum = Number(get(timeParts, 'minute'));
  const sNum = Number(get(timeParts, 'second'));
  const h12 = hNum % 12 === 0 ? 12 : hNum % 12;

  return {
    dateKey: `${yyyy}-${mm}-${dd}`,
    apiDate: `${dd}-${mm}-${yyyy}`,
    secondsOfDay: hNum * 3600 + mNum * 60 + sNum,
    liveClock: toBnDigits(
      `${String(h12).padStart(2, '0')}:${String(mNum).padStart(2, '0')}:${String(sNum).padStart(2, '0')}`
    ),
    livePeriod: getBanglaPeriod(hNum),
  };
}

function formatDurationBn(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return toBnDigits(
    `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  );
}

/** 6 bespoke minimalist vector illustrations — one distinct scene per waqt */
const WaqtIllustration: React.FC<{ variant: PrayerKey }> = ({ variant }) => {
  switch (variant) {
    case 'Fajr':
      // Pre-dawn cool twilight, fading stars, thin crescent, soft dawn glow & twin minarets
      return (
        <svg
          viewBox="0 0 180 140"
          className="pointer-events-none select-none absolute -bottom-1 right-0 w-[142px] sm:w-[154px] h-auto"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="fajrGlow" cx="65%" cy="85%" r="55%">
              <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.4" />
              <stop offset="55%" stopColor="#A5B4FC" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#1E293B" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="115" cy="122" rx="85" ry="52" fill="url(#fajrGlow)" />
          {/* Fading pre-dawn stars */}
          <g fill="#E0F2FE">
            <circle cx="68" cy="38" r="1.2" opacity="0.7" />
            <circle cx="95" cy="28" r="0.9" opacity="0.5" />
            <circle cx="148" cy="40" r="1.1" opacity="0.6" />
            <circle cx="162" cy="60" r="0.8" opacity="0.45" />
          </g>
          {/* Thin pre-dawn crescent */}
          <path d="M138 45a7 7 0 1 0 6.5 9.2A5.6 5.6 0 0 1 138 45z" fill="#BAE6FD" opacity="0.9" />
          {/* Soft morning cloud wisp */}
          <path d="M52 104c18-10 38-8 56-4s38 4 68-8v48H52z" fill="#1E3A5F" opacity="0.55" />
          {/* Left Minaret */}
          <rect x="78" y="64" width="6" height="58" fill="#10213D" />
          <polygon points="77,64 81,52 85,64" fill="#1E3A5F" />
          <rect x="76" y="76" width="10" height="2" fill="#60A5FA" opacity="0.35" />
          {/* Right Minaret */}
          <rect x="148" y="60" width="6" height="62" fill="#10213D" />
          <polygon points="147,60 151,48 155,60" fill="#1E3A5F" />
          <rect x="146" y="72" width="10" height="2" fill="#60A5FA" opacity="0.35" />
          {/* Main Fajr Dome & Body */}
          <path d="M96 106c0-18 9-30 20-30s20 12 20 30H96z" fill="#1B355C" />
          <path d="M116 76v-7" stroke="#93C5FD" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M96 106c4-14 11-24 20-26" stroke="#93C5FD" strokeOpacity="0.45" strokeWidth="1.2" fill="none" />
          <rect x="70" y="106" width="96" height="34" fill="#0F1F3A" />
          <g fill="#7DD3FC" opacity="0.28">
            <rect x="96" y="116" width="5" height="9" rx="2.5" />
            <rect x="113" y="115" width="6" height="10" rx="3" />
            <rect x="131" y="116" width="5" height="9" rx="2.5" />
          </g>
        </svg>
      );

    case 'Sunrise':
      // Rising golden sun peeking over soft layered hills with light rays & tiny birds
      return (
        <svg
          viewBox="0 0 180 140"
          className="pointer-events-none select-none absolute -bottom-1 right-0 w-[142px] sm:w-[154px] h-auto"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="sunriseHalo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.65" />
              <stop offset="55%" stopColor="#FB923C" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#FB923C" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sunriseOrb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F97316" />
            </linearGradient>
          </defs>
          {/* Radiant Halo */}
          <circle cx="116" cy="98" r="56" fill="url(#sunriseHalo)" />
          {/* Gentle Sun Rays */}
          <g stroke="#FDE68A" strokeWidth="1.3" strokeOpacity="0.35" strokeLinecap="round">
            <line x1="116" y1="36" x2="116" y2="48" />
            <line x1="78" y1="54" x2="86" y2="62" />
            <line x1="154" y1="54" x2="146" y2="62" />
            <line x1="60" y1="84" x2="72" y2="86" />
            <line x1="170" y1="84" x2="158" y2="86" />
          </g>
          {/* Rising Sun */}
          <circle cx="116" cy="98" r="26" fill="url(#sunriseOrb)" />
          {/* Morning Birds */}
          <g stroke="#FDE68A" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity="0.7">
            <path d="M74 44c2-2.5 4.5-2.5 6 0 1.5-2.5 4-2.5 6 0" />
            <path d="M138 36c1.5-2 3.5-2 4.8 0 1.3-2 3.3-2 4.8 0" />
          </g>
          {/* Soft Layered Horizon Hills */}
          <path d="M40 112c24-18 52-16 80-4 22 9 42 4 64-10v42H40z" fill="#3B2430" opacity="0.75" />
          <path d="M36 122c26-14 58-10 88-2 24 6 42 0 60-8v28H36z" fill="#231626" />
          <path d="M44 108c20-8 44-8 66-2" stroke="#FDBA74" strokeOpacity="0.3" strokeWidth="1" fill="none" />
        </svg>
      );

    case 'Dhuhr':
      // High bright midday zenith sun over a clean sunlit domed mosque facade
      return (
        <svg
          viewBox="0 0 180 140"
          className="pointer-events-none select-none absolute -bottom-1 right-0 w-[142px] sm:w-[154px] h-auto"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="dhuhrSun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.9" />
              <stop offset="45%" stopColor="#FDE047" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#60A5FA" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="dhuhrDome" x1="88" y1="56" x2="144" y2="96" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E2E8F0" />
              <stop offset="60%" stopColor="#94A3B8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          {/* High Midday Sun */}
          <circle cx="144" cy="34" r="30" fill="url(#dhuhrSun)" />
          <circle cx="144" cy="34" r="11" fill="#FEF08A" />
          {/* Light Sky Cloud */}
          <path d="M58 58h34a6 6 0 0 0 0-12 9 9 0 0 0-17-2 7 7 0 0 0-17 14z" fill="#BAE6FD" opacity="0.16" />
          {/* Clean Mosque Dome */}
          <path d="M116 48v10" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M88 94c0-22 12.5-36 28-36s28 14 28 36H88z" fill="url(#dhuhrDome)" />
          {/* Courtyard Base */}
          <rect x="64" y="94" width="104" height="46" fill="#17385C" />
          <rect x="60" y="90" width="112" height="6" rx="1" fill="#3B82F6" opacity="0.38" />
          {/* Sunlit Geometric Arches */}
          <g fill="#0D223A">
            <path d="M74 140v-22a6 6 0 0 1 12 0v22z" />
            <path d="M92 140v-26a8 8 0 0 1 16 0v26z" />
            <path d="M114 140v-26a8 8 0 0 1 16 0v26z" />
            <path d="M136 140v-22a6 6 0 0 1 12 0v22z" />
            <path d="M154 140v-18a5 5 0 0 1 10 0v18z" />
          </g>
          {/* Marble trim highlight */}
          <path d="M64 96h104" stroke="rgba(226,232,240,0.4)" strokeWidth="1" />
        </svg>
      );

    case 'Asr':
      // Soft late-afternoon slanted golden sun, warm clouds & bronze dome
      return (
        <svg
          viewBox="0 0 180 140"
          className="pointer-events-none select-none absolute -bottom-1 right-0 w-[142px] sm:w-[154px] h-auto"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="asrGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDBA74" stopOpacity="0.65" />
              <stop offset="55%" stopColor="#EA580C" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="asrDome" x1="88" y1="60" x2="136" y2="100" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="55%" stopColor="#C2783B" />
              <stop offset="100%" stopColor="#6B3F22" />
            </linearGradient>
          </defs>
          {/* Slanted Afternoon Sun */}
          <circle cx="72" cy="58" r="36" fill="url(#asrGlow)" />
          <circle cx="72" cy="58" r="14" fill="#FDE68A" opacity="0.9" />
          {/* Afternoon Cloud Wisps */}
          <path d="M98 46h42a4 4 0 0 1 0 8H98a4 4 0 0 1 0-8z" fill="#FED7AA" opacity="0.14" />
          <path d="M122 62h38a3 3 0 0 1 0 6h-38a3 3 0 0 1 0-6z" fill="#FED7AA" opacity="0.12" />
          {/* Side Minaret catching golden rim light */}
          <rect x="148" y="48" width="9" height="72" fill="#292524" />
          <path d="M148 48l4.5-14 4.5 14z" fill="#B45309" opacity="0.85" />
          <line x1="148" y1="48" x2="148" y2="120" stroke="#FDBA74" strokeOpacity="0.45" strokeWidth="1" />
          {/* Bronze Dome & Body */}
          <path d="M88 100c0-18 11-32 24-32s24 14 24 32H88z" fill="url(#asrDome)" />
          <path d="M112 68v-8" stroke="#FDBA74" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="64" y="100" width="104" height="40" fill="#231D22" />
          <rect x="64" y="98" width="104" height="3" fill="#B45309" opacity="0.35" />
          {/* Warm Windows */}
          <g fill="#FDBA74" opacity="0.22">
            <path d="M82 128v-10a4 4 0 0 1 8 0v10z" />
            <path d="M108 128v-12a5 5 0 0 1 10 0v12z" />
            <path d="M134 128v-10a4 4 0 0 1 8 0v10z" />
          </g>
        </svg>
      );

    case 'Maghrib':
      // Deep sunset crimson-amber glow with setting half-sun behind dramatic twin minarets
      return (
        <svg
          viewBox="0 0 180 140"
          className="pointer-events-none select-none absolute -bottom-1 right-0 w-[142px] sm:w-[154px] h-auto"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="maghribGlow" cx="50%" cy="62%" r="52%">
              <stop offset="0%" stopColor="#FB7185" stopOpacity="0.55" />
              <stop offset="45%" stopColor="#F97316" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#311D3B" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="sunsetSun" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDBA74" />
              <stop offset="55%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#BE123C" />
            </linearGradient>
          </defs>
          <ellipse cx="118" cy="100" rx="68" ry="48" fill="url(#maghribGlow)" />
          {/* First evening star & hairline crescent */}
          <circle cx="152" cy="36" r="1.3" fill="#FCE7F3" opacity="0.85" />
          <path d="M68 42a5.5 5.5 0 1 0 5 7.2A4.4 4.4 0 0 1 68 42z" fill="#FECDD3" opacity="0.8" />
          {/* Setting Sun sinking behind skyline */}
          <circle cx="118" cy="98" r="24" fill="url(#sunsetSun)" />
          {/* Dramatic Mosque Silhouette */}
          <path d="M40 120h140v20H40z" fill="#180D24" />
          {/* Twin Tall Minarets */}
          <rect x="64" y="64" width="6" height="58" fill="#180D24" />
          <polygon points="63,64 67,50 71,64" fill="#2A1538" />
          <rect x="160" y="64" width="6" height="58" fill="#180D24" />
          <polygon points="159,64 163,50 167,64" fill="#2A1538" />
          {/* Central Domes catching rose-orange sunset rim */}
          <path d="M90 120c0-20 12.5-34 28-34s28 14 28 34H90z" fill="#1F112B" />
          <path d="M92 108c4-13 13-22 26-22s22 9 26 22" stroke="#FB923C" strokeOpacity="0.55" strokeWidth="1.2" fill="none" />
          <path d="M74 120c0-10 6-18 13-18s13 8 13 18H74z" fill="#180D24" />
          <path d="M136 120c0-10 6-18 13-18s13 8 13 18h-26z" fill="#180D24" />
          {/* Glowing sunset water/horizon line */}
          <path d="M44 120h132" stroke="#FB7185" strokeOpacity="0.45" strokeWidth="1" />
        </svg>
      );

    case 'Isha':
    default:
      // Iconic night teal mosque with golden dome, crescent moon & twinkling stars
      return (
        <svg
          viewBox="0 0 180 140"
          className="pointer-events-none select-none absolute -bottom-1 right-0 w-[142px] sm:w-[154px] h-auto"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ishaDome" x1="86" y1="52" x2="138" y2="88" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A67F45" />
              <stop offset="50%" stopColor="#826438" />
              <stop offset="100%" stopColor="#564123" />
            </linearGradient>
          </defs>
          <circle cx="112" cy="92" r="62" fill="rgba(6,13,20,0.52)" />
          <g fill="#E2E8F0">
            <circle cx="62" cy="48" r="1.1" opacity="0.75" />
            <circle cx="78" cy="36" r="1" opacity="0.55" />
            <circle cx="96" cy="42" r="0.9" opacity="0.6" />
            <circle cx="132" cy="38" r="1.1" opacity="0.65" />
            <circle cx="152" cy="54" r="1" opacity="0.55" />
            <circle cx="144" cy="70" r="0.9" opacity="0.5" />
            <circle cx="69" cy="76" r="0.9" opacity="0.45" />
            <circle cx="164" cy="76" r="0.9" opacity="0.5" />
          </g>
          <path d="M73 51a7 7 0 1 0 6.5 9.5A5.5 5.5 0 0 1 73 51z" fill="#E2E8F0" opacity="0.92" />
          <path
            d="M112 41v11m-2-6a2 2 0 1 0 4 0"
            stroke="#C89E54"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M86 88c0-20 11.5-36 26-36s26 16 26 36H86z" fill="url(#ishaDome)" />
          <path d="M112 52c8 0 15 9 19 22" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" fill="none" />
          <rect x="82" y="88" width="60" height="8" rx="1" fill="#1C4252" />
          <g fill="#2B5B6E" opacity="0.65">
            <rect x="86" y="90" width="3" height="5" rx="1" />
            <rect x="93" y="90" width="3" height="5" rx="1" />
            <rect x="100" y="90" width="3" height="5" rx="1" />
            <rect x="107" y="90" width="3" height="5" rx="1" />
            <rect x="114" y="90" width="3" height="5" rx="1" />
            <rect x="121" y="90" width="3" height="5" rx="1" />
            <rect x="128" y="90" width="3" height="5" rx="1" />
            <rect x="135" y="90" width="3" height="5" rx="1" />
          </g>
          <polygon points="48,112 72,96 152,96 176,112" fill="#1B4657" />
          <rect x="48" y="112" width="128" height="28" fill="#153746" />
          <g fill="#0C212B" opacity="0.82">
            <path d="M56 140v-14a4.5 4.5 0 0 1 9 0v14z" />
            <path d="M70 140v-14a4.5 4.5 0 0 1 9 0v14z" />
            <path d="M84 140v-14a4.5 4.5 0 0 1 9 0v14z" />
            <path d="M98 140v-14a4.5 4.5 0 0 1 9 0v14z" />
            <path d="M112 140v-14a4.5 4.5 0 0 1 9 0v14z" />
            <path d="M126 140v-14a4.5 4.5 0 0 1 9 0v14z" />
            <path d="M140 140v-14a4.5 4.5 0 0 1 9 0v14z" />
            <path d="M154 140v-14a4.5 4.5 0 0 1 9 0v14z" />
          </g>
          <path d="M72 96h80" stroke="rgba(148,163,184,0.22)" strokeWidth="1" />
        </svg>
      );
  }
};

export const PrayerTimesCard: React.FC = () => {
  const [city, setCity] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(CITY_STORAGE_KEY);
      if (saved && BD_CITIES.some((c) => c.value === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'Dhaka';
  });

  const [dhakaNow, setDhakaNow] = useState(() => getDhakaNow());
  const [timings, setTimings] = useState<PrayerTimings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setDhakaNow(getDhakaNow());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const fetchTimings = useCallback(async (selectedCity: string, bypassCache = false) => {
    const { dateKey, apiDate } = getDhakaNow();
    const cacheKey = `avbd_prayer_v2_${selectedCity}_${dateKey}`;

    if (!bypassCache) {
      try {
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw) as PrayerCachePayload;
          if (parsed.dateKey === dateKey && parsed.city === selectedCity && parsed.timings) {
            setTimings(parsed.timings);
            setError('');
            setLoading(false);
            return;
          }
        }
      } catch {
        // ignore cache read errors
      }
    }

    setLoading(true);
    setError('');

    try {
      const res = await fetch(
        `https://api.aladhan.com/v1/timingsByCity/${apiDate}?city=${encodeURIComponent(
          selectedCity
        )}&country=Bangladesh&method=1&school=1`
      );
      if (!res.ok) throw new Error('network');
      const json = await res.json();
      const t = json?.data?.timings;
      if (!t?.Fajr || !t?.Sunrise || !t?.Dhuhr || !t?.Asr || !t?.Maghrib || !t?.Isha) {
        throw new Error('invalid');
      }

      const cleaned: PrayerTimings = {
        Fajr: cleanTime(t.Fajr),
        Sunrise: cleanTime(t.Sunrise),
        Dhuhr: cleanTime(t.Dhuhr),
        Asr: cleanTime(t.Asr),
        Maghrib: cleanTime(t.Maghrib),
        Isha: cleanTime(t.Isha),
      };

      setTimings(cleaned);

      try {
        const payload: PrayerCachePayload = {
          dateKey,
          city: selectedCity,
          timings: cleaned,
        };
        localStorage.setItem(cacheKey, JSON.stringify(payload));
      } catch {
        // ignore cache write errors
      }
    } catch {
      setError('সময়সূচি লোড করা যায়নি');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchTimings(city, false);
  }, [city, dhakaNow.dateKey, fetchTimings]);

  const handleCityChange = (nextCity: string) => {
    setCity(nextCity);
    try {
      localStorage.setItem(CITY_STORAGE_KEY, nextCity);
    } catch {
      // ignore storage errors
    }
  };

  // Active 2-waqt pair:
  // Pair 0 (Fajr + Sunrise): after Isha -> Sunrise
  // Pair 1 (Dhuhr + Asr): Sunrise -> Asr
  // Pair 2 (Maghrib + Isha): Asr -> Isha
  const pairState = useMemo(() => {
    if (!timings) return null;

    const nowSec = dhakaNow.secondsOfDay;
    const sunriseSec = parseSeconds(timings.Sunrise);
    const asrSec = parseSeconds(timings.Asr);
    const ishaSec = parseSeconds(timings.Isha);

    let pairIdx = 0;
    let isTomorrow = false;

    if (nowSec >= sunriseSec && nowSec < asrSec) {
      pairIdx = 1;
    } else if (nowSec >= asrSec && nowSec < ishaSec) {
      pairIdx = 2;
    } else {
      pairIdx = 0;
      isTomorrow = nowSec >= ishaSec;
    }

    const pair = PRAYER_PAIRS[pairIdx];
    const items = pair.map((slot) => {
      const slotSec = parseSeconds(timings[slot.key]);
      const targetSec = isTomorrow ? slotSec + 86400 : slotSec;
      const diff = targetSec - nowSec;
      const isStarted = diff <= 0;
      return {
        ...slot,
        rawTime: timings[slot.key],
        remainingSeconds: Math.max(0, diff),
        isStarted,
      };
    });

    const primaryKey = items.find((i) => !i.isStarted)?.key ?? items[1].key;

    return { items, primaryKey };
  }, [timings, dhakaNow.secondsOfDay]);

  return (
    <div className="w-full max-w-[380px] space-y-2.5 select-none">
      {/* Compact Header Strip: City Picker (Left) & Live Clock (Right) */}
      <div className="flex items-center justify-between gap-2 px-1">
        <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-indigo-200/85 hover:text-emerald-500 dark:hover:text-emerald-300 transition-colors cursor-pointer">
          <MapPin className="w-3 h-3 text-emerald-500 dark:text-emerald-300 shrink-0" />
          <select
            value={city}
            onChange={(e) => handleCityChange(e.target.value)}
            aria-label="জেলা নির্বাচন করুন"
            className="bg-transparent outline-none cursor-pointer appearance-none pr-1 text-[11px] font-semibold text-slate-700 dark:text-indigo-100"
          >
            {BD_CITIES.map((c) => (
              <option key={c.value} value={c.value} className="bg-white dark:bg-[#0F172F] text-slate-900 dark:text-white">
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-1.5 text-[11px] font-semibold tabular-nums text-slate-700 dark:text-emerald-200/95">
          <Clock className="w-3 h-3 text-emerald-500 dark:text-emerald-300 shrink-0" />
          <span>
            এখন ({dhakaNow.livePeriod}) {dhakaNow.liveClock}
          </span>
        </div>
      </div>

      {/* Stacked 2 Cards — Each waqt has its own distinct sky gradient & illustration */}
      {loading && !timings ? (
        <div className="space-y-2.5">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="w-full h-[126px] rounded-[18px] bg-[#0F2028] border border-white/10 p-4 animate-pulse flex flex-col justify-between"
            >
              <div className="flex justify-between">
                <div className="h-4 w-16 rounded bg-white/15" />
                <div className="h-4 w-20 rounded bg-white/15" />
              </div>
              <div className="space-y-1.5">
                <div className="h-7 w-28 rounded bg-white/15" />
                <div className="h-3 w-16 rounded bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      ) : error && !timings ? (
        <div className="w-full rounded-[18px] bg-[#0F2028] border border-white/12 p-5 text-center space-y-2.5 text-white">
          <p className="text-xs text-indigo-100/85">{error}</p>
          <button
            type="button"
            onClick={() => void fetchTimings(city, true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            আবার চেষ্টা করুন
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {pairState?.items.map((item) => {
            const isPrimary = item.key === pairState.primaryKey && !item.isStarted;
            const theme = WAQT_THEME[item.key];
            return (
              <div
                key={item.key}
                className={`relative w-full min-h-[126px] rounded-[18px] overflow-hidden p-4 flex flex-col justify-between bg-gradient-to-br ${theme.bg} border text-white shadow-[0_14px_32px_-16px_rgba(0,0,0,0.82)] transition-colors ${
                  isPrimary ? 'border-white/25' : 'border-white/12'
                }`}
              >
                {isPrimary && (
                  <div
                    className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${theme.hairline} to-transparent`}
                  />
                )}

                <WaqtIllustration variant={item.key} />

                {/* Top Row: Prayer Name (Left) & Scheduled Time (Right) */}
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-1.5 min-w-0">
                    <span className="text-[15px] font-bold text-white leading-none truncate">
                      {item.label}
                    </span>
                    <span className="text-[11px] font-medium text-white/60 leading-none">
                      {item.en}
                    </span>
                  </div>
                  <span
                    className={`text-base font-extrabold tracking-tight tabular-nums leading-none shrink-0 ${theme.timeColor}`}
                  >
                    {formatScheduledTimeBn(item.rawTime)}
                  </span>
                </div>

                {/* Bottom Left: Big Live Countdown & Remaining */}
                <div className="relative z-10 mt-5 max-w-[66%]">
                  {item.isStarted ? (
                    <>
                      <p className="text-[26px] font-extrabold tracking-tight text-emerald-300 leading-none">
                        চলছে
                      </p>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-white/80">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        সময় শুরু হয়েছে
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-[28px] sm:text-[31px] font-extrabold tracking-tight tabular-nums text-white leading-none">
                        {formatDurationBn(item.remainingSeconds)}
                      </p>
                      <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-white/80">
                        <Timer className={`w-3 h-3 ${theme.timerIcon}`} />
                        বাকি আছে
                      </p>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
