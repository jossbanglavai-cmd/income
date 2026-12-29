import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  BadgeCheck,
  Bell,
  Check,
  Database,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Package,
  Palette,
  Send,
  Shield,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  AdminLogItem,
  CategoryItem,
  SiteSettings,
  SliderItem,
  SubmissionItem,
  UserPrivate,
  UserProfile,
  WithdrawalItem,
  WithdrawalSettings,
} from '../lib/types';
import {
  approveSubmission,
  broadcastAnnouncement,
  rejectSubmission,
  resolveWithdrawalStatus,
  seedMarketplaceDefaults,
  toggleUserFlag,
} from '../lib/services';
import { formatBDT, formatDateTime, sanitizeUrl } from '../lib/utils';
import { CategoryManager } from './admin/CategoryManager';
import { SettingsManager } from './admin/SettingsManager';

type AdminTab =
  | 'overview'
  | 'submissions'
  | 'withdrawals'
  | 'chats'
  | 'categories'
  | 'users'
  | 'sliders'
  | 'branding'
  | 'payment-settings'
  | 'logs';

interface AdminPanelProps {
  admin: UserProfile;
  siteSettings: SiteSettings;
  withdrawalSettings: WithdrawalSettings;
  categories: CategoryItem[];
  sliders: SliderItem[];
  onOpenChat: (sub: SubmissionItem) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  admin,
  siteSettings,
  withdrawalSettings,
  categories,
  sliders,
  onOpenChat,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionItem[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalItem[]>([]);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);
  const [subFilter, setSubFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [rejectDraft, setRejectDraft] = useState<{ id: string; reason: string } | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [selectedUserPriv, setSelectedUserPriv] = useState<UserPrivate | null>(null);
  const [uploadPreview, setUploadPreview] = useState<{ name: string; dataUrl: string } | null>(null);

  useEffect(() => {
    const uUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setUsers(snap.docs.map((d) => d.data() as UserProfile));
      },
      () => {}
    );
    const uSubs = onSnapshot(
      query(collection(db, 'submissions'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setSubmissions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubmissionItem, 'id'>) }))
        );
      },
      () => {}
    );
    const uW = onSnapshot(
      query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setWithdrawals(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalItem, 'id'>) }))
        );
      },
      () => {}
    );
    const uLogs = onSnapshot(
      query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(60)),
      (snap) => {
        setLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminLogItem, 'id'>) }))
        );
      },
      () => {}
    );

    return () => {
      uUsers();
      uSubs();
      uW();
      uLogs();
    };
  }, []);

  const stats = useMemo(() => {
    const pendingSubs = submissions.filter((s) => s.status === 'pending').length;
    const approvedSubs = submissions.filter((s) => s.status === 'approved').length;
    const rejectedSubs = submissions.filter((s) => s.status === 'rejected').length;
    const totalEarnings = users.reduce((a, u) => a + (u.totalEarnings || 0), 0);
    const pendingW = withdrawals.filter((w) => w.status === 'pending' || w.status === 'processing').length;
    const completedW = withdrawals.filter((w) => w.status === 'completed').length;
    const totalFees = withdrawals
      .filter((w) => w.status === 'completed')
      .reduce((a, w) => a + (w.feeAmount || 0), 0);
    const verifiedUsers = users.filter((u) => u.verifiedBadge).length;
    const unreadChats = submissions.filter((s) => s.hasUnreadAdmin).length;

    return {
      totalUsers: users.length,
      verifiedUsers,
      totalSubs: submissions.length,
      pendingSubs,
      approvedSubs,
      rejectedSubs,
      totalEarnings,
      pendingW,
      completedW,
      totalFees,
      unreadChats,
    };
  }, [users, submissions, withdrawals]);

  const chartData = useMemo(
    () => [
      { label: 'Pending', count: stats.pendingSubs },
      { label: 'Approved', count: stats.approvedSubs },
      { label: 'Rejected', count: stats.rejectedSubs },
      { label: 'Pending WD', count: stats.pendingW },
      { label: 'Done WD', count: stats.completedW },
    ],
    [stats]
  );

  const filteredSubmissions = useMemo(() => {
    if (subFilter === 'all') return submissions;
    return submissions.filter((s) => s.status === subFilter);
  }, [submissions, subFilter]);

  const handleSeed = async () => {
    setActionBusy('seed');
    setFeedback('');
    try {
      await seedMarketplaceDefaults(admin);
      setFeedback('স্টার্টার সেটিংস, ২টি স্লাইডার ও ৪টি Buying Request ক্যাটাগরি সফলভাবে যোগ হয়েছে।');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'সেটআপ ব্যর্থ হয়েছে।');
    } finally {
      setActionBusy(null);
    }
  };

  const handleApprove = async (id: string) => {
    setActionBusy(id);
    setFeedback('');
    try {
      await approveSubmission(admin, id);
      setFeedback('সাবমিশন Approve হয়েছে এবং সেলারের ওয়ালেটে পেমেন্ট যুক্ত হয়েছে।');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Approve করা যায়নি।');
    } finally {
      setActionBusy(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectDraft) return;
    setActionBusy(rejectDraft.id);
    setFeedback('');
    try {
      await rejectSubmission(admin, rejectDraft.id, rejectDraft.reason);
      setFeedback('সাবমিশন Reject হয়েছে এবং রিজার্ভড স্টক ফেরত এসেছে।');
      setRejectDraft(null);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Reject করা যায়নি।');
    } finally {
      setActionBusy(null);
    }
  };

  const handleWithdrawalAction = async (
    wId: string,
    status: 'processing' | 'completed' | 'rejected'
  ) => {
    const note = window.prompt(`${status.toUpperCase()} নোট লিখুন (ঐচ্ছিক):`) || '';
    setActionBusy(wId);
    setFeedback('');
    try {
      await resolveWithdrawalStatus({ admin, withdrawalId: wId, nextStatus: status, adminNote: note });
      setFeedback(`Withdrawal স্ট্যাটাস ${status.toUpperCase()} করা হয়েছে।`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setActionBusy(null);
    }
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMsg.trim()) return;
    setActionBusy('broadcast');
    try {
      await broadcastAnnouncement(admin, annTitle, annMsg);
      setAnnTitle('');
      setAnnMsg('');
      setFeedback('সকল সেলারের কাছে ঘোষণা পাঠানো হয়েছে।');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'ঘোষণা পাঠানো যায়নি।');
    } finally {
      setActionBusy(null);
    }
  };

  const inspectUserPrivate = async (uid: string) => {
    try {
      const snap = await getDoc(doc(db, 'userPrivate', uid));
      if (snap.exists()) {
        setSelectedUserPriv(snap.data() as UserPrivate);
      }
    } catch {
      setFeedback('ইউজারের প্রাইভেট তথ্য লোড করা যায়নি।');
    }
  };

  const openUploadPreview = async (value: string) => {
    if (!value.startsWith('upload:')) return;
    const parts = value.split(':');
    const id = parts[1];
    const name = parts.slice(2).join(':') || 'Attachment';
    try {
      const snap = await getDoc(doc(db, 'uploads', id));
      if (snap.exists()) {
        setUploadPreview({ name, dataUrl: String(snap.data().dataUrl || '') });
      }
    } catch {
      setFeedback('ফাইলটি লোড করা যায়নি।');
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'ওভারভিউ', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'submissions', label: 'সাবমিশন', icon: <Package className="w-4 h-4" />, badge: stats.pendingSubs },
    { id: 'withdrawals', label: 'উইথড্রয়াল', icon: <Wallet className="w-4 h-4" />, badge: stats.pendingW },
    { id: 'chats', label: 'চ্যাট ইনবক্স', icon: <MessageSquare className="w-4 h-4" />, badge: stats.unreadChats },
    { id: 'categories', label: 'ক্যাটাগরি ও ফর্ম', icon: <Layers className="w-4 h-4" /> },
    { id: 'users', label: 'ইউজার ম্যানেজমেন্ট', icon: <Users className="w-4 h-4" /> },
    { id: 'sliders', label: 'স্লাইডার', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'branding', label: 'ব্র্যান্ডিং ও লোগো', icon: <Palette className="w-4 h-4" /> },
    { id: 'payment-settings', label: 'পেমেন্ট ও লিমিট', icon: <Shield className="w-4 h-4" /> },
    { id: 'logs', label: 'ঘোষণা ও লগ', icon: <Bell className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <p className="text-xs font-semibold text-purple-500">Admin Control Console</p>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            মার্কেটপ্লেস অ্যাডমিন প্যানেল
          </h2>
        </div>

        <button
          type="button"
          onClick={handleSeed}
          disabled={actionBusy === 'seed'}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 cursor-pointer min-h-[40px] whitespace-nowrap"
        >
          <Database className="w-4 h-4" />
          {actionBusy === 'seed' ? 'সেটআপ হচ্ছে...' : 'প্রাথমিক ডেটা সেটআপ করুন'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl px-4 py-3 bg-indigo-500/10 border border-indigo-500/25 text-indigo-700 dark:text-indigo-200 text-xs font-semibold flex items-center justify-between">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback('')} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar / Horizontal Nav on mobile */}
        <aside className="w-full lg:w-60 shrink-0 glass-card rounded-2xl p-2 flex lg:flex-col gap-1 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'brand-gradient text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              {item.badge && item.badge > 0 ? (
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-400 text-[#060914]">
                  {item.badge}
                </span>
              ) : null}
            </button>
          ))}
        </aside>

        {/* Main Content */}
        <div className="flex-1 w-full min-w-0 space-y-6">
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-card rounded-2xl p-4 space-y-1">
                  <p className="text-xs text-slate-500">Total / Verified Users</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {stats.totalUsers} <span className="text-sm text-emerald-500">/ {stats.verifiedUsers}</span>
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4 space-y-1">
                  <p className="text-xs text-slate-500">Submissions (P / A / R)</p>
                  <p className="text-2xl font-bold tabular-nums">
                    <span className="text-amber-500">{stats.pendingSubs}</span> /{' '}
                    <span className="text-emerald-500">{stats.approvedSubs}</span> /{' '}
                    <span className="text-rose-500">{stats.rejectedSubs}</span>
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4 space-y-1">
                  <p className="text-xs text-slate-500">Total Seller Earnings</p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatBDT(stats.totalEarnings)}
                  </p>
                </div>
                <div className="glass-card rounded-2xl p-4 space-y-1">
                  <p className="text-xs text-slate-500">Withdrawals (Fees)</p>
                  <p className="text-2xl font-bold tabular-nums">
                    {stats.pendingW} / {stats.completedW}{' '}
                    <span className="text-xs text-indigo-400 font-semibold">({formatBDT(stats.totalFees)})</span>
                  </p>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 sm:p-6">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
                  Marketplace Activity Summary
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0B1124',
                          borderColor: '#334155',
                          borderRadius: '10px',
                          color: '#f8fafc',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="count" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {/* SUBMISSIONS */}
          {tab === 'submissions' && (
            <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-bold">সাবমিশন ম্যানেজমেন্ট ({filteredSubmissions.length})</h3>
                <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0D1429]">
                  {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSubFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                        subFilter === st
                          ? 'bg-white dark:bg-[#1A2444] text-indigo-600 dark:text-white shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredSubmissions.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">কোনো সাবমিশন পাওয়া যায়নি।</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredSubmissions.map((sub) => (
                    <div key={sub.id} className="py-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono font-semibold text-indigo-400">{sub.submissionCode}</span>
                            {' · '}
                            <span>{sub.userName}</span>
                            {' · '}
                            <span className="tabular-nums">{formatDateTime(sub.createdAt)}</span>
                          </p>
                          <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                            {sub.categoryName} × {sub.quantity}টি ·{' '}
                            <span className="text-emerald-500 tabular-nums">{formatBDT(sub.totalAmount)}</span>
                          </p>
                        </div>
                        <span
                          className={`text-xs font-bold capitalize ${
                            sub.status === 'approved'
                              ? 'text-emerald-500'
                              : sub.status === 'rejected'
                              ? 'text-rose-500'
                              : 'text-amber-500'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </div>

                      {/* Form Data Details */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 dark:bg-[#101830] text-xs">
                        {Object.entries(sub.formData || {}).map(([k, v]) => {
                          const str = String(v);
                          const isUpload = str.startsWith('upload:');
                          const isUrl = !isUpload && sanitizeUrl(str).startsWith('http');
                          return (
                            <div key={k} className="truncate">
                              <span className="text-slate-500">{k}: </span>
                              {isUpload ? (
                                <button
                                  type="button"
                                  onClick={() => void openUploadPreview(str)}
                                  className="text-indigo-400 underline cursor-pointer"
                                >
                                  ফাইল দেখুন
                                </button>
                              ) : isUrl ? (
                                <a
                                  href={sanitizeUrl(str)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-indigo-400 underline"
                                >
                                  {str}
                                </a>
                              ) : (
                                <span className="font-medium text-slate-800 dark:text-slate-200">{str}</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {sub.rejectionReason && (
                        <p className="text-xs text-rose-500">কারণ: {sub.rejectionReason}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {sub.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={actionBusy === sub.id}
                              onClick={() => void handleApprove(sub.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={actionBusy === sub.id}
                              onClick={() => setRejectDraft({ id: sub.id, reason: '' })}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenChat(sub)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-500/10 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          সেলারের সাথে চ্যাট
                          {sub.hasUnreadAdmin && (
                            <span className="px-1.5 rounded bg-purple-600 text-white text-[10px]">New</span>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* WITHDRAWALS */}
          {tab === 'withdrawals' && (
            <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h3 className="text-lg font-bold">Withdrawal Requests ({withdrawals.length})</h3>
              {withdrawals.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">কোনো উইথড্রয়াল রিকোয়েস্ট নেই।</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 text-left">ID / Seller</th>
                        <th className="py-2 text-left">Method / Number</th>
                        <th className="py-2 text-right">Req / Fee / Net</th>
                        <th className="py-2 text-left pl-4">Status</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                      {withdrawals.map((w) => (
                        <tr key={w.id}>
                          <td className="py-3">
                            <p className="font-mono text-xs text-indigo-400">{w.withdrawalCode}</p>
                            <p className="text-xs text-slate-500">{w.userName}</p>
                          </td>
                          <td className="py-3">
                            <span className="uppercase font-bold">{w.method}</span> ·{' '}
                            <span className="font-mono">{w.accountNumber}</span>
                          </td>
                          <td className="py-3 text-right font-mono tabular-nums">
                            {formatBDT(w.requestedAmount)} / -{formatBDT(w.feeAmount)} /{' '}
                            <span className="text-emerald-500 font-bold">{formatBDT(w.netAmount)}</span>
                          </td>
                          <td className="py-3 pl-4 font-semibold capitalize">{w.status}</td>
                          <td className="py-3 text-right whitespace-nowrap space-x-1.5">
                            {(w.status === 'pending' || w.status === 'processing') && (
                              <>
                                {w.status === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleWithdrawalAction(w.id, 'processing')}
                                    className="px-2.5 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Processing
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleWithdrawalAction(w.id, 'completed')}
                                  className="px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleWithdrawalAction(w.id, 'rejected')}
                                  className="px-2.5 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* CHAT MANAGEMENT */}
          {tab === 'chats' && (
            <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h3 className="text-lg font-bold">Submission-Linked Chat Conversations</h3>
              {submissions.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">কোনো কথোপকথন এখনো শুরু হয়নি।</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {submissions.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => onOpenChat(sub)}
                      className="w-full py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-xl transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{sub.userName}</span>
                          <span className="font-mono text-xs text-indigo-400">{sub.submissionCode}</span>
                          {sub.hasUnreadAdmin && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-600 text-white">
                              অপঠিত
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {sub.categoryName} · {sub.status} · {formatBDT(sub.totalAmount)}
                        </p>
                      </div>
                      <MessageSquare className="w-4 h-4 text-indigo-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CATEGORIES & FORM BUILDER */}
          {tab === 'categories' && <CategoryManager admin={admin} categories={categories} />}

          {/* USERS */}
          {tab === 'users' && (
            <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
              <h3 className="text-lg font-bold">ইউজার ম্যানেজমেন্ট ({users.length})</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm">
                  <thead>
                    <tr className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2 text-left">নাম</th>
                      <th className="py-2 text-right">Balance / Earnings</th>
                      <th className="py-2 text-left pl-4">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {users.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-3">
                          <div className="flex items-center gap-1.5 font-semibold">
                            <span>{u.displayName}</span>
                            {u.verifiedBadge && <BadgeCheck className="w-4 h-4 text-emerald-500" />}
                          </div>
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums">
                          {formatBDT(u.availableBalance)} / {formatBDT(u.totalEarnings)}
                        </td>
                        <td className="py-3 pl-4 capitalize font-semibold">{u.status}</td>
                        <td className="py-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleUserFlag(admin, u.uid, u.displayName, {
                                verifiedBadge: !u.verifiedBadge,
                              })
                            }
                            className="text-xs text-indigo-500 hover:underline cursor-pointer"
                          >
                            {u.verifiedBadge ? 'Unverify' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void toggleUserFlag(admin, u.uid, u.displayName, {
                                status: u.status === 'active' ? 'suspended' : 'active',
                              })
                            }
                            className="text-xs text-amber-500 hover:underline cursor-pointer"
                          >
                            {u.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void inspectUserPrivate(u.uid)}
                            className="text-xs text-slate-400 hover:underline cursor-pointer"
                          >
                            Details
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {selectedUserPriv && (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <p>Email: <span className="font-mono">{selectedUserPriv.email}</span></p>
                    <p>Mobile: <span className="font-mono">{selectedUserPriv.mobile || '—'}</span></p>
                    <p>bKash: <span className="font-mono">{selectedUserPriv.preferredBkash || '—'}</span> · Nagad: <span className="font-mono">{selectedUserPriv.preferredNagad || '—'}</span></p>
                  </div>
                  <button type="button" onClick={() => setSelectedUserPriv(null)} className="text-slate-400 cursor-pointer">
                    বন্ধ করুন
                  </button>
                </div>
              )}
            </div>
          )}

          {/* SLIDERS, BRANDING, PAYMENT SETTINGS */}
          {tab === 'sliders' && (
            <SettingsManager
              mode="sliders"
              admin={admin}
              siteSettings={siteSettings}
              withdrawalSettings={withdrawalSettings}
              sliders={sliders}
            />
          )}
          {tab === 'branding' && (
            <SettingsManager
              mode="branding"
              admin={admin}
              siteSettings={siteSettings}
              withdrawalSettings={withdrawalSettings}
              sliders={sliders}
            />
          )}
          {tab === 'payment-settings' && (
            <SettingsManager
              mode="withdrawals"
              admin={admin}
              siteSettings={siteSettings}
              withdrawalSettings={withdrawalSettings}
              sliders={sliders}
            />
          )}

          {/* LOGS & BROADCAST */}
          {tab === 'logs' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form onSubmit={handleBroadcast} className="glass-card rounded-2xl p-5 sm:p-6 space-y-4">
                <h3 className="text-base font-bold">Admin Announcement Broadcast</h3>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="ঘোষণার শিরোনাম"
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
                <textarea
                  rows={3}
                  required
                  value={annMsg}
                  onChange={(e) => setAnnMsg(e.target.value)}
                  placeholder="সকল সেলারের জন্য বার্তা..."
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
                <button
                  type="submit"
                  disabled={actionBusy === 'broadcast'}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl brand-gradient text-white text-sm font-semibold cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  ঘোষণা পাঠান
                </button>
              </form>

              <div className="glass-card rounded-2xl p-5 sm:p-6 space-y-3">
                <h3 className="text-base font-bold">Admin Activity Logs</h3>
                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70 max-h-80 overflow-y-auto">
                  {logs.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">কোনো লগ নেই।</p>
                  ) : (
                    logs.map((l) => (
                      <div key={l.id} className="py-2.5 space-y-0.5 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          {l.action} <span className="font-normal text-slate-500">· {l.adminName}</span>
                        </p>
                        <p className="text-slate-500">{l.details}</p>
                        <p className="text-[11px] text-slate-400 tabular-nums">
                          {formatDateTime(l.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reject Reason Modal */}
      {rejectDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
          <div className="w-full max-w-md glass-card rounded-2xl p-6 space-y-4">
            <h4 className="text-base font-bold">সাবমিশন প্রত্যাখ্যানের কারণ</h4>
            <textarea
              rows={3}
              value={rejectDraft.reason}
              onChange={(e) => setRejectDraft({ ...rejectDraft, reason: e.target.value })}
              placeholder="সেলারকে কারণ জানিয়ে দিন..."
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectDraft(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReject()}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Attachment Preview Modal */}
      {uploadPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="max-w-lg w-full glass-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold truncate">{uploadPreview.name}</p>
              <button type="button" onClick={() => setUploadPreview(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {uploadPreview.dataUrl.startsWith('data:image/') && (
              <img
                src={uploadPreview.dataUrl}
                alt={uploadPreview.name}
                className="w-full max-h-96 object-contain rounded-xl bg-black/30"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
