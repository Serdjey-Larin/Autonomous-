# LARIN COLD GSM START — Cloudflare Workers free pilot

This is a **single-owner/single-module test** of SMS -> Apple Shortcuts ->
Cloudflare Workers -> installed PWA. It is not a multi-customer service.
The main `larin-cold.ru` website stays on its current hosting. The heater
continues to use ordinary SMS for START/STOP/STATUS even if Cloudflare is down.

## Free tier

Cloudflare Workers Free: up to 100,000 requests/day; Workers KV Free: up to
100,000 reads and 1,000 writes/day. Free KV allows at most **one write to the
same key per second**. Limits may change; verify them in your account.
**KV is eventually consistent**: another Cloudflare edge may see older data for
at least 30 seconds; real-time STATUS delivery is not guaranteed.

## Create the service

1. Create/sign in to free Cloudflare account at https://dash.cloudflare.com/
2. Workers & Pages -> Create -> Worker -> deploy a blank "Hello World" Worker.
3. Name it `larin-cold-gsm-relay-test` or similar. Copy the complete
   `sms-relay-cloudflare/src/index.mjs` code into the Worker code editor
   (it is a standalone ES module; it has no external dependencies). Deploy.
4. Workers KV -> Create namespace `larin_gsm_status_pilot`.
5. Under this Worker's **Settings -> Bindings**, add a Workers KV binding
   with variable **STATUS_KV**, choose the newly created namespace. Deploy.
6. Under this Worker's **Settings -> Variables and Secrets**, add the four
   *private* secrets/variables below. Never put actual secrets in GitHub or
   screenshots. Generate independent random 48+ character values.

   - `LARIN_RELAY_UPLOAD_KEY` — only in iPhone Apple Shortcuts
   - `LARIN_RELAY_READ_KEY` — a **different** key, only in iPhone PWA
   - `LARIN_RELAY_ALLOWED_SENDER` — number of the one test GSM START SIM
     as `+7XXXXXXXXXX`
   - `LARIN_RELAY_ALLOWED_ORIGIN` — `https://serdjey-larin.github.io`

7. Check `https://<worker>.<account>.workers.dev/api/health`.
   It should return `{"service":"larin-gsm-relay-cloudflare-pilot","configured":true}`.

## Connect iPhone PWA

The installed test PWA version **0.5.30** accepts an HTTPS URL ending in
`.workers.dev/api/status` (it also supports the old netlify.app pilot).
Settings -> Service settings -> Test automatic STATUS via server:
- Enter your exact Worker HTTPS URL; no additional query string.
- Enter the **READ** secret; do not enter UPLOAD secret here.
- Select the test car with the matching GSM START SIM and enable.

The PWA polls only while visible, for a 5-minute window after an outgoing
STATUS/START/STOP/TIME SMS is prepared in PWA. It does not silently operate in
the background on locked iPhones. KV propagation may delay appearance.

## Apple Shortcuts

In existing automation "When a message arrives containing Heater:" set
**Run Immediately** and configure:
- "Get Contents of URL" using
  `https://<worker>.<account>.workers.dev/api/status`
- Method: `POST`
- Header: `Authorization: Bearer <UPLOAD secret>`
- Request Body type: `JSON`
- JSON field `sender`: incoming message's **Sender** magic variable.
- JSON field `message`: incoming message's **Content** magic variable.

Disable the previous `webapp://` URL-open action as it drops payload data
and is not needed for this server pilot. Never put keys into GET query strings.
If the sender magic variable is a contact object, first explicitly convert
it to the sender's phone number.

## Storage and risks

The server transmits the raw SMS text over HTTPS, parses it in-memory,
and saves only sanitized fields on Cloudflare KV with a 10-minute TTL:
`on`, `leftMinutes`, `battery`, `timeMinutes`, `id`, `receivedAt`.
It doesn't log or store the full raw SMS in application code. Cloudflare
platform/network logging and regional handling are subject to your provider
settings and policies. In the demo Worker, Observability is not enabled.

The fixed SMS sender string is self-reported by Apple Shortcuts; it's not
cryptographic proof of SIM identity. There is no firmware request nonce,
so delayed replies can still be mistaken for fresh reports. This pilot
is not a safety-critical confirmation that the heater actually started.

Do not reuse one KV namespace/key for several customers. Before offering
this to buyers, implement individual authentication, per-module isolation,
revocation, rate limiting, freshness and replay defenses, and a privacy policy.

## Test

`node --test sms-relay-cloudflare/test/worker.test.mjs`
