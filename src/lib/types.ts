import { Timestamp } from 'firebase/firestore';

export type UserRole = 'user' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type FeeType = 'fixed' | 'percentage';
export type PaymentMethod = 'bkash' | 'nagad';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';
export type WithdrawalStatus = 'pending' | 'processing' | 'completed' | 'rejected';
export type FormFieldType = 'text' | 'number' | 'url' | 'file';

export interface SiteSettings {
  websiteName: string;
  tagline?: string;
  headerLogoUrl?: string;
  loginLogoUrl?: string;
  faviconUrl?: string;
  announcement?: string;
  updatedAt?: Timestamp;
}

export interface WithdrawalSettings {
  minAmount: number;
  maxAmount: number;
  dailyMaxAmount: number;
  minApprovedSales: number;
  minEarningsRequired: number;
  globalFeeType: FeeType;
  globalFeeValue: number;
  processingTime: string;
  bkashEnabled: boolean;
  bkashName: string;
  bkashLogoUrl?: string;
  bkashInstructions?: string;
  bkashFeeType: FeeType;
  bkashFeeValue: number;
  nagadEnabled: boolean;
  nagadName: string;
  nagadLogoUrl?: string;
  nagadInstructions?: string;
  nagadFeeType: FeeType;
  nagadFeeValue: number;
  updatedAt?: Timestamp;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  status: AccountStatus;
  verifiedBadge: boolean;
  availableBalance: number;
  pendingBalance: number;
  pendingWithdrawAmount: number;
  totalEarnings: number;
  totalWithdrawn: number;
  approvedCount: number;
  rejectedCount: number;
  hasPendingWithdrawal: boolean;
  lastLoginAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivate {
  uid: string;
  email: string;
  mobile?: string;
  preferredBkash?: string;
  preferredNagad?: string;
  updatedAt?: Timestamp;
}

export interface LoginHistoryItem {
  id: string;
  uid: string;
  userAgent: string;
  createdAt?: Timestamp;
}

export interface SliderItem {
  id: string;
  title: string;
  subtitle?: string;
  imageUrl: string;
  buttonText?: string;
  buttonUrl?: string;
  enabled: boolean;
  order: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DynamicFormField {
  id: string;
  label: string;
  description?: string;
  type: FormFieldType;
  required: boolean;
  order: number;
}

export interface CategoryItem {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  unitPrice: number;
  requiredQuantity: number;
  approvedQuantity: number;
  reservedQuantity: number;
  remainingQuantity: number;
  minQuantity: number;
  maxQuantity: number;
  criteriaDescription?: string;
  enabled: boolean;
  order: number;
  formFields: DynamicFormField[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubmissionItem {
  id: string;
  submissionCode: string;
  userId: string;
  userName: string;
  categoryId: string;
  categoryName: string;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  status: SubmissionStatus;
  rejectionReason?: string;
  formData: Record<string, string | number>;
  hasUnreadAdmin: boolean;
  hasUnreadUser: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatMessage {
  id: string;
  submissionId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  text: string;
  createdAt?: Timestamp;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type:
    | 'pending_credit'
    | 'approval_release'
    | 'rejection_reversal'
    | 'withdrawal_hold'
    | 'withdrawal_complete'
    | 'withdrawal_refund'
    | 'fee_deduction';
  amount: number;
  referenceId: string;
  description: string;
  createdAt?: Timestamp;
}

export interface WithdrawalItem {
  id: string;
  withdrawalCode: string;
  userId: string;
  userName: string;
  method: PaymentMethod;
  accountNumber: string;
  requestedAmount: number;
  feeAmount: number;
  netAmount: number;
  dateKey: string;
  status: WithdrawalStatus;
  adminNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  title: string;
  message: string;
  type: 'submission' | 'approval' | 'rejection' | 'withdrawal' | 'announcement';
  read: boolean;
  createdAt?: Timestamp;
}

export interface AdminLogItem {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  details: string;
  createdAt?: Timestamp;
}
