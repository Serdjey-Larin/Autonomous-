# LARIN COLD GSM START — iPhone PWA prototype 0.1.0

**Demo/QA only. Not deployed to larin-cold.ru. No messages can be sent just by opening this source.**

## From Android source, not invented from scratch

Extracted from public GitHub `Serdjey-Larin/Autonomous-`, branch `larin-gsm-next`:

- `gsm_updates/lib/protocol.dart`: official SMS protocol, `+` international numbers, `TIME:15...120`, `ACCLIM:`, `ACCLIMADD:`, `ACCLIMDEL:`, balance, STATUS.
- `gsm_updates/lib/reply_parser.dart`: reply grammar: `Heater: ON/OFF`, `Left`, `Battery`, `Time`; `OK` never proves output state.
- `gsm_updates/lib/device_service.dart`: multiple cars, per-car module number and owner number, count-down prediction and no implicit confirmed ON.
- `gsm_updates/lib/brand.dart`: Android app's brand green `#1FA54A`, blue `#0B57C4`, dark navy theme. Header loads the **actual** Android logo from its source repository, when online.

Latest Android main.dart in that branch claims appVersion `1.8.5`; this PWA is a *separate* prototype. Latest firmware may differ from the older Dart protocol's comments, especially the registration syntax: verify against installed firmware before customer rollout.

## Features

- Installable HTTPS PWA; iPhone Home Screen icon, offline app-shell cache.
- Private per-device IndexedDB storage, fallback localStorage; no account or backend.
- Add/edit/delete/select multiple vehicles, duplicate module number prevention, owner number distinct from module number, per-car 15–120 minute timer.
- Local approximate countdown **only after the user explicitly marks an SMS as sent**, never proof of heater state.
- SMS actions via Apple Shortcuts URL `shortcuts://run-shortcut?name=LARIN%20GSM&input=text&text=STATUS%7C%2B7...` with validation.
- Manual SMS fallback: copy SMS body to clipboard, then open Messages with the module number.
- Manually paste STATUS and parse ON/OFF, Left, Time, Battery; always flagged as manually entered and unauthenticated.
- Local history, JSON export/import, local reset, safe HTML encoding for user-provided names, bounded input.

## Deploy / local smoke test

Requires HTTPS for installing as PWA and service worker. Serve the *folder contents*, not the ZIP:

```bash
python3 -m http.server 8765 --directory .
# http://localhost:8765 (desktop preview only)
```

To install on iPhone, copy this directory to an HTTPS static hosting route such as `https://larin-cold.ru/gsm/`, maintaining relative paths. **Do not upload directly on top of the live website**: stage it and test first. No identified editable website repository was available among the GitHub repositories linked to this session. The Android GSM repo was found and read; its working branch was not modified.

For the official Android logo header: it is loaded from the actual Android GitHub source, to avoid fabricating a new logo. Until we bundle the approved PNG locally, it won't render without connectivity. The provided generated touch icons are **temporary test icons**, not the approved master brand mark. Before shipping, copy `gsm_updates/assets/larin_cold_logo.png` from the Android repository into this PWA and generate app icons from it.

## Apple Shortcuts bridge

Read [SHORTCUTS_SETUP.html](SHORTCUTS_SETUP.html). iOS Shortcuts is an entirely separate user-created workflow. **This ZIP does not contain an installed or verified `.shortcut`**; it provides the SMS payload, deep-link integration and instructions. It must be configured/tested on an actual iPhone.

WARNING: SMS send completion is unknown to the PWA. The `shortcuts://` link can require user approval or be blocked by OS context. Shortcuts sending messages without confirmation varies by OS and user settings. iOS cannot automatically read inbound SMS in ordinary PWA. Never label outgoing request as proof of remote heating.

## Tests

```bash
npm test
```

4 protocol tests (number validation, exact commands, URL encoding, STATUS parser). Browser and real-device Shortcuts/SMS tests are still required; no iPhone is connected in this environment.

## Data and user isolation

The same PWA files can be downloaded by anyone, but vehicles and numbers remain in locally stored data in each installed app instance. Users cannot see each other's vehicles. **This is not a remote access control system**: GSM START firmware's allowed-number logic is the authorization boundary. Avoid activating unregistered numbers blindly; verify with STATUS first. Export files contain phone numbers—treat as private.