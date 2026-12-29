import React, { useMemo, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import {
  CheckCircle2,
  MessageSquare,
  Minus,
  Plus,
  Upload,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { CategoryItem, SubmissionItem, UserProfile } from '../lib/types';
import { submitAssetListing } from '../lib/services';
import { compressImageToDataUrl, formatBDT, sanitizeUrl } from '../lib/utils';
import { db } from '../lib/firebase';
import { SafeImage } from './SafeImage';

interface SubmissionModalProps {
  category: CategoryItem | null;
  currentUser: UserProfile | null;
  onRequireLogin: () => void;
  onClose: () => void;
  onOpenChat: (submission: SubmissionItem) => void;
}

export const SubmissionModal: React.FC<SubmissionModalProps> = ({
  category,
  currentUser,
  onRequireLogin,
  onClose,
  onOpenChat,
}) => {
  const [quantity, setQuantity] = useState(category?.minQuantity || 1);
  const [values, setValues] = useState<Record<string, string | number>>({});
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRecord, setSubmittedRecord] = useState<SubmissionItem | null>(null);

  const sortedFields = useMemo(() => {
    if (!category?.formFields) return [];
    return [...category.formFields].sort((a, b) => a.order - b.order);
  }, [category]);

  if (!category) return null;

  const outOfStock = !category.enabled || category.remainingQuantity <= 0;
  const maxAllowed = Math.max(
    category.minQuantity,
    Math.min(category.maxQuantity, category.remainingQuantity)
  );
  const safeQty = Math.max(category.minQuantity, Math.min(maxAllowed, quantity));
  const totalPayout = safeQty * category.unitPrice;

  const handleFilePick = async (fieldId: string, file: File | undefined) => {
    if (!file) return;
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    setUploadingField(fieldId);
    setError('');
    try {
      const { dataUrl, mimeType } = await compressImageToDataUrl(file);
      const docRef = await addDoc(collection(db, 'uploads'), {
        ownerId: currentUser.uid,
        fileName: file.name.slice(0, 120),
        mimeType,
        dataUrl,
        createdAt: serverTimestamp(),
      });
      setValues((prev) => ({
        ...prev,
        [fieldId]: `upload:${docRef.id}:${file.name.slice(0, 60)}`,
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'ফাইল আপলোড করা যায়নি। অনুগ্রহ করে ছোট ছবি দিন।'
      );
    } finally {
      setUploadingField(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireLogin();
      return;
    }
    if (outOfStock) {
      setError('স্টক শেষ হয়ে গেছে। সাবমিশন বর্তমানে বন্ধ রয়েছে।');
      return;
    }

    // Validate required fields
    for (const f of sortedFields) {
      const val = values[f.id];
      if (f.required && (val === undefined || String(val).trim() === '')) {
        setError(`"${f.label}" ঘরটি পূরণ করা আবশ্যক।`);
        return;
      }
      if (f.type === 'url' && val && !sanitizeUrl(String(val))) {
        setError(`"${f.label}" ঘরে একটি বৈধ https:// URL লিখুন।`);
        return;
      }
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await submitAssetListing({
        user: currentUser,
        categoryId: category.id,
        quantity: safeQty,
        formData: values,
      });
      setSubmittedRecord({
        id: res.id,
        submissionCode: res.submissionCode,
        userId: currentUser.uid,
        userName: currentUser.displayName,
        categoryId: category.id,
        categoryName: category.name,
        quantity: safeQty,
        unitPrice: category.unitPrice,
        totalAmount: totalPayout,
        status: 'pending',
        rejectionReason: '',
        formData: values,
        hasUnreadAdmin: true,
        hasUnreadUser: false,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সাবমিশন জমা দেওয়া যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={category.name}
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0B1124] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0">
            <p className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold">
              Buying Request
            </p>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white truncate">
              {category.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {submittedRecord ? (
            /* Exact Requirement #9 State — Submit button removed, exact message + chat button below */
            <div className="py-10 px-4 text-center space-y-6">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-500 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-2">
                <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
                  আপনার কাছে জমা দেওয়া হয়েছে
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Submission ID:{' '}
                  <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                    {submittedRecord.submissionCode}
                  </span>{' '}
                  · {submittedRecord.quantity}টি ·{' '}
                  <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    {formatBDT(submittedRecord.totalAmount)}
                  </span>{' '}
                  (Pending)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto pt-1">
                  অ্যাডমিন যাচাই করে অ্যাপ্রুভ করলে নির্ধারিত আয় আপনার ওয়ালেটের Available Balance-এ যুক্ত হবে।
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenChat(submittedRecord)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl brand-gradient text-white text-sm font-bold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer min-h-[48px] soft-glow"
                >
                  <MessageSquare className="w-4 h-4" />
                  অ্যাডমিনের সাথে চ্যাট
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-6 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer min-h-[48px]"
                >
                  বন্ধ করুন
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Category Header Preview + Smart Stock Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 items-stretch">
                <div className="sm:col-span-2 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                  <SafeImage
                    src={category.imageUrl}
                    alt={category.name}
                    fallbackLabel={category.name}
                    className="w-full h-36 sm:h-full object-cover"
                  />
                </div>
                <div className="sm:col-span-3 flex flex-col justify-between gap-4">
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {category.description}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">দর (প্রতিটি)</p>
                      <p className="font-bold text-base text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatBDT(category.unitPrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">মোট প্রয়োজন</p>
                      <p className="font-bold text-base text-slate-900 dark:text-white tabular-nums">
                        {category.requiredQuantity}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">রিজার্ভড</p>
                      <p className="font-bold text-base text-amber-600 dark:text-amber-400 tabular-nums">
                        {category.reservedQuantity}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 dark:text-slate-400">অবশিষ্ট স্টক</p>
                      <p
                        className={`font-bold text-base tabular-nums ${
                          outOfStock ? 'text-rose-500' : 'text-indigo-600 dark:text-indigo-400'
                        }`}
                      >
                        {category.remainingQuantity}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Criteria Description shown FIRST before form inputs */}
              {category.criteriaDescription && (
                <div className="rounded-xl p-4 bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-500/25 space-y-2">
                  <h3 className="text-sm font-bold text-indigo-900 dark:text-indigo-200">
                    Submission Criteria & শর্তাবলী
                  </h3>
                  <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                    {category.criteriaDescription}
                  </div>
                </div>
              )}

              {outOfStock ? (
                <div className="rounded-xl p-5 bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-300 flex items-center gap-3 text-sm font-medium">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>এই ক্যাটাগরির স্টক শেষ হয়ে গেছে অথবা বর্তমানে বন্ধ আছে।</span>
                </div>
              ) : (
                <form id="dynamic-submission-form" onSubmit={handleSubmit} className="space-y-5">
                  {/* Quantity Selector */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="text-sm font-semibold text-slate-900 dark:text-white block">
                        জমার পরিমাণ (Quantity)
                      </label>
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        সর্বনিম্ন {category.minQuantity} · সর্বোচ্চ {maxAllowed}টি
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(category.minQuantity, q - 1))}
                        className="w-10 h-10 rounded-xl border border-slate-300 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="number"
                        min={category.minQuantity}
                        max={maxAllowed}
                        value={safeQty}
                        onChange={(e) => setQuantity(Number(e.target.value) || category.minQuantity)}
                        className="w-16 text-center font-bold tabular-nums rounded-xl py-2 bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(maxAllowed, q + 1))}
                        className="w-10 h-10 rounded-xl border border-slate-300 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Dynamic Fields built by Admin */}
                  <div className="space-y-4">
                    {sortedFields.map((field) => (
                      <div key={field.id} className="space-y-1.5">
                        <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 block">
                          {field.label}{' '}
                          {field.required ? (
                            <span className="text-rose-500">*</span>
                          ) : (
                            <span className="text-xs font-normal text-slate-400">(ঐচ্ছিক)</span>
                          )}
                        </label>
                        {field.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {field.description}
                          </p>
                        )}
                        {field.type === 'file' ? (
                          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-indigo-400/70 bg-indigo-50/50 dark:bg-indigo-950/25 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100/60 dark:hover:bg-indigo-950/50 cursor-pointer min-h-[44px]">
                              {uploadingField === field.id ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Upload className="w-4 h-4" />
                              )}
                              <span>ছবি নির্বাচন করুন (PNG/JPG/WebP)</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => void handleFilePick(field.id, e.target.files?.[0])}
                              />
                            </label>
                            {values[field.id] && (
                              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium truncate">
                                সংযুক্ত: {String(values[field.id]).split(':').slice(2).join(':') || String(values[field.id])}
                              </span>
                            )}
                          </div>
                        ) : (
                          <input
                            type={field.type === 'number' ? 'number' : field.type === 'url' ? 'url' : 'text'}
                            required={field.required}
                            value={values[field.id] ?? ''}
                            onChange={(e) =>
                              setValues((prev) => ({
                                ...prev,
                                [field.id]: field.type === 'number' ? e.target.value : e.target.value,
                              }))
                            }
                            placeholder={
                              field.type === 'url'
                                ? 'https://...'
                                : field.type === 'number'
                                ? '0'
                                : field.description || field.label
                            }
                            className="w-full rounded-xl px-4 py-2.5 text-sm bg-slate-50 dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50 min-h-[44px]"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Payout Summary */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-sm text-slate-600 dark:text-slate-400">
                      সম্ভাব্য মোট আয় (Pending)
                    </span>
                    <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatBDT(totalPayout)}
                    </span>
                  </div>

                  {error && (
                    <div className="rounded-xl px-4 py-3 bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-medium">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || uploadingField !== null}
                    className="w-full py-3.5 rounded-xl brand-gradient text-white text-sm font-bold hover:opacity-95 active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer min-h-[48px]"
                  >
                    {submitting ? 'জমা দেওয়া হচ্ছে...' : currentUser ? 'সাবমিশন জমা দিন' : 'সাইন ইন করে জমা দিন'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
