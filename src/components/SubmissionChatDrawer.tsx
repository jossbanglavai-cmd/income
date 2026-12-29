import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  doc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { Send, X, MessageSquare, ShieldCheck } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { sendSubmissionChatMessage } from '../lib/services';
import { ChatMessage, SubmissionItem, UserProfile } from '../lib/types';
import { formatBDT, formatDateTime } from '../lib/utils';

interface SubmissionChatDrawerProps {
  submission: SubmissionItem | null;
  currentUser: UserProfile;
  isAdmin: boolean;
  onClose: () => void;
}

export const SubmissionChatDrawer: React.FC<SubmissionChatDrawerProps> = ({
  submission,
  currentUser,
  isAdmin,
  onClose,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!submission?.id) return;
    const path = `submissions/${submission.id}/messages`;
    const q = query(collection(db, path), orderBy('createdAt', 'asc'), limit(100));

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        setMessages(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          setError('চ্যাট মেসেজ লোড করা যায়নি।');
        }
      }
    );

    // Clear unread flag safely for the viewer
    updateDoc(doc(db, 'submissions', submission.id), {
      ...(isAdmin ? { hasUnreadAdmin: false } : { hasUnreadUser: false }),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    return unsubscribe;
  }, [submission?.id, isAdmin]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!submission) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      await sendSubmissionChatMessage({
        submissionId: submission.id,
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        senderRole: isAdmin ? 'admin' : 'user',
        text: text.trim(),
      });
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি।');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Submission Chat"
    >
      <div className="w-full max-w-lg h-full flex flex-col bg-white dark:bg-[#0B1124] border-l border-slate-200 dark:border-slate-800 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                {submission.submissionCode}
              </span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{submission.status}</span>
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate mt-0.5">
              {isAdmin ? `${submission.userName} — চ্যাট` : 'অ্যাডমিনের সাথে চ্যাট'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {submission.categoryName} · {submission.quantity}টি ·{' '}
              <span className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                {formatBDT(submission.totalAmount)}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 text-slate-500 dark:text-slate-400 space-y-2">
              <MessageSquare className="w-8 h-8 opacity-40" />
              <p className="text-sm font-medium">এখনো কোনো মেসেজ নেই</p>
              <p className="text-xs max-w-xs">
                এই সাবমিশন সম্পর্কে অ্যাডমিনের সাথে সরাসরি কথা বলতে নিচে মেসেজ লিখুন।
              </p>
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.senderId === currentUser.uid;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {m.senderRole === 'admin' && (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    <span className="font-medium">
                      {mine ? 'আপনি' : m.senderRole === 'admin' ? 'Admin' : m.senderName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDateTime(m.createdAt)}</span>
                  </div>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      mine
                        ? 'brand-gradient text-white rounded-tr-sm'
                        : 'bg-slate-100 dark:bg-[#131C38] text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80 rounded-tl-sm'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-5 mb-2 px-3 py-2 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs">
            {error}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#080D1C] safe-area-bottom"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend(e);
                }
              }}
              placeholder="আপনার মেসেজ লিখুন..."
              maxLength={1500}
              className="flex-1 resize-none rounded-xl px-4 py-2.5 text-sm bg-white dark:bg-[#101830] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/50"
            />
            <button
              type="submit"
              disabled={!text.trim() || sending}
              aria-label="Send message"
              className="min-h-[44px] min-w-[44px] px-4 rounded-xl brand-gradient text-white font-semibold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-45 transition-opacity cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
