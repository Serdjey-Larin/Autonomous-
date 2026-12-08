# LARIN COLD GSM START — isolated SMS relay pilot

**Prototype, not a production multi-user service.** The current backend is **single-owner/single-module**.
It does not replace SMS control of the heater. It receives module replies via Apple's
Shortcuts over **HTTPS** and lets the installed iPhone PWA retrieve the latest parsed STATUS.

## Deployment

Deploy **as a separate Netlify site** from repository `Serdjey-Larin/Autonomous-`
branch `prototype/gsm-start-iphone-pwa`, using **Base directory** `sms-relay`.
Do NOT connect the main `larin-cold.ru` Netlify site, domain, or redirects to it.
The `sms-relay/netlify.toml` config selects the `public` directory and the
`netlify/functions` directory. Do not select any paid plan or add-on.

Required **runtime Netlify environment variables** (set privately in Netlify site UI,
not in git, not in a query string, not in screenshots):

| Variable | Required content |
|--|--|
| `LARIN_RELAY_UPLOAD_KEY` | Unique random 32+ byte secret; used only in Apple Shortcuts |
| `LARIN_RELAY_READ_KEY` | **Different** unique random 32+ byte secret; used only in PWA |
| `LARIN_RELAY_ALLOWED_SENDER` | GSM module SIM in `+7XXXXXXXXXX` format |
| `LARIN_RELAY_ALLOWED_ORIGIN` | `https://serdjey-larin.github.io` |

The tokens are independent. If the backend environment is incomplete, data routes
fail closed with HTTP 503. Set secrets under Netlify's **Environment variables** and
redeploy the new *test* site.

The Netlify Functions are under:
- `GET /api/health`: metadata only (whether secrets are configured); no SMS data
- `POST /api/status`: Apple Shortcut input, bearer **UPLOAD** token
- `GET /api/status`: PWA polling, bearer **READ** token

Storage uses Netlify Blobs in `eu-central-1` for one redacted status record.
It never stores raw SMS or the phone number in a Blob; owner must still consent
to SMS text temporarily being transmitted to the server over HTTPS. The last
parsed record can remain stored until a read triggers expiry/overwrite/deletion.
The GET endpoint returns HTTP 204 when the last record is older than 10 minutes.
No background cleanup process exists.

## iPhone Shortcuts — first pilot

The automation trigger that has already been tested on this iPhone:
`When I get a message containing Heater:` → `Run Immediately`.
Disable any old duplicate automation; an empty legacy automation causes a failure.

Replace the old `webapp://` URL-opening workflow, which strips URL parameters,
with these two operations using magic variables:
1. `URL` (exact new Netlify pilot URL) -> `Get Contents of URL`.
   Set method `POST`, request type `JSON`.
   - Header `Authorization`: `Bearer <LARIN_RELAY_UPLOAD_KEY>`
   - JSON key `sender`: `Input to Shortcut` -> `Sender` (ensure actual phone string)
   - JSON key `message`: `Input to Shortcut` -> `Content`.
   Do not URL-encode content; JSON body preserves line breaks.
2. On error, inspect Shortcuts error notification; do not silently indicate success.

Privacy: send only real module replies and only to a personally controlled server.
Using `Any Sender` in the trigger doesn't trust other senders: backend rejects
anything not matching `LARIN_RELAY_ALLOWED_SENDER`.

Do not include tokens inside URL query strings, publicly shared Shortcuts, or
screenshots. During testing, do not forward sensitive unrelated SMS.

## iPhone PWA — opt-in

Upgrade the GitHub Pages staging app to **0.5.29**. In Settings →
Service settings → `Тест: автоматический STATUS через сервер`:

- URL: `https://<new-site>.netlify.app/api/status`
- **READ** key only: `LARIN_RELAY_READ_KEY`
- Choose a configured car with the matching GSM module SIM, then enable.

The PWA will poll only while visible, and **only after opening a fresh outgoing
STATUS/START/STOP/TIME SMS from this installation (5-minute window)**.
A server record older than the local request will not reset the timer.
Duplicate server receipt IDs won't reapply. Update happens on the main screen
with no full-screen prompt. Unconfigure relay to return to regular SMS workflow.
PWA polling can fail while backgrounded/locked; iOS limits background work.

**Warning:** The backend checks the configured sender number and upload secret,
not actual SIM provenance. The Shortcuts trigger and SMS send/receive times are
not cryptographically verified. The module firmware has no per-request nonce;
delayed replies may be mistaken for fresh reports. Don't use telemetry as the
sole evidence that a heater switched on or off.

## Local tests

From repository root: `node --test sms-relay/test/status.test.mjs`

Tests cover strict module reply parsing, separate upload/view credentials,
sender restrictions, CORS, expiry, no plaintext storage, and fail-closed config.

## Upgrade to customer rollout

Do not onboard customers to this single-owner pilot.
A later multi-user architecture needs self-service enrollment, per-owner token
pairs with rotation and revocation, per-module channel isolation, rate limits,
anti-replay, retention deletion, and data-processing/privacy disclosures.
