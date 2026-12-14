# Deploying Maharashtra Tour Guide

Three services: **MongoDB Atlas** (database), **Render** (backend API), **Vercel** (frontend). Optional: **Cloudinary** (photo/video uploads) and an **AI provider key** (AI flagging). Do the steps in this order.

## 1. Database (MongoDB Atlas)
1. Create a free cluster and a database user (username + strong password).
2. *Network Access*: allow access from your backend. Free hosting platforms use changing addresses, so most people allow `0.0.0.0/0` and rely on the strong database password. Restrict it if your host gives you fixed addresses.
3. Copy the connection string. It looks like `mongodb+srv://USER:PASSWORD@cluster.mongodb.net/maharashtra-tour-guide`.

## 2. Photos and videos (Cloudinary, optional but recommended)
Create a free account. From *Settings → API Keys* copy the **cloud name**, **API key** and **API secret**. Without these the site works, but guides cannot upload media.

## 3. Backend (Render, "Web Service")
- Root: the backend project. Build command `npm install`, start command `npm start`.
- **Environment variables**

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `MONGO_URI` | the Atlas connection string |
| `JWT_SECRET` | a long random string (**32+ characters**, the server refuses to start with less in production). Generate: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `CLIENT_URLS` | your Vercel address(es), comma-separated, e.g. `https://your-app.vercel.app`. **Without this the browser blocks every request.** |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | from step 2 (optional) |
| `ANTHROPIC_API_KEY` | only when you want AI flagging (optional, see below) |
| `TRUST_PROXY` | leave unset on Render (defaults to 1). Needed so every visitor is counted separately by the rate limiter |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | only for the one-time seed below |

- **Create the admin and starter content** (once). Render's free plan may not give you a shell, so run this **from your own computer** with the same `MONGO_URI`/`ADMIN_*` values in the backend project's `.env`:
  ```bash
  npm install
  npm run seed                # creates your admin account
  npm run seed:destinations   # loads 12 starter destinations (safe to run again; never overwrites your edits)
  ```
  Then change the admin password to something only you know and remove `ADMIN_PASSWORD` from the environment.
- Check it is alive: open `https://<your-backend>.onrender.com/` → `{"message":"Maharashtra Tour Guide API Running"}`.
- **Free plans can sleep when idle**, so the first request after a quiet spell can take up to a minute. The app waits for this and shows a friendly message if it takes longer.

## 4. Frontend (Vercel)
- Root: the frontend project (Vite is detected automatically).
- **Environment variable**: `VITE_API_URL` = `https://<your-backend>.onrender.com/api` (note the `/api`). Redeploy after setting it.
- `vercel.json` already makes page refreshes on deep links (like `/guides/123`) work.
- Go back to Render and make sure `CLIENT_URLS` contains the exact Vercel address.

## 5. First checks (10 minutes)
1. Open the site → Home, Destinations (the 12 starters appear) and Guides load.
2. Sign up as a traveller (use a second browser or a private window) and as a guide.
3. Log in as the **admin** → you land on `/admin`. Open **Destinations**, edit a few, and paste real photo addresses (only photos you have the right to use). Fill in entry fees and timings from official sources (the starter data leaves them blank on purpose).
4. As the guide: complete the profile, create an itinerary, **upload a photo** (this is the first real test of Cloudinary), publish it.
5. As the traveller: book that itinerary. As the guide: accept it. As the traveller: check *My bookings*.
6. As the traveller: report the itinerary. As the admin: see it in *Reports*.

## 6. Turning on AI flagging (optional, whenever you are ready)
1. Get an API key from the AI provider and add it to Render as `ANTHROPIC_API_KEY` (optionally `AI_MODERATION_MODEL`; check the current model name in the provider's console, names change). Restart the backend.
2. Admin → **AI flagging**: it now shows "API key found". Use **Check now** on a real itinerary to confirm the key works and to see how it judges.
3. When you are happy, switch it **on**. Tune the sensitivity if it flags too much or too little. The daily limit caps your cost.
4. It only suggests: flags land in *Reports* for you to review. It reads text only (not photos/videos) and sends that text to the AI provider, so mention this in your privacy policy.

## Things to keep in mind
- **Backups**: enable Atlas backups (or at least export occasionally).
- **Deleting content does not delete uploaded files from Cloudinary**; they still count toward its free storage.
- **Photos you do not own**: only add destination photos you have the right to use.
- **Rate limits** (defaults): 1000 requests / 15 min per visitor, 20 *failed* logins / 15 min, 30 sign-ups / hour. Tune with `GENERAL_RATE_LIMIT`, `LOGIN_FAIL_LIMIT`, `REGISTER_LIMIT` if a large group shares one network.
- **Time zones**: tour dates are whole days counted in UTC; a review unlocks the day after the tour date (about 5:30 AM India time).
- **Privacy**: you store names, emails, bookings and reviews. Add a short privacy policy and a way for people to ask for their data to be removed (deactivation exists; full deletion does not).
