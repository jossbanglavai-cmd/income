import { SiteSettings, SliderItem, WithdrawalSettings } from './types';

export const CURATED_ASSETS = [
  {
    label: 'Hero Vault Glass',
    url: '/src/assets/images/hero_slider_marketplace_1798554783201.jpg',
  },
  {
    label: 'Hero Payout Cards',
    url: '/src/assets/images/hero_slider_payout_1798554785324.jpg',
  },
  {
    label: 'Social Channels',
    url: '/src/assets/images/cat_social_channels_1798554783653.jpg',
  },
  {
    label: 'Digital Graphics',
    url: '/src/assets/images/cat_digital_graphics_1798554785170.jpg',
  },
  {
    label: 'Web Properties',
    url: '/src/assets/images/cat_domain_web_1798554785985.jpg',
  },
  {
    label: 'Media Content Pack',
    url: '/src/assets/images/cat_content_pack_1798554786770.jpg',
  },
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  websiteName: 'AssetVault BD',
  tagline: 'অ্যাডমিন-নিয়ন্ত্রিত Seller-Only ডিজিটাল অ্যাসেট মার্কেটপ্লেস',
  headerLogoUrl: '',
  loginLogoUrl: '',
  faviconUrl: '',
  announcement: 'শুধুমাত্র অনুমোদিত ও বৈধভাবে হস্তান্তরযোগ্য ডিজিটাল সম্পদ জমা দিন। অ্যাপ্রুভ হলেই পেমেন্ট আপনার ওয়ালেটে যোগ হবে।',
};

export const DEFAULT_WITHDRAWAL_SETTINGS: WithdrawalSettings = {
  minAmount: 200,
  maxAmount: 25000,
  dailyMaxAmount: 50000,
  minApprovedSales: 0,
  minEarningsRequired: 0,
  globalFeeType: 'fixed',
  globalFeeValue: 0,
  processingTime: '২–১২ ঘণ্টার মধ্যে সম্পন্ন হয়',
  bkashEnabled: true,
  bkashName: 'bKash',
  bkashLogoUrl: '',
  bkashInstructions: 'আপনার সঠিক ১১ ডিজিটের ব্যক্তিগত bKash নম্বর লিখুন।',
  bkashFeeType: 'percentage',
  bkashFeeValue: 1.5,
  nagadEnabled: true,
  nagadName: 'Nagad',
  nagadLogoUrl: '',
  nagadInstructions: 'আপনার সঠিক ১১ ডিজিটের ব্যক্তিগত Nagad নম্বর লিখুন।',
  nagadFeeType: 'fixed',
  nagadFeeValue: 10,
};

export const FALLBACK_SLIDERS: SliderItem[] = [
  {
    id: 'default-slide-1',
    title: 'নিরাপদে বিক্রি করুন আপনার অনুমোদিত Digital Assets',
    subtitle: 'কোনো Buyer খোঁজার ঝামেলা নেই। অ্যাডমিনের লাইভ Buying Request অনুযায়ী জমা দিন এবং অ্যাপ্রুভাল হলেই পান নিশ্চিত পেমেন্ট।',
    imageUrl: '/src/assets/images/hero_slider_marketplace_1798554783201.jpg',
    buttonText: 'Buying Requests দেখুন',
    buttonUrl: '#buying-requests',
    enabled: true,
    order: 1,
  },
  {
    id: 'default-slide-2',
    title: 'দ্রুত ও স্বচ্ছ bKash এবং Nagad Payout সিস্টেম',
    subtitle: 'প্রতিটি Submission-এর রিয়েল-টাইম স্টক ট্র্যাকিং, সরাসরি অ্যাডমিনের সাথে চ্যাট এবং নির্ধারিত ফি ও লিমিট অনুযায়ী সহজ উত্তোলন।',
    imageUrl: '/src/assets/images/hero_slider_payout_1798554785324.jpg',
    buttonText: 'Seller Dashboard',
    buttonUrl: '#dashboard',
    enabled: true,
    order: 2,
  },
];

export const STARTER_CATEGORIES_SEED = [
  {
    id: 'cat-telegram-channels',
    name: 'Telegram Broadcast Channels',
    description: 'বৈধভাবে পরিচালিত ও হস্তান্তরযোগ্য টেলিগ্রাম ব্রডকাস্ট চ্যানেল এবং নিশ কমিউনিটি অ্যাসেট।',
    imageUrl: '/src/assets/images/cat_social_channels_1798554783653.jpg',
    unitPrice: 850,
    requiredQuantity: 40,
    approvedQuantity: 0,
    reservedQuantity: 0,
    remainingQuantity: 40,
    minQuantity: 1,
    maxQuantity: 5,
    criteriaDescription:
      '• চ্যানেলটি সম্পূর্ণ আপনার নিজের মালিকানাধীন এবং বৈধভাবে হস্তান্তরযোগ্য হতে হবে।\n• কোনো স্প্যাম, কপিরাইট ভায়োলেশন বা পলিসি লঙ্ঘন থাকা যাবে না।\n• সাবমিশনের পর চ্যাটে অ্যাডমিন মালিকানা হস্তান্তরের পরবর্তী নির্দেশনা দেবেন।',
    enabled: true,
    order: 1,
    formFields: [
      { id: 'channel_link', label: 'Channel URL', description: 'চ্যানেলের সঠিক পাবলিক বা ইনভাইট লিংক', type: 'url', required: true, order: 1 },
      { id: 'member_count', label: 'Active Members / Subscribers', description: 'বর্তমান মোট সাবস্ক্রাইবার সংখ্যা', type: 'number', required: true, order: 2 },
      { id: 'niche_note', label: 'Niche & Ownership Note', description: 'চ্যানেলের বিষয়বস্তু ও তৈরির সাল সংক্ষেপে লিখুন', type: 'text', required: true, order: 3 },
      { id: 'analytics_shot', label: 'Analytics Screenshot', description: 'সর্বশেষ ৭ দিনের ইনসাইটস স্ক্রিনশট (ঐচ্ছিক)', type: 'file', required: false, order: 4 },
    ],
  },
  {
    id: 'cat-ui-design-packs',
    name: 'UI/UX & Graphic Asset Packs',
    description: 'কপিরাইট-মুক্ত নিজস্ব তৈরি Figma কিট, সোশ্যাল টেমপ্লেট বান্ডেল এবং কমার্শিয়াল গ্রাফিক্স প্যাক।',
    imageUrl: '/src/assets/images/cat_digital_graphics_1798554785170.jpg',
    unitPrice: 1200,
    requiredQuantity: 25,
    approvedQuantity: 0,
    reservedQuantity: 0,
    remainingQuantity: 25,
    minQuantity: 1,
    maxQuantity: 3,
    criteriaDescription:
      '• প্রতিটি ডিজাইন ফাইল সম্পূর্ণ ১০০% অরিজিনাল এবং রিসেল-রাইটসসহ হতে হবে।\n• Figma/PSD/AI সোর্স ফাইল এবং প্রিভিউ লিংক পরিষ্কারভাবে প্রদান করুন।\n• অ্যাপ্রুভাল হলে প্রতি প্যাকের নির্ধারিত মূল্য ওয়ালেটে যুক্ত হবে।',
    enabled: true,
    order: 2,
    formFields: [
      { id: 'pack_title', label: 'Asset Pack Title', description: 'আপনার ডিজাইন প্যাকের নাম', type: 'text', required: true, order: 1 },
      { id: 'preview_url', label: 'Live Preview / Drive Link', description: 'প্রিভিউ বা ক্লাউড ডেলিভারি লিংক', type: 'url', required: true, order: 2 },
      { id: 'file_count', label: 'Total Templates / Screens', description: 'মোট কতটি স্ক্রিন বা ফাইল রয়েছে', type: 'number', required: true, order: 3 },
      { id: 'cover_preview', label: 'Cover Image', description: 'প্যাকের কভার থাম্বনেইল (ঐচ্ছিক)', type: 'file', required: false, order: 4 },
    ],
  },
  {
    id: 'cat-web-templates',
    name: 'Ready Web Apps & Domains',
    description: 'ক্লিন কোড ল্যান্ডিং পেজ, React/Tailwind টেমপ্লেট এবং ব্র্যান্ডেবল ওয়েব প্রোপার্টি।',
    imageUrl: '/src/assets/images/cat_domain_web_1798554785985.jpg',
    unitPrice: 2500,
    requiredQuantity: 15,
    approvedQuantity: 0,
    reservedQuantity: 0,
    remainingQuantity: 15,
    minQuantity: 1,
    maxQuantity: 2,
    criteriaDescription:
      '• ডেমো লিংক অবশ্যই লাইভ ও রেসপন্সিভ হতে হবে।\n• কোনো ম্যালওয়্যার বা নালড স্ক্রিপ্ট গ্রহণযোগ্য নয়।\n• হস্তান্তরের সময় সম্পূর্ণ ডকুমেন্টেশন ও রিপোজিটরি অ্যাক্সেস প্রদান করতে হবে।',
    enabled: true,
    order: 3,
    formFields: [
      { id: 'demo_url', label: 'Demo / Domain URL', description: 'লাইভ ডেমো বা ডোমেইন ঠিকানা', type: 'url', required: true, order: 1 },
      { id: 'tech_stack', label: 'Technology / Registrar Info', description: 'কোডের স্ট্যাক বা ডোমেইন রেজিস্ট্রার নাম', type: 'text', required: true, order: 2 },
      { id: 'pages_count', label: 'Pages / Modules Count', description: 'মোট পেজ বা মডিউল সংখ্যা', type: 'number', required: false, order: 3 },
    ],
  },
  {
    id: 'cat-media-content-packs',
    name: 'Creator Video & Audio Packs',
    description: 'নিজস্ব রেকর্ডকৃত স্টক ভিডিও ক্লিপ, সাউন্ড ইফেক্ট, রয়্যালটি-ফ্রি লুপ এবং মিডিয়া বান্ডেল।',
    imageUrl: '/src/assets/images/cat_content_pack_1798554786770.jpg',
    unitPrice: 600,
    requiredQuantity: 50,
    approvedQuantity: 0,
    reservedQuantity: 0,
    remainingQuantity: 50,
    minQuantity: 1,
    maxQuantity: 10,
    criteriaDescription:
      '• ন্যূনতম Full HD (1080p) অথবা WAV/MP3 হাই-বিটরেট অডিও কোয়ালিটি থাকতে হবে।\n• কপিরাইট ক্লেইম-মুক্ত ও সম্পূর্ণ নিজস্ব ক্রিয়েশন হতে হবে।\n• অ্যাডমিন রিভিউতে কোয়ালিটি নিশ্চিত হলেই পেমেন্ট রিলিজ হবে।',
    enabled: true,
    order: 4,
    formFields: [
      { id: 'bundle_url', label: 'Bundle Cloud Link', description: 'Google Drive / Dropbox শেয়ারড লিংক', type: 'url', required: true, order: 1 },
      { id: 'clip_count', label: 'Clips / Tracks Count', description: 'মোট ক্লিপ বা অডিও ট্র্যাক সংখ্যা', type: 'number', required: true, order: 2 },
      { id: 'format_desc', label: 'Resolution & License Note', description: 'ফরম্যাট এবং কমার্শিয়াল লাইসেন্স বিবরণ', type: 'text', required: true, order: 3 },
    ],
  },
];
