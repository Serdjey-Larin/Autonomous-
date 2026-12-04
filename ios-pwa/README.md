# LARIN COLD GSM START — iPhone PWA prototype 0.3.0
**Security update: fixed SMS numbers and command bodies are owned by Apple Shortcuts on the iPhone, NOT by the PWA or site.**

QA prototype only. Not deployed on larin-cold.ru. No real-iPhone tests have been performed. No .shortcut file or iCloud shortcut link yet. Do not distribute to customers.

## Requirement: ZERO servers / internet for SMS control
- Hosting is required only to install/update the PWA shell, which can later open from offline cache.
- Phone numbers of GSM START modules are entered independently by the owner in a local Apple Shortcuts **Dictionary**: key = slot number, value = SIM module number in international format, e.g. `1` -> `+79991234567`.
- The PWA stores only **vehicle name**, **slot ID 1..50**, duration, manual status and local history. It never needs a module phone number.
- The PWA may request ONLY a restricted action code like `1|S`, `1|O`, `1|Q`, `1|C`, `1|T|60` by Apple’s `shortcuts://run-shortcut` URL.
- Apple Shortcuts must **independently** validate the input, look up the recipient in its local Dictionary, build a literal SMS body from its own fixed table, display the full recipient/body in a confirmation dialog and only then use native **Send Message** (or native **Call** for `C`).
- Under no circumstances must Shortcuts pass raw PWA input as the SMS body or recipient. Unknown or invalid action/slot must abort.
- Only native GSM SMS/phone calls reach SIM800L. The heater module remains independent.
- SIM800L firmware continues enforcing approved caller/SMS sender numbers.

## Action protocol — browser requests are NOT SMS
| Input token | Local iPhone SMS |
|---|---|
| `1|S` | `START` |
| `1|O` | `STOP` |
| `1|Q` | `STATUS` |
| `1|B` | `BALANCE` |
| `1|I` | `IMEI` |
| `1|L` | `ACCLIMLIST` |
| `1|T|60` | `TIME:60` |
| `1|C` | GSM voice call to fixed recipient; NOT an SMS; heater state toggles |

Slots 1..50; TIME 15..120 minutes. Other values MUST fail closed. Only setup in the trusted Apple Shortcuts app can change recipients.

The PWA **does not** generate administration SMS such as ACCLIM, ACCLIMADD, ACCLIMDEL or BALCODE. Customers should use the built-in Messages app and instructions to register a master number. This is intentionally separate from the website.

## Installation and safety
Read [SHORTCUTS_SETUP.html](SHORTCUTS_SETUP.html) for the actual on-device configuration. No existing pre-signed shortcut has been provided: initial setup is manual until tested on an iPhone.

**Website compromise limitations:** a malicious PWA can still invoke an *allowed* action for an *existing* slot (including START/STOP), despite being unable to pick an arbitrary recipient or literal SMS. Therefore a local **confirmation showing both number and message before sending is mandatory**, especially for START/STOP/TIME. For truly independent fallback, owner may open Apple Shortcuts directly or use native Messages. Do not disable confirmation just to achieve a one-tap UX.

**Auto-updates:** Service Worker cache does not protect from malicious updates of a compromised host. Keep site deployment credentials protected, review releases and preserve a rollback. A compromised web app may exfiltrate non-secret local metadata; do not store module numbers there.

**Phone privacy:** Apple Shortcuts can optionally sync through Apple's iCloud, depending on system settings; no LARIN COLD server handles these settings.

**Legacy data migration:** PWA version 0.1.0 stored device/owner phone numbers. 0.2.0 discards those fields when loading and saving state; old cars are marked *unpaired* with status/timers cleared. Customers must set up fixed phone numbers in Apple Shortcuts before using the controller. Deleting the old phone numbers from earlier backup files is the user's responsibility.

**Status:** PWA cannot directly read SMS. A pasted STATUS is unverified manual input. Heater: ON indicates module output, not proof of combustion. Timer is only a prediction unless an authenticated SMS reply is processed; in this prototype no automatic authenticated reply exists.

## Develop and test
```bash
cd ios-pwa
npm test
```
Node.js tests validate token generation, exact Android protocol reference, and STATUS parsing. GitHub Actions also checks source syntax and PWA assets. Real iPhone + real GSM module testing is required for URL launch, Shortcuts dictionary lookup, prompts, Send Message, cellular Call, offline launch and parsing.

## Source lineage
- Android repo: `Serdjey-Larin/Autonomous-`, branch `larin-gsm-next`.
- `gsm_updates/lib/protocol.dart` for firmware commands and number formatting.
- `gsm_updates/lib/reply_parser.dart` for STATUS.
- `gsm_updates/lib/brand.dart` and `gsm_updates/assets/larin_cold_logo.png` for official colors/logo.
- The PWA does NOT modify Android or firmware source.

## Installation
Deploy static `ios-pwa/` directory on an isolated HTTPS test URL, not into the current live website without staging. Open in Safari, Add to Home Screen, then configure the **LARIN GSM** shortcut with local numbers, map cars to slots, and test STATUS before START/STOP.

No App Store, developer signing, server or internet needed during GSM SMS use; the PWA installation and updating require internet.
