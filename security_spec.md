# Security Specification — Dokya Services à Domicile

## 1. Roles & Authorization
- **client**: Signs in via Phone SMS OTP or Google. Creates `service_orders` (for `car_wash` or `home_cleaning`), confirms live online payment (`hasPaidOnline: false -> true`), reads own orders and own `service_orders/{orderId}/secrets/pin`. Cannot read other users' PII, cannot accept/complete orders, cannot write `platform_revenues` or `withdrawal_requests`.
- **operator**: Reads `paid_pending_dispatch` orders ONLY where `serviceType == 'car_wash'`, reads own assigned orders. Cannot read `secrets/pin` or `home_cleaning` orders. Can transition `car_wash` orders: `paid_pending_dispatch -> accepted -> in_progress` (only with 10s `arrivalVideoUrl`) `-> completed` (only if `hasPaidOnline == true`, `arrivalVideoUrl` exists, and `completionVideoUrl` exists). Can submit `withdrawal_requests` (`amount >= 1000`, atomic balance deduction).
- **cleaner**: Reads `paid_pending_dispatch` orders ONLY where `serviceType == 'home_cleaning'`, reads own assigned orders. Cannot read `secrets/pin` or `car_wash` orders. Can transition `home_cleaning` orders through the same GPS + 10s Before/After video + `hasPaidOnline == true` completion gates. Can submit `withdrawal_requests` (`amount >= 1000`, atomic balance deduction).
- **admin** (`peter25ngouala@gmail.com` with `email_verified == true`): Full read/write control over `users`, `service_orders`, `service_orders/{orderId}/secrets`, `withdrawal_requests`, `platform_revenues`, and `wallet_adjustments`.

## 2. Invariants
- Fixed pricing enforced in rules:
  - `car_wash`: `totalAmount == 1750`, `providerShare == 1250`, `commissionAmount == 500`
  - `home_cleaning`: `totalAmount == 5000`, `providerShare == 3000`, `commissionAmount == 2000`
- `validationPin` is stored in `service_orders/{orderId}/secrets/pin` and never readable by `operator` or `cleaner`.
- Completion & wallet payout are strictly blocked unless `resource.data.hasPaidOnline == true`, `arrivalVideoUrl` is recorded, and `completionVideoUrl` is recorded.
- Provider `walletBalance` can only increase atomically when completing an assigned `in_progress` order by `+providerShare`, or by Admin manual adjustment/withdrawal rejection.
- Withdrawals strictly enforce `amount >= 1000` and `walletBalance >= amount`.
- Self-escalation to `admin` is blocked on `users/{userId}` create/update.
