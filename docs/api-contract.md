# Frontend API contract

Implemented by Django/DRF in `backend/booking`, `backend/commerce` and `backend/identity`. Paths below are relative to `/api/v1`; legacy `/api` routes use the same handlers. Default static builds use `VITE_DATA_MODE=demo`; existing API builds use `VITE_DATA_MODE=api`, `VITE_API_BASE=/api`. `src/shared/api` supports JSON/FormData, cookie sessions and CSRF. Native guest Bearer authentication is described in [mobile-api.md](mobile-api.md). Scope: [product.md](product.md); deployment: [backend.md](backend.md); evidence: [verification.md](verification.md).

## Sessions, versions and errors

JSON responses or 204. Errors: `{message, fields, code?}`; guest authentication adds a stable machine-readable code, and a stale `version` returns 409 with `code:"version_conflict"` (other 409 collisions have no such code). HTTP statuses: 401 absent/expired staff session or invalid guest credentials, 403 forbidden scope/CSRF, 404 missing/inaccessible record, 409 stale version/state/collision, 422 invalid input, 429 rate limit, 503 unavailable SMS delivery. The client maps network failure to 503 and invalid successful JSON to 502.

Browser clients get `/auth/csrf` before writes and send `X-CSRFToken`, including anonymous writes/login. `credentials: include` carries the HttpOnly session cookie. Refresh CSRF after register/login/logout; the web client never stores API auth tokens in localStorage. Staff login accepts `{email,password}`; guest login below accepts `{phone,password}`. Demo staff login accepts `{accountId}` only in the browser adapter; Django never accepts that contract.

Native guest login/refresh use JSON credentials at `/mobile-auth/*`; protected guest requests send `Authorization: Bearer <accessToken>`. Only a validated Bearer token exempts guest domain mutations from cookie CSRF. Invalid Authorization fails with 401 and never falls back to an anonymous guest or a staff/guest cookie. A guest Bearer token cannot authorize staff operations, even with a staff cookie present. Guest ownership, booking transactions and receipt/media access checks remain shared with the web API; see [native session contract](mobile-api.md) for device listing/revocation, 15-minute access, rotating refresh/replay revocation and registration/recovery limitations.

Domain records have string id and integer version. Catalogue/account/booking/review PATCH/DELETE send the version read by the editor. The session profile is a separate self-service name/phone update without a caller-selected identity or version. Parent resort on a room/tariff cannot change; admin can reassign accounts. Audit has no mutation endpoint. Server mutations validate scope and write audit in the same transaction.

| Method / path                                              | Input or result                                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| GET /auth/csrf                                             | `{token}`; initializes guest session                                                                          |
| GET /auth/session                                          | Account or 204                                                                                                |
| POST /auth/login                                           | `{email,password}` → account + cookie                                                                         |
| POST /auth/logout                                          | Clears session, 204                                                                                           |
| GET /demo/accounts                                         | Browser demo only; absent on Django                                                                           |
| GET /categories                                            | `[{id,name}]`: wellness/family/premium/nature                                                                 |
| GET /catalog                                               | `{resorts,rooms,tariffs}`; published resorts, active inventory                                                |
| GET /resorts/:id                                           | `{resort,rooms,tariffs,reviews}`; published profile, approved reviews                                         |
| GET /rooms/:id                                             | `{resort,room,tariffs}`; active physical room under a published resort                                        |
| GET /availability?start=YYYY-MM-DD&end=YYYY-MM-DD&guests=2 | `{roomIds}`; no guest details                                                                                 |
| GET /my-bookings                                           | Website bookings owned by the resolved anonymous session or registered web/native guest                      |
| POST /my-bookings                                          | `{roomId,tariffId,start,end,guests,guestLabel,guestPhone,requestId}` → pending booking                        |
| PATCH /my-bookings/:id                                     | `{status:"cancelled",version}` → booking with cancellation/payment snapshots                                  |
| DELETE /my-bookings/:id                                    | `{version}` → 204. Cancels a pending unpaid hold if needed and removes the entry from the guest list.         |
| GET /workspace                                             | Scoped `{resorts,rooms,tariffs,bookings,accounts,audit,reviews}`; manager accounts list empty                 |
| POST /resorts                                              | Admin creates draft; publication requires active room and tariff                                              |
| PATCH /resorts/:id                                         | Admin/assigned manager edits fields + version                                                                 |
| DELETE /resorts/:id                                        | Admin `{version}` archives; current/future active bookings block archival                                     |
| POST /rooms, PATCH /rooms/:id                              | Scoped create/update; physical room number unique within resort                                               |
| DELETE /rooms/:id                                          | Scoped `{version}`; any historical booking reference prevents deletion                                        |
| POST /tariffs, PATCH /tariffs/:id                          | Scoped create/update                                                                                          |
| DELETE /tariffs/:id                                        | Scoped `{version}`; historical booking references prevent deletion                                            |
| POST /accounts, PATCH /accounts/:id                        | Admin manages manager; creation requires password, edit optionally replaces it                                |
| POST /bookings                                             | Staff request; same price/collision rules, starts pending                                                     |
| PATCH /bookings/:id                                        | Scoped `{status:"cancelled",version}`; manual approval/rejection returns 409                                              |
| GET /reviews?resortId=:id                                  | Approved public reviews, newest 100                                                                           |
| GET /reviews/:id | Staff review detail for an administrator or the owning manager, including pending reviews. |
| POST /reviews                                              | `{bookingId,rating,text,photos}`; own completed confirmed website stay, guest only                            |
| PATCH /reviews/:id                                         | Scoped `{version,status:"approved"\|"rejected",reply?}`                                                      |
| POST /media                                                | Multipart `{file,resortId}` for scoped staff, `{file,bookingId}` for eligible guest review → `{id,url,kind,alt}` |
| GET /media/files/:id                                       | Authorized managed file; private delivery or short-lived S3 redirect; inaccessible file gives 404            |
| POST /payments/demo                                        | `{bookingId,requestId,outcome:"success"\|"failed"}` → payment                                                |
| GET /cancellation-preview/:id                              | Owner/scoped staff refund estimate; `?asStaff=true` explicitly selects staff authorization                    |

## Guest phone registration, login and password reset

Guest authentication is separate from staff `/auth/*`; a GuestAccount never grants staff permissions. Session response is `{authenticated,account:{id,phone,phoneVerified}|null,profile:{id,name,phone,avatarUrl,version,createdAt,updatedAt}|null,mode:"demo"|"disabled",registrationMode:"password"|"challenge"|"disabled",passwordResetAvailable:boolean}`. `phoneVerified` is true only for a recorded genuine verification; demo OTP and temporary registration leave it false. `avatarUrl` is a stable authorized file URL or null. Responses are no-store and contain no opaque owner, password or OTP hashes.

| Method / path | Input or result |
| --- | --- |
| GET /guest-auth/session | Current guest session response (anonymous uses false/null/null) |
| POST /guest-auth/challenges | `{phone,purpose:"register"\|"reset"}` → `{challengeId,expiresAt,retryAfterSeconds:60,mode:"demo",demoCode,message}` |
| POST /guest-auth/register | `{challengeId,code,name,password}`; when temporary mode is explicitly enabled, `{phone,name,password}` → authenticated session, 201 |
| POST /guest-auth/login | `{phone,password}` → authenticated session, 200 |
| POST /guest-auth/reset | `{challengeId,code,password}` → `{ok:true,mode:"demo"}`; revokes old guest sessions, does not sign in |
| POST /guest-auth/logout | `{}` → anonymous session response; rotates session/CSRF, preserves independent staff identity |

Phone is normalized to Kazakhstan mobile format `+77` followed by nine digits; spaces, parentheses, hyphens and an eleven-digit leading `8` are accepted. Name is 1–80 characters. Guest password is 8–128 Unicode characters; digits, uppercase letters and symbols are not required. This policy applies to registration and reset, not staff passwords. Codes are six-digit strings (keep leading zeros), expire in five minutes, allow at most five attempts, and are single-use/browser-bound/purpose-bound. Repeating `/challenges` after 60 seconds invalidates the previous code. The browser must retain its session cookie between requesting and redeeming a code.

Machine error codes: `phone_invalid`, `weak_password`, `name_invalid`, `invalid_request`, `invalid_credentials`, `invalid_code`, `code_expired`, `resend_cooldown`, `rate_limited`, `sms_unavailable`, `already_authenticated`, `phone_change_requires_verification`, `method_not_allowed`, `not_found`. Reset/challenge responses use generic messages for existing and unknown phones; reset of an unknown phone does not create an account. See [backend.md](backend.md#guest-phone-authentication-api) for exact rate limits and delivery integration seam.

**OTP is explicitly DEMO**: code exposure requires both DEBUG=True and GUEST_AUTH_DEMO_OTP=True. Otherwise challenge creation/redemption and reset return503 `sms_unavailable`; password login remains available. No SMS is sent, and demo codes do not prove phone possession.

**Temporary registration without SMS (owner decision 08.11.2026):** server-only `GUEST_AUTH_ALLOW_UNVERIFIED_REGISTRATION=True` enables the strict `{phone,name,password}` registration body independently of DEBUG. Default is false. The session advertises `registrationMode=password`; passwords retain 8–128 characters and normal hashing, CSRF and per-phone/IP rate limits. The phone is an unverified login identifier, never recovery proof. Existing phone/profile identities cannot be replaced or merged; phone/profile locks and unique constraints enforce one identity under concurrent signup. Session/owner rotation and adoption of only the current browser profile remain the same as challenge registration. Turning the flag off leaves existing password logins working and restores challenge-only registration. Reset is never bypassed: `passwordResetAvailable=false` hides its form until a real provider is connected (local DEBUG demo still supports its separate test reset flow). No fixed code, public OTP or SMS simulation is enabled in production. `booking.0012` adds nullable `GuestAccount.phone_verified_at`, preserving all old accounts as unverified; no past demo proof is promoted to actual verification.

Registration adopts only this browser's anonymous profile/website history, rotating opaque ownership so the old anonymous cookie loses access. Login to an existing account never merges this browser's unrelated history by phone. Password reset invalidates all guest session versions across devices, including receipt/payment/review/booking ownership checks. Guest logout/account switching drops the previous guest identity. New anonymous booking is forbidden (401 guest_login_required). Legacy anonymous history remains readable/adoptable and cannot be recovered by phone alone.

## Profile, stay and receipt routes

| Method / path                                        | Input or result                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| GET /profile                                         | `{profile,bookings}` for current guest session; creates an empty session profile if absent             |
| PATCH /profile                                       | `{name,phone}` only; rejects identity/role/owner overrides; returns own profile/history                |
| POST /profile/avatar                                 | Multipart `{file}`; signed-in guest only; returns `{profile}` with stable `avatarUrl`                  |
| DELETE /profile/avatar                               | Signed-in guest removes current avatar; returns `{profile}` with `avatarUrl:null`                     |
| GET /guests/:id                                      | Staff `{profile,bookings}` with history filtered to their resort; no matching scoped history gives 404 |
| POST /bookings/:id/check-in                          | Scoped `{version}`; confirmed+paid, inside stay dates, not already arrived                             |
| POST /bookings/:id/check-out                         | Scoped `{version}`; confirmed+paid, currently checked in                                               |
| GET /receipts/:paymentId                             | Owner or scoped staff `{receipt,payment,refund}`; failed/foreign receipt gives 404                     |
| GET /receipts/:paymentId/pdf                         | Same access; PDF attachment, Cache-Control no-store                                                    |
| GET /analytics?start=&end=&resortId=&granularity=day | Scoped event analytics, described below                                                                |

Profile fields: id/name/phone/avatarUrl/version/createdAt/updatedAt. The server resolves its owner from the registered web/native guest account or anonymous session. Authenticated PATCH /profile can change name, but phone must normalize to the account phone; changing it returns422 `phone_change_requires_verification` until a separate verification flow exists. Avatar changes use separate upload/delete endpoints, require a registered guest and cannot target an arbitrary profile. Replacing/removing an avatar makes the previous file inaccessible through its stable API URL; an already issued S3 signed URL may remain valid until its 60-second expiry. Website bookings link guestProfileId and retain their own contact snapshots; a booking contact phone never changes the account/profile's verified phone. Booking additionally returns stayStatus (`not_arrived/in_house/checked_out`), checkedInAt and checkedOutAt. Cancellation after check-in is refused. Checkout does not change the original booked date range or automatically issue a refund.

Successful payments additionally return `receiptUrl: "/receipts/:id"`; failed attempts return null. Receipt JSON is `{receipt,payment,refund}`. Receipt contains number, issuedAt, paymentId, bookingId, resortName, resortAddress, roomName, unit, start/end, guests, guestLabel, tariffName, regularNightly, nightly, nights, discountPercent, total, currency, checkinAt/timeZone, paymentMode, source, notice and legacySnapshot. Phone is omitted. The original snapshot is saved in the payment transaction and never changed by refunds; current refund is a separate `{amount,percent,createdAt}` or null. Legacy successful payments without a receipt are frozen on first authorized read and marked legacySnapshot:true, using immutable booking details and current address/missing catalogue fallback values.

`source:"demo"` is mandatory today. This is not a receipt delivered by Kaspi. A future real integration must retain the provider-delivered receipt file/URL after verified payment; no such provider API/schema has been implemented. PDF uses embedded OFL Noto Sans and is explicitly non-fiscal/demo. No public receipt access token or automatic external sharing exists; frontend may download/share a file at the user's action.

## Catalogue and accounts

- Resort: name, city, address, subtitle, description (≤3000), descriptionAfter (≤5000), staffWhatsApp, twoGisUrl, feature, lat/lng, rating/reviewRating and reviewCount (read-only approved-review aggregates), status (`draft/published/archived`), category (`wellness/family/premium/nature`), resortClass (`standard/comfort/premium`), checkInTime (`HH:mm`), timeZone (IANA, default Asia/Almaty), amenities, media, bookingFeePercent (read-only decimal string/null). Classes are product labels, not certified star ratings.
- Room: resortId, number, category (`standard/comfort/suite`), title, description (≤5000), descriptionAfter (≤5000), amenities, media, area (1–1000), capacity (1–4), beds, price (integer KZT/night), status (`active/maintenance`). Active bookings restrict maintenance and capacity reduction.
- Tariff: resortId, name, description, supplement (KZT/guest/night), features, status (`active/disabled`), priceKind (`regular/discount`), discountPercent (regular: 0; discount: 1–90).
- Amenities/features: string arrays, up to 30 entries of 200 characters; newline-separated text accepted on write. Media: `{kind:"image"|"video",url,alt}` array; API max 20, alt max 200. New uploads return canonical `/api/media/files/:id` URLs, including through `/api/v1`. Save validates asset purpose, kind and resort/booking ownership. Existing illustrative HTTPS and `/assets/`/`/media/` paths remain readable, without credentials/traversal; the UI uses file selection rather than URL entry.
- Account: name, login, resortId, role (`admin/manager`, server controlled), status (`active/disabled`), version. Password is write-only, at least 12 characters, required on manager creation. Unique email; invitation/reset email delivery absent. Superuser/admin cannot be edited via manager endpoints.

`description` remains the first text block; `descriptionAfter` is an optional second block displayed after the existing image/video gallery. New optional fields default to an empty string; missing fields on PATCH preserve their values, `""` clears them. `staffWhatsApp` accepts an optional leading `+` and 8–15 digits with a nonzero first digit; storage normalizes the leading `+`. `twoGisUrl` accepts only HTTPS URLs on `2gis.kz`, `2gis.com`, `www.2gis.kz` or `www.2gis.com`, no credentials and no port except 443. `locationVerified` (boolean, default false) means staff confirmed the current lat/lng; changing lat or lng without sending `locationVerified` in the same request resets it to false on the server and in the demo transport. Guests see unverified points as approximate. Both contacts are public property data and room pages can use their parent resort's values. Existing version, resort ownership, media access and audit checks apply to edits.

## Booking and price snapshots

Booking contains id/version, resortId, roomId, tariffId, start/end, guests, guestLabel/guestPhone, status, source (`website/staff`), createdAt; frozen resortName/roomName/unit/tariffName, regularNightly, priceKind, discountPercent, nightly, nights, total, cancellationPolicy. It also returns payment (object/null), paymentTerms, onsitePayment, reviewId and reviewStatus (null or pending/approved/rejected). `total` remains accommodation cost for compatibility; new consumers use `paymentTerms.total` for the full customer amount and `paymentTerms.onlineAmount` for checkout. Legacy bookings without recorded cancellation terms use a stable 14:00 Asia/Almaty default.

```text
for each night:
  roomPrice = matching seasonal period price, otherwise room.price
  regularNightly = roomPrice + tariff.supplement × chargeableGuests
  nightly = floor((regularNightly × (100 − discountPercent) + 50) / 100)
total = sum(nightlyBreakdown[].nightly)
```

The server ignores client total/discount overrides. Dates are `[start,end)`, 1–30 nights, before advertised check-in. Unexpired pending and confirmed reserve inventory. Successful payment atomically transitions pending → confirmed; manual confirmed/rejected requests return 409. Guest/scoped staff may cancel an eligible pending/confirmed booking. Expired pending → expired is a system action. Existing legacy confirmed/unpaid records can still pay; old pending records with null holdExpiresAt remain held until paid/cancelled (migration policy must be decided before production).

POST requires UUID requestId. Identical validated payload/owner/key returns the original booking with its current state and frozen price; changed payload/owner returns 409. A failed payment leaves the hold pending. Retrying the same payment key never repeats confirmation or receipt creation. New requests after payment, cancellation or expiry fail. Hold duration is BOOKING_HOLD_MINUTES (default 15, 1–120), capped at advertised check-in. holdExpiresAt is server time; client timers are informational.

## Demo payments and cancellation

This is an internal Kaspi-themed simulator, **not an official Kaspi API/sandbox integration**. No bank calls, card details, bank QR codes or real money movements. It remains a simulator in both data modes.

Payment: `{id,bookingId,status,paymentMode:"demo",provider:"kaspi-demo",currency:"KZT",amount,refundedAmount,createdAt}`. Status: paid/failed/partially_refunded/refunded. Website owner uses POST /payments/demo; scoped staff uses POST /payments/demo/staff only for source=staff orders (guest orders cannot be marked paid by this staff endpoint). Both accept `{bookingId,requestId,outcome:"success"|"failed"}`; the simulated outcome is NOT a trusted production-bank interface. One successful payment per booking, original amount frozen, payment/confirmation/receipt/audit atomic. Browser writes require CSRF; guest Bearer never grants staff payment permission.

Cancellation policy freezes `{mode:"demo",checkinAt,checkInTime,timeZone,partialRefundPercent:70,policyText}` when booking is created. Preview adds `{paidAmount,refundAmount,refundPercent,hoursBeforeCheckin,actorKind}`. At least 48h gives 100%; at least 24h but less than 48h gives 70%; under 24h gives 0%. Refund = floor(paidAmount × percent / 100). No successful payment means zero paid/refund amounts. Staff and guest use the same schedule; actorKind records initiation, not a policy override.

Preview is an estimate. Cancellation recomputes under the same resort lock as booking/payment mutations. Booking status, refund and audit commit atomically. Finalized refunds are immutable; later preview returns saved values with finalized:true. Booking.cancellation contains the saved calculation. Zero refund still permits cancellation and releases inventory; payment remains paid with refundedAmount 0.

## Reviews and files

Public review: `{id,resortId,rating,text,photos,reply,createdAt,verifiedStay:true}`. Staff output adds version/status/bookingId. Guests submit one review per owned completed confirmed website booking. Text 10–3000 characters, rating 1–5, max 6 photos. Initial pending; scoped manager/admin approves/rejects or replies. Only approved reviews affect aggregate rating/public list. No general comment thread or guest edit/delete endpoint.

POST /media requires browser CSRF or an authenticated native guest Bearer token. Staff need a non-archived assigned resort; guests need an owned completed booking without a review. Images: JPEG/PNG/WebP ≤8MiB/20MP, re-encoded to JPEG max 2400px with EXIF removed. Staff videos: MP4/WebM ≤40MiB, basic header checks. Avatar uploads use POST /profile/avatar with the same image rules and require a signed-in guest. Upload responses expose `{id,url,kind,alt}`; no object-storage key or permanent public bucket URL is returned.

Each upload creates `MediaAsset` metadata owned by a resort, review booking or guest profile. Catalogue/review uploads are attached by a later save, which checks the asset's scope and kind. Storage is private: local `backend/private-media` or configured Supabase S3. The stable canonical `/api/media/files/:id` endpoint evaluates permissions for every request; local delivery supports Range, configured S3 delivery redirects to a signed URL valid for 60 seconds. Responses use `private, no-store`; signed URLs must not be persisted in catalogue data. Public access requires a linked published resort/active room or approved review. Avatars require the owner or staff with access to that guest's booking; they are not public review photos.

Rolling 24-hour upload limits are 500MiB per resort's catalogue and 50MiB per avatar profile/review booking by default, at most 100 assets in each scope; settings can lower these limits. Over-limit uploads return429. Image/video files and aggregate incoming multipart requests have size limits. `cleanup_media` defaults to a dry run; `--delete` removes only metadata-backed unreferenced files older than 24 hours. Current references are retained. Object-store writes and database commits are not atomic, so reconciliation after failures remains required. Video decoding/transcoding, codec/duration validation and malware analysis are not implemented.

The Supabase private schema and bucket have been provisioned, but Django-to-Supabase SQL/S3 credentials and live application uploads remain unverified. The bucket accepts normalized JPEG plus MP4/WebM and has a 40MiB object limit; this does not replace the endpoint's stricter image limits. See [Supabase setup state](supabase.md).

## Limits

Workspace is a full catalogue/booking snapshot with newest 500 scoped audit/review entries; public reviews max 100. Pagination/search/export remain future work. Audit stores before/after with password/guestPhone excluded, including demo_payment/demo_refund events; DB administrators can still modify data.

API guest ownership resolves a stable registered web/native account owner or an opaque anonymous session owner. Demo uses tynys:workspace:v2 in localStorage and per-tab employee selection; browser tools can modify it, and it is not a secure shared account database. Demo uploads persist blobs in IndexedDB with stable local references and temporary display object URLs; this is per-browser/origin storage, not a shared media service. Demo time policy is fixed to Asia/Almaty; roles are not security. Deployment and verification are documented separately above.

## Analytics contract

GET /analytics is staff-only. Parameters: start/end date-only, inclusive, 1–366 days; default end today in Asia/Almaty and preceding 27 days; optional resortId (must be authorized); granularity day/week/month. Boundary years 0001/9999 are rejected to protect interval arithmetic. Previous period immediately precedes start with equal duration.

Response: `{period:{start,end,granularity,timeZone},previousPeriod:{start,end},paymentMode:"demo",totals,previousTotals,series,byResort,byRoom,resorts,truncated}`. Metric fields: bookingCount, bookedAmount, grossReceived, refunds, netReceived, reviewCount, averageRating. Totals/breakdowns also carry statuses:{pending,confirmed,rejected,cancelled}. Series rows add date and omit statuses. Weeks start Monday and months on day 1; bucket labels can precede start, but events are still limited to the requested interval. Missing buckets are zero-filled; averageRating is null when no approved reviews exist.

Booking count/value uses booking.createdAt, including cancelled/rejected requests. Gross uses successful payment.createdAt and original amount, even after refund; failed attempts are excluded. Refunds use refund.createdAt, not booking/payment dates. Net = grossReceived − refunds, may be negative and is not profit. Reviews count all creation events, while averageRating only includes currently approved reviews created within the period (rounded half-up to 2 decimals).

byResort rows add resortId/name; byRoom adds roomId/resortId/name/number. They include all authorized catalogue records, even archived/maintenance/zero-activity, rank netReceived descending then id ascending and cap 500 each with truncated flags. Totals/series remain full-scope. resorts contains all authorized filter options even when resortId selects one. Backend uses scoped database aggregates. Demo additionally returns refundDataIncomplete when legacy positive refunds lack event timestamps; those unknown-date events are omitted, never assigned an invented date.


## Seasonal pricing and child tariffs — 2026-10-27

`Room.pricePeriods`: up to 60 `{label, start, end, price}` periods. Start inclusive/end exclusive; price = room base integer KZT per guest/day (0..10,000,000), no overlaps. Missing field on PATCH preserves periods; `[]` clears them. Room version/tenant/audit checks still apply; PostgreSQL exclusion constraint is the final overlap guard.

Staff class-wide seasonal pricing uses `GET /resorts/:id/class-pricing?category=standard|comfort|suite` and `POST /resorts/:id/class-pricing`. Only platform admin or the resort's owning manager may use them; accountant and guest access is denied. Browser writes require CSRF; native staff authentication uses the same scope checks.

GET returns `{resortId,resortVersion,category,roomCount,rooms:[{id,number,title,status,version,pricePeriods}]}`. POST sends `{resortVersion,category,rooms:[{id,version}],period:{label,start,end,price}}` and returns `{resortId,category,appliedCount}`. Root/nested unknown fields and duplicate room IDs are rejected. The UI reads the preview when the dialog opens or the class changes; it submits those exact versions and offers an explicit reload after a stale-version rejection.

The action explicitly applies to **all current rooms of the selected class**, including maintenance rooms (maximum 2000). Under the shared resort transaction lock, the server compares the exact room set and every version plus the resort version. Any changed membership/version returns409 `class_pricing_stale`. Any existing intersecting period or a room already at the 60-period limit returns409 `class_pricing_conflict`; no room is changed. Touching `[start,end)` boundaries are allowed. Success inserts the period on every room, increments every room version and creates one class-level audit event. Repeated/concurrent submissions using the same preview cannot duplicate the period. Archived resorts reject writes.

This is an explicit bulk operation, not an inherited class rule: future rooms do not inherit it. Individual periods are preserved, and can be edited/removed afterwards in each room's editor. Existing booking/receipt snapshots are never recalculated. Public room/class calendars and new quotes immediately read the same stored periods; an already-open client calendar refreshes on its next API read. The staff input is accommodation-only KZT/night; the public calendar applies the existing customer-facing markup separately.

New bookings use pricing version 5. Children aged 0–1 at check-in pay zero for accommodation and the selected tariff. Children aged 2–13 pay the guest price and guests aged 14+ use the general guest count. Everyone counts towards capacity and the party requires at least one adult. The client sends transient `childrenBirthDates` for server age calculation. Legacy `childrenAges` accepts up to three check-in ages from 0 to 13 and requires fewer ages than guests. Omitted ages preserve the all-paid quote. The legacy tariff flag remains in the API for compatibility.

Pricing version 5 snapshots include `childrenAges`, `freeChildren`, `chargeableGuests`, `childrenUnderTwoFree`, and daily price lines in `nightlyBreakdown`. Varying daily prices set `nightly` and `regularNightly` to null. Consumers use the frozen `total` and daily lines. Older booking and receipt snapshots retain their original prices and fields.

## Infrastructure probes

`GET /health/live`: process 200 without DB. `GET /health/ready`: PostgreSQL SELECT 1; 200 or 503, JSON status only, no-store. Outside /api auth; restrict/rate-limit probes at ingress. No S3/SMS/payment/migration check.

## Platform commission and hold expiry

Staff workspace resorts include `commissionPercent` (decimal string or null), writable only by platform admin; a manager submitting it gets 403. Public catalogue/profile serializers expose the same rate through read-only `bookingFeePercent`, without exposing `commissionTerms`. Since 2026-11-08 the rate is a platform booking fee **added to** accommodation cost, not a deduction from the property's price. New bookings require a configured positive rate; null/zero returns 409 `booking_fee_not_configured`, and a rounded fee below 1 KZT returns 409 `booking_fee_too_small`.

`paymentTerms` is frozen server-side at creation: `{version:1,total,accommodationTotal,mode:"percent",value:"10.00",onlineAmount,onsiteAmount}`. The fee is `ROUND_HALF_UP(accommodationTotal × percent / 100)` in integer KZT; `onlineAmount=fee`, `onsiteAmount=accommodationTotal`, `total=accommodationTotal+fee`. For example base 280000 + 10% gives total 308000, online 28000 and onsite 280000. Booking `total` and nightly lines still represent base accommodation. Client amounts/rates never control a payment attempt. Verified online payment confirms the booking; cancellation/refund percentages apply only to the captured online amount.

Historical snapshots without paymentTerms are **not rewritten**: the response derives `{version:0,total:oldTotal,accommodationTotal:oldTotal,mode:"full",value:"100",onlineAmount:oldTotal,onsiteAmount:0}`. Existing attempts/receipts keep their original amount. New staff-only `commissionTerms` retain percent/amount/currency/estimate/refundHandling but use `basis:"accommodation_markup"` and `resortAmount=accommodationTotal`. This estimate is not a bank split, payout or proof of a property's collection; bank fees and commission accounting after refunds remain separate.

Run `manage.py expire_payment_holds` every minute in deployment. The command is idempotent, orders resort locks and audits expiry. New bookings also expire stale holds under the resort lock before the exclusion check; availability ignores elapsed holds. A payment attempt commits overdue expiry before refusing payment. Paid bookings never expire. Late real bank events after expiry require a separate reconciliation/refund workflow, never blindly recreate inventory. This simulator does not implement provider callbacks.

### Booking voucher and collection at the property (2026-11-08)

- `GET /bookings/:id/voucher` returns `{number,bookingId,guestName,resortName,roomName,unit,start,end,guests,status,paymentMode,paymentTerms,onlinePaid,refundedAmount,onsitePayment,checkInTime,timeZone,generatedAt}`; `GET /bookings/:id/voucher/pdf` returns an attachment. Website guest ownership uses `guest_owner`; admin/accountant can read across the platform and a manager only within owned resorts. Unpaid booking returns 409. A paid/refunded/partially-refunded booking retains access for history; cancelled state is marked invalid in the PDF. This is a booking ticket, not a Kaspi or fiscal receipt. Both responses are no-store and have no public share token.
- Booking responses include `onsitePayment:{status:"due"|"recorded",amount,method:"cash"|"card"|null,recordedAt:string|null}`. With no record, amount is the frozen onsite amount (zero on legacy full-online bookings). With a record, it is the amount attested by staff. This object is not a bank event.
- `POST /bookings/:id/onsite-payment` accepts exactly `{version,method:"cash"|"card",received:true}` and returns the staff booking. Only active admin or owning manager can write; accountant/guest cannot. Browser CSRF or validated staff Bearer applies. Amount is taken from frozen terms, never request input. Booking must be confirmed, have a successful unrefunded online payment, not be checked out, and be within its stay dates using the property's timezone. Positive onsite amount is required.
- The resort transaction lock, unique per-booking record and transactional audit make same-method retries idempotent, including the original version; a different method after recording conflicts. The first write checks the booking version and increments it. There is no public edit/delete or money-transfer operation. After recording, cancellation is blocked for reconciliation; check-in on a fee-based booking requires the record first. Checkout and existing historical terms remain unchanged.
- With server-only `PAYMENTS_INLINE_CHECKOUT=True`, checkout/refresh can run one eligible durable leased create/verify job after its creation transaction commits. Scheduler recovery remains necessary. An interrupted or ambiguous external create is recovered by lookup, never repeated blindly; a browser transition is never payment evidence.


## Staff placement planner (2026-11-04)

- Staff `POST /bookings`: `tariffId` is optional. Omitted means room-only seasonal/base price with zero tariff supplement/discount; snapshot includes `pricingBasis: "room"` and `tariffName: ""`, response `tariffId: null`. Existing callers with an explicit valid tariff retain tariff pricing. Guest `POST /my-bookings` still requires tariff.
- `GET /workspace` booking includes `staffNotes: string`; guest/profile/receipt APIs do not expose notes. Existing stay and payment fields drive the calendar. Calendar colors do not constitute booking/payment transitions.
- `POST /bookings/:id/notes`: `{ "version": 2, "staffNotes": "…" }` -> updated staff booking; 401/403 unauthorized, 409 stale version, 422 invalid/non-string/>2000 characters. Empty string clears a note. Staff tenant scope and CSRF apply. Audit includes version/length only, not content. `/api/v1` and legacy `/api` share these contracts.
- Calendar interval is `[start,end)`; actual `checkedInAt`/`checkedOutAt` drive blue/purple, confirmed/not-arrived is green, unexpired pending is amber. Cancelled/rejected/expired are kept in the list. Early checkout does not alter reserved interval or refunds. Workspace remains unpaginated; window-scoped API is a future scaling task.


## Guest availability calendar

`GET /api/v1/availability-calendar` (also `/api`) takes `resortId`, `category` (`standard/comfort/suite`), `month` (`YYYY-MM`), optional `roomId`, `guests` (1–4, default 1), and optional `arrival` (`YYYY-MM-DD`). Published resorts and active rooms only; without `roomId` the calendar aggregates the selected class; with it, only the matching physical room. A missing/hidden resort or mismatched room returns 404; unsupported parameters return 422. Invalid input returns 400/422. Months are bounded from the property's current month through the month containing today + 365 days. Arrival must be within that year. When selecting departure, the result may extend into the month containing arrival + 30 days. `followingDays` contains up to six dates ending the final calendar week when an arrival is selected. They use the same continuous-place availability checks as `days`.

Response: `{month,today,timeZone,totalRooms,days:[{date,availableRooms,departureRooms,bookable}]}`. `totalRooms` counts matching physical rooms with enough capacity. `availableRooms` is the free room count for that night. `bookable` excludes past days, today after advertised local check-in, and days beyond the one-year arrival horizon. Confirmed bookings and unexpired pending holds occupy `[start,end)`; cancelled/expired holds do not. No guest, booking ID, phone or room ID list is returned. Responses are no-store. The server uses one bounded overlapping-range read, not one request per date.

Each day also contains `price`, `regularPrice`, `priceKind:"discount"|"seasonal"|"regular"|null`, `hasPricePeriod` and `periodLabel`. Prices are whole-KZT customer-facing amounts for **one guest-day, including the configured platform markup, before tariff supplement/discount selection**; the availability request's `guests` count is applied to the displayed amount. The shared room-day pricing function applies seasonal intervals `[start,end)`. For a class, choose the lowest current price only among rooms available that day and matching capacity/class; ties use stable room ID internally. `regularPrice` is the base price of that same selected room with markup, not an unrelated class minimum. Exact-room requests use only that room. An active period below base is `discount`; a period at/above base is `seasonal` (never presented as a discount); outside a period it is `regular`.

No eligible available night means both prices and priceKind are null, hasPricePeriod false and periodLabel empty, including past/busy/out-of-horizon days. A day that only permits departure has no invented night price. Null/zero unconfigured markup keeps base display compatibility; booking creation still rejects an unconfigured fee. Calendar values are current per-night quotes, not a held/frozen booking or a whole-stay tariff quote; whole-stay markup is rounded once on the final accommodation total. The server prefetches monthly periods in one read and does not query per room/day.

With `arrival`, `departureRooms` counts rooms available continuously for `[arrival,date)`, from 1 to 30 nights. A night marked occupied may still be a valid check-out date, since that night is not part of the stay. Two separately free nights in different rooms never imply a single available stay. Calendar selection then runs the existing `/availability` range check; creation revalidates transactionally under the resort lock. These counts are a point-in-time view, not an inventory reservation. Demo implements the same contract against its own browser storage.


## Банковский sandbox checkout

Канонический новый контракт: [payments.openapi.yaml](contracts/payments.openapi.yaml); проверяемые обезличенные формы ответов: [halyk-sandbox.json](contracts/fixtures/halyk-sandbox.json). Оба префикса `/api/v1` и `/api` используют одинаковые handlers. `POST /payments/checkouts` принимает только bookingId, requestKey, locale; contacts для общего sandbox генерируются сервером и вымышлены. Staff routes отдельные, только для staff-source брони своего объекта. GET читает локальный статус, POST refresh ставит durable сверку. `/payments/config` сообщает доступность. При закрытом protocol gate возвращается 503, без подмены симулятором.

## XPayment: расширение банковского контракта, 06.11.2026

`xpayment` — отдельный provider, `production` — тип его внешнего API; опубликованного денежного sandbox не найдено. До настройки и приёмки провайдер недоступен. Сумма, валюта, merchant binding и provider определяются сервером. Исторические `halyk_epay/sandbox` и `kaspi-demo/demo` не меняют тип при переключении нового checkout. Клиент должен читать provider/environment сохранённой попытки и не выводить sandbox-ярлык для XPayment. Нельзя подтверждать бронь из перехода по QR/deep link или страницы возврата.

`POST /payments/providers/xpayment/callback` доступен под `/api/v1` и совместимым `/api`. Это endpoint провайдера без пользовательской сессии; он принимает ограниченное тело с `event_version="1"`, `source="xpayment"`, UUID `delivery_id`/`payment_id` и допустимым событием. `X-xPayment-Signature` проверяется как hex HMAC-SHA256 исходных байтов тела с серверным секретом. Повторная доставка дедуплицируется в БД. Callback ставит независимую GET-сверку; данные тела не являются финансовым доказательством, включая подписанный тест из кабинета провайдера.

Завершённый возврат требуется подтвердить отдельно от принятого POST. Неизвестные статусы, чужой аккаунт/заказ, сумма или валюта, поздняя оплата и неясный исход операции не разрешают оформление брони. XPayment не предоставляет документированный receipt API: `receiptUrl` остаётся null, пока настоящий документ не получен поддержанным способом. Подготовка и уточнения контракта — [xpayment-integration.md](xpayment-integration.md).


## Accounting and documents (2026-11-08)

All paths use `/api/v1` or legacy `/api`. Staff cookie + CSRF for writes. Finance: platform admin/accountant; document operations and issuer requisites: platform admin/owning manager only (2026-11-10). Accountant has no workspace/catalog/stay/account mutation privilege. Existing admin-only accounts API accepts `role: manager|accountant`; password hashing and credential-version invalidation remain.

- `GET /accounting?resortId=&start=YYYY-MM-DD&end=YYYY-MM-DD&paymentMode=production|sandbox|demo&search=&page=1`: authorized resorts, period, totals (received/refunded/net), count, page, bookings (50); compatibility document fields are empty (`documents:[]`, `documentCount:0`). Max period 366 days; dates are financial events in Asia/Almaty, booking list uses creation dates. No environment mixing. Net is not profit. Search only filters bookings.
- `GET /accounting/export`: same booking filters, CSV up to 5000 records, spreadsheet-formula prefixes escaped.
- `GET/PATCH /accounting/company/:resort`: optimistic `version` (0 creates), supplier, bin, address, iban, bank, bik, director, accountant, vatMode=no_vat|included, vatRate=0..100. Also accepts optional `documentDelivery: manual|automatic` (default manual; omitted legacy writes preserve the existing setting). VAT treatment is supplied by authorized document staff, not inferred from booking.
- `POST /accounting/documents {bookingId,kind:act|invoice|cash_order}`: idempotently returns current nonvoided draft/released document; no duplicate number per scope.
- `POST /accounting/documents/:id/refresh|release|void {version}`: draft refresh, checked-out/paid/requisites validation before release, immutable released snapshot. PKO release blocked until cash-accounting domain exists.
- `GET /accounting/documents/:id/pdf|xlsx/download`: authorized attachment, no-store.
- `GET /my-documents[?bookingId=...]` and `/my-documents/:id/pdf|xlsx/download`: active GuestAccount required (browser or native); own released website booking only via guest_owner; no phone matching. Voided/draft/foreign documents hidden. Guest list bounded to latest 200; resortName/start/end labels are included for the separate /documents client page. Companion buyer documents are delivered through the booking owner, not routed to another account by phone.

Ordinary accounting registry/workspace reads do not include guest phone/IIN. The explicit restricted document-guests endpoint described below is the exception for document preparation; generic lists still omit its fields. Audit records document ID/state/version, not company requisites or document contents. Exports are unsigned preparation copies, not bank receipts/registered ESF. Actual checkout attempts invoice+act preparation; incomplete prerequisites or unavailable document encryption defer files without undoing checkout. Per-resort sequences are year/kind scoped. Current company/requisites affect drafts only. Additional line items, ledger, document pagination beyond 200, delivery notifications and signed archive remain follow-up.

For paymentTerms v1, invoice/act amount, unit_price and VAT base remain **accommodation cost**. Their snapshot paidAmount comes from the property's OnsiteSettlement, never the platform fee; platformFeeAmount/platformFeePaidAmount/platformFeeRefundedAmount are separate, alongside customerTotal, onsiteAmount, paymentEvidence and frozen paymentTerms. Release additionally requires recorded onsite amount to equal the frozen onsite amount. Legacy documents retain their full-online payment meaning; released copies are never backfilled or rewritten. An onsite attestation does not enable fiscal/PKO release.

The accounting booking registry and CSV expose accommodation amount, customerTotal, onlineAmount, onsiteAmount and onsitePayment separately. `finance.totals` and `finance.byResort` include `onsiteDue` (confirmed bookings' frozen onsite amount minus the recorded amount, bounded at zero) and `onsiteRecorded`; these follow the selected booking creation cohort, not a cash receipt date. `awaitingPayment` and `confirmedUnpaid` use only the frozen online amount, with legacy total fallback. Platform received/refunded/net remain verified online event sums and exclude staff onsite records. Production/sandbox/demo isolation is preserved.

### Child dates
Booking input accepts optional `childrenBirthDates: [YYYY-MM-DD]`; no confirmation checkbox is required. Legacy `childrenDatesConfirmed` is ignored. Server validates actual calendar dates, birth <= today, completed age 0..17 at check-in, adult/capacity rules and any supplied childrenAges consistency. Dates/confirmation are removed before idempotency fingerprint and persistence; snapshot stores ages only. The requested 12-digit demo input stays in component memory; only its first-six date assumption is submitted as a transient DOB, never the full IIN. Full `iin`/unknown fields are rejected. Legacy display total/nightly/regularNightly/discountPercent are ignored; server pricing remains authoritative. No identity verification is implied.


## 2026-11-08 — Registered checkout and platform finance (supersedes earlier scoped-accountant policy)

`POST /my-bookings` requires an active GuestAccount. Guest label/phone are overwritten from profile.name/account.phone before validation, never used to update the profile. Missing profile name returns 422 guest_profile_incomplete. Idempotent retries ignore contact changes and retain original contact/deadline snapshots. New hold default is 15 minutes, capped at advertised check-in; existing holds remain frozen. Countdown displays holdExpiresAt, does not extend or confirm bookings. Staff manual booking retains contact input.

Accountant may GET `/workspace` (all resorts, no employee accounts/audit/reviews) and `/analytics`, but may not mutate bookings, stay/notes, catalogue or staff accounts. Accountant's resortId is nullable/ignored; new edits save null. Admin/accountant accounting scope spans the platform. Manager remains tenant-scoped.

- GET `/bookings/:bookingId/documents` and `/bookings/:bookingId/documents/:id/:pdf|xlsx/download`: admin all resorts, manager owned resorts only; accountant denied. No financial workspace access is granted to manager. Guest `/my-documents` remains released/owned records only.
- GET `/accounting` adds `finance`: totals, byResort (max 500), platformExpenses, expenses (latest 200, includes voided history), expenseCount. Cash dates use recorded transaction time; booking values use creation period; expenses use occurred_on. Source modes remain separate. Search narrows booking registry/commitments, not payment/expense totals. Commission is frozen order estimate before refund reconciliation, never settled revenue.
- POST `/accounting/expenses`: `{resortId: string|null,date: YYYY-MM-DD,amount: integer 1..10^12,category: bank_fee|operations|marketing|payroll|taxes|other,description: <=240,paymentMode: production|sandbox|demo,requestId: UUID}`. Requires admin/accountant + CSRF. Date cannot be future. Same payload/key retries idempotently; changed payload/key conflicts. No money transfer occurs.
- POST `/accounting/expenses/:id/void`: `{version,reason: 3..240}`. Row lock, version check, audit and retained history. No destructive delete/update.
- GET `/accounting/report.xlsx`: same period/resort/mode/search filters; sheets Summary/Resorts/Expenses (Russian titles). Rejects truncated exports (>500 properties or >200 expenses), forces text cells to prevent spreadsheet formula execution. Not a bank statement or 1C import contract.

Prepared files have per-row loading/errors, PDF preview and persistent Download/Open fallback links for mobile browsers. Blob URLs are revoked on component disposal. No anonymous share URLs are created.

### Partner ownership and admin client directory (2026-11-08)
- Staff `Resort.accountId`: required on POST /resorts, optional on versioned PATCH; changing ownership is admin-only (older managers may round-trip their unchanged accountId). Must reference an active admin/manager; never exposed by public catalog endpoints. Existing disabled ownership remains linked until reassigned.
- Staff account response adds `resortIds` (all owned properties), `createdAt`, `lastLogin`. `resortId` is the first owned property for legacy readers, never an authorization source. POST /accounts allows a manager with no resorts. Assign/transfer in PATCH /resorts, not POST/PATCH /accounts. Manager workspace/analytics include all owned resorts; accountant retains global explicit financial/read permissions.
- Admin `GET /clients?q=&page=1`: `{items:[{profile,account,bookingCount}],count,page,pageSize:25}`. `account=null` is legacy history, not a registered guest. Registered summary contains only id, status, version, createdAt. Search max100, page max100000. No auth/ownership hashes.
- `GET /guests/:profileId`: admin can view guests without bookings, with account summary. Managers only view guests with website bookings in their owned resorts; history remains scoped. Accountant denied.
- Admin `PATCH /clients/:profileId` accepts exactly `{version,status:'active'|'disabled'}`. CSRF/Bearer rules apply; stale version409. Increments account.version and auth_version, invalidates previous sessions even on re-enable; audit contains status/version, not contacts.

## Staff document guest roster — 2026-11-08

This is a separate restricted document-preparation record, not public guest profile data or booking/pricing input. Active admin/owning manager may `GET` and `PUT /bookings/:id/document-guests`; guests, including the booking owner, cannot call it. Browser writes require CSRF; ordinary native credential validation remains unchanged. Responses are no-store. Reads/writes are scoped under the resort lock and audited with version/count/field names only, never identity values.

GET returns `{bookingId,version,expectedGuests,primaryGuest,buyerIndex,guests,complete,missing,updatedAt}`. `primaryGuest` is read-only metadata `{index:0,source:"profile"|"manual",lockedFields:["fullName","phone"]|[]}`. A missing roster has version 0 and buyerIndex null; the first row is prefilled from the explicitly linked profile or manual booking contacts. `missing` contains paths such as `guests`, `buyerIndex`, `guests.0.iin`. PUT accepts **only** `{version,buyerIndex,guests}` as a full replacement; version 0 creates, subsequent writes require the exact roster version and increment it (independent of booking.version). A stale version returns409. Unknown fields are rejected. `guests` holds no more than the booked count (at most four); buyerIndex is null or an index in this list.

For a linked GuestAccount (matching both profile ID and owner), the server overlays the first row fullName/phone from the current profile/account on read and save. Staff cannot override those fields. There is no phone/name account matching; manual bookings without an explicit registered profile retain editable contacts. Companion rows remain editable. This never rewrites released document snapshots.

Each guest row accepts `fullName` (≤160), `iin` (exactly 12 ASCII digits when supplied), `address` (≤240), `phone` (optional `+`, digits/spaces/parentheses/hyphens, 5–32 characters), `iban` (`KZ` + 18 uppercase alphanumeric characters), `bank` (≤100), and `bik` (8 or 11 uppercase alphanumeric characters). Missing fields default to `""`. Empty strings are allowed for incomplete drafts. No passport/identity-document scan, birth date, child-discount flag or arbitrary metadata is collected by this endpoint. Digit format does not verify identity or government eligibility.

Before issuing new accounting documents, the server requires exactly the booked number of rows, every fullName/iin, an explicitly selected buyerIndex and the selected buyer's address. Phone and buyer bank fields remain optional. Draft preparation and download work before completion; release returns409 `document_guests_incomplete` until complete. Existing stay/payment/company/onsite and PKO release restrictions still apply. Supplier requisites continue to come from AccountingCompany, never from these buyer fields.

The original three layouts are populated from the selected buyer: invoice recipient/consignee name/address/IIN and optional recipient IBAN/bank/BIK; act customer details/contact/IIN; PKO payer name in both halves. Other occupants' identities do not enter the document. The buyer is frozen encrypted within each AccountingDocument snapshot; refresh/release of a draft uses current roster data, but released copies never change with later roster edits. Protected guest downloads of their own released document include its buyer requisites in the file, not the other guests' roster. Document lists, public/profile/workspace/booking JSON and audit omit these new sensitive fields.

The full roster and selected-buyer snapshots are authenticated ciphertext at rest, bound to booking/document context. Missing/invalid server encryption configuration returns503 `document_encryption_unavailable`; unreadable/tampered or mismatched ciphertext returns503 `document_data_unavailable` without echoing input. No keys or raw identity values are logged. This staff-entered, stored document IIN is separate from any transient client-side child-age assumption and is never used by pricing.


### Staff audit and login changes (2026-11-08)

`workspace.audit` is populated only for platform admins and is `[]` for managers/accountants. UI visibility is supplementary; server serialization enforces this boundary. Account email changes use the existing admin-only, versioned account workflow; normalized email and username must be unique. Password/version/email/role participate in the staff auth hash, revoking prior browser sessions and native credentials. No guest identity changes or resort ownership changes are inferred from an email edit.


## Staff arrival scan (2026-11-09)

Paid active booking voucher JSON includes `scanCode` (`TYNYS1.` + signed opaque booking UUID); PDF and the guest ticket render it as QR. No guest identity/payment credentials are encoded. Cancelled/refunded/departed vouchers omit the QR; an old printed QR never overrides current server state.

- `POST /staff/arrivals/resolve {code}` accepts the signed QR or manual UUID / `TYNYS-UUID`. Authenticated admin/owning manager only, CSRF/Bearer rules, per-user/IP limits and no-store. Returns `{voucher, booking, state}` where state is ready/accepted/departed/outside_dates; unpaid/cancelled returns409. Resolution does not mutate payment or stay.
- `POST /bookings/:id/accept-arrival {version,method:cash|card,received:boolean}` checks current tenant, payment, stay dates and version under the resort lock. Where an onsite balance is not yet recorded, `received:true` is required. Collection and check-in commit atomically. Repeated acceptance of a still-valid checked-in booking returns its existing state without another payment/arrival event. Client-supplied amount/status is rejected. Accountant/guest cannot accept arrivals.
- Scanning runs locally in the staff browser after a button click. Video frames are not transmitted; camera stops after detection, close, route change and backgrounding. Manual ticket entry remains available when camera permission is denied.

## Staff self profile and document issuer settings

`GET /staff-profile` returns `{profile,resorts:[{id,name}]}`. Profile fields are `id,version,accountVersion,name,jobTitle,contactPhone,login,role`. `version` is the separate `User.profile_version`; `accountVersion` remains the existing security/access version. Managers receive their owned resorts; admins and platform accountants receive all. No guest access.

`PATCH /staff-profile` accepts exactly `{version,accountVersion,name,jobTitle,contactPhone}`. Name is required (100 chars); job title (100) and work phone are optional. Phone is normalized to `+` plus 7–15 digits. Email, access role, another user id and IIN are not accepted. A locked self update requires both versions, returns `{profile,account}`, advances only profile_version and preserves existing authenticated sessions. Admin name edits advance profile_version too and require a matching `profileVersion`; omitting it returns 409 if the name differs. Account creation or legacy account edits with an unchanged name may omit it. The account editor sends this token. Account email/password/role/ownership changes continue to invalidate sessions through security version/hash. Profile audit contains only actor id and before/after version, never phone or job title.

`GET/PATCH /staff-profile/company/:resortId` reuse `AccountingCompany` and the existing CompanyInput contract (`version,supplier,bin,address,iban,bank,bik,director,accountant,vatMode,vatRate`). Managers may configure only their owned resorts; admins/accountants may configure all. Parent resort locks and optimistic company versions protect updates. Metadata-only audit is unchanged. This endpoint grants no ledger/expense/document preparation/release rights to managers; old `/accounting/company/:id` remains admin/accountant-only. Accounting and staff-profile UI share the same CompanyDetails editor and persisted company record. Already released document snapshots remain immutable; signatories are entered explicitly, not inferred from staff job title/name. No staff IIN is collected. Existing separate signing/ESF and cash-order limitations remain.

## 2026-11-10 — employee document delivery

- `GET /accounting/documents`: operational registry, admin/owning manager. Uses the same period/paymentMode/search/page/resort filters, returns `{resorts,start,end,paymentMode,count,page,bookings,documents,documentCount}`. Documents belong to the current page of bookings; financial aggregates/expenses are not exposed to managers.
- `/accounting/company`, `/staff-profile/company`, `/accounting/documents` mutations/downloads, `/bookings/:id/documents` and `/bookings/:id/document-guests` deny accountants. Finance endpoints retain their previous admin/accountant permissions and platform-wide scope.
- AccountingCompany stores `documentDelivery` with its existing optimistic version. `manual` requires explicit release; `automatic` attempts invoice/act release after actual checkout. Both paths share roster, payment/refund, onsite and issuer validation. PKO cannot be released merely because online or onsite payment exists.
- Guest document list and downloads additionally require `booking.checked_out_at` and confirmed booking status, including historical released rows. No browser redirect/date passage grants access. Issued snapshots remain immutable.
- Planner and document editor share one roster per booking, including `/api` and `/api/v1`; successful writes increment its version. UI checks response bookingId, protects unsaved edits and never merges by phone/name or persists identity fields in browser storage.

## 2026-11-12 — Bed/place inventory, long-horizon planner and staff notifications (T001)

- `Room` responses include `places: [{id, roomId, position, label, isActive}]` ordered by `position` (`1..capacity`, labels `102a`, `102b`... using `unitNumber` + suffix). Editing room capacity adds new places or deactivates surplus trailing places only when no active (`pending`/`confirmed`) allocation overlaps today/future (`409` on occupied place removal).
- `Booking` responses include `placeIds: [string]`, `placeLabels: [string]` and `allocations: [{id, placeId, placeLabel, position, checkIn, checkOut, status}]`. Guest booking automatically allocates the first `guests` free active places in `position` order under the resort lock; staff booking (`POST /bookings`) accepts optional `placeIds` (exact length `guests`, same room, active and free for the interval) or defaults to automatic selection. Multiple independent bookings can share the same room on overlapping dates as long as they occupy distinct places and total occupied places per night stay within `room.capacity`.
- `GET /availability-calendar`: each day item returns `{date, available, availableRooms, freePlaces, price, regularPrice, hasDiscount}`. A room is counted in `availableRooms` when its free active places on that date are `>= guests`; `freePlaces` is the sum of free active places across active rooms of the selected scope (class or room).
- `GET /planner?resortId=&roomId=&q=&start=YYYY-MM-DD&end=YYYY-MM-DD` (or `days=30|60|90|120`, default 60 days, maximum 120 nights): authenticated staff (`admin`, owning `manager`, platform `accountant` read-only). Returns `{start, end, days, resorts, rooms, bookings}` scoped to the actor and overlapping `[start, end)`.
- `GET /staff/notifications?unreadOnly=0|1&resortId=&limit=50`: authenticated `admin` or `manager` (accountant/guest `403`). Returns `{items, unreadCount}` where each item has `{id, resortId, bookingId, kind, payload, title, body, read, readAt, createdAt}`. Events: `booking_created`, `booking_paid`, `booking_cancelled`, `booking_expired`, `review_created`. Review notifications include `reviewId` to open the specific review. The staff workspace and planner include a protected `guestAvatarUrl` for linked website guests with a photo, visible to administrators and owning managers.
- `POST /staff/notifications/:id/read` and `POST /staff/notifications/read-all`: mark one or all scoped notifications read (idempotent; requires CSRF for cookie sessions; returns `403` if resort ownership moved away from the manager).
- `POST /staff/push-devices` (`{platform: ios|android|web, token, deviceId?}`) and `DELETE /staff/push-devices/:id`: register/deactivate push tokens for the current `admin`/`manager`. Push payloads omit guest phone/IIN/financial details; without external FCM/APNs credentials, `StaffPushDelivery` records `status="skipped_unconfigured"` without failing booking/payment transactions.

## 2026-11-14: native OTP и короткий номер билета

`GET /api/v1/mobile-auth/configuration`, `POST .../challenges`, `.../register`, `.../reset`:
контракт и границы в [mobile-api.md](mobile-api.md). Cookie не создаётся; scopeToken возвращается только при выдаче
challenge и обязателен при погашении. TTL кода 5 минут, scope 10 минут, максимум 5 попыток.
Демо-челленджи после выключения DEBUG/demo не принимаются. Server SMS transport не возвращает demoCode.

Booking JSON добавляет read-only `reference: TYNYS-XXXXXXXXXX`; voucher.number содержит тот же короткий номер.
`POST /staff/arrivals/resolve` принимает короткий номер, старый TYNYS-UUID и подписанный QR.
Все существующие staff role/tenant/rate-limit/status gates остаются; короткий номер не даёт доступа гостю.

### Guest booking history

`GET /my-bookings` and the booking list in `GET /profile` include `hasDocuments` and `canRemove`. The former requires a confirmed booking, a recorded checkout and at least one released document. The guest follows `/documents?booking=ID` and `/bookings?booking=ID` to navigate between records.

`DELETE /my-bookings/:id` uses guest ownership, the resort transaction lock and the booking version. A pending unpaid booking is cancelled and its places are released in the same transaction. Expired, cancelled and rejected bookings with no successful payment can also be removed from the guest list. Successful, refunded and unresolved payments remain visible. Late payment reconciliation can restore visibility for an entry previously removed. Staff and payment systems keep the original record.

Draft accounting documents accept multipart POST at `/accounting/documents/:id/attachment` with the current version, optional display title (160 characters) and optional file (1–4,000,000 bytes). Blank titles use the localized kind. A saved attachment is encrypted with the document keyring and replaces the guest-facing generated files. Staff can still download the filled XLSX template. Download the submitted bytes at the ordinary authorized document path with `/attachment/download`; the response is an octet-stream attachment. A custom document requires a file for release. Manual delivery is the default. When automatic delivery is enabled, checkout releases ready acts, invoices and a prepared custom attachment with the usual release checks. Managers can POST the same multipart fields to `/replace` on a released document. The transaction issues a new copy and revokes the previous one. The existing `/void` action withdraws the guest copy while preserving history.
