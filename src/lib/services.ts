import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CategoryItem,
  NotificationItem,
  PaymentMethod,
  SiteSettings,
  SliderItem,
  SubmissionItem,
  UserProfile,
  WithdrawalItem,
  WithdrawalSettings,
} from './types';
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_WITHDRAWAL_SETTINGS,
  FALLBACK_SLIDERS,
  STARTER_CATEGORIES_SEED,
} from './defaults';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  calculateWithdrawalFee,
  generateCode,
  getTodayDateKey,
  sanitizeUrl,
} from './utils';

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email === BOOTSTRAP_ADMIN_EMAIL) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function syncUserOnSignIn(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'userPrivate', user.uid);
  const safeName = (user.displayName || user.email?.split('@')[0] || 'Seller').slice(0, 100);
  const safePhoto = sanitizeUrl(user.photoURL).slice(0, 500);

  try {
    const existingSnap = await getDoc(userRef);
    if (!existingSnap.exists()) {
      const payload = {
        uid: user.uid,
        displayName: safeName,
        photoURL: safePhoto,
        role: 'user' as const,
        status: 'active' as const,
        verifiedBadge: false,
        availableBalance: 0,
        pendingBalance: 0,
        pendingWithdrawAmount: 0,
        totalEarnings: 0,
        totalWithdrawn: 0,
        approvedCount: 0,
        rejectedCount: 0,
        hasPendingWithdrawal: false,
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
    } else {
      await updateDoc(userRef, {
        displayName: safeName,
        photoURL: safePhoto,
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const privSnap = await getDoc(privateRef);
    const prevPriv = privSnap.exists() ? privSnap.data() : {};
    await setDoc(privateRef, {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      mobile: typeof prevPriv.mobile === 'string' ? prevPriv.mobile : '',
      preferredBkash: typeof prevPriv.preferredBkash === 'string' ? prevPriv.preferredBkash : '',
      preferredNagad: typeof prevPriv.preferredNagad === 'string' ? prevPriv.preferredNagad : '',
      updatedAt: serverTimestamp(),
    });

    await addDoc(collection(db, 'users', user.uid, 'loginHistory'), {
      uid: user.uid,
      userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent : 'Web').slice(0, 300),
      createdAt: serverTimestamp(),
    });

    const finalSnap = await getDoc(userRef);
    return finalSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function updateSellerProfile(
  uid: string,
  displayName: string,
  mobile: string,
  preferredBkash: string,
  preferredNagad: string,
  email: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: displayName.trim().slice(0, 100) || 'Seller',
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'userPrivate', uid), {
      uid,
      email: email.slice(0, 200),
      mobile: mobile.trim().slice(0, 25),
      preferredBkash: preferredBkash.trim().slice(0, 25),
      preferredNagad: preferredNagad.trim().slice(0, 25),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function submitAssetListing(params: {
  user: UserProfile;
  categoryId: string;
  quantity: number;
  formData: Record<string, string | number>;
}): Promise<{ id: string; submissionCode: string }> {
  const { user, categoryId, quantity, formData } = params;
  const qty = Math.floor(quantity);
  if (!Number.isFinite(qty) || qty < 1) {
    throw new Error('পরিমাণ কমপক্ষে ১ হতে হবে।');
  }

  const subRef = doc(collection(db, 'submissions'));
  const txRef = doc(collection(db, 'transactions'));
  const notifRef = doc(collection(db, 'notifications'));
  const categoryRef = doc(db, 'categories', categoryId);
  const userRef = doc(db, 'users', user.uid);
  const submissionCode = generateCode('SUB');

  // Clean formData strictly to <= 25 keys and safe primitive values
  const cleanFormData: Record<string, string | number> = {};
  Object.entries(formData)
    .slice(0, 25)
    .forEach(([k, v]) => {
      if (typeof v === 'number') {
        cleanFormData[k.slice(0, 60)] = v;
      } else {
        cleanFormData[k.slice(0, 60)] = String(v ?? '').slice(0, 1000);
      }
    });

  try {
    await runTransaction(db, async (tx) => {
      const catSnap = await tx.get(categoryRef);
      const userSnap = await tx.get(userRef);

      if (!catSnap.exists()) {
        throw new Error('ক্যাটাগরি পাওয়া যায়নি।');
      }
      if (!userSnap.exists()) {
        throw new Error('ব্যবহারকারী অ্যাকাউন্ট পাওয়া যায়নি।');
      }

      const cat = catSnap.data() as CategoryItem;
      const seller = userSnap.data() as UserProfile;

      if (seller.status !== 'active') {
        throw new Error('আপনার অ্যাকাউন্টটি বর্তমানে স্থগিত রয়েছে।');
      }
      if (!cat.enabled) {
        throw new Error('এই Buying Request বর্তমানে বন্ধ রয়েছে।');
      }
      if (cat.remainingQuantity < qty) {
        throw new Error(
          cat.remainingQuantity <= 0
            ? 'স্টক শেষ হয়ে গেছে। সাবমিশন বন্ধ রয়েছে।'
            : `মাত্র ${cat.remainingQuantity}টি স্টক অবশিষ্ট আছে।`
        );
      }
      if (qty < cat.minQuantity) {
        throw new Error(`সর্বনিম্ন ${cat.minQuantity}টি জমা দিতে হবে।`);
      }
      if (qty > cat.maxQuantity) {
        throw new Error(`সর্বোচ্চ ${cat.maxQuantity}টি একবারে জমা দেওয়া যাবে।`);
      }

      const totalAmount = Math.round(cat.unitPrice * qty * 100) / 100;

      tx.update(categoryRef, {
        remainingQuantity: cat.remainingQuantity - qty,
        reservedQuantity: cat.reservedQuantity + qty,
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        pendingBalance: Math.round((seller.pendingBalance + totalAmount) * 100) / 100,
        updatedAt: serverTimestamp(),
      });

      tx.set(subRef, {
        submissionCode,
        userId: user.uid,
        userName: user.displayName.slice(0, 100),
        categoryId,
        categoryName: cat.name.slice(0, 100),
        quantity: qty,
        unitPrice: cat.unitPrice,
        totalAmount,
        status: 'pending',
        rejectionReason: '',
        formData: cleanFormData,
        hasUnreadAdmin: true,
        hasUnreadUser: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: user.uid,
        type: 'pending_credit',
        amount: totalAmount,
        referenceId: subRef.id,
        description: `${submissionCode} — ${cat.name} (${qty}টি) পেন্ডিং ক্রেডিট`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        recipientId: 'admin',
        title: `নতুন সাবমিশন: ${submissionCode}`,
        message: `${user.displayName} ${qty}টি "${cat.name}" জমা দিয়েছেন (৳${totalAmount})।`.slice(0, 500),
        type: 'submission',
        read: false,
        createdAt: serverTimestamp(),
      });
    });

    return { id: subRef.id, submissionCode };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'submissions');
  }
}

export async function approveSubmission(
  admin: UserProfile,
  submissionId: string
): Promise<void> {
  const subRef = doc(db, 'submissions', submissionId);
  const txRef = doc(collection(db, 'transactions'));
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'adminLogs'));

  try {
    await runTransaction(db, async (tx) => {
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) throw new Error('সাবমিশন পাওয়া যায়নি।');
      const sub = subSnap.data() as SubmissionItem;
      if (sub.status !== 'pending') {
        throw new Error('শুধুমাত্র Pending সাবমিশন Approve করা যাবে।');
      }

      const catRef = doc(db, 'categories', sub.categoryId);
      const sellerRef = doc(db, 'users', sub.userId);
      const catSnap = await tx.get(catRef);
      const sellerSnap = await tx.get(sellerRef);
      if (!catSnap.exists() || !sellerSnap.exists()) {
        throw new Error('সম্পর্কিত ক্যাটাগরি বা ইউজার পাওয়া যায়নি।');
      }

      const cat = catSnap.data() as CategoryItem;
      const seller = sellerSnap.data() as UserProfile;

      tx.update(subRef, {
        status: 'approved',
        rejectionReason: '',
        hasUnreadUser: true,
        updatedAt: serverTimestamp(),
      });

      tx.update(catRef, {
        reservedQuantity: Math.max(0, cat.reservedQuantity - sub.quantity),
        approvedQuantity: cat.approvedQuantity + sub.quantity,
        updatedAt: serverTimestamp(),
      });

      tx.update(sellerRef, {
        pendingBalance: Math.max(0, Math.round((seller.pendingBalance - sub.totalAmount) * 100) / 100),
        availableBalance: Math.round((seller.availableBalance + sub.totalAmount) * 100) / 100,
        totalEarnings: Math.round((seller.totalEarnings + sub.totalAmount) * 100) / 100,
        approvedCount: seller.approvedCount + 1,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: sub.userId,
        type: 'approval_release',
        amount: sub.totalAmount,
        referenceId: submissionId,
        description: `${sub.submissionCode} অ্যাপ্রুভড — ৳${sub.totalAmount} Available Balance-এ যুক্ত`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        recipientId: sub.userId,
        title: `সাবমিশন অনুমোদিত: ${sub.submissionCode}`,
        message: `আপনার "${sub.categoryName}" (${sub.quantity}টি) সাবমিশন অ্যাপ্রুভ হয়েছে। ৳${sub.totalAmount} ওয়ালেটে যোগ হয়েছে।`.slice(0, 500),
        type: 'approval',
        read: false,
        createdAt: serverTimestamp(),
      });

      tx.set(logRef, {
        adminId: admin.uid,
        adminName: admin.displayName.slice(0, 100),
        action: 'Submission Approved',
        details: `${sub.submissionCode} (${sub.userName}) — ৳${sub.totalAmount}`.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `submissions/${submissionId}`);
  }
}

export async function rejectSubmission(
  admin: UserProfile,
  submissionId: string,
  reason: string
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 500) || 'নির্ধারিত ক্রাইটেরিয়া পূরণ হয়নি।';
  const subRef = doc(db, 'submissions', submissionId);
  const txRef = doc(collection(db, 'transactions'));
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'adminLogs'));

  try {
    await runTransaction(db, async (tx) => {
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) throw new Error('সাবমিশন পাওয়া যায়নি।');
      const sub = subSnap.data() as SubmissionItem;
      if (sub.status !== 'pending') {
        throw new Error('শুধুমাত্র Pending সাবমিশন Reject করা যাবে।');
      }

      const catRef = doc(db, 'categories', sub.categoryId);
      const sellerRef = doc(db, 'users', sub.userId);
      const catSnap = await tx.get(catRef);
      const sellerSnap = await tx.get(sellerRef);
      if (!catSnap.exists() || !sellerSnap.exists()) {
        throw new Error('সম্পর্কিত ক্যাটাগরি বা ইউজার পাওয়া যায়নি।');
      }

      const cat = catSnap.data() as CategoryItem;
      const seller = sellerSnap.data() as UserProfile;

      tx.update(subRef, {
        status: 'rejected',
        rejectionReason: cleanReason,
        hasUnreadUser: true,
        updatedAt: serverTimestamp(),
      });

      tx.update(catRef, {
        reservedQuantity: Math.max(0, cat.reservedQuantity - sub.quantity),
        remainingQuantity: cat.remainingQuantity + sub.quantity,
        updatedAt: serverTimestamp(),
      });

      tx.update(sellerRef, {
        pendingBalance: Math.max(0, Math.round((seller.pendingBalance - sub.totalAmount) * 100) / 100),
        rejectedCount: seller.rejectedCount + 1,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: sub.userId,
        type: 'rejection_reversal',
        amount: sub.totalAmount,
        referenceId: submissionId,
        description: `${sub.submissionCode} রিজেক্টেড — কারণ: ${cleanReason}`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        recipientId: sub.userId,
        title: `সাবমিশন প্রত্যাখ্যাত: ${sub.submissionCode}`,
        message: `কারণ: ${cleanReason}`.slice(0, 500),
        type: 'rejection',
        read: false,
        createdAt: serverTimestamp(),
      });

      tx.set(logRef, {
        adminId: admin.uid,
        adminName: admin.displayName.slice(0, 100),
        action: 'Submission Rejected',
        details: `${sub.submissionCode} (${sub.userName}) — ${cleanReason}`.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `submissions/${submissionId}`);
  }
}

export async function sendSubmissionChatMessage(params: {
  submissionId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 1500);
  if (!cleanText) return;

  const msgRef = doc(collection(db, 'submissions', params.submissionId, 'messages'));
  const subRef = doc(db, 'submissions', params.submissionId);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      submissionId: params.submissionId,
      senderId: params.senderId,
      senderName: params.senderName.slice(0, 100),
      senderRole: params.senderRole,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(subRef, {
      hasUnreadAdmin: params.senderRole === 'user',
      hasUnreadUser: params.senderRole === 'admin',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `submissions/${params.submissionId}/messages`);
  }
}

export async function requestWithdrawal(params: {
  user: UserProfile;
  method: PaymentMethod;
  accountNumber: string;
  amount: number;
  settings: WithdrawalSettings;
  todayTotalWithdrawn: number;
}): Promise<string> {
  const { user, method, accountNumber, amount, settings, todayTotalWithdrawn } = params;
  const cleanNum = accountNumber.trim();
  if (cleanNum.length < 6 || cleanNum.length > 25) {
    throw new Error('সঠিক মোবাইল ব্যাংকিং নম্বর লিখুন।');
  }
  if (method === 'bkash' && !settings.bkashEnabled) {
    throw new Error('bKash উত্তোলন বর্তমানে বন্ধ রয়েছে।');
  }
  if (method === 'nagad' && !settings.nagadEnabled) {
    throw new Error('Nagad উত্তোলন বর্তমানে বন্ধ রয়েছে।');
  }
  if (amount < settings.minAmount) {
    throw new Error(`সর্বনিম্ন উত্তোলনের পরিমাণ ৳${settings.minAmount}।`);
  }
  if (amount > settings.maxAmount) {
    throw new Error(`সর্বোচ্চ উত্তোলনের পরিমাণ ৳${settings.maxAmount}।`);
  }
  if (todayTotalWithdrawn + amount > settings.dailyMaxAmount) {
    throw new Error(`দৈনিক সর্বোচ্চ উত্তোলন সীমা (৳${settings.dailyMaxAmount}) অতিক্রম করবে।`);
  }

  const { fee, netAmount } = calculateWithdrawalFee(amount, method, settings);
  const wRef = doc(collection(db, 'withdrawals'));
  const txRef = doc(collection(db, 'transactions'));
  const notifRef = doc(collection(db, 'notifications'));
  const userRef = doc(db, 'users', user.uid);
  const withdrawalCode = generateCode('WD');

  try {
    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) throw new Error('অ্যাকাউন্ট পাওয়া যায়নি।');
      const seller = userSnap.data() as UserProfile;

      if (seller.status !== 'active') {
        throw new Error('আপনার অ্যাকাউন্টটি স্থগিত রয়েছে।');
      }
      if (seller.hasPendingWithdrawal) {
        throw new Error('আপনার একটি Pending Withdrawal রিকোয়েস্ট আগে থেকেই রয়েছে।');
      }
      if (seller.approvedCount < settings.minApprovedSales) {
        throw new Error(`উত্তোলনের জন্য কমপক্ষে ${settings.minApprovedSales}টি Approved সেল প্রয়োজন।`);
      }
      if (seller.totalEarnings < settings.minEarningsRequired) {
        throw new Error(`উত্তোলনের জন্য মোট আয় কমপক্ষে ৳${settings.minEarningsRequired} হতে হবে।`);
      }
      if (seller.availableBalance < amount) {
        throw new Error('আপনার Available Balance পর্যাপ্ত নয়।');
      }

      tx.update(userRef, {
        availableBalance: Math.round((seller.availableBalance - amount) * 100) / 100,
        pendingWithdrawAmount: Math.round((seller.pendingWithdrawAmount + amount) * 100) / 100,
        hasPendingWithdrawal: true,
        updatedAt: serverTimestamp(),
      });

      tx.set(wRef, {
        withdrawalCode,
        userId: user.uid,
        userName: user.displayName.slice(0, 100),
        method,
        accountNumber: cleanNum,
        requestedAmount: amount,
        feeAmount: fee,
        netAmount,
        dateKey: getTodayDateKey(),
        status: 'pending',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: user.uid,
        type: 'withdrawal_hold',
        amount,
        referenceId: wRef.id,
        description: `${withdrawalCode} (${method.toUpperCase()}) — ৳${amount} হোল্ড (ফি ৳${fee}, পাবেন ৳${netAmount})`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        recipientId: 'admin',
        title: `নতুন উত্তোলন রিকোয়েস্ট: ${withdrawalCode}`,
        message: `${user.displayName} ${method.toUpperCase()} (${cleanNum}) এ ৳${amount} উত্তোলনের আবেদন করেছেন।`.slice(0, 500),
        type: 'withdrawal',
        read: false,
        createdAt: serverTimestamp(),
      });
    });

    return withdrawalCode;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'withdrawals');
  }
}

export async function resolveWithdrawalStatus(params: {
  admin: UserProfile;
  withdrawalId: string;
  nextStatus: 'processing' | 'completed' | 'rejected';
  adminNote: string;
}): Promise<void> {
  const { admin, withdrawalId, nextStatus, adminNote } = params;
  const cleanNote = adminNote.trim().slice(0, 400);
  const wRef = doc(db, 'withdrawals', withdrawalId);
  const txRef = doc(collection(db, 'transactions'));
  const notifRef = doc(collection(db, 'notifications'));
  const logRef = doc(collection(db, 'adminLogs'));

  try {
    await runTransaction(db, async (tx) => {
      const wSnap = await tx.get(wRef);
      if (!wSnap.exists()) throw new Error('Withdrawal রিকোয়েস্ট পাওয়া যায়নি।');
      const w = wSnap.data() as WithdrawalItem;
      if (w.status === 'completed' || w.status === 'rejected') {
        throw new Error('এই রিকোয়েস্টটি ইতিমধ্যেই নিষ্পত্তি করা হয়েছে।');
      }

      const sellerRef = doc(db, 'users', w.userId);
      const sellerSnap = await tx.get(sellerRef);
      if (!sellerSnap.exists()) throw new Error('ব্যবহারকারী পাওয়া যায়নি।');
      const seller = sellerSnap.data() as UserProfile;

      tx.update(wRef, {
        status: nextStatus,
        adminNote: cleanNote,
        updatedAt: serverTimestamp(),
      });

      if (nextStatus === 'completed') {
        tx.update(sellerRef, {
          pendingWithdrawAmount: Math.max(0, Math.round((seller.pendingWithdrawAmount - w.requestedAmount) * 100) / 100),
          totalWithdrawn: Math.round((seller.totalWithdrawn + w.netAmount) * 100) / 100,
          hasPendingWithdrawal: false,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: w.userId,
          type: 'withdrawal_complete',
          amount: w.netAmount,
          referenceId: withdrawalId,
          description: `${w.withdrawalCode} সম্পন্ন — ${w.method.toUpperCase()} (${w.accountNumber})`.slice(0, 300),
          createdAt: serverTimestamp(),
        });
        tx.set(notifRef, {
          recipientId: w.userId,
          title: `উত্তোলন সম্পন্ন: ${w.withdrawalCode}`,
          message: `৳${w.netAmount} আপনার ${w.method.toUpperCase()} (${w.accountNumber}) নম্বরে পাঠানো হয়েছে।${cleanNote ? ` নোট: ${cleanNote}` : ''}`.slice(0, 500),
          type: 'withdrawal',
          read: false,
          createdAt: serverTimestamp(),
        });
      } else if (nextStatus === 'rejected') {
        tx.update(sellerRef, {
          pendingWithdrawAmount: Math.max(0, Math.round((seller.pendingWithdrawAmount - w.requestedAmount) * 100) / 100),
          availableBalance: Math.round((seller.availableBalance + w.requestedAmount) * 100) / 100,
          hasPendingWithdrawal: false,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: w.userId,
          type: 'withdrawal_refund',
          amount: w.requestedAmount,
          referenceId: withdrawalId,
          description: `${w.withdrawalCode} রিজেক্টেড — ৳${w.requestedAmount} ফেরত`.slice(0, 300),
          createdAt: serverTimestamp(),
        });
        tx.set(notifRef, {
          recipientId: w.userId,
          title: `উত্তোলন প্রত্যাখ্যাত: ${w.withdrawalCode}`,
          message: `৳${w.requestedAmount} আপনার ওয়ালেটে ফেরত দেওয়া হয়েছে।${cleanNote ? ` কারণ: ${cleanNote}` : ''}`.slice(0, 500),
          type: 'withdrawal',
          read: false,
          createdAt: serverTimestamp(),
        });
      } else {
        // Processing: unlock pending-withdrawal blocker per requirement #14 ("Request Processing হলে নতুন Request দেওয়া যাবে")
        tx.update(sellerRef, {
          hasPendingWithdrawal: false,
          updatedAt: serverTimestamp(),
        });
        tx.set(notifRef, {
          recipientId: w.userId,
          title: `উত্তোলন প্রক্রিয়াধীন: ${w.withdrawalCode}`,
          message: `আপনার ${w.method.toUpperCase()} উত্তোলন রিকোয়েস্টটি এখন Processing অবস্থায় আছে।`.slice(0, 500),
          type: 'withdrawal',
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      tx.set(logRef, {
        adminId: admin.uid,
        adminName: admin.displayName.slice(0, 100),
        action: `Withdrawal ${nextStatus}`,
        details: `${w.withdrawalCode} (${w.userName}) — ৳${w.requestedAmount}`.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Missing or insufficient permissions')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${withdrawalId}`);
  }
}

export async function saveSiteSettings(admin: UserProfile, data: SiteSettings): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'site'), {
      websiteName: data.websiteName.trim().slice(0, 80) || 'AssetVault BD',
      tagline: (data.tagline || '').trim().slice(0, 160),
      headerLogoUrl: sanitizeUrl(data.headerLogoUrl).slice(0, 500),
      loginLogoUrl: sanitizeUrl(data.loginLogoUrl).slice(0, 500),
      faviconUrl: sanitizeUrl(data.faviconUrl).slice(0, 500),
      announcement: (data.announcement || '').trim().slice(0, 280),
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'adminLogs'), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: 'Updated Branding Settings',
      details: `Website: ${data.websiteName}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/site');
  }
}

export async function saveWithdrawalSettings(
  admin: UserProfile,
  data: WithdrawalSettings
): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'withdrawals'), {
      minAmount: Number(data.minAmount) || 0,
      maxAmount: Math.max(Number(data.minAmount) || 0, Number(data.maxAmount) || 0),
      dailyMaxAmount: Math.max(Number(data.minAmount) || 0, Number(data.dailyMaxAmount) || 0),
      minApprovedSales: Math.max(0, Math.floor(Number(data.minApprovedSales) || 0)),
      minEarningsRequired: Math.max(0, Number(data.minEarningsRequired) || 0),
      globalFeeType: data.globalFeeType,
      globalFeeValue: Math.max(0, Number(data.globalFeeValue) || 0),
      processingTime: (data.processingTime || '').trim().slice(0, 100),
      bkashEnabled: Boolean(data.bkashEnabled),
      bkashName: (data.bkashName || 'bKash').trim().slice(0, 40),
      bkashLogoUrl: sanitizeUrl(data.bkashLogoUrl).slice(0, 500),
      bkashInstructions: (data.bkashInstructions || '').trim().slice(0, 500),
      bkashFeeType: data.bkashFeeType,
      bkashFeeValue: Math.max(0, Number(data.bkashFeeValue) || 0),
      nagadEnabled: Boolean(data.nagadEnabled),
      nagadName: (data.nagadName || 'Nagad').trim().slice(0, 40),
      nagadLogoUrl: sanitizeUrl(data.nagadLogoUrl).slice(0, 500),
      nagadInstructions: (data.nagadInstructions || '').trim().slice(0, 500),
      nagadFeeType: data.nagadFeeType,
      nagadFeeValue: Math.max(0, Number(data.nagadFeeValue) || 0),
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'adminLogs'), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: 'Updated Withdrawal Settings',
      details: `Min ৳${data.minAmount}, Max ৳${data.maxAmount}, Daily ৳${data.dailyMaxAmount}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/withdrawals');
  }
}

export async function saveCategory(
  admin: UserProfile,
  cat: Omit<CategoryItem, 'id' | 'createdAt' | 'updatedAt'>,
  id?: string
): Promise<void> {
  const ref = id ? doc(db, 'categories', id) : doc(collection(db, 'categories'));
  try {
    if (id) {
      await updateDoc(ref, {
        name: cat.name.trim().slice(0, 100),
        description: (cat.description || '').trim().slice(0, 600),
        imageUrl: sanitizeUrl(cat.imageUrl).slice(0, 500),
        unitPrice: Math.max(1, Number(cat.unitPrice) || 1),
        requiredQuantity: Math.max(0, Math.floor(Number(cat.requiredQuantity) || 0)),
        approvedQuantity: Math.max(0, Math.floor(Number(cat.approvedQuantity) || 0)),
        reservedQuantity: Math.max(0, Math.floor(Number(cat.reservedQuantity) || 0)),
        remainingQuantity: Math.max(0, Math.floor(Number(cat.remainingQuantity) || 0)),
        minQuantity: Math.max(1, Math.floor(Number(cat.minQuantity) || 1)),
        maxQuantity: Math.max(1, Math.floor(Number(cat.maxQuantity) || 1)),
        criteriaDescription: (cat.criteriaDescription || '').trim().slice(0, 2000),
        enabled: Boolean(cat.enabled),
        order: Math.max(0, Math.min(1000, Math.floor(Number(cat.order) || 0))),
        formFields: cat.formFields.slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        name: cat.name.trim().slice(0, 100),
        description: (cat.description || '').trim().slice(0, 600),
        imageUrl: sanitizeUrl(cat.imageUrl).slice(0, 500),
        unitPrice: Math.max(1, Number(cat.unitPrice) || 1),
        requiredQuantity: Math.max(0, Math.floor(Number(cat.requiredQuantity) || 0)),
        approvedQuantity: 0,
        reservedQuantity: 0,
        remainingQuantity: Math.max(0, Math.floor(Number(cat.requiredQuantity) || 0)),
        minQuantity: Math.max(1, Math.floor(Number(cat.minQuantity) || 1)),
        maxQuantity: Math.max(1, Math.floor(Number(cat.maxQuantity) || 1)),
        criteriaDescription: (cat.criteriaDescription || '').trim().slice(0, 2000),
        enabled: Boolean(cat.enabled),
        order: Math.max(0, Math.min(1000, Math.floor(Number(cat.order) || 0))),
        formFields: cat.formFields.slice(0, 20),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await addDoc(collection(db, 'adminLogs'), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: id ? 'Category Updated' : 'Category Created',
      details: `${cat.name} — ৳${cat.unitPrice}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, 'categories');
  }
}

export async function deleteCategory(admin: UserProfile, id: string, name: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', id));
    await addDoc(collection(db, 'adminLogs'), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: 'Category Deleted',
      details: name.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
  }
}

export async function saveSlider(
  admin: UserProfile,
  slide: Omit<SliderItem, 'id' | 'createdAt' | 'updatedAt'>,
  id?: string
): Promise<void> {
  const ref = id ? doc(db, 'sliders', id) : doc(collection(db, 'sliders'));
  try {
    const cleanImg = sanitizeUrl(slide.imageUrl).slice(0, 500);
    if (!cleanImg) throw new Error('সঠিক ইমেজ URL প্রদান করুন।');
    if (id) {
      await updateDoc(ref, {
        title: slide.title.trim().slice(0, 120),
        subtitle: (slide.subtitle || '').trim().slice(0, 260),
        imageUrl: cleanImg,
        buttonText: (slide.buttonText || '').trim().slice(0, 40),
        buttonUrl: (slide.buttonUrl || '').trim().slice(0, 300),
        enabled: Boolean(slide.enabled),
        order: Math.max(0, Math.min(1000, Math.floor(Number(slide.order) || 0))),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        title: slide.title.trim().slice(0, 120),
        subtitle: (slide.subtitle || '').trim().slice(0, 260),
        imageUrl: cleanImg,
        buttonText: (slide.buttonText || '').trim().slice(0, 40),
        buttonUrl: (slide.buttonUrl || '').trim().slice(0, 300),
        enabled: Boolean(slide.enabled),
        order: Math.max(0, Math.min(1000, Math.floor(Number(slide.order) || 0))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await addDoc(collection(db, 'adminLogs'), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: id ? 'Slider Updated' : 'Slider Created',
      details: slide.title.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, 'sliders');
  }
}

export async function deleteSlider(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'sliders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `sliders/${id}`);
  }
}

export async function broadcastAnnouncement(
  admin: UserProfile,
  title: string,
  message: string
): Promise<void> {
  try {
    await addDoc(collection(db, 'notifications'), {
      recipientId: 'all',
      title: title.trim().slice(0, 120),
      message: message.trim().slice(0, 500),
      type: 'announcement',
      read: false,
      createdAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'adminLogs'), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: 'Sent Announcement',
      details: title.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export async function markNotificationRead(notif: NotificationItem): Promise<void> {
  if (notif.recipientId === 'all') return;
  try {
    await updateDoc(doc(db, 'notifications', notif.id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notif.id}`);
  }
}

export async function seedMarketplaceDefaults(admin: UserProfile): Promise<void> {
  const metaRef = doc(db, 'meta', 'bootstrap');
  try {
    const metaSnap = await getDoc(metaRef);
    const batch = writeBatch(db);

    batch.set(doc(db, 'settings', 'site'), {
      ...DEFAULT_SITE_SETTINGS,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'settings', 'withdrawals'), {
      ...DEFAULT_WITHDRAWAL_SETTINGS,
      updatedAt: serverTimestamp(),
    });

    FALLBACK_SLIDERS.forEach((s, idx) => {
      batch.set(doc(db, 'sliders', `starter-slide-${idx + 1}`), {
        title: s.title,
        subtitle: s.subtitle || '',
        imageUrl: s.imageUrl,
        buttonText: s.buttonText || '',
        buttonUrl: s.buttonUrl || '',
        enabled: true,
        order: idx + 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    STARTER_CATEGORIES_SEED.forEach((c) => {
      batch.set(doc(db, 'categories', c.id), {
        name: c.name,
        description: c.description,
        imageUrl: c.imageUrl,
        unitPrice: c.unitPrice,
        requiredQuantity: c.requiredQuantity,
        approvedQuantity: 0,
        reservedQuantity: 0,
        remainingQuantity: c.remainingQuantity,
        minQuantity: c.minQuantity,
        maxQuantity: c.maxQuantity,
        criteriaDescription: c.criteriaDescription,
        enabled: true,
        order: c.order,
        formFields: c.formFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    batch.set(metaRef, {
      initialized: true,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(collection(db, 'adminLogs')), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: metaSnap.exists() ? 'Re-synced Starter Defaults' : 'Initialized Starter Marketplace',
      details: 'Seeded settings, 2 sliders, and 4 buying request categories.',
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/bootstrap');
  }
}

export async function toggleUserFlag(
  admin: UserProfile,
  targetUid: string,
  targetName: string,
  patch: Partial<Pick<UserProfile, 'verifiedBadge' | 'status'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'adminLogs'), {
      adminId: admin.uid,
      adminName: admin.displayName.slice(0, 100),
      action: 'Updated User Account',
      details: `${targetName}: ${JSON.stringify(patch)}`.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}
