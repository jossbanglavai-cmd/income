import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Clock,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  User as UserIcon,
  Wallet,
  Wifi,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  CategoryItem,
  NotificationItem,
  PaymentMethod,
  SubmissionItem,
  UserPrivate,
  UserProfile,
  WalletTransaction,
  WithdrawalItem,
  WithdrawalSettings,
} from '../lib/types';
import {
  markNotificationRead,
  requestWithdrawal,
  updateSellerProfile,
} from '../lib/services';
import {
  calculateWithdrawalFee,
  formatBDT,
  formatDateTime,
  getTodayDateKey,
} from '../lib/utils';
import { BkashMark, NagadMark } from './PaymentLogos';
import { PrayerTimesCard } from './PrayerTimesCard';

type SellerTab = 'overview' | 'submissions' | 'wallet' | 'notifications' | 'profile';

interface SellerDashboardProps {
  user: UserProfile;
  authEmail: string;
  categories?: CategoryItem[];
  withdrawalSettings: WithdrawalSettings;
  onSelectCategory?: (cat: CategoryItem) => void;
  onOpenChat: (sub: SubmissionItem) => void;
  onSignOut?: () => void;
  initialTab?: SellerTab;
}

export const SellerDashboard: React.FC<SellerDashboardProps> = ({
  user,
  authEmail,
  withdrawalSettings,
  onOpenChat,
  onSignOut,
  initialTab = 'overview',
}) => {
  const [tab, setTab] = useState<SellerTab>(initialTab);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [broadcasts, setBroadcasts] = useState<NotificationItem[]>([]);
  const [privateInfo, setPrivateInfo] = useState<UserPrivate>({
    uid: user.uid,
    email: authEmail,
    mobile: '',
    preferredBkash: '',
    preferredNagad: '',
  });

  // Withdrawal form state
  const defaultMethod: PaymentMethod = withdrawalSettings.bkashEnabled ? 'bkash' : 'nagad';
  const [method, setMethod] = useState<PaymentMethod>(defaultMethod);
  const [accountNumber, setAccountNumber] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [wLoading, setWLoading] = useState(false);
  const [wError, setWError] = useState('');
  const [wSuccess, setWSuccess] = useState('');

  // Profile form state
  const [pName, setPName] = useState(user.displayName);
  const [pMobile, setPMobile] = useState('');
  const [pBkash, setPBkash] = useState('');
  const [pNagad, setPNagad] = useState('');
  const [pSaving, setPSaving] = useState(false);
  const [pMessage, setPMessage] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    // Load private profile
    getDoc(doc(db, 'userPrivate', user.uid))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserPrivate;
          setPrivateInfo(data);
          setPMobile(data.mobile || '');
          setPBkash(data.preferredBkash || '');
          setPNagad(data.preferredNagad || '');
          if (method === 'bkash' && data.preferredBkash) setAccountNumber(data.preferredBkash);
          if (method === 'nagad' && data.preferredNagad) setAccountNumber(data.preferredNagad);
        }
      })
      .catch(() => {});

    // Live submissions for seller
    const unsubSubs = onSnapshot(
      query(
        collection(db, 'submissions'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      ),
      (snap) => {
        setSubmissions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionItem, 'id'>) }))
        );
      },
      () => {}
    );

    // Live transactions for seller
    const unsubTx = onSnapshot(
      query(
        collection(db, 'transactions'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      ),
      (snap) => {
        setTransactions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransaction, 'id'>) }))
        );
      },
      () => {}
    );

    // Live withdrawals for seller
    const unsubW = onSnapshot(
      query(
        collection(db, 'withdrawals'),
        where('userId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(30)
      ),
      (snap) => {
        setWithdrawals(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalItem, 'id'>) }))
        );
      },
      () => {}
    );

    // Live user notifications
    const unsubNotif = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientId', '==', user.uid),
        orderBy('createdAt', 'desc'),
        limit(30)
      ),
      (snap) => {
        setNotifications(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        );
      },
      () => {}
    );

    // Live announcements
    const unsubAnn = onSnapshot(
      query(
        collection(db, 'notifications'),
        where('recipientId', '==', 'all'),
        orderBy('createdAt', 'desc'),
        limit(10)
      ),
      (snap) => {
        setBroadcasts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
        );
      },
      () => {}
    );

    return () => {
      unsubSubs();
      unsubTx();
      unsubW();
      unsubNotif();
      unsubAnn();
    };
  }, [user.uid]);

  useEffect(() => {
    if (method === 'bkash' && privateInfo.preferredBkash) {
      setAccountNumber(privateInfo.preferredBkash);
    } else if (method === 'nagad' && privateInfo.preferredNagad) {
      setAccountNumber(privateInfo.preferredNagad);
    }
  }, [method, privateInfo.preferredBkash, privateInfo.preferredNagad]);

  const allNotifications = useMemo(() => {
    return [...notifications, ...broadcasts].sort((a, b) => {
      const ta = a.createdAt?.toMillis?.() || 0;
      const tb = b.createdAt?.toMillis?.() || 0;
      return tb - ta;
    });
  }, [notifications, broadcasts]);

  const todayKey = getTodayDateKey();
  const todayTotalWithdrawn = useMemo(() => {
    return withdrawals
      .filter((w) => w.dateKey === todayKey && w.status !== 'rejected')
      .reduce((acc, w) => acc + w.requestedAmount, 0);
  }, [withdrawals, todayKey]);

  const numericAmount = Number(amountInput) || 0;
  const feePreview = calculateWithdrawalFee(numericAmount, method, withdrawalSettings);
  const anyMethodEnabled = withdrawalSettings.bkashEnabled || withdrawalSettings.nagadEnabled;
  const eligibleSales = user.approvedCount >= withdrawalSettings.minApprovedSales;
  const eligibleEarnings = user.totalEarnings >= withdrawalSettings.minEarningsRequired;

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWError('');
    setWSuccess('');
    if (!anyMethodEnabled) {
      setWError('বর্তমানে কোনো উত্তোলন মাধ্যম চালু নেই।');
      return;
    }
    setWLoading(true);
    try {
      const code = await requestWithdrawal({
        user,
        method,
        accountNumber,
        amount: numericAmount,
        settings: withdrawalSettings,
        todayTotalWithdrawn,
      });
      setWSuccess(`উত্তোলন রিকোয়েস্ট সফলভাবে জমা হয়েছে (${code})।`);
      setAmountInput('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setWError(msg && !msg.includes('Firebase:') ? msg : 'সমস্যা হয়েছে, আবার চেষ্টা করুন।');
    } finally {
      setWLoading(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPSaving(true);
    setPMessage('');
    try {
      await updateSellerProfile(user.uid, pName, pMobile, pBkash, pNagad, authEmail);
      setPrivateInfo((prev) => ({
        ...prev,
        mobile: pMobile,
        preferredBkash: pBkash,
        preferredNagad: pNagad,
      }));
      setPMessage('প্রোফাইল সফলভাবে আপডেট হয়েছে।');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setPMessage(msg && !msg.includes('Firebase:') ? msg : 'সমস্যা হয়েছে, আবার চেষ্টা করুন।');
    } finally {
      setPSaving(false);
    }
  };

  const statusText = (s: string) => {
    if (s === 'approved' || s === 'completed') return 'text-emerald-600 dark:text-emerald-400';
    if (s === 'rejected') return 'text-purple-600 dark:text-purple-300';
    if (s === 'processing') return 'text-blue-600 dark:text-blue-400';
    return 'text-indigo-600 dark:text-indigo-300';
  };

  return (
    <div id="dashboard" className="space-y-6">
      {(tab === 'submissions' || tab === 'notifications') && (
        <div className="flex justify-start">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-indigo-500/25 bg-white/80 dark:bg-[#0D1429] text-xs font-semibold text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 transition-colors cursor-pointer whitespace-nowrap min-h-[38px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            ড্যাশবোর্ডে ফিরুন
          </button>
        </div>
      )}

      {/* TAB: OVERVIEW — Mobile stacked (unchanged), Tablet/PC fresh side-by-side */}
      {tab === 'overview' && (
        <div className="flex flex-col md:flex-row items-center md:items-start justify-center gap-4 md:gap-8 lg:gap-10 pt-1 md:pt-4">
          <div className="w-full max-w-[380px] md:max-w-[400px] md:mt-7 shrink-0">
            <div className="relative w-full aspect-[16/9] rounded-[20px] overflow-hidden p-4 sm:p-5 flex flex-col justify-between bg-gradient-to-br from-[#0E1638] via-[#1C144D] to-[#1D3B94] border border-white/15 shadow-[0_18px_44px_-18px_rgba(124,58,237,0.55),0_8px_22px_-12px_rgba(0,0,0,0.75)] text-white select-none">
              <div className="pointer-events-none absolute -top-14 -right-12 w-40 h-40 rounded-full bg-purple-500/25 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-14 -left-10 w-36 h-36 rounded-full bg-blue-400/20 blur-2xl" />
              <div className="pointer-events-none absolute top-3 right-4 w-12 h-12 rounded-full border border-white/10" />
              <div className="pointer-events-none absolute top-3 right-9 w-12 h-12 rounded-full border border-white/10" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />

              {/* Top Row: Compact Chip + Contactless + Card Brand */}
              <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className="w-8 h-6 rounded-md border border-indigo-200/40 bg-gradient-to-br from-indigo-100/80 via-slate-200/60 to-purple-200/70 relative overflow-hidden shrink-0"
                    aria-hidden="true"
                  >
                    <div className="absolute inset-x-0 top-1/2 h-px bg-slate-700/35" />
                    <div className="absolute inset-y-0 left-1/3 w-px bg-slate-700/35" />
                    <div className="absolute inset-y-0 right-1/3 w-px bg-slate-700/35" />
                  </div>
                  <Wifi className="w-3.5 h-3.5 rotate-90 text-white/70" aria-hidden="true" />
                </div>

                <div className="text-right">
                  <p className="text-xs sm:text-sm font-extrabold italic tracking-wider text-white leading-none">
                    SELLER<span className="text-indigo-300">CARD</span>
                  </p>
                  <p className="text-[8px] tracking-[0.18em] text-indigo-200/80 uppercase mt-0.5 truncate max-w-[120px]">
                    {user.displayName}
                  </p>
                </div>
              </div>

              {/* Middle: Hero Available Balance */}
              <button
                type="button"
                onClick={() => setTab('wallet')}
                className="relative w-full text-left group cursor-pointer"
              >
                <p className="text-[10px] font-medium text-indigo-200/80 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Available Balance · উত্তোলনের জন্য প্রস্তুত
                </p>
                <p className="mt-0.5 text-2xl sm:text-[30px] font-bold tracking-tight tabular-nums text-white group-hover:text-emerald-300 transition-colors leading-tight">
                  {formatBDT(user.availableBalance)}
                </p>
              </button>

              {/* Bottom Row: Compact Metrics */}
              <div className="relative grid grid-cols-3 gap-2 pt-2.5 border-t border-white/15">
                <div className="min-w-0">
                  <p className="text-[9px] text-indigo-200/70 truncate">Pending</p>
                  <p className="text-xs sm:text-sm font-bold text-indigo-100 tabular-nums leading-tight truncate">
                    {formatBDT(user.pendingBalance)}
                  </p>
                </div>

                <div className="min-w-0 border-l border-white/12 pl-2">
                  <p className="text-[9px] text-indigo-200/70 truncate">Total Earnings</p>
                  <p className="text-xs sm:text-sm font-bold text-emerald-300 tabular-nums leading-tight truncate">
                    {formatBDT(user.totalEarnings)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setTab('submissions')}
                  className="min-w-0 border-l border-white/12 pl-2 text-left hover:opacity-85 transition-opacity cursor-pointer"
                >
                  <p className="text-[9px] text-indigo-200/70 truncate">Submissions</p>
                  <p className="text-xs sm:text-sm font-bold tabular-nums leading-tight truncate">
                    <span className="text-emerald-300">{user.approvedCount}</span>
                    <span className="text-white/45 mx-0.5">/</span>
                    <span className="text-purple-200">{user.rejectedCount}</span>
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Live Prayer Times Cards */}
          <PrayerTimesCard />
        </div>
      )}

      {/* TAB: SUBMISSIONS */}
      {tab === 'submissions' && (
        <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            আপনার সকল সাবমিশন ({submissions.length})
          </h3>
          {submissions.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">
              এখনো কোনো সাবমিশন জমা দেওয়া হয়নি।
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {sub.submissionCode}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className={`font-semibold capitalize ${statusText(sub.status)}`}>
                        {sub.status}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span className="text-slate-500 tabular-nums">
                        {formatDateTime(sub.createdAt)}
                      </span>
                    </div>
                    <p className="text-base font-semibold text-slate-900 dark:text-white">
                      {sub.categoryName}{' '}
                      <span className="text-sm font-normal text-slate-500 tabular-nums">
                        × {sub.quantity}টি
                      </span>
                    </p>
                    {sub.status === 'rejected' && sub.rejectionReason && (
                      <p className="text-xs text-purple-600 dark:text-purple-300">
                        প্রত্যাখ্যানের কারণ: {sub.rejectionReason}
                      </p>
                    )}
                    <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                      আপনার কাছে জমা দেওয়া হয়েছে
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                    <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                      {formatBDT(sub.totalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenChat(sub)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl brand-gradient text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap cursor-pointer min-h-[42px]"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      অ্যাডমিনের সাথে চ্যাট
                      {sub.hasUnreadUser && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-400 text-[#060914] text-[10px] font-bold">
                          নতুন
                        </span>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: WALLET & WITHDRAW */}
      {tab === 'wallet' && (
        <div className="space-y-6">
          {/* Slim 16:9 Wallet Card */}
          <div className="flex justify-center">
            <div className="relative w-full max-w-[380px] aspect-[16/9] rounded-[20px] overflow-hidden p-4 sm:p-5 flex flex-col justify-between bg-gradient-to-br from-[#0D1636] via-[#17124A] to-[#0E3B6E] border border-white/15 shadow-[0_18px_44px_-18px_rgba(37,99,235,0.5),0_8px_22px_-12px_rgba(0,0,0,0.75)] text-white select-none">
              <div className="pointer-events-none absolute -top-14 -right-12 w-40 h-40 rounded-full bg-blue-500/25 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-14 -left-10 w-36 h-36 rounded-full bg-emerald-400/15 blur-2xl" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />

              <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className="w-8 h-6 rounded-md border border-indigo-200/40 bg-gradient-to-br from-indigo-100/80 via-slate-200/60 to-purple-200/70 relative overflow-hidden shrink-0"
                    aria-hidden="true"
                  >
                    <div className="absolute inset-x-0 top-1/2 h-px bg-slate-700/35" />
                    <div className="absolute inset-y-0 left-1/3 w-px bg-slate-700/35" />
                    <div className="absolute inset-y-0 right-1/3 w-px bg-slate-700/35" />
                  </div>
                  <Wifi className="w-3.5 h-3.5 rotate-90 text-white/70" aria-hidden="true" />
                </div>
                <div className="text-right">
                  <p className="text-xs sm:text-sm font-extrabold italic tracking-wider text-white leading-none">
                    WALLET<span className="text-emerald-300">CARD</span>
                  </p>
                  <p className="text-[8px] tracking-[0.18em] text-indigo-200/75 uppercase mt-0.5">
                    Payout Vault
                  </p>
                </div>
              </div>

              <div className="relative">
                <p className="text-[10px] font-medium text-indigo-200/80 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Available Balance
                </p>
                <p className="mt-0.5 text-2xl sm:text-[30px] font-bold tracking-tight tabular-nums text-white leading-tight">
                  {formatBDT(user.availableBalance)}
                </p>
              </div>

              <div className="relative grid grid-cols-3 gap-2 pt-2.5 border-t border-white/15">
                <div className="min-w-0">
                  <p className="text-[9px] text-indigo-200/70 truncate">Hold</p>
                  <p className="text-xs sm:text-sm font-bold text-indigo-100 tabular-nums leading-tight truncate">
                    {formatBDT(user.pendingWithdrawAmount)}
                  </p>
                </div>
                <div className="min-w-0 border-l border-white/12 pl-2">
                  <p className="text-[9px] text-indigo-200/70 truncate">Withdrawn</p>
                  <p className="text-xs sm:text-sm font-bold text-emerald-300 tabular-nums leading-tight truncate">
                    {formatBDT(user.totalWithdrawn)}
                  </p>
                </div>
                <div className="min-w-0 border-l border-white/12 pl-2">
                  <p className="text-[9px] text-indigo-200/70 truncate">Methods</p>
                  <p className="text-[11px] font-bold leading-tight truncate mt-0.5 text-white">
                    {withdrawalSettings.bkashEnabled && <span>bKash</span>}
                    {withdrawalSettings.bkashEnabled && withdrawalSettings.nagadEnabled && (
                      <span className="text-white/50 mx-1">/</span>
                    )}
                    {withdrawalSettings.nagadEnabled && <span>Nagad</span>}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Withdrawal Form */}
          <div className="lg:col-span-2 glass-card rounded-2xl p-5 sm:p-6 space-y-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                টাকা উত্তোলন (Withdraw)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                সময়সীমা: {withdrawalSettings.processingTime}
              </p>
            </div>

            {user.hasPendingWithdrawal ? (
              <div className="rounded-xl p-4 bg-indigo-500/10 border border-indigo-500/25 text-indigo-700 dark:text-indigo-200 text-xs leading-relaxed flex gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-indigo-500" />
                <span>
                  আপনার একটি Pending Withdrawal রিকোয়েস্ট বর্তমানে অপেক্ষমাণ আছে। সেটি Processing বা Completed হলে নতুন রিকোয়েস্ট দিতে পারবেন।
                </span>
              </div>
            ) : null}

            {(!eligibleSales || !eligibleEarnings) && (
              <div className="rounded-xl p-4 bg-purple-500/10 border border-purple-500/25 text-purple-700 dark:text-purple-200 text-xs space-y-1">
                {!eligibleSales && (
                  <p>• ন্যূনতম {withdrawalSettings.minApprovedSales}টি Approved সেল প্রয়োজন।</p>
                )}
                {!eligibleEarnings && (
                  <p>• ন্যূনতম মোট আয় {formatBDT(withdrawalSettings.minEarningsRequired)} প্রয়োজন।</p>
                )}
              </div>
            )}

            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              {/* Method Selection */}
              <div className="grid grid-cols-2 gap-3">
                {withdrawalSettings.bkashEnabled && (
                  <button
                    type="button"
                    onClick={() => setMethod('bkash')}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                      method === 'bkash'
                        ? 'border-[#E2136E] bg-[#E2136E]/10'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <BkashMark logoUrl={withdrawalSettings.bkashLogoUrl} />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {withdrawalSettings.bkashName}
                    </span>
                  </button>
                )}
                {withdrawalSettings.nagadEnabled && (
                  <button
                    type="button"
                    onClick={() => setMethod('nagad')}
                    className={`p-3 rounded-xl border flex items-center gap-2.5 text-left transition-all cursor-pointer ${
                      method === 'nagad'
                        ? 'border-[#F7941D] bg-[#F7941D]/10'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <NagadMark logoUrl={withdrawalSettings.nagadLogoUrl} />
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {withdrawalSettings.nagadName}
                    </span>
                  </button>
                )}
              </div>

              {!anyMethodEnabled && (
                <p className="text-xs text-purple-500">কোনো পেমেন্ট মেথড বর্তমানে চালু নেই।</p>
              )}

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {method === 'bkash'
                  ? withdrawalSettings.bkashInstructions
                  : withdrawalSettings.nagadInstructions}
              </p>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {method === 'bkash' ? withdrawalSettings.bkashName : withdrawalSettings.nagadName} নম্বর
                </label>
                <input
                  type="tel"
                  required
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full rounded-xl px-4 py-2.5 text-base sm:text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  পরিমাণ (BDT)
                </label>
                <input
                  type="number"
                  required
                  min={withdrawalSettings.minAmount}
                  max={withdrawalSettings.maxAmount}
                  step="any"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={`${withdrawalSettings.minAmount} - ${withdrawalSettings.maxAmount}`}
                  className="w-full rounded-xl px-4 py-2.5 text-base sm:text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
                />
                <p className="text-[11px] text-slate-400 tabular-nums">
                  সর্বনিম্ন {formatBDT(withdrawalSettings.minAmount)} · সর্বোচ্চ {formatBDT(withdrawalSettings.maxAmount)} · দৈনিক সীমা {formatBDT(withdrawalSettings.dailyMaxAmount)} (আজ ব্যবহৃত: {formatBDT(todayTotalWithdrawn)})
                </p>
              </div>

              {/* Fee & Final Receive Preview */}
              <div className="rounded-xl p-4 bg-slate-50 dark:bg-[#101830] border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">অনুরোধকৃত পরিমাণ</span>
                  <span className="font-mono font-semibold tabular-nums">{formatBDT(numericAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    Withdrawal Fee{' '}
                    {feePreview.feeValue > 0
                      ? feePreview.feeType === 'percentage'
                        ? `(${feePreview.feeValue}%)`
                        : '(Fixed)'
                      : '(ফ্রি)'}
                  </span>
                  <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-300 tabular-nums">
                    -{formatBDT(feePreview.fee)}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-sm font-bold">
                  <span className="text-slate-900 dark:text-white">Final Receive Amount</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatBDT(feePreview.netAmount)}
                  </span>
                </div>
              </div>

              {wError && (
                <p className="text-xs text-purple-600 dark:text-purple-300 font-medium">{wError}</p>
              )}
              {wSuccess && (
                <p className="text-xs text-emerald-500 font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {wSuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={wLoading || user.hasPendingWithdrawal || !anyMethodEnabled || !eligibleSales || !eligibleEarnings}
                className="w-full py-3 rounded-xl brand-gradient text-white text-sm font-bold hover:opacity-95 disabled:opacity-45 transition-opacity cursor-pointer min-h-[46px]"
              >
                {wLoading ? 'প্রসেস হচ্ছে...' : 'উত্তোলনের আবেদন করুন'}
              </button>
            </form>
          </div>

          {/* Right: Withdrawal History & Full Ledger */}
          <div className="lg:col-span-3 space-y-6">
            <div className="glass-card rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-indigo-500/15">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  উত্তোলনের ইতিহাস
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  মোট: {withdrawals.length}টি
                </span>
              </div>
              {withdrawals.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 py-8 text-center">
                  কোনো উত্তোলনের ইতিহাস নেই।
                </p>
              ) : (
                <>
                  {/* Mobile-Friendly Card List */}
                  <div className="md:hidden space-y-2.5">
                    {withdrawals.map((w) => (
                      <div
                        key={w.id}
                        className="rounded-xl p-3.5 bg-slate-50/90 dark:bg-[#0C1329] border border-slate-200/80 dark:border-indigo-500/15 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-300 truncate">
                            {w.withdrawalCode}
                          </span>
                          <span className={`font-bold capitalize shrink-0 ${statusText(w.status)}`}>
                            {w.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold uppercase text-slate-800 dark:text-slate-200">
                            {w.method}
                            <span className="font-mono font-normal text-slate-500 dark:text-slate-400 ml-1.5">
                              {w.accountNumber}
                            </span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-indigo-500/10 text-xs tabular-nums">
                          <span className="text-slate-500 dark:text-slate-400">
                            আবেদন: <span className="font-semibold text-slate-800 dark:text-slate-200">{formatBDT(w.requestedAmount)}</span>
                          </span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            পাবেন: {formatBDT(w.netAmount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                          <th className="py-2 text-left font-medium">ID</th>
                          <th className="py-2 text-left font-medium">মাধ্যম</th>
                          <th className="py-2 text-right font-medium">আবেদন</th>
                          <th className="py-2 text-right font-medium">পাবেন</th>
                          <th className="py-2 text-left font-medium pl-4">স্ট্যাটাস</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                        {withdrawals.map((w) => (
                          <tr key={w.id}>
                            <td className="py-3 font-mono text-xs">{w.withdrawalCode}</td>
                            <td className="py-3">
                              <span className="uppercase font-semibold">{w.method}</span> ·{' '}
                              <span className="font-mono text-xs text-slate-500">{w.accountNumber}</span>
                            </td>
                            <td className="py-3 text-right tabular-nums">{formatBDT(w.requestedAmount)}</td>
                            <td className="py-3 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                              {formatBDT(w.netAmount)}
                            </td>
                            <td className={`py-3 pl-4 font-semibold capitalize ${statusText(w.status)}`}>
                              {w.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="glass-card rounded-2xl p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-indigo-500/15">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  সম্পূর্ণ ওয়ালেট লেজার
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  মোট: {transactions.length}টি
                </span>
              </div>
              {transactions.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 py-8 text-center">
                  কোনো লেনদেন পাওয়া যায়নি।
                </p>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-0.5">
                  {transactions.map((tx) => {
                    const isCredit =
                      tx.type === 'approval_release' ||
                      tx.type === 'withdrawal_refund' ||
                      tx.type === 'pending_credit';
                    const typeLabel =
                      tx.type === 'pending_credit'
                        ? 'পেন্ডিং জমা'
                        : tx.type === 'approval_release'
                        ? 'আয় যুক্ত'
                        : tx.type === 'rejection_reversal'
                        ? 'বাতিল রিভার্সাল'
                        : tx.type === 'withdrawal_hold'
                        ? 'উত্তোলন হোল্ড'
                        : tx.type === 'withdrawal_complete'
                        ? 'উত্তোলন সম্পন্ন'
                        : tx.type === 'withdrawal_refund'
                        ? 'রিফান্ড'
                        : 'ফি';
                    return (
                      <div
                        key={tx.id}
                        className="rounded-xl p-3.5 bg-slate-50/90 dark:bg-[#0C1329] border border-slate-200/80 dark:border-indigo-500/15 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug break-words">
                              {tx.description}
                            </p>
                          </div>
                          <span
                            className={`text-sm font-bold font-mono tabular-nums shrink-0 ${
                              isCredit
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-indigo-600 dark:text-indigo-300'
                            }`}
                          >
                            {formatBDT(tx.amount)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-indigo-500/10 text-[11px]">
                          <span
                            className={`font-semibold ${
                              isCredit
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-purple-600 dark:text-purple-300'
                            }`}
                          >
                            {typeLabel}
                          </span>
                          <span className="text-slate-400 tabular-nums shrink-0">
                            {formatDateTime(tx.createdAt)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      )}

      {/* TAB: NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            নোটিফিকেশন ও ঘোষণা
          </h3>
          {allNotifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">কোনো নোটিফিকেশন নেই।</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {allNotifications.map((n) => (
                <div
                  key={n.id}
                  className={`py-4 flex items-start justify-between gap-4 ${
                    !n.read && n.recipientId === user.uid ? 'opacity-100' : 'opacity-80'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400 uppercase">
                        {n.type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">{n.title}</p>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
                  </div>
                  {!n.read && n.recipientId === user.uid && (
                    <button
                      type="button"
                      onClick={() => void markNotificationRead(n)}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      পড়া হয়েছে
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: PROFILE (Slim 16:9 Seller ID Card + Edit Form, NO Login History) */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          <div className="lg:col-span-2 flex justify-center">
            <div className="relative w-full max-w-[380px] aspect-[16/9] rounded-[20px] overflow-hidden p-4 sm:p-5 flex flex-col justify-between bg-gradient-to-br from-[#121238] via-[#261453] to-[#1A3478] border border-white/15 shadow-[0_18px_44px_-18px_rgba(124,58,237,0.55),0_8px_22px_-12px_rgba(0,0,0,0.75)] text-white select-none">
              <div className="pointer-events-none absolute -top-14 -right-12 w-40 h-40 rounded-full bg-purple-500/30 blur-2xl" />
              <div className="pointer-events-none absolute -bottom-14 -left-10 w-36 h-36 rounded-full bg-indigo-400/20 blur-2xl" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent" />

              {/* Top Row: Avatar + Name + Brand */}
              <div className="relative flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-xl object-cover border border-white/25 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl brand-gradient text-white text-sm font-bold flex items-center justify-center shrink-0 border border-white/20">
                      {(user.displayName || 'S').charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                        {user.displayName}
                      </h3>
                      <svg
                        viewBox="0 0 24 24"
                        className="w-4 h-4 shrink-0 drop-shadow-[0_0_6px_rgba(56,189,248,0.65)]"
                        aria-label="Verified Seller"
                        role="img"
                      >
                        <defs>
                          <linearGradient id="avbVerifiedGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#38BDF8" />
                            <stop offset="55%" stopColor="#3B82F6" />
                            <stop offset="100%" stopColor="#7C3AED" />
                          </linearGradient>
                        </defs>
                        <path
                          fill="url(#avbVerifiedGrad)"
                          d="M12 1.75l2.37 2.02 3.1-.35 1.18 2.88 2.88 1.18-.35 3.1L23.2 12l-2.02 2.37.35 3.1-2.88 1.18-1.18 2.88-3.1-.35L12 23.2l-2.37-2.02-3.1.35-1.18-2.88-2.88-1.18.35-3.1L.8 12l2.02-2.37-.35-3.1 2.88-1.18 1.18-2.88 3.1.35L12 1.75z"
                        />
                        <path
                          d="M8.5 12.2l2.35 2.35 4.9-5.1"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <p className="text-[9px] text-indigo-200/80 uppercase tracking-wider truncate">
                      Verified Seller · {user.status}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-[11px] font-extrabold italic tracking-wider text-white leading-none">
                    SELLER<span className="text-purple-300">ID</span>
                  </p>
                </div>
              </div>

              {/* Middle: Email & Mobile */}
              <div className="relative space-y-1 text-[11px] min-w-0">
                <p className="flex items-center gap-1.5 text-indigo-100/90 truncate">
                  <Mail className="w-3 h-3 text-blue-300 shrink-0" />
                  <span className="truncate">{authEmail || '—'}</span>
                </p>
                <p className="flex items-center gap-1.5 text-indigo-100/90 font-mono truncate">
                  <Phone className="w-3 h-3 text-purple-300 shrink-0" />
                  <span className="truncate">{privateInfo.mobile || 'যোগ করা হয়নি'}</span>
                </p>
              </div>

              {/* Bottom Row: Saved bKash & Nagad (White Text Inside Card) */}
              <div className="relative grid grid-cols-2 gap-2 pt-2.5 border-t border-white/15">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold text-white leading-none">bKash</p>
                  <p className="text-[11px] font-mono font-semibold text-white/95 truncate mt-0.5">
                    {privateInfo.preferredBkash || 'সেট হয়নি'}
                  </p>
                </div>
                <div className="min-w-0 border-l border-white/12 pl-2.5">
                  <p className="text-[9px] font-bold text-white leading-none">Nagad</p>
                  <p className="text-[11px] font-mono font-semibold text-white/95 truncate mt-0.5">
                    {privateInfo.preferredNagad || 'সেট হয়নি'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-3 flex flex-col items-center lg:items-start gap-3">
            <form
              onSubmit={handleProfileSave}
              className="dashboard-kpi !p-3.5 sm:!p-4 space-y-2.5 w-full max-w-[440px]"
            >
              <div className="pb-2 border-b border-slate-200/80 dark:border-indigo-500/15">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  প্রোফাইল ও পেআউট তথ্য আপডেট
                </h3>
              </div>

              {/* Box 1: Verified Email */}
              <div className="rounded-xl p-2.5 bg-slate-100/80 dark:bg-[#0B1228] border border-slate-200/80 dark:border-indigo-500/15 space-y-1">
                <label className="flex items-center gap-1.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300">
                  <Mail className="w-3 h-3" />
                  <span>ইমেইল (যাচাইকৃত)</span>
                </label>
                <input
                  type="email"
                  disabled
                  value={authEmail}
                  className="w-full rounded-lg px-2.5 py-1.5 text-base sm:text-xs bg-white/70 dark:bg-[#101834] border border-slate-200/70 dark:border-indigo-500/15 text-slate-600 dark:text-slate-300 truncate min-h-[36px]"
                />
              </div>

              {/* Box 2: Personal Info */}
              <div className="rounded-xl p-2.5 bg-slate-100/80 dark:bg-[#0B1228] border border-slate-200/80 dark:border-indigo-500/15 space-y-2">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 dark:text-indigo-200/85">
                  <UserIcon className="w-3 h-3 text-purple-500 dark:text-purple-300" />
                  <span>ব্যক্তিগত তথ্য</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-semibold text-slate-700 dark:text-slate-300">পূর্ণ নাম</label>
                    <input
                      type="text"
                      required
                      value={pName}
                      onChange={(e) => setPName(e.target.value)}
                      className="w-full rounded-lg px-2.5 py-1.5 text-base sm:text-xs bg-white dark:bg-[#101834] border border-slate-200 dark:border-indigo-500/20 text-slate-900 dark:text-white min-h-[36px]"
                    />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-semibold text-slate-700 dark:text-slate-300">মোবাইল নম্বর</label>
                    <input
                      type="tel"
                      value={pMobile}
                      onChange={(e) => setPMobile(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-mono bg-white dark:bg-[#101834] border border-slate-200 dark:border-indigo-500/20 text-slate-900 dark:text-white min-h-[36px]"
                    />
                  </div>
                </div>
              </div>

              {/* Box 3: Payout Numbers */}
              <div className="rounded-xl p-2.5 bg-slate-100/80 dark:bg-[#0B1228] border border-slate-200/80 dark:border-indigo-500/15 space-y-2">
                <p className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 dark:text-indigo-200/85">
                  <Wallet className="w-3 h-3 text-emerald-500" />
                  <span>ডিফল্ট পেআউট নম্বর</span>
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-semibold text-[#E2136E]">bKash নম্বর</label>
                    <input
                      type="tel"
                      value={pBkash}
                      onChange={(e) => setPBkash(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-mono bg-white dark:bg-[#101834] border border-[#E2136E]/30 text-slate-900 dark:text-white min-h-[36px]"
                    />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <label className="text-[10px] font-semibold text-[#F7941D]">Nagad নম্বর</label>
                    <input
                      type="tel"
                      value={pNagad}
                      onChange={(e) => setPNagad(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full rounded-lg px-2.5 py-1.5 text-base sm:text-xs font-mono bg-white dark:bg-[#101834] border border-[#F7941D]/30 text-slate-900 dark:text-white min-h-[36px]"
                    />
                  </div>
                </div>
              </div>

              {pMessage && (
                <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">{pMessage}</p>
              )}

              <button
                type="submit"
                disabled={pSaving}
                className="w-full py-2 rounded-xl brand-gradient text-white text-xs font-bold hover:opacity-95 transition-opacity cursor-pointer min-h-[38px]"
              >
                {pSaving ? 'সেভ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
              </button>
            </form>

            {/* Compact App-Color Logout Button at Bottom of Profile Tab */}
            {onSignOut && (
              <div className="w-full max-w-[440px] flex justify-center pt-0.5">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-xl brand-gradient text-white text-xs font-bold shadow-[0_8px_22px_-10px_rgba(124,58,237,0.6)] hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer min-h-[36px]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>লগআউট</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
