import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { CategoryItem, DynamicFormField, FormFieldType, UserProfile } from '../../lib/types';
import { deleteCategory, saveCategory } from '../../lib/services';
import { CURATED_ASSETS } from '../../lib/defaults';
import { formatBDT } from '../../lib/utils';
import { SafeImage } from '../SafeImage';

interface CategoryManagerProps {
  admin: UserProfile;
  categories: CategoryItem[];
}

const emptyDraft = (): Omit<CategoryItem, 'id' | 'createdAt' | 'updatedAt'> => ({
  name: '',
  description: '',
  imageUrl: CURATED_ASSETS[2].url,
  unitPrice: 500,
  requiredQuantity: 20,
  approvedQuantity: 0,
  reservedQuantity: 0,
  remainingQuantity: 20,
  minQuantity: 1,
  maxQuantity: 5,
  criteriaDescription: '',
  enabled: true,
  order: 1,
  formFields: [
    { id: 'asset_url', label: 'Asset / Profile URL', description: 'ডেলিভারি বা প্রোফাইল লিংক', type: 'url', required: true, order: 1 },
    { id: 'notes', label: 'Additional Notes', description: 'প্রয়োজনীয় বিবরণ লিখুন', type: 'text', required: false, order: 2 },
  ],
});

export const CategoryManager: React.FC<CategoryManagerProps> = ({ admin, categories }) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const openNew = () => {
    setEditingId(null);
    setDraft({ ...emptyDraft(), order: categories.length + 1 });
    setShowForm(true);
    setMsg('');
  };

  const openEdit = (cat: CategoryItem) => {
    setEditingId(cat.id);
    setDraft({
      name: cat.name,
      description: cat.description || '',
      imageUrl: cat.imageUrl || '',
      unitPrice: cat.unitPrice,
      requiredQuantity: cat.requiredQuantity,
      approvedQuantity: cat.approvedQuantity,
      reservedQuantity: cat.reservedQuantity,
      remainingQuantity: cat.remainingQuantity,
      minQuantity: cat.minQuantity,
      maxQuantity: cat.maxQuantity,
      criteriaDescription: cat.criteriaDescription || '',
      enabled: cat.enabled,
      order: cat.order,
      formFields: [...(cat.formFields || [])].sort((a, b) => a.order - b.order),
    });
    setShowForm(true);
    setMsg('');
  };

  const addField = () => {
    const nextOrder = draft.formFields.length + 1;
    const newField: DynamicFormField = {
      id: `field_${Date.now().toString(36)}`,
      label: `Custom Field ${nextOrder}`,
      description: '',
      type: 'text',
      required: true,
      order: nextOrder,
    };
    setDraft((prev) => ({ ...prev, formFields: [...prev.formFields, newField] }));
  };

  const updateField = (idx: number, patch: Partial<DynamicFormField>) => {
    setDraft((prev) => {
      const next = [...prev.formFields];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, formFields: next };
    });
  };

  const removeField = (idx: number) => {
    setDraft((prev) => {
      const next = prev.formFields
        .filter((_, i) => i !== idx)
        .map((f, i) => ({ ...f, order: i + 1 }));
      return { ...prev, formFields: next };
    });
  };

  const moveField = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.formFields.length) return prev;
      const next = [...prev.formFields];
      const temp = next[idx];
      next[idx] = next[target];
      next[target] = temp;
      return { ...prev, formFields: next.map((f, i) => ({ ...f, order: i + 1 })) };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    setSaving(true);
    setMsg('');
    try {
      await saveCategory(
        admin,
        {
          ...draft,
          remainingQuantity: editingId ? draft.remainingQuantity : draft.requiredQuantity,
        },
        editingId || undefined
      );
      setMsg(editingId ? 'ক্যাটাগরি আপডেট হয়েছে।' : 'নতুন ক্যাটাগরি তৈরি হয়েছে।');
      setShowForm(false);
      setEditingId(null);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Category, Stock ও Dynamic Form Builder
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            নতুন ক্যাটাগরি, স্টক লিমিট, ক্রাইটেরিয়া ও কাস্টম সাবমিশন ফর্ম তৈরি ও পরিবর্তন করুন।
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl brand-gradient text-white text-xs font-semibold hover:opacity-95 cursor-pointer min-h-[42px]"
        >
          <Plus className="w-4 h-4" />
          নতুন ক্যাটাগরি
        </button>
      </div>

      {msg && (
        <div className="rounded-xl px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
          {msg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSave} className="glass-card rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              {editingId ? 'ক্যাটাগরি এডিট করুন' : 'নতুন Buying Request ক্যাটাগরি'}
            </h4>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">ক্যাটাগরির নাম *</label>
              <input
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="যেমন: Telegram Channels / Design Packs"
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">ছবির URL (বা নিচে থেকে বেছে নিন)</label>
              <input
                type="text"
                value={draft.imageUrl || ''}
                onChange={(e) => setDraft({ ...draft, imageUrl: e.target.value })}
                placeholder="https://... বা /src/assets/images/..."
                className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {CURATED_ASSETS.map((a) => (
                  <button
                    key={a.url}
                    type="button"
                    onClick={() => setDraft({ ...draft, imageUrl: a.url })}
                    className={`text-[11px] px-2 py-1 rounded border cursor-pointer ${
                      draft.imageUrl === a.url
                        ? 'border-purple-500 bg-purple-500/15 text-purple-400'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">সংক্ষিপ্ত বিবরণ</label>
            <textarea
              rows={2}
              value={draft.description || ''}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">দর (BDT)</label>
              <input
                type="number"
                required
                min={1}
                value={draft.unitPrice}
                onChange={(e) => setDraft({ ...draft, unitPrice: Number(e.target.value) })}
                className="w-full rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">মোট প্রয়োজন</label>
              <input
                type="number"
                required
                min={0}
                value={draft.requiredQuantity}
                onChange={(e) => setDraft({ ...draft, requiredQuantity: Number(e.target.value) })}
                className="w-full rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">অবশিষ্ট স্টক</label>
              <input
                type="number"
                required
                min={0}
                disabled={!editingId}
                value={editingId ? draft.remainingQuantity : draft.requiredQuantity}
                onChange={(e) => setDraft({ ...draft, remainingQuantity: Number(e.target.value) })}
                className="w-full rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 disabled:opacity-60"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Min Qty</label>
              <input
                type="number"
                required
                min={1}
                value={draft.minQuantity}
                onChange={(e) => setDraft({ ...draft, minQuantity: Number(e.target.value) })}
                className="w-full rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Max Qty</label>
              <input
                type="number"
                required
                min={1}
                value={draft.maxQuantity}
                onChange={(e) => setDraft({ ...draft, maxQuantity: Number(e.target.value) })}
                className="w-full rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-500">Order</label>
              <input
                type="number"
                min={0}
                value={draft.order}
                onChange={(e) => setDraft({ ...draft, order: Number(e.target.value) })}
                className="w-full rounded-xl px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Submission Criteria Description (User প্রথমে এটাই দেখবে)
            </label>
            <textarea
              rows={3}
              value={draft.criteriaDescription || ''}
              onChange={(e) => setDraft({ ...draft, criteriaDescription: e.target.value })}
              placeholder="শর্তাবলী ও অনুমোদনের নিয়মাবলী লিখুন..."
              className="w-full rounded-xl px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              className="w-4 h-4 accent-purple-600"
            />
            ক্যাটাগরি চালু (Enabled) রাখুন
          </label>

          {/* Dynamic Submission Form Builder */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h5 className="text-sm font-bold text-slate-900 dark:text-white">
                Dynamic Submission Form Builder ({draft.formFields.length} ফিল্ড)
              </h5>
              <button
                type="button"
                onClick={addField}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-500/40 text-indigo-600 dark:text-indigo-400 text-xs font-semibold hover:bg-indigo-500/10 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                ফিল্ড যোগ করুন
              </button>
            </div>

            <div className="space-y-3">
              {draft.formFields.map((f, idx) => (
                <div
                  key={f.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                >
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      required
                      value={f.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      placeholder="Field Name"
                      className="w-full rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1124] border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      value={f.description || ''}
                      onChange={(e) => updateField(idx, { description: e.target.value })}
                      placeholder="Field Description"
                      className="w-full rounded-lg px-2.5 py-1.5 text-xs bg-white dark:bg-[#0B1124] border border-slate-200 dark:border-slate-700"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <select
                      value={f.type}
                      onChange={(e) => updateField(idx, { type: e.target.value as FormFieldType })}
                      className="w-full rounded-lg px-2 py-1.5 text-xs bg-white dark:bg-[#0B1124] border border-slate-200 dark:border-slate-700"
                    >
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="url">URL</option>
                      <option value="file">File Upload</option>
                    </select>
                  </div>
                  <div className="md:col-span-2 flex items-center gap-1.5">
                    <label className="text-xs flex items-center gap-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={(e) => updateField(idx, { required: e.target.checked })}
                        className="accent-purple-600"
                      />
                      Required
                    </label>
                  </div>
                  <div className="md:col-span-2 flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => moveField(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                      aria-label="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveField(idx, 1)}
                      disabled={idx === draft.formFields.length - 1}
                      className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                      aria-label="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeField(idx)}
                      className="p-1.5 rounded text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Remove field"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl brand-gradient text-white text-sm font-bold hover:opacity-95 cursor-pointer"
            >
              {saving ? 'সেভ হচ্ছে...' : 'ফর্ম ও ক্যাটাগরি সংরক্ষণ করুন'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
            >
              বাতিল
            </button>
          </div>
        </form>
      )}

      {/* Existing Categories Table */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {categories.map((cat) => (
          <div key={cat.id} className="glass-card rounded-2xl p-4 flex gap-4">
            <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-800">
              <SafeImage src={cat.imageUrl} alt={cat.name} className="w-full h-full object-cover" />
            </div>
            <div className="flex-1 min-w-0 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {cat.name}
                  </h4>
                  <span
                    className={`text-[11px] font-semibold ${
                      cat.enabled ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {cat.enabled ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-bold tabular-nums mt-0.5">
                  {formatBDT(cat.unitPrice)} / unit
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                  Req: {cat.requiredQuantity} · App: {cat.approvedQuantity} · Res: {cat.reservedQuantity} · Rem: {cat.remainingQuantity}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => openEdit(cat)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  এডিট / ফর্ম
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`"${cat.name}" মুছে ফেলবেন?`)) {
                      void deleteCategory(admin, cat.id, cat.name);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-500 hover:underline cursor-pointer ml-3"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ডিলিট
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
