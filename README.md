# One Call Service - Full Stack Web Application

A MERN stack application for discovering and booking home services. Payment and deployment integrations must be configured and verified before production use.

## 📋 Project Overview

One Call Service is a home services booking platform where:
- **Customers** can browse services, request bookings, and use cash-on-service payment
- **Service Providers** can accept bookings and manage their services
- **Admins** can manage users, services, and view analytics

## 🏗️ Project Structure

```
one-call-service/
├── backend/               # Node.js Express API
│   ├── models/           # MongoDB schemas
│   ├── controllers/      # Business logic
│   ├── routes/           # API endpoints
│   ├── middleware/       # Auth & error handling
│   ├── config/           # Database config
│   ├── server.js         # Express server
│   ├── seed.js           # Database seeding
│   ├── .env              # Environment variables
│   └── package.json      # Dependencies
│
└── frontend/              # React Vite application
    ├── src/
    │   ├── pages/        # React pages/components
    │   ├── components/   # Reusable components
    │   ├── services/     # API calls
    │   ├── store/        # Zustand state management
    │   ├── App.jsx       # Main app component
    │   └── main.jsx      # Entry point
    ├── .env              # Frontend configuration
    └── package.json      # Dependencies
```

## 🛠️ Technology Stack

### Backend
- **Node.js** with **Express.js** - Server framework
- **MongoDB** with **Mongoose** - Database
- **JWT** - Authentication
- **bcryptjs** - Password hashing
- **CORS** - Cross-origin requests

### Frontend
- **React 18** - UI library
- **Vite** - Build tool
- **React Router** - Routing
- **Axios** - HTTP client
- **Zustand** - State management
- **Tailwind CSS** - Styling

## 📦 Prerequisites

Before running the application, ensure you have:
- **Node.js** (v14 or higher)
- **npm** (v6 or higher)
- **MongoDB** (v4.4 or higher) - Running locally or MongoDB Atlas

## 🚀 Installation & Setup

### 1. Clone/Setup Project

```bash
cd "one call service"
```

### 2. Backend Setup

#### Install Dependencies
```bash
cd backend
npm install
```

#### Configure Environment Variables
Copy `backend/.env.example` to `backend/.env`, then set:
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/one-call-service
JWT_SECRET=generate-a-long-random-secret
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:5173
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD_HASH=your-initial-bcrypt-hash
RESEND_API_KEY=your_resend_api_key
RESEND_FROM_EMAIL=onboarding@resend.dev
```

Generate the JWT secret and bcrypt password hash locally from the `backend` directory:
```bash
node -e "console.log(require('node:crypto').randomBytes(64).toString('hex'))"
node -e "const readline=require('node:readline/promises'); const rl=readline.createInterface({input:process.stdin,output:process.stdout}); rl.question('Admin password: ').then(password=>require('bcryptjs').hash(password,12)).then(console.log).finally(()=>rl.close())"
```
Use a unique password with at least 12 characters. Put the hash (not the
plaintext password) in `ADMIN_PASSWORD_HASH`. Never put backend secrets in
frontend environment variables or commit a real `.env` file.

If MongoDB Atlas SRV lookups fail with `ECONNREFUSED`, you can set
`MONGODB_DNS_SERVERS=8.8.8.8,8.8.4.4` to use explicit DNS resolvers. Only set
this when your system's configured DNS resolver cannot resolve the Atlas SRV
record.

#### Initialize Database
```bash
# Optional: local development only; this clears existing users/services/locations/offers.
npm run seed
```
The seed script does not create an admin user. Admin credentials are configured
through the environment variables above.

#### Start Backend Server
```bash
npm run dev
```

The backend will start at: **http://localhost:5000**

### 3. Frontend Setup

#### Install Dependencies
```bash
cd ../frontend
npm install
```

#### Configure Environment Variables
Copy `frontend/.env.example` to `frontend/.env` and set:
```env
VITE_API_URL=http://localhost:5000/api
VITE_GA_MEASUREMENT_ID=G-XXXXXXXXXX
```
The localhost API URL is for local development only. Production builds require
`VITE_API_URL` to point to the deployed HTTPS backend and end with `/api`.
The GA4 measurement ID is public. Admin passwords, password hashes, JWT secrets,
and database URLs belong only in the backend environment.

#### Start Frontend Dev Server
```bash
npm run dev
```

The frontend will start at: **http://localhost:5173**

### Provider Registration

Provider applications are submitted without OTP verification or document
uploads. A mobile number is required and saved to the provider account for
customer calls and WhatsApp; the profile image is optional. Administrators
review applications before approval, and providers can sign in after approval.
Approved providers can upload, preview, replace, and delete their service images
from their dashboard; service image changes are sent for admin review. Admins
can also manage per-service prices, customer discounts, and platform commission.

### Bookings, Provider Requests, and Reviews

Customer bookings use the active service price from MongoDB, require a future
India Standard Time date and an `HH:mm` time, and are offered only to approved
providers whose category and service coverage match the requested address.
Provider-owned service records are individual works grouped under one provider
card. Providers manage their own works; admins can manage works from the provider
record in the admin dashboard. Work changes persist to the `Services` collection,
deleted items are archived to preserve historical booking references, and a
booking for a provider work is routed only to that work's owner using the saved
MongoDB price. Add real provider-confirmed work names and prices; no example
offers are seeded. Customer provider cards publish only when the catalog has at
least 7 active, priced works (10 recommended).
Providers accept requests atomically; MongoDB indexes reserve a provider's
date/time slot and prevent duplicate active requests. Providers progress their
own accepted bookings through arrival, service start, and completion. Only the
booking's customer can review a completed service, and each booking has a
unique review. Public service/provider ratings are calculated from stored
reviews, not seeded rating fields. Review moderation hides the text without
changing the rating calculation.

Socket.IO authenticates each connection with the application's JWT and uses
the same exact allowed frontend origins as the HTTP API. New request/status
notifications are persisted in MongoDB before being emitted; the provider
dashboard supports user-enabled browser alerts and sound. Ensure the MongoDB
deployment permits the partial unique indexes declared by the booking/review
schemas. If a database already contains duplicate active customer slots,
reserved provider slots, or multiple reviews per booking, resolve those records
before enabling the new indexes.

Service bookings currently use Cash on Service; online checkout is unavailable.
There is no configured payment gateway SDK, marketplace onboarding, or automatic
split-settlement integration. Do not treat commission records as provider
transfers: settlements remain pending until an authorized workflow confirms
them. Cash payments remain pending until an authorized administrator records
collection. Free membership plans can be activated, while paid membership
checkout is unavailable. Inspection-priced services allow the assigned provider
to send a quotation that the customer can accept or reject. Membership plans and
discounts are managed in the admin dashboard and are applied during booking
creation with an atomic usage counter. Pending booking requests expire after
`BOOKING_REQUEST_EXPIRY_MINUTES` (default 30), and appointment reminders are
persisted before notification delivery.

Booking and membership persistence use MongoDB transactions where needed; run
the application against an Atlas replica set (or an equivalent transaction-
capable MongoDB deployment). Client requests cannot mark a booking paid.

## 📱 Features Implemented

### Customer Features
- ✅ Browse services by category
- ✅ Search services
- ✅ View service details and reviews
- ✅ Book services (3-step wizard)
- ✅ View booking history
- ✅ Track booking status
- ✅ Rate and review services
- ✅ Customer dashboard
- ✅ Profile management

### Provider Features
- ✅ Accept/reject bookings
- ✅ View assigned bookings
- ✅ Update booking status
- ✅ View earnings
- ✅ Profile management
- ✅ Provider dashboard

### Admin Features
- ✅ View dashboard statistics
- ✅ Review and manage hospital service requests separately from home-service bookings
- ✅ Private `/admin` dashboard with environment-backed login
- ✅ Date-filtered page-view and provider-contact reports
- ✅ Manage customers
- ✅ Manage providers
- ✅ Verify providers
- ✅ Manage services
- ✅ View all bookings
- ✅ Manage offers

### Public Features
- ✅ Homepage with service preview
- ✅ Separate Hospital Services portal at `/hospital`
- ✅ Service catalog with filtering
- ✅ Offers page
- ✅ About page
- ✅ Contact page
- ✅ Responsive design

## 🔐 Admin Login

There are no default admin credentials. Visit `/admin` and sign in using the
`ADMIN_EMAIL` and password corresponding to `ADMIN_PASSWORD_HASH`. The first
admin login attempt or matching reset request initializes a private MongoDB
`admincredentials` record from that bcrypt hash. After initialization, that
database hash is authoritative, so password resets persist across Render
restarts; keep a valid `ADMIN_PASSWORD_HASH` configured as the bootstrap value.
The `/api/admin/login` endpoint verifies the password with bcrypt and issues a
short-lived JWT. Use a unique password with at least 12 characters. Public
registration cannot create admin-role accounts.

### Admin Password Reset

The admin sign-in page links to `/admin/forgot-password`. Configure
`RESEND_API_KEY` and `RESEND_FROM_EMAIL` in the backend environment. The
application sends reset emails through the Resend API and does not report a
reset code as sent when configuration is missing or delivery fails. Resend
requires a verified sending domain for production. `onboarding@resend.dev` is
intended for testing and can only deliver to the Resend account's own email
address; use a sender address on your verified domain in production. Keep the
API key only in Render's backend environment, never in source control or
frontend variables.

An authenticated admin can rename a Resend API key by sending
`POST /api/admin/email/resend-api-key/rename`. Configure `RESEND_API_KEY_ID`
with the key ID from Resend; the endpoint renames that key to `resend main key`.
The API key must have permission to manage API keys. The endpoint does not
return the API key or ID.

The backend stores only a bcrypt hash of each randomly generated code. Codes
expire after 10 minutes, are invalidated after five failed verification
attempts, and can be used once. Requests have a one-minute cooldown and a
five-per-hour cap per admin account; endpoints are also rate limited by client
IP (per running backend instance). The reset request response is intentionally
generic to reduce account enumeration. Passwords must be 12–128 characters. Do
not log or share reset codes, passwords, or database credential records.

To test locally, run the backend with a reachable MongoDB database and valid
Resend SDK settings, then run the frontend with `VITE_API_URL=http://localhost:5000/api`.
Open `http://localhost:5173/admin`, select **Forgot Password?**, request a code
for `ADMIN_EMAIL`, and complete the email/code/new-password form. Verify that
the new password signs in and the previous password no longer does. Also check
that a wrong code is rejected and five failed code attempts invalidate that
code. On Render, set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` only in the backend
environment and redeploy; on Vercel, keep only frontend variables such as
`VITE_API_URL`.
Confirm actual message delivery using the configured provider before relying
on password reset in production.

### Test Customer
Create a new account during registration with role "customer"

### Test Provider
Create a new account during registration with role "provider"

## 🧪 Testing Workflows

### Customer Flow
1. Register as customer
2. Browse services on `/services`
3. Click "View Details" on any service
4. Click "Book Now" to start booking
5. Follow 3-step booking wizard
6. View booking confirmation
7. Go to `/my-bookings` to see booking history
8. Visit `/dashboard` to see customer dashboard

### Provider Flow
1. Register as provider
2. Visit `/provider/dashboard`
3. Accept/reject new bookings
4. Update booking status
5. View earnings and ratings

### Admin Flow
1. Login as admin
2. Visit `/admin`
3. View statistics
4. Manage users and services
5. If locked out, use **Forgot Password?** and complete the emailed-code flow

### Hospital Services Flow
1. Open `/hospital` or select **HOSPITAL SERVICES** in the main navigation.
2. Hospital management can create a separate request account or sign in at `/hospital/login`.
3. Hospital service providers can use **Hospital Service Register** to submit an application at `/hospital/provider-register`.
4. Browse the 25 patient-care, operations, medical-support, and infrastructure services.
5. Open a service to set its quantity and details; select multiple services as needed.
6. Submit the hospital, contact, location, date, and priority details with the request.
7. Track open requests and completed/cancelled request history in the hospital account.
8. Admins can review requests in **Hospital Requests** and provider applications in **Hospital Providers** at `/admin`.

## 🌐 API Endpoints

### Admin and Tracking
- `POST /api/admin/login` - Environment-backed admin login (rate limited)
- `POST /api/admin/password-reset/request` - Request an email reset code (rate limited)
- `POST /api/admin/password-reset/confirm` - Verify the code and set a new password (rate limited)
- `GET /api/admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD` - Admin-only analytics report
- `POST /api/tracking/events` - Public, validated and rate-limited event collection

### Hospital Services
- `POST /api/hospitals/register` - Register a hospital-only account
- `POST /api/hospitals/login` - Sign in to the hospital portal
- `GET /api/hospitals/me` and `PUT /api/hospitals/profile` - Read/update the signed-in hospital profile
- `POST /api/hospitals/requests` and `GET /api/hospitals/requests` - Submit and view requests belonging to the signed-in hospital
- `GET /api/hospitals/admin/requests` and `PUT /api/hospitals/admin/requests/:id` - Admin-only request review, status, and provider assignment
- `POST /api/hospital-service-providers/register` - Public multipart provider application with business details and uploads
- `GET /api/hospital-service-providers/admin` - Admin-only provider application list (file contents excluded)
- `GET /api/hospital-service-providers/admin/:id` - Admin-only application details and uploaded files
- `PUT /api/hospital-service-providers/admin/:id/status` - Admin-only status update (`Pending`, `Under Review`, `Approved`, `Rejected`)

Hospital accounts, requests, and service-provider applications use separate MongoDB collections and separate access flows. Hospital request reads remain scoped to the authenticated hospital; provider applications are reviewed only by admins. Provider uploads accept JPG, PNG, WebP, or PDF files with a 1 MB per-file and 6 MB combined limit. Home-service accounts, providers, and bookings are unchanged.

The tracking endpoint accepts page views and provider `call`/`whatsapp` button
clicks. Contact clicks create a `Lead` snapshot with an idempotency key,
service/provider name, category, available location, an anonymous browser
session ID, source path, action, and server timestamp. It does not collect
customer names, phone numbers, or message contents. Contact totals mean button
clicks only, not calls actually connected, WhatsApp messages sent, or bookings
completed. Lead analytics and event details are admin-only. GA4 SPA page views
use `VITE_GA_MEASUREMENT_ID`.

### Portal Authentication and Lead Intelligence

The existing React/Express/MongoDB application now provides separate customer,
provider, hospital, doctor, and admin sign-in flows. Provider, hospital, and
doctor applications enter `Pending` status. Only admin-approved providers can
publish new service listings; only admin-approved and professionally verified
doctors are included in the public doctor directory. Hospital accounts and
doctor records use separate collections. Admin account review is available in
the dashboard's **Registrations** tab.

The **AI SMART LEAD ANALYTICS** tab is built from recorded `Lead` events. It
provides date/action/location filters, service/provider/location summaries,
daily totals, repeated session patterns, recent event details, and an on-demand
AI summary. Daily, weekly, and monthly views are derived from recorded events.
AI summaries are disabled with an explicit API error until `OPENAI_API_KEY` is
configured. The model receives grouped click metrics, not customer identity
details.

For WhatsApp alerts, configure Meta Cloud API credentials and an approved
WhatsApp message template. The configured template must have seven body
parameters in this order: service category, provider name, location, action,
date, time, and `call`/`WhatsApp`. The backend uses Meta's template API and
stores each delivery status; it does not send an unapproved free-form message.
The access token and phone-number ID belong only in the backend environment.
Provider email alerts are optional and disabled by default. Set
`PROVIDER_LEAD_EMAIL_NOTIFICATIONS=true` to notify only the approved provider
account associated with the clicked listing, using its registered email and
the existing Resend configuration. These alerts include the click action and
available location, never customer identity or contact details.

Key APIs:

| API | Access |
| --- | --- |
| `POST /api/auth/register`, `/api/auth/customer/login` | Customer |
| `POST /api/auth/provider/register`, `/api/auth/provider/login` | Provider |
| `POST /api/auth/google` | Verified Google customer credential |
| `POST /api/hospitals/register`, `/api/hospitals/login` | Hospital |
| `POST /api/doctors/register`, `/api/doctors/login` | Hospital doctor |
| `GET /api/doctors/public` | Public, approved and verified doctors only |
| `GET /api/admin/registrations`, `PATCH /api/admin/registrations/:role/:id` | Admin only |
| `POST /api/tracking/events` | Public, rate-limited event intake |
| `GET /api/admin/leads`, `/api/admin/leads/summary`, `/api/admin/leads/:id` | Admin only |

Authentication models are `User` (customer/provider), `Hospital`, and `Doctor`.
Lead click snapshots are stored in `Lead`; existing page-view and website
analytics remain in `TrackingEvent`. Hospital requirements remain in
`HospitalRequest`.

The repository does not contain an Android Studio project. The current web
session is persisted in WebView-compatible `localStorage`; validate Android
resume, logout, and token-expiry behavior in the separate Android app before
release. Google sign-in in an embedded WebView also depends on Google's OAuth
WebView policy; use the native Google Sign-In SDK if Google blocks embedded
web authentication.

### Required Environment Variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | Render/backend | MongoDB Atlas connection string |
| `JWT_SECRET` | Render/backend | Signs existing user and admin JWTs; use a long random value |
| `JWT_EXPIRES_IN` | Render/backend | Token lifetime, e.g. `7d` or `604800` seconds |
| `ADMIN_EMAIL` | Render/backend | Dedicated admin login email |
| `ADMIN_PASSWORD_HASH` | Render/backend | Initial bcrypt hash used to bootstrap the MongoDB admin credential; never plaintext |
| `RESEND_API_KEY` | Render/backend | Resend API key for reset-email delivery |
| `RESEND_API_KEY_ID` | Render/backend | Resend API key ID to rename using the admin endpoint |
| `RESEND_FROM_EMAIL` | Render/backend | Sender address allowed by Resend (verified domain in production) |
| `GOOGLE_CLIENT_ID` | Render/backend | Google OAuth web client audience used to verify ID tokens |
| `META_WHATSAPP_ACCESS_TOKEN` | Render/backend | Meta WhatsApp Cloud API system-user token |
| `META_WHATSAPP_PHONE_NUMBER_ID` | Render/backend | Meta sender phone-number ID |
| `ADMIN_WHATSAPP_NUMBER` | Render/backend | Admin recipient number in international format |
| `META_WHATSAPP_TEMPLATE_NAME` | Render/backend | Approved seven-parameter WhatsApp template |
| `META_WHATSAPP_TEMPLATE_LANGUAGE` | Render/backend | Template language code (defaults to `en_US`) |
| `META_WHATSAPP_GRAPH_VERSION` | Render/backend | Graph API version (defaults to `v21.0`) |
| `LEAD_NOTIFICATION_TIME_ZONE` | Render/backend | Time zone used in lead notifications (defaults to `Asia/Kolkata`) |
| `PROVIDER_LEAD_EMAIL_NOTIFICATIONS` | Render/backend | Enable email notifications to approved listing owners (`false` by default; requires Resend) |
| `OPENAI_API_KEY` | Render/backend | AI summaries; optional, disabled when unset |
| `OPENAI_MODEL` | Render/backend | Model name (defaults to `gpt-4o-mini`) |
| `FRONTEND_URL` | Render/backend | Primary frontend origin allowed by CORS |
| `FRONTEND_URLS` | Render/backend | Optional comma-separated exact extra frontend origins (for example, approved Vercel previews) |
| `VITE_API_URL` | Vercel/frontend build | Render API URL ending in `/api` |
| `VITE_GOOGLE_CLIENT_ID` | Vercel/frontend build | Public Google Identity Services web client ID; must match backend |
| `VITE_GA_MEASUREMENT_ID` | Vercel/frontend build | Optional GA4 measurement ID override (`G-...`); otherwise the existing property is retained |
| `VITE_GOOGLE_SITE_VERIFICATION` | Vercel/frontend build | Optional Google Search Console HTML-tag verification value |

`PORT` is supplied by Render in production; JWTs default to a seven-day
expiration if neither `JWT_EXPIRES_IN` nor the legacy `JWT_EXPIRE` is set.
Resend settings are required for customer password reset email; Meta WhatsApp
and AI integrations remain explicitly unavailable until configured. Payment,
AWS, and DNS settings are only needed where existing application features use
them.

### Deployment

**Vercel**
1. Keep the existing Vercel project; do not create a second frontend. With the
   repository root selected, use `npm run build` and `frontend/dist`. If the
   Vercel Root Directory is `frontend`, use its `npm run build` and `dist`
   output directory. Both configurations include the SEO-page rewrite.
2. Set `VITE_API_URL=https://one-call-service-4.onrender.com/api` in the
   Vercel project environment variables. This must be the Render backend URL
   with the `/api` suffix; production builds fail if it is missing, invalid,
   or points to localhost. Also configure
   `VITE_GA_MEASUREMENT_ID=G-...`, and (if using HTML-tag verification)
   `VITE_GOOGLE_SITE_VERIFICATION=<verification-value>` in Vercel project
   environment variables (Production and Preview as appropriate). The
   verification value is the content value from Google's HTML-tag method.
   These `VITE_` values are bundled into the public frontend; never add
   passwords or signing/database secrets.
3. The build pre-renders the eight local service pages and generates the
   sitemap, including active service-detail URLs from the configured public
   `VITE_API_URL`. Submit
   `https://one-call-service-d3r2.vercel.app/sitemap.xml` in Search Console.
4. Redeploy after changing build environment variables. The existing
   `/local-services/...` routes and SPA rewrite are retained.

**Render**
1. Keep the existing Node/Express service, set its root directory to `backend`,
   build command to `npm install`, and start command to `npm start`.
2. Configure `MONGODB_URI`, a new random `JWT_SECRET`, and
   `JWT_EXPIRES_IN=7d` (or `604800` for seven days in seconds),
   `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`,
   `FRONTEND_URL=https://one-call-service-d3r2.vercel.app` (the exact Vercel
   production origin), optional `FRONTEND_URLS` (comma-separated approved
   preview origins),    and
   `NODE_ENV=production` in the Render environment. Use the Resend API key and
   a sender address on a verified domain; never use a personal account password.
   Do not run the destructive seed script against production.
3. Deploy and verify `GET /api/health`, then visit `/admin` and verify the
   admin login and analytics report. To verify email reset, request a code
   using the configured admin email and confirm delivery before relying on the
   feature in production.

**Security checks**
- `GET /api/admin/analytics` without a JWT returns `401`; a non-admin JWT
  returns `403`.
- Invalid event shapes and invalid date ranges are rejected; repeated event IDs
  do not create duplicate records. Public event collection is capped at 30
  requests per IP per minute, and admin login at 10 attempts per IP per 15
  minutes (in-memory limits apply per running backend instance).
- Do not log or send customer phone numbers or WhatsApp message contents as
  analytics parameters. Contact tracking is fire-and-forget so it must not
  delay the `tel:` or WhatsApp link.
- If the database contains an old seeded administrator account, rotate or
  remove it. The original user login is retained for compatibility, so existing
  admin accounts remain usable through `/login` until removed.
- Rotate database credentials if they have ever been stored in documentation
  or committed to source control.

### Database Changes

No manual migration is required. Mongoose creates a `trackingevents`
collection on first event and ensures indexes for unique event IDs, event
timestamps, and provider/action reporting. Events use a server-generated UTC
timestamp and contain no customer identity, phone number, or message body.
The first admin login attempt or matching password-reset request creates the `admincredentials`
record from `ADMIN_PASSWORD_HASH`; reset flows update this MongoDB record
without modifying Render environment variables. Restrict database access to
the backend service and include this collection in secure backups.

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user profile
- `PUT /api/auth/profile` - Update profile
- `PUT /api/auth/change-password` - Change password
- `POST /api/auth/provider/register` - Submit a multipart provider application for admin review; OTP and document uploads are not required, and `profilePhoto` is optional

### Services
- `GET /api/services` and `GET /api/services/:id` - Get approved, active services
- `GET /api/services/provider` - List the authenticated provider's services
- `POST /api/services` - Submit a provider-owned service for admin approval
- `PUT /api/services/provider/:id` - Update an owned service; changes require reapproval
- `PATCH /api/services/provider/:id/status` - Activate or deactivate an approved owned service
- `POST /api/media/provider/services/:serviceId/image` - Upload or replace an owned service image; the service is sent for admin review
- `DELETE /api/media/provider/services/:serviceId/image` - Remove an owned service image; the change is sent for admin review
- `GET /api/admin/services` - List all services and provider ownership (active admin)
- `POST /api/admin/services` - Create an admin-managed service
- `PUT /api/admin/services/:id` - Update service details (active admin)
- `PATCH /api/admin/services/:id/status` - Approve, reject, activate, deactivate, suspend, or unsuspend
- `DELETE /api/admin/services/:id` - Audited archive; preserves service and provider records
- `POST /api/media/admin/upload/service-image` - Upload an image for a selected service; save the returned URL through the admin service endpoint

### Bookings
- `POST /api/bookings` - Create new booking
- `GET /api/bookings/my-bookings` - Get my bookings
- `GET /api/bookings/:id` - Get booking details
- `PUT /api/bookings/:id/status` - Update booking status
- `PUT /api/bookings/:id/cancel` - Cancel booking
- `GET /api/bookings` - Get all bookings (admin)

### Reviews
- `POST /api/reviews` - Create review
- `GET /api/reviews/service/:serviceId` - Get service reviews
- `GET /api/reviews/provider/:providerId` - Get provider reviews

### Other Endpoints
- `GET /api/locations` - Get serviceable locations
- `POST /api/payments` - Create payment
- `GET /api/notifications/my-notifications` - Get notifications
- `POST /api/complaints` - Create complaint
- `GET /api/offers` - Get active offers
- `GET /api/admin/stats` - Get admin dashboard stats

## 🔧 Development

### Backend Development
```bash
cd backend
npm run dev        # Start with nodemon
npm run build      # Build for production
npm run start      # Start production server
```

### Frontend Development
```bash
cd frontend
npm run dev        # Start dev server
npm run build      # Build for production
npm run preview    # Preview production build
```

## 📊 Database Schema

### Collections
- **Users** - Customers, providers, admins
- **Hospitals** - Separate hospital portal accounts
- **HospitalRequests** - Hospital facility and support service requests, separate from home bookings
- **Services** - Available services
- **Bookings** - Service bookings
- **Locations** - Serviceable areas
- **Reviews** - Service ratings & feedback
- **Payments** - Payment transactions
- **Notifications** - User notifications
- **Complaints** - Support complaints
- **Offers** - Promotional offers
- **Providers** - Provider profiles
- **Subscriptions** - User subscriptions

## 🚀 Deployment

### Backend Deployment (Render)
1. Push code to GitHub
2. Connect Render to GitHub
3. Create new web service
4. Set environment variables
5. Deploy

### Frontend Deployment (Vercel)
1. Push code to GitHub
2. Connect Vercel to GitHub
3. Configure build settings:
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Set environment variables
5. Deploy

### Database (MongoDB Atlas)
1. Create MongoDB Atlas account
2. Create cluster
3. Get connection string
4. Update `MONGODB_URI` in backend `.env`

## 🐛 Troubleshooting

### MongoDB Connection Issues
- Ensure MongoDB is running: `mongod`
- Check connection string in `.env`
- Verify MongoDB is accessible on port 27017

### CORS Errors
- Ensure `FRONTEND_URL` in backend `.env` matches frontend URL
- Check if backend server is running

### API Errors
- Check backend console for error logs
- Verify all environment variables are set
- Ensure all required fields are provided in requests

### Frontend Build Issues
- Clear node_modules and reinstall: `rm -rf node_modules && npm install`
- Clear Vite cache: `rm -rf .vite`

## 📚 Additional Resources

- [Express.js Documentation](https://expressjs.com/)
- [React Documentation](https://react.dev/)
- [MongoDB Documentation](https://docs.mongodb.com/)
- [Tailwind CSS Documentation](https://tailwindcss.com/)

## 📝 License

This project is proprietary and confidential.

## 👥 Support

For issues and questions, please contact: support@onecallservice.com

---

**Status**: ✅ Complete and Ready for Development/Deployment
**Last Updated**: 2024
**Version**: 1.0.0
