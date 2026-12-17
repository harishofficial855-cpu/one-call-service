# AI Smart Lead Analytics

Provider call and WhatsApp button clicks create idempotent `Lead` snapshots.
These records indicate customer interest only; they do not prove a call was
connected or a WhatsApp conversation occurred. The backend stores an anonymous
session ID and available area/city, but not customer name, phone, message
content, or IP address in the lead document.

## Backend configuration

Configure these values in the backend deployment environment. Never put the
Meta or OpenAI credentials in frontend variables.

| Variable | Purpose |
| --- | --- |
| `META_WHATSAPP_ACCESS_TOKEN` | Meta system-user token for the WhatsApp Cloud API |
| `META_WHATSAPP_PHONE_NUMBER_ID` | Meta sender phone-number ID |
| `ADMIN_WHATSAPP_NUMBER` | Admin recipient, international digits |
| `META_WHATSAPP_TEMPLATE_NAME` | Approved WhatsApp template name |
| `META_WHATSAPP_TEMPLATE_LANGUAGE` | Template language; defaults to `en_US` |
| `META_WHATSAPP_GRAPH_VERSION` | Graph API version; defaults to `v21.0` |
| `LEAD_NOTIFICATION_TIME_ZONE` | Notification date/time zone; defaults to `Asia/Kolkata` |
| `OPENAI_API_KEY` | Enables AI summaries; summary endpoint returns 503 when unset |
| `OPENAI_MODEL` | OpenAI model; defaults to `gpt-4o-mini` |
| `PROVIDER_LEAD_EMAIL_NOTIFICATIONS` | Optional provider alerts; set `true` to enable |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Existing Resend configuration for provider email alerts |

The WhatsApp template must be Meta-approved and have seven body parameters in
this order: service category, provider name, location, action, date, time, and
`call`/`WhatsApp`. The server sends template messages through Meta's Cloud API;
it does not attempt to send unapproved free-form business-initiated messages.
If Meta or Resend credentials are missing or delivery fails, the lead is still
stored and its notification status is marked failed.

Optional provider alerts go only to the email address of the approved account
that owns the clicked, active listing. They include action and available
location, not customer identity or contact information.

## Admin endpoints

| Method and path | Function |
| --- | --- |
| `POST /api/tracking/events` | Public, rate-limited event intake |
| `GET /api/admin/leads` | Admin-only totals and analytics; supports `from`, `to`, `action`, and `location` |
| `GET /api/admin/leads/summary` | Admin-only AI summary from grouped recorded metrics |
| `GET /api/admin/leads/:id` | Admin-only event details |

The admin dashboard's **AI SMART LEAD ANALYTICS** tab provides daily,
weekly, and monthly date ranges, service/provider/location breakdowns, repeat
session patterns, recent event details, and AI summaries. AI receives grouped
event counts and categories, not customer identity. A summary is available
only when `OPENAI_API_KEY` is configured.

## Verification

Backend tests mock Meta, Resend, and OpenAI responses; they do not send live
notifications. To verify production delivery, configure credentials and use a
test listing/recipient with an approved Meta template, then confirm the
delivery result in the admin lead detail view.
