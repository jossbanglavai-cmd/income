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
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Clock,
  History,
  LayoutDashboard,
  MessageSquare,
  Package,
  User as UserIcon,
  Wallet,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  CategoryItem,
  LoginHistoryItem,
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

type SellerTab = 'overview' | 'submissions' | 'wallet' | 'notifications' | 'profile';

interface SellerDashboardProps {
  user: UserProfile;
  authEmail: string;
  categories: CategoryItem[];
  withdrawalSettings: WithdrawalSettings;
  onSelectCategory: (cat: CategoryItem) => void;
  onOpenChat: (sub: SubmissionItem) => void;
  initialTab?: SellerTab;
}

export const SellerDashboard: React.FC<SellerDashboardProps> = ({
  user,
  authEmail,
  categories,
  withdrawalSettings,
  onSelectCategory,
  onOpenChat,
  initialTab = 'overview',
}) => {
  const [tab, setTab] = useState<SellerTab>(initialTab);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [broadcasts, setBroadcasts] = useState<NotificationItem[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryItem[]>([]);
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

    // Login history
    const unsubLog = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'loginHistory'),
        orderBy('createdAt', 'desc'),
        limit(15)
      ),
      (snap) => {
        setLoginHistory(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LoginHistoryItem, 'id'>) }))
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
      unsubLog();
    };
  }, [user.uid]);

  useEffect(() => {
    if (method === 'bkash' && privateInfo.preferredBkash) {
      setAccountNumber(privateInfo.preferredBkash);
    } else if (method === 'nagad' && privateInfo.preferredNagad) {
      setAccountNumber(privateInfo.preferredNagad);
    }
  }, [method, privateInfo.preferredBkash, privateInfo.preferredNagad]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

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
      setWError(err instanceof Error ? err.message : 'রিকোয়েস্ট পাঠানো যায়নি।');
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
      setPMessage(err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setPSaving(false);
    }
  };

  const statusText = (s: string) => {
    if (s === 'approved' || s === 'completed') return 'text-emerald-600 dark:text-emerald-400';
    if (s === 'rejected') return 'text-rose-600 dark:text-rose-400';
    if (s === 'processing') return 'text-blue-600 dark:text-blue-400';
    return 'text-amber-600 dark:text-amber-400';
  };

  const tabs: { id: SellerTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'ওভারভিউ', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'submissions', label: 'সাবমিশন', icon: <Package className="w-4 h-4" />, badge: submissions.filter((s) => s.hasUnreadUser).length },
    { id: 'wallet', label: 'ওয়ালেট ও উত্তোলন', icon: <Wallet className="w-4 h-4" /> },
    { id: 'notifications', label: 'নোটিফিকেশন', icon: <Bell className="w-4 h-4" />, badge: unreadCount },
    { id: 'profile', label: 'প্রোফাইল', icon: <UserIcon className="w-4 h-4" /> },
  ];

  return (
    <div id="dashboard" className="space-y-6">
      {/* Header Welcome Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
              স্বাগতম, {user.displayName}
            </h2>
            {user.verifiedBadge && (
              <BadgeCheck className="w-5 h-5 text-emerald-500 shrink-0" aria-label="Verified Seller" />
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Account Status:{' '}
            <span
              className={
                user.status === 'active'
                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  : 'text-rose-500 font-semibold'
              }
            >
              {user.status === 'active' ? 'Active' : 'Suspended'}
            </span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>{user.verifiedBadge ? 'Verified Seller' : 'Standard Seller'}</span>
          </p>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0D1429] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                tab === t.id
                  ? 'bg-white dark:bg-[#192344] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge && t.badge > 0 ? (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-purple-600 text-white">
                  {t.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Strip — 4 Balanced Columns with Tabular Numerals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Available Balance</p>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatBDT(user.availableBalance)}
          </p>
          <p className="text-[11px] text-slate-400">উত্তোলনের জন্য প্রস্তুত</p>
        </div>
        <div className="glass-card rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Pending Balance</p>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            {formatBDT(user.pendingBalance)}
          </p>
          <p className="text-[11px] text-slate-400">রিভিউধীন সাবমিশন</p>
        </div>
        <div className="glass-card rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Total Earnings</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatBDT(user.totalEarnings)}
          </p>
          <p className="text-[11px] text-slate-400">মোট অনুমোদিত আয়</p>
        </div>
        <div className="glass-card rounded-2xl p-5 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Submissions</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            <span className="text-emerald-500">{user.approvedCount}</span>
            <span className="text-slate-400 mx-1.5 font-normal">/</span>
            <span className="text-rose-500">{user.rejectedCount}</span>
          </p>
          <p className="text-[11px] text-slate-400">Approved / Rejected</p>
        </div>
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            {/* Available Buying Requests Quick List */}
            <div className="glass-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  চলমান Buying Requests
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {categories.filter((c) => c.enabled && c.remainingQuantity > 0).length}টি সক্রিয়
                </span>
              </div>
              {categories.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  বর্তমানে কোনো Buying Request নেই।
                </p>
              ) : (
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                  {categories.slice(0, 5).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onSelectCategory(cat)}
                      className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-lg transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {cat.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          অবশিষ্ট: {cat.remainingQuantity} / {cat.requiredQuantity}টি
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatBDT(cat.unitPrice)}
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Submissions */}
            <div className="glass-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  সাম্প্রতিক সাবমিশন
                </h3>
                <button
                  type="button"
                  onClick={() => setTab('submissions')}
                  className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  সব দেখুন
                </button>
              </div>
              {submissions.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  আপনি এখনো কোনো সাবমিশন দেননি।
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 text-left font-medium">ID</th>
                        <th className="py-2 text-left font-medium">ক্যাটাগরি</th>
                        <th className="py-2 text-right font-medium">মূল্য</th>
                        <th className="py-2 text-left font-medium pl-4">স্ট্যাটাস</th>
                        <th className="py-2 text-right font-medium">চ্যাট</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {submissions.slice(0, 5).map((sub) => (
                        <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-3 font-mono text-xs text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                            {sub.submissionCode}
                          </td>
                          <td className="py-3 max-w-[160px] truncate text-slate-900 dark:text-slate-100">
                            {sub.categoryName}
                          </td>
                          <td className="py-3 text-right font-semibold tabular-nums whitespace-nowrap">
                            {formatBDT(sub.totalAmount)}
                          </td>
                          <td className={`py-3 pl-4 text-xs font-semibold capitalize whitespace-nowrap ${statusText(sub.status)}`}>
                            {sub.status}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => onOpenChat(sub)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              চ্যাট
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Recent Transactions */}
          <div className="glass-card rounded-2xl p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                সাম্প্রতিক লেনদেন
              </h3>
              <button
                type="button"
                onClick={() => setTab('wallet')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                ওয়ালেট
              </button>
            </div>
            {transactions.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                এখনো কোনো লেনদেন হয়নি।
              </p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {transactions.slice(0, 7).map((tx) => (
                  <div key={tx.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {tx.description}
                      </p>
                      <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {formatDateTime(tx.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        tx.type === 'approval_release' || tx.type === 'withdrawal_refund'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : tx.type === 'rejection_reversal' || tx.type === 'withdrawal_hold'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {formatBDT(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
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
                      <p className="text-xs text-rose-500">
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
              <div className="rounded-xl p-4 bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs leading-relaxed flex gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  আপনার একটি Pending Withdrawal রিকোয়েস্ট বর্তমানে অপেক্ষমাণ আছে। সেটি Processing বা Completed হলে নতুন রিকোয়েস্ট দিতে পারবেন।
                </span>
              </div>
            ) : null}

            {(!eligibleSales || !eligibleEarnings) && (
              <div className="rounded-xl p-4 bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 text-xs space-y-1">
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
                <p className="text-xs text-rose-500">কোনো পেমেন্ট মেথড বর্তমানে চালু নেই।</p>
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
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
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
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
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
                  <span className="font-mono font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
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
                <p className="text-xs text-rose-500 font-medium">{wError}</p>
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
            <div className="glass-card rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  উত্তোলনের ইতিহাস (Total Withdrawn: {formatBDT(user.totalWithdrawn)})
                </h3>
                <span className="text-xs text-slate-500 tabular-nums">
                  হোল্ড: {formatBDT(user.pendingWithdrawAmount)}
                </span>
              </div>
              {withdrawals.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">কোনো উত্তোলনের ইতিহাস নেই।</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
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
              )}
            </div>

            <div className="glass-card rounded-2xl p-5 sm:p-6">
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                সম্পূর্ণ ওয়ালেট লেজার
              </h3>
              {transactions.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">কোনো লেনদেন পাওয়া যায়নি।</p>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 max-h-80 overflow-y-auto">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.description}
                        </p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {tx.type} · {formatDateTime(tx.createdAt)}
                        </p>
                      </div>
                      <span className="text-sm font-bold font-mono tabular-nums shrink-0">
                        {formatBDT(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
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

      {/* TAB: PROFILE & LOGIN HISTORY */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleProfileSave} className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              প্রোফাইল ও পেআউট তথ্য
            </h3>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">ইমেইল (যাচাইকৃত)</label>
              <input
                type="email"
                disabled
                value={authEmail}
                className="w-full rounded-xl px-4 py-2.5 text-sm bg-slate-100 dark:bg-[#0D1429] border border-slate-200 dark:border-slate-800 text-slate-500"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">পূর্ণ নাম</label>
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                className="w-full rounded-xl px-4 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">মোবাইল নম্বর</label>
              <input
                type="tel"
                value={pMobile}
                onChange={(e) => setPMobile(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full rounded-xl px-4 py-2.5 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">ডিফল্ট bKash নম্বর</label>
                <input
                  type="tel"
                  value={pBkash}
                  onChange={(e) => setPBkash(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">ডিফল্ট Nagad নম্বর</label>
                <input
                  type="tel"
                  value={pNagad}
                  onChange={(e) => setPNagad(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full rounded-xl px-4 py-2.5 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white min-h-[44px]"
                />
              </div>
            </div>
            {pMessage && (
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">{pMessage}</p>
            )}
            <button
              type="submit"
              disabled={pSaving}
              className="px-6 py-2.5 rounded-xl brand-gradient text-white text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer min-h-[44px]"
            >
              {pSaving ? 'সেভ হচ্ছে...' : 'তথ্য সংরক্ষণ করুন'}
            </button>
          </form>

          <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className="w-5 h-5 text-indigo-400" />
              Login History
            </h3>
            {loginHistory.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">কোনো লগইন ইতিহাস নেই।</p>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 max-h-80 overflow-y-auto">
                {loginHistory.map((item) => (
                  <div key={item.id} className="py-3 space-y-0.5">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatDateTime(item.createdAt)}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{item.userAgent}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
