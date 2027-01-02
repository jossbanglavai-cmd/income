import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  Bell,
  Home,
  LayoutDashboard,
  Layers,
  Moon,
  Shield,
  Sun,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import { auth, db, googleProvider } from './lib/firebase';
import {
  CategoryItem,
  NotificationItem,
  SiteSettings,
  SliderItem,
  SubmissionItem,
  UserProfile,
  WithdrawalSettings,
} from './lib/types';
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_WITHDRAWAL_SETTINGS,
  FALLBACK_SLIDERS,
} from './lib/defaults';
import { checkIsAdmin, markNotificationRead, syncUserOnSignIn } from './lib/services';
import { formatBDT, formatDateTime, sanitizeUrl } from './lib/utils';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandMark } from './components/BrandMark';
import { HeroSlider } from './components/HeroSlider';
import { SafeImage } from './components/SafeImage';
import { BkashMark, NagadMark } from './components/PaymentLogos';
import { SubmissionModal } from './components/SubmissionModal';
import { SubmissionChatDrawer } from './components/SubmissionChatDrawer';
import { SellerDashboard } from './components/SellerDashboard';
import { AdminPanel } from './components/AdminPanel';

type PageView = 'home' | 'dashboard' | 'wallet' | 'notifications' | 'profile' | 'admin';

export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [view, setView] = useState<PageView>('home');
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Public Firestore state
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [withdrawalSettings, setWithdrawalSettings] = useState<WithdrawalSettings>(
    DEFAULT_WITHDRAWAL_SETTINGS
  );
  const [sliders, setSliders] = useState<SliderItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [broadcasts, setBroadcasts] = useState<NotificationItem[]>([]);
  const [userNotifications, setUserNotifications] = useState<NotificationItem[]>([]);
  const [showHomeNotifications, setShowHomeNotifications] = useState(true);
  const [catFilter, setCatFilter] = useState<'all' | 'available'>('all');

  // Active modals/drawers (NO global chat anywhere!)
  const [activeCategory, setActiveCategory] = useState<CategoryItem | null>(null);
  const [activeChatSubmission, setActiveChatSubmission] = useState<SubmissionItem | null>(null);

  // Theme sync on <html>
  useEffect(() => {
    const saved = localStorage.getItem('avb-theme');
    if (saved === 'light') {
      setDarkMode(false);
      document.documentElement.classList.remove('dark');
    } else {
      setDarkMode(true);
      document.documentElement.classList.add('dark');
    }
  }, []);

  const toggleTheme = () => {
    setDarkMode((prev) => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
        localStorage.setItem('avb-theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        localStorage.setItem('avb-theme', 'light');
      }
      return next;
    });
  };

  // Sync dynamic document title & favicon from Admin settings
  useEffect(() => {
    document.title = `${siteSettings.websiteName} — Seller-Only Digital Marketplace`;
    const favUrl = sanitizeUrl(siteSettings.faviconUrl);
    if (favUrl) {
      let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = favUrl;
    }
  }, [siteSettings.websiteName, siteSettings.faviconUrl]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFbUser(u);
      if (u) {
        try {
          const [prof, adminFlag] = await Promise.all([
            syncUserOnSignIn(u),
            checkIsAdmin(u),
          ]);
          setUserProfile(prof);
          setIsAdmin(adminFlag);
        } catch (err) {
          console.error('Auth sync error', err);
        }
      } else {
        setUserProfile(null);
        setIsAdmin(false);
        setView((v) => (v === 'home' ? 'home' : 'home'));
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Live user profile wallet updates
  useEffect(() => {
    if (!authReady || !fbUser?.uid) return;
    return onSnapshot(
      doc(db, 'users', fbUser.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      () => {}
    );
  }, [authReady, fbUser?.uid]);

  // Public site settings & withdrawal settings listeners
  useEffect(() => {
    const uSite = onSnapshot(
      doc(db, 'settings', 'site'),
      (snap) => {
        if (snap.exists()) {
          setSiteSettings({ ...DEFAULT_SITE_SETTINGS, ...(snap.data() as SiteSettings) });
        }
      },
      () => {}
    );
    const uW = onSnapshot(
      doc(db, 'settings', 'withdrawals'),
      (snap) => {
        if (snap.exists()) {
          setWithdrawalSettings({
            ...DEFAULT_WITHDRAWAL_SETTINGS,
            ...(snap.data() as WithdrawalSettings),
          });
        }
      },
      () => {}
    );
    return () => {
      uSite();
      uW();
    };
  }, []);

  // Public sliders & categories listeners (admin sees disabled items too)
  useEffect(() => {
    const sliderQuery = isAdmin
      ? query(collection(db, 'sliders'), orderBy('order', 'asc'), limit(20))
      : query(
          collection(db, 'sliders'),
          where('enabled', '==', true),
          orderBy('order', 'asc'),
          limit(20)
        );

    const catQuery = isAdmin
      ? query(collection(db, 'categories'), orderBy('order', 'asc'), limit(50))
      : query(
          collection(db, 'categories'),
          where('enabled', '==', true),
          orderBy('order', 'asc'),
          limit(50)
        );

    const uSliders = onSnapshot(
      sliderQuery,
      (snap) => {
        setSliders(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SliderItem, 'id'>) }))
        );
      },
      () => {}
    );

    const uCats = onSnapshot(
      catQuery,
      (snap) => {
        setCategories(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryItem, 'id'>) }))
        );
      },
      () => {}
    );

    return () => {
      uSliders();
      uCats();
    };
  }, [isAdmin]);

  // Live broadcast & user notifications for the notification strip below the slider
  useEffect(() => {
    const uAnn = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientId', '==', 'all'),
        orderBy('createdAt', 'desc'),
        limit(5)
      ),
      (snap) => {
        setBroadcasts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        );
      },
      () => {}
    );
    return () => uAnn();
  }, []);

  useEffect(() => {
    if (!authReady || !fbUser?.uid) {
      setUserNotifications([]);
      return;
    }
    const uNotif = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientId', '==', fbUser.uid),
        orderBy('createdAt', 'desc'),
        limit(5)
      ),
      (snap) => {
        setUserNotifications(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        );
      },
      () => {}
    );
    return () => uNotif();
  }, [authReady, fbUser?.uid]);

  const topNotifications = useMemo(() => {
    return [...userNotifications, ...broadcasts]
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      .slice(0, 3);
  }, [userNotifications, broadcasts]);

  const unreadNotifCount = useMemo(
    () => userNotifications.filter((n) => !n.read).length,
    [userNotifications]
  );

  const activeSlides = useMemo(() => {
    const enabled = sliders.filter((s) => s.enabled);
    return enabled.length > 0 ? enabled : FALLBACK_SLIDERS;
  }, [sliders]);

  const visibleCategories = useMemo(() => {
    const list = categories.filter((c) => c.enabled);
    if (catFilter === 'available') {
      return list.filter((c) => c.remainingQuantity > 0);
    }
    return list;
  }, [categories, catFilter]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      setShowAuthModal(false);
    } catch {
      setAuthError('সমস্যা হয়েছে, আবার চেষ্টা করুন।');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setView('home');
    setActiveChatSubmission(null);
  };

  const handleSliderAction = (url?: string) => {
    if (!url) return;
    if (url === '#dashboard') {
      if (userProfile) setView('dashboard');
      else setShowAuthModal(true);
      return;
    }
    if (url.startsWith('#')) {
      setView('home');
      setTimeout(() => {
        document.querySelector(url)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    const clean = sanitizeUrl(url);
    if (clean) {
      const a = document.createElement('a');
      a.href = clean;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col overflow-x-clip bg-slate-50 text-slate-900 dark:bg-[#060914] dark:text-slate-100 transition-colors duration-200 pb-20">
        {/* Top Bar — Strict 3-Zone Contract */}
        <header className="sticky top-0 z-30 h-14 md:h-16 glass-surface border-x-0 border-t-0">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => setView('home')}
              className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BrandMark logoUrl={siteSettings.headerLogoUrl} name={siteSettings.websiteName} />
              <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                {siteSettings.websiteName}
              </span>
            </button>

            {/* Zone 2: Admin-only nav link */}
            {isAdmin && (
              <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
                <button
                  type="button"
                  onClick={() => setView('admin')}
                  className={`hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    view === 'admin' ? 'text-purple-600 dark:text-purple-400 font-semibold' : ''
                  }`}
                >
                  Admin
                </button>
              </nav>
            )}

            {/* Zone 3: Theme switcher + Primary Auth CTA */}
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle color theme"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {!userProfile && (
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="px-4 py-2 rounded-xl brand-gradient text-white text-xs font-bold hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                >
                  সাইন ইন
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-12">
          {view === 'home' && (
            <>
              {/* Compact 16:9 Hero Slider + App Notifications Directly Below */}
              <div className="space-y-4">
                <HeroSlider slides={activeSlides} onAction={handleSliderAction} />

                {showHomeNotifications && (siteSettings.announcement || topNotifications.length > 0) && (
                  <section
                    aria-label="Notifications"
                    className="w-full max-w-[820px] mx-auto dashboard-kpi !p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-lg bg-indigo-500/15 border border-indigo-500/25 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                          <Bell className="w-3.5 h-3.5" />
                        </div>
                        <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          নোটিফিকেশন ও ঘোষণা
                        </h2>
                        {unreadNotifCount > 0 && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-400 text-[#060914] shrink-0">
                            {unreadNotifCount}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {userProfile && (
                          <button
                            type="button"
                            onClick={() => setView('notifications')}
                            className="text-xs font-semibold text-indigo-600 dark:text-indigo-300 hover:underline whitespace-nowrap cursor-pointer"
                          >
                            সব দেখুন
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowHomeNotifications(false)}
                          aria-label="নোটিফিকেশন বন্ধ করুন"
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-indigo-500/20 transition-colors cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {siteSettings.announcement && (
                      <p className="text-xs sm:text-sm text-indigo-700 dark:text-indigo-200 leading-relaxed">
                        {siteSettings.announcement}
                      </p>
                    )}

                    {topNotifications.length > 0 && (
                      <div className="divide-y divide-slate-200/70 dark:divide-indigo-500/15 pt-1 border-t border-slate-200/70 dark:border-indigo-500/15">
                        {topNotifications.map((n) => (
                          <div key={n.id} className="py-2.5 flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-2">
                                {!n.read && userProfile && n.recipientId === userProfile.uid && (
                                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                                )}
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {n.title}
                                </p>
                              </div>
                              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                                {n.message}
                              </p>
                              <p className="text-[10px] text-slate-400 tabular-nums">
                                {formatDateTime(n.createdAt)}
                              </p>
                            </div>
                            {!n.read && userProfile && n.recipientId === userProfile.uid && (
                              <button
                                type="button"
                                onClick={() => void markNotificationRead(n)}
                                className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                পড়া হয়েছে
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}
              </div>

              {/* Active Buying Requests Section */}
              <section id="buying-requests" className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
                      চলমান Buying Requests
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      অ্যাডমিন নির্ধারিত ক্যাটাগরি নির্বাচন করে নিয়মাবলী পড়ুন এবং অনুমোদিত ডিজিটাল অ্যাসেট জমা দিন।
                    </p>
                  </div>

                  {/* Interactive Filter Control */}
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#0D1429] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setCatFilter('all')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                        catFilter === 'all'
                          ? 'bg-white dark:bg-[#192344] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      সবগুলো
                    </button>
                    <button
                      type="button"
                      onClick={() => setCatFilter('available')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                        catFilter === 'available'
                          ? 'bg-white dark:bg-[#192344] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      স্টক আছে
                    </button>
                  </div>
                </div>

                {visibleCategories.length === 0 ? (
                  <div className="glass-card rounded-2xl p-10 text-center space-y-4">
                    <Layers className="w-10 h-10 text-indigo-400/70 mx-auto" />
                    <div className="space-y-1">
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        এখনো কোনো Buying Request প্রকাশিত হয়নি
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        অ্যাডমিন প্যানেল থেকে নতুন ক্যাটাগরি ও স্টক যোগ করলেই এখানে সেলারদের জন্য সরাসরি প্রদর্শিত হবে।
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setView('admin')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl brand-gradient text-white text-sm font-semibold cursor-pointer"
                      >
                        অ্যাডমিন প্যানেলে যান
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
                    {visibleCategories.map((cat) => {
                      const outOfStock = cat.remainingQuantity <= 0;
                      return (
                        <article
                          key={cat.id}
                          className="glass-card rounded-2xl overflow-hidden flex flex-col hover:border-purple-500/45 transition-all group"
                        >
                          <div className="relative h-28 sm:h-44 w-full overflow-hidden">
                            <SafeImage
                              src={cat.imageUrl}
                              alt={cat.name}
                              fallbackLabel={cat.name}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#060914]/80 via-transparent to-transparent" />
                          </div>

                          <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
                            <div className="space-y-1 sm:space-y-1.5 min-w-0">
                              <p className="text-[10px] sm:text-xs text-indigo-600 dark:text-indigo-300 font-medium tabular-nums truncate">
                                Min {cat.minQuantity} – Max {cat.maxQuantity}টি
                              </p>
                              <h3 className="text-xs sm:text-base font-bold text-slate-900 dark:text-white leading-snug line-clamp-1 sm:line-clamp-none">
                                {cat.name}
                              </h3>
                              <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-snug sm:leading-relaxed">
                                {cat.description}
                              </p>
                            </div>

                            <div className="pt-2.5 sm:pt-3 border-t border-slate-200/80 dark:border-indigo-500/15">
                              <div className="flex flex-col items-stretch sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                  <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400">প্রতিটি দর</p>
                                  <p className="text-sm sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    {formatBDT(cat.unitPrice)}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setActiveCategory(cat)}
                                  className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer min-h-[34px] sm:min-h-[40px] ${
                                    outOfStock
                                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                                      : 'brand-gradient text-white hover:opacity-95'
                                  }`}
                                >
                                  {outOfStock ? 'বন্ধ আছে' : 'জমা দিন'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* How It Works & Payout Transparency — Mobile & PC Polished */}
              <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 pt-2">
                <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                  <div className="glass-card rounded-2xl p-4 sm:p-5 flex sm:flex-col items-start gap-3 sm:gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-600 dark:text-indigo-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      01
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                        ক্যাটাগরি ও ক্রাইটেরিয়া দেখুন
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        অ্যাডমিনের চলমান Buying Request নির্বাচন করে প্রথমে নির্ধারিত শর্ত ও দর যাচাই করুন।
                      </p>
                    </div>
                  </div>

                  <div className="glass-card rounded-2xl p-4 sm:p-5 flex sm:flex-col items-start gap-3 sm:gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-purple-500/15 border border-purple-500/25 text-purple-600 dark:text-purple-300 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      02
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                        জমা দিন ও চ্যাটে যুক্ত হোন
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        সাবমিশন সফল হলেই নির্ধারিত স্টক সংরক্ষিত হয় এবং সরাসরি অ্যাডমিনের সাথে চ্যাট বাটন চালু হয়।
                      </p>
                    </div>
                  </div>

                  <div className="glass-card rounded-2xl p-4 sm:p-5 flex sm:flex-col items-start gap-3 sm:gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                      03
                    </div>
                    <div className="min-w-0 space-y-1">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                        ওয়ালেট ও bKash/Nagad পেআউট
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        অ্যাপ্রুভ হলেই আয় Available Balance-এ যুক্ত হয়। যেকোনো সময় bKash বা Nagad-এ উত্তোলন করুন।
                      </p>
                    </div>
                  </div>
                </div>

                {/* Live Payout Summary */}
                <div className="dashboard-kpi !p-4 sm:!p-5 space-y-4">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    সমর্থিত পেমেন্ট মাধ্যম
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {withdrawalSettings.bkashEnabled && (
                      <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-100/80 dark:bg-[#0B1124]/80 border border-slate-200/80 dark:border-indigo-500/15">
                        <BkashMark logoUrl={withdrawalSettings.bkashLogoUrl} />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {withdrawalSettings.bkashName}
                        </span>
                      </div>
                    )}
                    {withdrawalSettings.nagadEnabled && (
                      <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-100/80 dark:bg-[#0B1124]/80 border border-slate-200/80 dark:border-indigo-500/15">
                        <NagadMark logoUrl={withdrawalSettings.nagadLogoUrl} />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {withdrawalSettings.nagadName}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="divide-y divide-slate-200/70 dark:divide-indigo-500/15 text-xs tabular-nums">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">ন্যূনতম উত্তোলন</span>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {formatBDT(withdrawalSettings.minAmount)}
                      </span>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">দৈনিক সর্বোচ্চ</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400 text-right">
                        {formatBDT(withdrawalSettings.dailyMaxAmount)}
                      </span>
                    </div>
                    <div className="pt-2 flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">প্রসেসিং সময়</span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-300 text-right">
                        {withdrawalSettings.processingTime}
                      </span>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {(view === 'dashboard' || view === 'wallet' || view === 'notifications' || view === 'profile') && userProfile && (
            <SellerDashboard
              user={userProfile}
              authEmail={fbUser?.email || ''}
              categories={categories}
              withdrawalSettings={withdrawalSettings}
              onSelectCategory={(cat) => setActiveCategory(cat)}
              onOpenChat={(sub) => setActiveChatSubmission(sub)}
              onSignOut={() => void handleSignOut()}
              initialTab={
                view === 'wallet'
                  ? 'wallet'
                  : view === 'notifications'
                  ? 'notifications'
                  : view === 'profile'
                  ? 'profile'
                  : 'overview'
              }
            />
          )}

          {view === 'admin' && isAdmin && userProfile && (
            <AdminPanel
              admin={userProfile}
              siteSettings={siteSettings}
              withdrawalSettings={withdrawalSettings}
              categories={categories}
              sliders={sliders}
              onOpenChat={(sub) => setActiveChatSubmission(sub)}
            />
          )}
        </main>

        {/* Bottom Navigation Bar (Full-width on mobile, sleek centered dock on tablet/PC) */}
        <nav
          className={`fixed bottom-0 left-0 right-0 z-30 h-14 glass-surface border-x-0 border-b-0 safe-area-bottom grid items-center md:bottom-3 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-full md:max-w-[460px] md:rounded-2xl md:border md:shadow-[0_14px_38px_-14px_rgba(0,0,0,0.55)] ${
            isAdmin ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          <button
            type="button"
            onClick={() => setView('home')}
            className={`flex flex-col items-center justify-center h-full text-[10px] font-semibold cursor-pointer ${
              view === 'home' ? 'text-indigo-500' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Home className="w-5 h-5 mb-0.5" />
            <span>হোম</span>
          </button>
          <button
            type="button"
            onClick={() => (userProfile ? setView('dashboard') : setShowAuthModal(true))}
            className={`flex flex-col items-center justify-center h-full text-[10px] font-semibold cursor-pointer ${
              view === 'dashboard' ? 'text-indigo-500' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LayoutDashboard className="w-5 h-5 mb-0.5" />
            <span>ড্যাশবোর্ড</span>
          </button>
          <button
            type="button"
            onClick={() => (userProfile ? setView('wallet') : setShowAuthModal(true))}
            className={`flex flex-col items-center justify-center h-full text-[10px] font-semibold cursor-pointer ${
              view === 'wallet' ? 'text-indigo-500' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Wallet className="w-5 h-5 mb-0.5" />
            <span>ওয়ালেট</span>
          </button>
          <button
            type="button"
            onClick={() => (userProfile ? setView('profile') : setShowAuthModal(true))}
            className={`flex flex-col items-center justify-center h-full text-[10px] font-semibold cursor-pointer ${
              view === 'profile' ? 'text-indigo-500' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <UserIcon className="w-5 h-5 mb-0.5" />
            <span>প্রোফাইল</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setView('admin')}
              className={`flex flex-col items-center justify-center h-full text-[10px] font-semibold cursor-pointer ${
                view === 'admin' ? 'text-purple-500' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Shield className="w-5 h-5 mb-0.5" />
              <span>অ্যাডমিন</span>
            </button>
          )}
        </nav>

        {/* Auth Sign-In Modal */}
        {showAuthModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Sign in"
          >
            <div className="w-full max-w-sm glass-card rounded-2xl p-6 sm:p-7 text-center space-y-5 relative">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                aria-label="Close"
                className="absolute top-4 right-4 p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex flex-col items-center gap-3 pt-2">
                <BrandMark
                  logoUrl={siteSettings.loginLogoUrl || siteSettings.headerLogoUrl}
                  name={siteSettings.websiteName}
                  size="lg"
                />
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {siteSettings.websiteName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    যাচাইকৃত Google অ্যাকাউন্ট দিয়ে নিরাপদে লগইন বা রেজিস্ট্রেশন করুন
                  </p>
                </div>
              </div>

              {authError && (
                <p className="text-xs text-purple-600 dark:text-purple-300 font-medium">{authError}</p>
              )}

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleSignIn()}
                className="w-full py-3 px-4 rounded-xl brand-gradient text-white text-sm font-bold hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer min-h-[46px]"
              >
                {authBusy ? 'সাইন ইন হচ্ছে...' : 'Google দিয়ে চালিয়ে যান'}
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Submission Form Modal */}
        <SubmissionModal
          key={activeCategory?.id || 'closed'}
          category={activeCategory}
          currentUser={userProfile}
          onRequireLogin={() => {
            setActiveCategory(null);
            setShowAuthModal(true);
          }}
          onClose={() => setActiveCategory(null)}
          onOpenChat={(sub) => {
            setActiveCategory(null);
            setActiveChatSubmission(sub);
          }}
        />

        {/* Submission-Linked Real-Time Chat Drawer (ONLY opens after submission or from submission history/admin inbox) */}
        {activeChatSubmission && userProfile && (
          <SubmissionChatDrawer
            submission={activeChatSubmission}
            currentUser={userProfile}
            isAdmin={isAdmin}
            onClose={() => setActiveChatSubmission(null)}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
