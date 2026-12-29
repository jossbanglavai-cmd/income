# Security Specification — AssetVault BD

## 1. Core Data Invariants
1. **Admin Authority**: Only verified administrators (`nuhu001nh@gmail.com` with `email_verified == true`, or records in `/admins/{uid}`) can manage site settings, withdrawal rules, sliders, categories, stock limits, user verification badges, submission approvals/rejections, and withdrawal completions.
2. **PII Isolation**: User email, mobile number, and payout numbers live strictly inside `/userPrivate/{uid}`, readable/writable only by the owning user or an admin. `/users/{uid}` is also owner/admin-only.
3. **Stock Integrity**: Sellers can never inflate stock, alter unit prices, or drive `remainingQuantity < 0`. During submission creation, `remainingQuantity` decreases and `reservedQuantity` increases by the exact same positive integer delta.
4. **Wallet Conservation**: Sellers can never directly increase `availableBalance`, `totalEarnings`, `totalWithdrawn`, or `approvedCount`. Sellers can only increment `pendingBalance` on submission create or move an exact amount from `availableBalance` to `pendingWithdrawAmount` while flipping `hasPendingWithdrawal` from `false` to `true`.
5. **Single Pending Withdrawal**: A seller may only hold one pending withdrawal request at a time (`hasPendingWithdrawal == false` enforced on create).
6. **Submission-Scoped Chat**: Messages under `/submissions/{submissionId}/messages/{messageId}` are readable and writable exclusively by the owning seller of the parent submission or an admin.
7. **Immutable Ledger & Audit Logs**: `/transactions/{txId}` and `/adminLogs/{logId}` cannot be modified or deleted once created.
8. **Temporal Integrity**: All `createdAt` and `updatedAt` fields must match `request.time`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Spoofed Admin Email**: Unverified JWT with `email: "nuhu001nh@gmail.com"` and `email_verified: false` attempting `write /settings/site` -> DENIED.
2. **Self-Assigned Role**: New user writing `/users/{uid}` with `role: "admin"` or `verifiedBadge: true` -> DENIED.
3. **Direct Balance Inflation**: Seller updating `/users/{uid}` setting `availableBalance: 99999` -> DENIED.
4. **Shadow Ghost Field**: Seller creating `/users/{uid}` with extra field `isSuperAdmin: true` -> DENIED (`hasOnly` check).
5. **Unit Price Tampering**: Seller creating `/submissions/{id}` with `unitPrice: 9999` when category `unitPrice` is `500` -> DENIED.
6. **Negative Stock Attack**: Seller updating `/categories/{id}` with `remainingQuantity: -5` -> DENIED.
7. **Duplicate Pending Withdrawal**: Seller creating `/withdrawals/{id}` when `user.hasPendingWithdrawal == true` -> DENIED.
8. **Cross-User PII Read**: Seller A reading `/userPrivate/{sellerB}` -> DENIED.
9. **Cross-User Chat Snoop**: Seller A reading `/submissions/{subOfB}/messages/{m1}` -> DENIED.
10. **Blanket List Scraping**: Seller A calling `list /submissions` without `where('userId', '==', uidA)` -> DENIED.
11. **ID Poisoning**: Creating `/categories/<150-char-invalid-id>` -> DENIED (`isValidId`).
12. **Client Timestamp Forge**: Creating `/transactions/{id}` with backdated `createdAt` != `request.time` -> DENIED.
