# Maharashtra Tour Guide: Frontend

React 19 + Vite 8 + Tailwind CSS v4 + React Router 7. Talks to the [backend API](../maharashtra-tour-guide-v2-main).

## Run it
```bash
npm install
cp .env.example .env     # optional in development
npm run dev              # http://localhost:5173  (the dev server proxies /api to http://localhost:5000)
```
Start the backend first (`npm run dev` there, after `npm run seed:demo` for sample data).

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `preview` | develop, production build, preview the build |
| `npm run lint` | oxlint |
| `npm test` | 261 unit + accessibility tests (mocked API, no backend needed) |
| `npm run test:integration` | renders the real pages against a **real, local backend** (see below) |

## Deploying (Vercel)
1. In the Vercel project settings add `VITE_API_URL` = `https://<your-backend>.onrender.com/api` (if you forget, the app falls back to the original Render URL).
2. On the backend (Render) set `CLIENT_URLS` to your Vercel URL, otherwise the browser blocks every request (CORS). Several origins can be comma-separated.
3. `vercel.json` already rewrites all paths to `index.html`, so page refreshes on `/guides/123` work.

## What is in this version (complete: public site, travellers, guides, admins)
- **Design system**: saffron + deep-teal theme (`src/index.css`), reusable UI kit (`src/components/ui`), responsive layout, skip link, focus styles, reduced-motion support
- **Public pages**: Home, Destinations (search, filters, paging) and detail, Guides and profile with reviews, Itineraries and a full day-by-day itinerary page with stops, prices, photos and videos
- **Accounts**: sign up (traveller or guide), log in, saved sessions re-checked with the server, automatic logout when a token expires or an account is deactivated. Guides land on their dashboard, admins on theirs, travellers on the home page
- **Travellers**: book a guide or an itinerary, My bookings (Upcoming / Past / Cancelled, cancel with confirmation), reviews (write after a completed tour, edit/delete your own), favourites, and a report button on itineraries, reviews and guides
- **Guides**: dashboard, booking requests (accept / decline), profile editing, itinerary management (publish / unpublish / delete, with the admin's reason shown if one is hidden), and the **itinerary builder**: days and stops (place, stay, food, activity, travel), destination links, photos and videos uploaded straight to Cloudinary, drafts, reordering, unsaved-changes warning
- **Admins** (all under `/admin`, with a section menu):
  - *Overview*: what needs attention (open reports, hidden itineraries, deactivated users, pending bookings) and platform numbers
  - *Reports*: one queue for user reports and AI flags. Open itinerary / guide, then **hide** the itinerary (with a reason the guide sees), **deactivate** the guide, or **delete** the review right from the card; resolve or dismiss with a note, optionally for every open report on the same item
  - *Users*: search and filter, details with activity counts, deactivate (the dialog explains what happens to their bookings) and reactivate. Admin accounts are protected
  - *Destinations*: add, edit, hide/show, feature, delete; tips and image-address lists; hidden destinations stay editable
  - *Itineraries*: review everything guides publish; hide with a reason, restore, or delete
  - *Reviews* and *Bookings*: oversight lists; delete reviews that break the rules
  - *AI flagging*: on/off switch (locked, with an explanation, until the server has an API key), sensitivity and daily cap, usage and last error, and a "Check now" test on any itinerary or review. It only adds suggestions to the report queue; it never hides or deletes anything
- **Route protection**: `<ProtectedRoute roles={[...]} />` guards the traveller, guide and admin pages. It only controls what the UI shows; the server enforces the same rules on every request
- URL-based filters and paging, and loading/empty/error states with retry on every page

**Needed for uploads**: the backend needs `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`. **Needed for AI flagging**: `ANTHROPIC_API_KEY` (optional; the site works fully without it). See `DEPLOYMENT.md` for the full checklist.

## Project layout
```
src/
  lib/          api.js (axios + endpoints + error helpers), useApi.js (data loading), useFilters.js (URL filters),
                format.js, validation.js, media.js
  context/      AuthProvider / useAuth (session handling)
  components/   ui/ (Button, Field, Modal, Pagination, States...), layout/, cards.jsx, MediaGallery.jsx, ProtectedRoute.jsx
  pages/        one file per screen
tests/          setup, fixtures, API mock, integration/
```

## Tests
- `npm test`: fast, no backend. Covers helpers, session/login logic, route guard, navbar, every page's loading/empty/error/success paths, the forms, and an automated accessibility scan (axe-core) of each route.
- `npm run test:integration`: 61 tests that render the real app against the real backend, including real CORS and the real rate limits. It **creates users and content**, so it refuses to run against anything but localhost. Needs the backend running locally with a throw-away database and the seeded admin. Optional settings switch on extra tests:
  - `INTEGRATION_MONGO_URI` (the backend's database): moves a tour date into the past so "review after a completed tour" can be tested (the API correctly refuses past bookings)
  - `INTEGRATION_CLOUD_NAME` / `INTEGRATION_CLOUD_SECRET`: also verify the upload signature the backend issues
  - `INTEGRATION_AI=fake`: the AI panel tests. Start the backend with `ANTHROPIC_API_KEY=sk-fake NODE_OPTIONS="--require <path>/tests/integration/fake-ai-provider.cjs"`; that script answers only the AI provider's address, with a made-up verdict (anything containing `BUYPHONES` is "flagged"). Without it, the "not set up yet" state is tested instead
  - Start the test backend with a high `GENERAL_RATE_LIMIT` (e.g. 100000): the four test files run in parallel from one address and would otherwise reach the normal flood limit
  ```bash
  # backend, in its own terminal
  MONGO_URI=mongodb://127.0.0.1:27017/mtg_it JWT_SECRET=<32+ random characters> ADMIN_EMAIL=admin@it.local ADMIN_PASSWORD=Sup3rSecret1 \
    CLIENT_URLS=http://localhost:5173 PORT=5057 GENERAL_RATE_LIMIT=100000 CLOUDINARY_CLOUD_NAME=testcloud CLOUDINARY_API_KEY=123 CLOUDINARY_API_SECRET=abc \
    npm run seed && node server.js
  # frontend
  INTEGRATION_API_URL=http://localhost:5057/api ADMIN_EMAIL=admin@it.local ADMIN_PASSWORD=Sup3rSecret1 \
    INTEGRATION_MONGO_URI=mongodb://127.0.0.1:27017/mtg_it INTEGRATION_CLOUD_NAME=testcloud INTEGRATION_CLOUD_SECRET=abc npm run test:integration
  ```

## About the upload tests
Cloudinary itself cannot be called from the test setup, so the integration tests replace only its upload endpoint with a stand-in that mirrors what Cloudinary returns. Everything else is real: our backend signs the request (and the test re-computes the signature to check it), the form fields are checked, the guide's own folder is checked, our login token is confirmed **not** to be sent, and the real server then validates and stores the returned links. The first upload against real Cloudinary is the one thing left to verify by hand.

## Known limits
- Deleting an itinerary or a photo does not delete the file from Cloudinary (it still counts toward the free storage); cleaning those up needs a server-side call.
- Built and tested without a browser: layout, colours and animations have not been looked at by the author. Please open it and review. Colour contrast is not machine-checked (jsdom has no rendering), though buttons use dark text on saffron and white text on deep teal for readability.
- Destinations seeded without photos show a coloured gradient with an emoji until an admin adds image URLs.
