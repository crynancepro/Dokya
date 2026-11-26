# Security Specification — Dokya Services à Domicile

## 1. Roles & Authorization
- **client**: Signs in via Phone SMS OTP or Google, then creates a personal 4-digit `secretPin` (stored as a salted SHA-256 hash `sha256$<hex>` in `users/{uid}`). Creates `service_orders` (for `car_wash` or `home_cleaning`), confirms live online payment (`hasPaidOnline: false -> true`), reads own orders and own `service_orders/{orderId}/secrets/pin`. Cannot read other users' PII, cannot accept/complete orders, cannot write `platform_revenues` or `withdrawal_requests`.
- **operator**: Reads `paid_pending_dispatch` orders ONLY where `serviceType == 'car_wash'`, reads own assigned orders. Cannot read `secrets/pin`, `users/{clientId}`, or `home_cleaning` orders. Can transition `car_wash` orders: `paid_pending_dispatch -> accepted -> in_progress` (only with 10s `arrivalVideoUrl`) `-> completed` (only if `hasPaidOnline == true`, both 10s videos exist, and `submittedPinHash` matches `users/{clientId}.secretPin`). Can submit `withdrawal_requests` (`amount >= 1000`, verified against own `secretPin`, atomic balance deduction).
- **cleaner**: Reads `paid_pending_dispatch` orders ONLY where `serviceType == 'home_cleaning'`, reads own assigned orders. Cannot read `secrets/pin`, `users/{clientId}`, or `car_wash` orders. Can transition `home_cleaning` orders through the same GPS + 10s Before/After video + `hasPaidOnline == true` + client `secretPin` completion gates. Can submit `withdrawal_requests` (`amount >= 1000`, verified against own `secretPin`, atomic balance deduction).
- **admin** (`peter25ngouala@gmail.com` with `email_verified == true`): Full read/write control over `users`, `service_orders`, `service_orders/{orderId}/secrets`, `withdrawal_requests`, `platform_revenues`, and `wallet_adjustments`.

## 2. Invariants
- Fixed pricing enforced in rules:
  - `car_wash`: `totalAmount == 1750`, `providerShare == 1250`, `commissionAmount == 500`
  - `home_cleaning`: `totalAmount == 5000`, `providerShare == 3000`, `commissionAmount == 2000`
- Each user's personal 4-digit `secretPin` is stored as a 71-char salted SHA-256 hash (`sha256$<hex>`) in `users/{uid}` and is never readable by other non-admin users.
- Completion & wallet payout are strictly blocked unless `resource.data.hasPaidOnline == true`, `arrivalVideoUrl` and `completionVideoUrl` are recorded, and `submittedPinHash == get(.../users/$(clientId)).data.secretPin`.
- Provider `walletBalance` can only increase atomically when completing an assigned `in_progress` order by `+providerShare`, or by Admin manual adjustment/withdrawal rejection.
- Withdrawals strictly enforce `amount >= 1000`, `walletBalance >= amount`, and `submittedPinHash == get(.../users/$(providerId)).data.secretPin`.
- Self-escalation to `admin` is blocked on `users/{userId}` create/update.
