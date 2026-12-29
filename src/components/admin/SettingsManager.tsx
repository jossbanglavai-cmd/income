import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3 } from 'lucide-react';
import {
  FeeType,
  SiteSettings,
  SliderItem,
  UserProfile,
  WithdrawalSettings,
} from '../../lib/types';
import {
  deleteSlider,
  saveSiteSettings,
  saveSlider,
  saveWithdrawalSettings,
} from '../../lib/services';
import { CURATED_ASSETS } from '../../lib/defaults';
import { SafeImage } from '../SafeImage';

interface SettingsManagerProps {
  mode: 'branding' | 'sliders' | 'withdrawals';
  admin: UserProfile;
  siteSettings: SiteSettings;
  withdrawalSettings: WithdrawalSettings;
  sliders: SliderItem[];
}

export const SettingsManager: React.FC<SettingsManagerProps> = ({
  mode,
  admin,
  siteSettings,
  withdrawalSettings,
  sliders,
}) => {
  const [site, setSite] = useState<SiteSettings>(siteSettings);
  const [wSet, setWSet] = useState<WithdrawalSettings>(withdrawalSettings);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  // Slider form state
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [slideDraft, setSlideDraft] = useState<Omit<SliderItem, 'id' | 'createdAt' | 'updatedAt'>>({
    title: '',
    subtitle: '',
    imageUrl: CURATED_ASSETS[0].url,
    buttonText: 'Buying Requests দেখুন',
    buttonUrl: '#buying-requests',
    enabled: true,
    order: sliders.length + 1,
  });

  useEffect(() => {
    setSite(siteSettings);
  }, [siteSettings]);

  useEffect(() => {
    setWSet(withdrawalSettings);
  }, [withdrawalSettings]);

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      await saveSiteSettings(admin, site);
      setNotice('ওয়েবসাইট ব্র্যান্ডিং ও লোগো সেটিংস সংরক্ষিত হয়েছে।');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'সংরক্ষণ ব্যর্থ হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      await saveWithdrawalSettings(admin, wSet);
      setNotice('পেমেন্ট ও উইথড্রয়াল লিমিট সেটিংস আপডেট হয়েছে।');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'সংরক্ষণ ব্যর্থ হয়েছে।');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSlide = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      await saveSlider(admin, slideDraft, editingSlideId || undefined);
      setNotice(editingSlideId ? 'স্লাইডার আপডেট হয়েছে।' : 'নতুন স্লাইডার যোগ হয়েছে।');
      setEditingSlideId(null);
      setSlideDraft({
        title: '',
        subtitle: '',
        imageUrl: CURATED_ASSETS[0].url,
        buttonText: 'Buying Requests দেখুন',
        buttonUrl: '#buying-requests',
        enabled: true,
        order: sliders.length + 2,
      });
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'স্লাইডার সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
          {notice}
        </div>
      )}

      {mode === 'branding' && (
        <form onSubmit={handleSaveBranding} className="glass-card rounded-2xl p-6 space-y-4">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Logo ও Branding Management
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Website Name</label>
              <input
                type="text"
                required
                value={site.websiteName}
                onChange={(e) => setSite({ ...site, websiteName: e.target.value })}
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Tagline</label>
              <input
                type="text"
                value={site.tagline || ''}
                onChange={(e) => setSite({ ...site, tagline: e.target.value })}
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Header Logo URL</label>
              <input
                type="text"
                value={site.headerLogoUrl || ''}
                onChange={(e) => setSite({ ...site, headerLogoUrl: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Login Page Logo URL</label>
              <input
                type="text"
                value={site.loginLogoUrl || ''}
                onChange={(e) => setSite({ ...site, loginLogoUrl: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Favicon URL</label>
              <input
                type="text"
                value={site.faviconUrl || ''}
                onChange={(e) => setSite({ ...site, faviconUrl: e.target.value })}
                placeholder="https://..."
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Homepage Announcement Notice</label>
              <input
                type="text"
                value={site.announcement || ''}
                onChange={(e) => setSite({ ...site, announcement: e.target.value })}
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl brand-gradient text-white text-sm font-bold hover:opacity-95 cursor-pointer"
          >
            {saving ? 'সেভ হচ্ছে...' : 'ব্র্যান্ডিং সেভ করুন'}
          </button>
        </form>
      )}

      {mode === 'sliders' && (
        <div className="space-y-6">
          <form onSubmit={handleSaveSlide} className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {editingSlideId ? 'স্লাইডার এডিট করুন' : 'নতুন Homepage Slider যোগ করুন'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Slider Title *</label>
                <input
                  type="text"
                  required
                  value={slideDraft.title}
                  onChange={(e) => setSlideDraft({ ...slideDraft, title: e.target.value })}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Image URL *</label>
                <input
                  type="text"
                  required
                  value={slideDraft.imageUrl}
                  onChange={(e) => setSlideDraft({ ...slideDraft, imageUrl: e.target.value })}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
                <div className="flex flex-wrap gap-1 pt-1">
                  {CURATED_ASSETS.map((a) => (
                    <button
                      key={a.url}
                      type="button"
                      onClick={() => setSlideDraft({ ...slideDraft, imageUrl: a.url })}
                      className={`text-[11px] px-2 py-0.5 rounded border cursor-pointer ${
                        slideDraft.imageUrl === a.url
                          ? 'border-purple-500 text-purple-400'
                          : 'border-slate-300 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1 md:col-span-2">
                <label className="text-xs font-semibold text-slate-500">Subtitle</label>
                <input
                  type="text"
                  value={slideDraft.subtitle || ''}
                  onChange={(e) => setSlideDraft({ ...slideDraft, subtitle: e.target.value })}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Button Text</label>
                <input
                  type="text"
                  value={slideDraft.buttonText || ''}
                  onChange={(e) => setSlideDraft({ ...slideDraft, buttonText: e.target.value })}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-500">Button URL</label>
                <input
                  type="text"
                  value={slideDraft.buttonUrl || ''}
                  onChange={(e) => setSlideDraft({ ...slideDraft, buttonUrl: e.target.value })}
                  className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div className="flex items-center gap-4">
                <div className="space-y-1 w-24">
                  <label className="text-xs font-semibold text-slate-500">Order</label>
                  <input
                    type="number"
                    min={0}
                    value={slideDraft.order}
                    onChange={(e) => setSlideDraft({ ...slideDraft, order: Number(e.target.value) })}
                    className="w-full rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-sm font-semibold mt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={slideDraft.enabled}
                    onChange={(e) => setSlideDraft({ ...slideDraft, enabled: e.target.checked })}
                    className="accent-purple-600"
                  />
                  সক্রিয় (Enabled)
                </label>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl brand-gradient text-white text-sm font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingSlideId ? 'আপডেট করুন' : 'স্লাইডার যোগ করুন'}
              </button>
              {editingSlideId && (
                <button
                  type="button"
                  onClick={() => setEditingSlideId(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm cursor-pointer"
                >
                  বাতিল
                </button>
              )}
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sliders.map((s) => (
              <div key={s.id} className="glass-card rounded-2xl overflow-hidden flex flex-col">
                <div className="h-36 w-full relative">
                  <SafeImage src={s.imageUrl} alt={s.title} className="w-full h-full object-cover" />
                </div>
                <div className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{s.title}</p>
                    <p className="text-xs text-slate-500">
                      Order {s.order} · {s.enabled ? 'Enabled' : 'Disabled'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSlideId(s.id);
                        setSlideDraft({
                          title: s.title,
                          subtitle: s.subtitle || '',
                          imageUrl: s.imageUrl,
                          buttonText: s.buttonText || '',
                          buttonUrl: s.buttonUrl || '',
                          enabled: s.enabled,
                          order: s.order,
                        });
                      }}
                      className="p-2 rounded-lg text-indigo-500 hover:bg-indigo-500/10 cursor-pointer"
                      aria-label="Edit slider"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSlider(s.id)}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Delete slider"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'withdrawals' && (
        <form onSubmit={handleSaveWithdrawal} className="glass-card rounded-2xl p-6 space-y-6">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              bKash, Nagad ও Advanced Withdrawal Limit Settings
            </h3>
            <p className="text-xs text-slate-500">
              মাসিক উত্তোলনের কোনো সীমা নেই। Fee 0 হলে কোনো চার্জ কাটা হবে না।
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Min Withdrawal (BDT)</label>
              <input
                type="number"
                min={0}
                value={wSet.minAmount}
                onChange={(e) => setWSet({ ...wSet, minAmount: Number(e.target.value) })}
                className="w-full rounded-xl px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Max Withdrawal (BDT)</label>
              <input
                type="number"
                min={0}
                value={wSet.maxAmount}
                onChange={(e) => setWSet({ ...wSet, maxAmount: Number(e.target.value) })}
                className="w-full rounded-xl px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Daily Max Withdrawal (BDT)</label>
              <input
                type="number"
                min={0}
                value={wSet.dailyMaxAmount}
                onChange={(e) => setWSet({ ...wSet, dailyMaxAmount: Number(e.target.value) })}
                className="w-full rounded-xl px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Min Approved Sales Required</label>
              <input
                type="number"
                min={0}
                value={wSet.minApprovedSales}
                onChange={(e) => setWSet({ ...wSet, minApprovedSales: Number(e.target.value) })}
                className="w-full rounded-xl px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Min Earnings Required (BDT)</label>
              <input
                type="number"
                min={0}
                value={wSet.minEarningsRequired}
                onChange={(e) => setWSet({ ...wSet, minEarningsRequired: Number(e.target.value) })}
                className="w-full rounded-xl px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Processing Time</label>
              <input
                type="text"
                value={wSet.processingTime}
                onChange={(e) => setWSet({ ...wSet, processingTime: e.target.value })}
                className="w-full rounded-xl px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Global Fee Type</label>
              <select
                value={wSet.globalFeeType}
                onChange={(e) => setWSet({ ...wSet, globalFeeType: e.target.value as FeeType })}
                className="w-full rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              >
                <option value="fixed">Fixed Amount</option>
                <option value="percentage">Percentage (%)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Global Fee Value (0 = Free)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={wSet.globalFeeValue}
                onChange={(e) => setWSet({ ...wSet, globalFeeValue: Number(e.target.value) })}
                className="w-full rounded-xl px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
            {/* bKash */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-[#E2136E]">bKash Configuration</h4>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wSet.bkashEnabled}
                    onChange={(e) => setWSet({ ...wSet, bkashEnabled: e.target.checked })}
                    className="accent-[#E2136E]"
                  />
                  Enabled
                </label>
              </div>
              <input
                type="text"
                value={wSet.bkashName}
                onChange={(e) => setWSet({ ...wSet, bkashName: e.target.value })}
                placeholder="Method Name"
                className="w-full rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={wSet.bkashLogoUrl || ''}
                onChange={(e) => setWSet({ ...wSet, bkashLogoUrl: e.target.value })}
                placeholder="bKash Logo URL (ঐচ্ছিক)"
                className="w-full rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={wSet.bkashFeeType}
                  onChange={(e) => setWSet({ ...wSet, bkashFeeType: e.target.value as FeeType })}
                  className="rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                >
                  <option value="fixed">Fixed</option>
                  <option value="percentage">Percentage</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={wSet.bkashFeeValue}
                  onChange={(e) => setWSet({ ...wSet, bkashFeeValue: Number(e.target.value) })}
                  placeholder="Fee"
                  className="rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
              </div>
              <textarea
                rows={2}
                value={wSet.bkashInstructions || ''}
                onChange={(e) => setWSet({ ...wSet, bkashInstructions: e.target.value })}
                placeholder="Payment Instructions"
                className="w-full rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>

            {/* Nagad */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm text-[#F7941D]">Nagad Configuration</h4>
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wSet.nagadEnabled}
                    onChange={(e) => setWSet({ ...wSet, nagadEnabled: e.target.checked })}
                    className="accent-[#F7941D]"
                  />
                  Enabled
                </label>
              </div>
              <input
                type="text"
                value={wSet.nagadName}
                onChange={(e) => setWSet({ ...wSet, nagadName: e.target.value })}
                placeholder="Method Name"
                className="w-full rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
              <input
                type="text"
                value={wSet.nagadLogoUrl || ''}
                onChange={(e) => setWSet({ ...wSet, nagadLogoUrl: e.target.value })}
                placeholder="Nagad Logo URL (ঐচ্ছিক)"
                className="w-full rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={wSet.nagadFeeType}
                  onChange={(e) => setWSet({ ...wSet, nagadFeeType: e.target.value as FeeType })}
                  className="rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                >
                  <option value="fixed">Fixed</option>
                  <option value="percentage">Percentage</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={wSet.nagadFeeValue}
                  onChange={(e) => setWSet({ ...wSet, nagadFeeValue: Number(e.target.value) })}
                  placeholder="Fee"
                  className="rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
                />
              </div>
              <textarea
                rows={2}
                value={wSet.nagadInstructions || ''}
                onChange={(e) => setWSet({ ...wSet, nagadInstructions: e.target.value })}
                placeholder="Payment Instructions"
                className="w-full rounded-xl px-3 py-2 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl brand-gradient text-white text-sm font-bold hover:opacity-95 cursor-pointer"
          >
            {saving ? 'সেভ হচ্ছে...' : 'পেমেন্ট ও লিমিট সেভ করুন'}
          </button>
        </form>
      )}
    </div>
  );
};
