# Maharashtra Tour Guide: Backend API

Express 5 + MongoDB (Mongoose) + JWT auth + role-based access control (tourist / guide / admin).

## Setup
```bash
npm install
cp .env.example .env        # fill in MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run seed                # creates the first admin
npm run seed:destinations   # loads 12 starter destinations (safe in production, never overwrites edits)
npm run seed:demo           # (dev only) admin + destinations + demo guides + tourist, password Demo@1234
npm run dev                 # http://localhost:5000                    # needs a local MongoDB on 127.0.0.1:27017 (uses db "mtg_test")
```

## Request lifecycle
`Route → protect (JWT) → authorize(roles) → validators → validate → handler → Model → MongoDB → JSON`
Errors from any step go to `middleware/error.js` and come back as `{ message, errors? }`.

## Endpoints
| Method | Path | Access | Notes |
|---|---|---|---|
| POST | /api/auth/register | public | `role`: tourist (default) or guide. Admin cannot be self-registered |
| POST | /api/auth/login | public | |
| GET | /api/auth/me | any logged-in | |
| GET | /api/guides | public | `?search=&location=&speciality=&page=&limit=`, total in `X-Total-Count` |
| GET | /api/guides/:id | public | |
| PUT | /api/guides/profile | guide | whitelisted fields only |
| POST | /api/bookings | tourist | optional `itineraryId`: must be published, not hidden, and belong to the chosen guide (title is saved on the booking). Guide must exist and be active; date not in the past; one live (pending/accepted) booking per tourist + guide + day |
| GET | /api/bookings/my-bookings | tourist | each booking includes `reviewed` and `canReview` flags |
| GET | /api/bookings/requests | guide | |
| PUT | /api/bookings/:id/status | guide (owner) | `accepted` / `rejected`, only from `pending` |
| PUT | /api/bookings/:id/cancel | tourist (owner) | pending or accepted, upcoming tours only |
| GET | /api/guides/:id/reviews | public | `?page=&limit=`, newest first, total in `X-Total-Count` |
| POST | /api/guides/:id/reviews | tourist | only after an **accepted tour whose date has passed**; one review per tour; body `{ rating: 1-5, comment? }` |
| PUT | /api/reviews/:id | tourist (author) | edit rating/comment |
| DELETE | /api/reviews/:id | author or admin | |
| GET | /api/admin/stats | admin | dashboard numbers: users, destinations (by category), bookings (by status), reviews, top guides, most-saved destinations |
| GET | /api/admin/users | admin | `?role=&status=active\|inactive&search=&page=&limit=`, total in `X-Total-Count` |
| GET | /api/admin/users/:id | admin | profile + activity counts (bookings, reviews, favourites) |
| PATCH | /api/admin/users/:id/status | admin | body `{ "isActive": true\|false }`; see rules below |
| GET | /api/admin/bookings | admin | `?status=&guide=&tourist=&page=&limit=` |
| GET | /api/admin/reviews | admin | `?guide=&tourist=&rating=&page=&limit=` (delete with `DELETE /api/reviews/:id`) |
| GET | /api/itineraries | public | published plans of active guides. `?search=&guide=&destination=&maxDays=&sort=newest\|shortest\|longest&page=&limit=`. Lightweight: no `days`, only the cover image |
| GET | /api/itineraries/mine | guide | own plans incl. drafts |
| GET | /api/itineraries/:id | public | full plan. Drafts (and plans of deactivated guides) only visible to the owner / admin |
| POST | /api/itineraries | guide | creates a **draft** by default |
| PUT | /api/itineraries/:id | guide (owner) | partial update; sending `days` or `media` replaces the whole list; `status: "published"` needs at least one stop |
| DELETE | /api/itineraries/:id | owner or admin | |
| POST | /api/uploads/sign | guide | `{ resourceType: "image" \| "video" }` -> signed Cloudinary upload params |
| GET | /api/admin/itineraries | admin | `?status=&guide=&hidden=true\|false&page=&limit=` |
| PATCH | /api/admin/itineraries/:id/moderation | admin | `{ hidden: true, reason: "..." }` hides, `{ hidden: false }` restores |
| POST | /api/reports | tourist, guide | `{ targetType: "itinerary"\|"review"\|"guide", targetId, reason: "not_tourism"\|"inappropriate"\|"spam"\|"misleading"\|"other", details? }`. One report per user per item, max 20 per day, own content excluded |
| GET | /api/admin/reports | admin | the moderation queue (user reports **and** AI flags). `?status=&source=user\|ai&targetType=&reason=&page=&limit=`; each item has `openReportsOnTarget` |
| PATCH | /api/admin/reports/:id | admin | `{ status: "resolved"\|"dismissed", note?, applyToAll? }` |
| GET | /api/admin/moderation/ai | admin | AI status: `configured` (key present), `enabled` (admin switch), `active`, model, threshold, daily cap, usage, last error |
| PUT | /api/admin/moderation/ai | admin | `{ enabled?, threshold? (0.5-0.95), dailyLimit? }`. Enabling needs the API key to exist |
| POST | /api/admin/moderation/ai/scan | admin | check one item now: `{ targetType: "itinerary"\|"review", targetId }` (works while automatic checking is off) |
| GET | /api/favorites | tourist | saved destinations, newest first (hidden ones omitted) |
| PUT | /api/favorites/:destinationId | tourist | save (idempotent) |
| DELETE | /api/favorites/:destinationId | tourist | remove (idempotent) |
| GET | /api/destinations | public | `?search=&category=&region=&season=&featured=&sort=&page=&limit=`; `season` also matches `all-year`; sort: `name`, `-name`, `newest` (default: featured first); total in `X-Total-Count` |
| GET | /api/destinations/meta | public | allowed categories, regions, seasons (for filter dropdowns) |
| GET | /api/destinations/:idOrSlug | public | e.g. `/api/destinations/sinhagad-fort`; hidden ones return 404 |
| GET | /api/destinations/admin/all | admin | includes hidden (`isActive:false`) destinations |
| GET | /api/destinations/admin/:id | admin | one destination by id, hidden ones included (for the edit screen) |
| POST | /api/destinations | admin | slug is generated from `name` |
| PUT | /api/destinations/:id | admin | partial update; renaming changes the slug |
| DELETE | /api/destinations/:id | admin | |

### Destination fields
`name`, `shortDescription`, `description`, `category`, `region`, `district` (required) · `bestSeason[]`, `entryFee` (null = unknown, 0 = free), `timings`, `tips[]`, `images[]` (http/https URLs), `lat`, `lng`, `isFeatured`, `isActive`.
Categories: fort, beach, temple, hill-station, wildlife, caves, heritage, waterfall, lake, city, adventure.
Regions: Konkan, Western Maharashtra, North Maharashtra, Marathwada, Vidarbha, Mumbai.
Seasons: winter, summer, monsoon, all-year.

## What changed from v1
- New `admin` role, `authorize(...roles)` RBAC middleware, `isActive` flag (deactivated users are locked out immediately)
- Fixed: any guide could change any booking → now ownership is enforced
- Fixed: `status` and `guideId` were unvalidated; role could be sent at registration
- Passwords are `select:false` and hashed in the model; helmet + rate limiting; no raw error leaks
- CORS origins and everything else configured via `.env`
- Booking `date` is now a real `Date` (was a string)
- New guide fields: `languages`, `pricePerDay`, `ratingAverage`, `ratingCount`

## Phase 2 additions
- `Destination` model with unique slug, indexes for the common filters, and `isActive` for hiding without deleting
- Admin-only write routes (RBAC), public read routes, whitelisted writable fields
- `data/destinations.js` + `npm run seed:destinations`. Entry fees, timings and images are intentionally blank: an admin should fill them from official sources

## Phase 3 additions
- Booking statuses: `pending → accepted | rejected`, and `pending | accepted → cancelled` (tourist). Duplicate live bookings for the same guide and day are blocked
- `Review` model: tied to a specific booking (unique index), so a tourist can review a guide once per completed tour. The guide's `ratingAverage` (1 decimal) and `ratingCount` are recalculated after every create/edit/delete; the guides list sorts best-rated first
- `Favorite` model: separate collection with a unique (user, destination) index
- "Completed" means: status `accepted` and tour date before today (UTC)

## Phase 4 additions: admin
- Everything under `/api/admin` requires the `admin` role. Destination management (`/api/destinations`) and review deletion (`/api/reviews/:id`) also accept admins
- **Deactivating a user** (`PATCH /api/admin/users/:id/status`): the account is locked out on its very next request (existing JWTs stop working) and cannot log in
  - a **guide** is hidden from listings and their **pending** bookings are auto-rejected (accepted ones are left alone so people can sort them out)
  - a **tourist**'s **upcoming pending/accepted** bookings are cancelled; past tours, rejected bookings and their reviews are kept
  - reactivating restores access but does **not** bring back rejected/cancelled bookings
  - the response includes `affectedBookings`
- Safety rules: an admin cannot deactivate themselves or any other admin, so you can never lock everyone out. Admins are created only with `npm run seed`
- There is deliberately no "delete user" endpoint: deactivation keeps booking and review history intact

## Phase 4b: guide itineraries (with photos & videos)
A guide builds a day-by-day plan. Each **day** has **stops**; a stop is one of `place` (optionally linked to a Destination), `hotel`, `food`, `activity`, `transport`, with a time, address, price estimate and up to 5 photos/videos. The itinerary itself has a cover + gallery (up to 20 media items), best season and a price per person. Limits: 30 days, 15 stops per day.

```jsonc
{
  "title": "Two days in the Sahyadris", "summary": "Forts, views and food.", "status": "draft",
  "media": [{ "type": "image", "url": "<secure_url from Cloudinary>", "caption": "Sunrise" }],
  "days": [{
    "title": "Raigad",
    "stops": [
      { "type": "place", "name": "Raigad Fort", "time": "07:00", "destination": "<destinationId>" },
      { "type": "food",  "name": "Misal at Mahad", "priceEstimate": 150, "media": [] },
      { "type": "hotel", "name": "Hill View Resort", "priceEstimate": 2500 }
    ]
  }]
}
```

### How uploads work
Files never pass through this server (Render's disk is wiped on each deploy, and big videos would be slow). Instead:
1. Create a free Cloudinary account and set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (on Render too).
2. Frontend: `POST /api/uploads/sign` with `{ "resourceType": "image" }` (or `"video"`). Response: `cloudName, apiKey, timestamp, folder, signature, uploadUrl, maxFileSizeMB`.
3. Frontend then POSTs a `multipart/form-data` request **directly to `uploadUrl`** with fields `file`, `api_key`, `timestamp`, `folder`, `signature`, and reads `secure_url` from Cloudinary's reply.
4. Frontend saves that URL in the itinerary as `{ type, url, caption }`.

The server only accepts media URLs that (a) are on **our** Cloudinary cloud, (b) are inside **that guide's own folder**, and (c) match the declared type, so nobody can attach other people's files or arbitrary links. The signature is valid for about an hour. The signature code is tested against the example in Cloudinary's docs, but the actual upload to Cloudinary can only be exercised with real credentials.

**Known limitation:** deleting an itinerary or removing a photo does not delete the file from Cloudinary (orphaned files count toward your free storage). Cleaning those up needs a server-side call to Cloudinary's admin API and is a good later improvement.

## Phase 4c: booking an itinerary + admin moderation
- **Booking an itinerary:** `POST /api/bookings` accepts an optional `itineraryId`. The guide sees which plan was requested (`itinerary` + a saved `itineraryTitle`, so history survives edits or deletion). Drafts, admin-hidden plans, and another guide's plans cannot be booked.
- **Moderation (unpublish):** an admin can *hide* an itinerary with a required reason. Hidden plans disappear from every public list/detail and cannot be booked, but nothing is deleted: the guide still sees the plan with the reason (`hiddenByAdmin`, `moderationReason`) and can fix the content, but **only an admin can restore it**. Existing bookings are not affected. The acting admin is recorded for auditing but never returned by the API. Permanent removal is still `DELETE /api/itineraries/:id`.
- Plans saved before this feature existed stay visible (queries use `hiddenByAdmin: { $ne: true }`).

## Phase 4d: reports and AI flagging
**Reports (works today, no setup).** Tourists and guides can report an itinerary, a review or a guide. Reports go into one admin queue next to AI flags. The admin looks at the item, takes action with the existing endpoints (hide/delete the itinerary, delete the review, deactivate the guide), then marks the report `resolved` (real problem) or `dismissed` (nothing wrong). Hiding or deleting content, or deactivating a guide, automatically closes that item's open reports. Admins cannot file reports; a user cannot report their own content or the same item twice; the reporter's identity is only visible to admins.

**AI flagging (built, OFF until you enable it).** A helper that reads new text and adds suspicious items to the *same* admin queue (`source: "ai"`, with a category, a confidence score and a one-line explanation). It is advisory only: **it never hides, deletes or edits anything.** An admin decides.

To start using it, whenever you are ready:
1. Get an API key from the AI provider (the code uses Anthropic's Messages API) and set `ANTHROPIC_API_KEY` on Render. Optionally set `AI_MODERATION_MODEL`; check the current model name in the provider's console because names change.
2. `GET /api/admin/moderation/ai` should now show `configured: true`.
3. Test it on a real item first: `POST /api/admin/moderation/ai/scan`. This works even while automatic checking is off, and reports a clear error if the key or model is wrong.
4. When you are happy, `PUT /api/admin/moderation/ai { "enabled": true }`. Switch it off the same way at any time.

What it checks: the **text** of itineraries (when published or changed) and of review comments. It does **not** look at photos or videos. Drafts are not checked. Unchanged text is never re-checked.
Controls: `threshold` (minimum confidence to flag, default 0.7; raise it for fewer flags), `dailyLimit` (max AI checks per rolling 24 hours, default 500, a cost cap).
Safety design: failures (bad key, provider down, unreadable answer) never affect the user's request; they only show up as `lastError` in the status. Author text is sent to the AI as data inside `<content>` tags and cannot reach the instructions, but no prompt-injection defence is perfect, which is another reason the AI is advisory and a human decides.
**Privacy:** when enabled, the text of guides' itineraries and tourists' review comments is sent to the AI provider. Mention this in your privacy policy.
Not yet verified against the real provider: the tests use a scripted fake provider (this project was built without an API key), so the first real scan is the real integration test.

## Phase 4e: rate limiting fix (v2.7)
Found by running the real frontend against this server. Previously **every** `/api/auth/*` request (including `GET /auth/me`, which the app calls on each page load) shared one limit of 20 per 15 minutes, and the server did not know it was behind Render's proxy, so all visitors would have shared a single counter. Now:
- **`trust proxy`**: the visitor's real IP (from the proxy's `X-Forwarded-For`) is used. Default is 1 proxy hop on Render / when `NODE_ENV=production`; override with `TRUST_PROXY=<hops>` (`0` = none). Spoofed extra entries in the header are ignored.
- **Logins**: only *failed* attempts count (default 20 per 15 min per visitor, `LOGIN_FAIL_LIMIT`). Successful logins are never counted.
- **`/auth/me` and all other endpoints**: not touched by the login limit; only the general flood limit applies (`GENERAL_RATE_LIMIT`, default 1000 per 15 min per visitor; deliberately generous because many people can share one address).
- **Registration**: `REGISTER_LIMIT` per hour per visitor (default 30), leaving room for a classroom or office on shared Wi-Fi.
- Limits are off in the normal test run; `tests/ratelimit.test.js` switches them on with tiny values (`RATE_LIMIT_IN_TEST=true`).
