# First closed-testing AAB

Base: `1795169` on `codex/commercial-session-refresh`, retaining session/data refresh and approved final legal documents. Only the explicit trial activation changes from `9c6f3b3` are integrated. Commercial Android version: **1.0.39**, versionCode **39**, applicationId `ro.icdapps.apartmentbookingmanager`.

Google sign-in verifies existing access; it does not start a trial. The existing Account and access confirmation starts an eligible server-controlled 15-day trial. Expiry preserves local data and permits viewing and export. PREMIUM and OWNER continue to require signed server evidence. Internal fallback state names do not introduce a commercial BASIC plan.

## Billing bootstrap, not an active product

The release contains the existing Google Play Billing 8.3.0 INAPP client and its merged BILLING permission, purchase/restore bridge and server-verification client. `play_billing_enabled=false` and `play_premium_product_id` is empty: no active product or successful real transaction is claimed. Ads and Analytics remain disabled. No production service is modified.

Proposed new product identifier for operator confirmation: `premium_lifetime`. This is a proposed identifier only, not a configured Play Console product. Reuse an existing compatible identifier if one has been created since the last check. Never configure a consumable product or subscription for this entitlement. The price is read from Google Play; the launch price **99 RON** must be configured in Play Console.

After the operator approves uploading the first signed AAB as a draft (without rollout):

1. Create/activate the one-time non-consumable PREMIUM product and its buy option in the commercial Play Console app; set Romania to 99 RON and confirm its actual product ID.
2. Separately approve/configure the backend `PLAY_PRODUCT_ID`, authorized Play Developer API service account and encrypted purchase-token storage. Enable test-purchase acceptance only for the authorized test setup. Do not copy server secrets into the app or Git.
3. Configure the confirmed product ID and enable the native Billing flag in a subsequent version with a new versionCode. Do not enable buying before server validation is ready.
4. Confirm the second account is a License Tester and is enrolled in the selected test track. Use only Google test payment methods; no real charge. The OWNER and review-gift accounts cannot prove purchase entitlement.
5. Test successful, cancelled, pending, restored and revoked purchases. Only a valid backend-signed purchase proof grants PREMIUM; native receipts alone never grant access. Verify data preservation and account separation.

Current Cloudflare settings are not revalidated by this build; the previously expired authorization prevents claiming the production trial/Billing flags or Play credentials are ready. The public commercial endpoint, Firebase configuration and public RSA key are unchanged.

## Signing and installation boundary

The AAB is signed outside Git using the original private keystore. Its certificate SHA-256 must equal `F9:3D:7E:A5:D0:74:12:8F:98:67:70:9C:AA:CA:AB:80:CF:E2:E9:19:58:30:29:67:72:94:5C:BB:4B:0F:2D:95`. No key is created or reset. This does not claim Google Play has already registered the upload certificate; acceptance is verified only at the separately authorized first upload.

Google Play distribution signing differs from the sideloaded APK certificate. Consequently, this build does not promise that a Play-distributed install can update the existing manually installed commercial APK. No installation, uninstall, upload or rollout is performed.
