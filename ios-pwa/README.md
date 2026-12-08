# LARIN COLD GSM START — iPhone PWA prototype 0.5.25
**Fresh installations default to direct SMS. Apple Shortcuts is an optional advanced mode for owners who configure it; direct mode stores the module number on this iPhone.**

QA prototype only. Not deployed on larin-cold.ru. PWA launch and native SMS draft handoff were observed on an iPhone, but SMS delivery failed at the operator level; direct-SMS mode is still unverified. No .shortcut file or iCloud shortcut link yet. Do not distribute to customers.

## Only accept an automatic STATUS after an active local request (v0.5.27)
- Incoming Apple Message automations fire on NEW message receipt, not by reading the SMS inbox. A delayed or unsolicited message can nevertheless be out of date.
- Auto-import now requires a valid local pending SMS request (STATUS, START, STOP or TIME) within 5 minutes, with exact matching vehicle ID and slot. The existing sender-to-SIM matching and STATUS parser are still required.
- The PWA sets the pending marker when opening the iOS SMS draft; **it cannot verify the user tapped Send**. A delayed old reply delivered during the window is still indistinguishable without a protocol request ID and echo from firmware. Do not promise guaranteed freshness.
- Successful automatic import dismisses the manual STATUS gate. Manual paste/clipboard remains a separate explicit opt-in path. No GSM firmware changes or outgoing SMS changes. Still requires real-iPhone verification.

## One-filter receive-only STATUS onboarding (v0.5.26)
- Customer no longer repeats module SIM in iOS automation: one Message Contains = `Heater:` trigger, any sender, launches universal `LARIN COLD STATUS` Shortcut; multiple cars are covered.
- PWA still matches a Shortcuts-supplied sender against exactly one locally stored module SIM; unknown, ambiguous, malformed senders are rejected. This is not cryptographic SMS authentication and other messages containing `Heater:` can activate the Shortcut.
- Setup wizard hides optional slot and SIM-copy fields and offers one-click copy of `Heater:`.
- Signed iCloud link and real iPhone validation are still missing. iPhone user must authorize personal automation; standalone PWA opening while locked is not guaranteed. Outgoing SMS and firmware unchanged.

## Simple receive-only STATUS Shortcut by sender (v0.5.25)
- A single universal Shortcut should take the incoming Apple Message object with **Sender Phone Number** and **Message Content**. PWA now accepts `#gsm-from=<encoded phone>&gsm-status=<encoded SMS>`, matches it to exactly one locally stored module SIM, and refuses unknown/ambiguous senders.
- The customer installs the shared Shortcut, creates one SMS trigger filtered by the saved module number and `Heater:`, and chooses the installed Shortcut. No client-side Dictionary, slot, URL or variable-construction steps.
- Older `#gsm-slot=...` links still work for backwards compatibility. Sender in a URL is not cryptographic proof of SMS origin. Safari and standalone iPhone PWA can have separate storage.
- The real signed iCloud link is still unavailable and the end-to-end automation has not been tested on iPhone. No PWA API can create/enable the personal SMS automation.
- Protocol tests cover +7/8 phone normalization, two-car matching, unknown contact names and ambiguity. No modifications to outgoing SMS or firmware.

## Receive-only Shortcut distribution readiness (v0.5.24)
- The status-receive setup wizard now has a dedicated **Install ready Shortcut** card which is dynamically shown only when `setup-config.json.receiveStatusIcloudUrl` is a validated `https://www.icloud.com/shortcuts/<id>` URL.
- `receiveStatusIcloudUrl` intentionally remains `null` pending Apple publication from a physical iPhone. The unsigned local prototype is **NOT** a distributable Shortcut.
- The manual 4-action setup remains under an expandable test-only section. Once the ready Shortcut is published, SMS trigger configuration is **still manual**, including sender filter and input mapping `{slot, sms}`; Apple does not expose a PWA API for installing or enabling personal automations.
- Readiness UI does not claim that URL opening while locked or data interchange between Safari and standalone PWA has been validated.
- No changes to outgoing SMS, status parsing, heater logic, or existing vehicle/SIM storage.

## Copy saved GSM module SIM number for Shortcuts sender configuration (v0.5.23)
- The optional receive-status wizard loads the selected car's locally stored module SIM number and offers a one-tap **Copy SIM number for Shortcuts** button.
- Phone input is validated in international format; clipboard-denied iOS devices get a native text selection fallback. The customer then explicitly sets the sender in their personal iOS Message automation (or saves the number as an iOS Contact first).
- Apple provides no web API to configure the Message-trigger sender without user action. Do not claim automatic pairing/installation of iOS automations. Neither SMS sending logic nor stored SIM numbers are modified.

## Optional receive-only SMS status setup (v0.5.22)
- Added receive-status.html: mobile receive-only automation wizard, reads saved car slots and SIM numbers locally, builds a correct **fragment-only** PWA STATUS-import URL prefix. Does not transmit module phone numbers to a server.
- Settings and QR installation page link to the setup wizard. No outgoing SMS handling changes, no firmware change.
- iOS Message personal automation itself cannot be silently installed or shared via our QR. No signed .shortcut / iCloud link is claimed. Background opening of the standalone PWA is not guaranteed.
- Incoming SMS sender is filtered in the iPhone's automation configuration, **not verified by the PWA**; existing STATUS import is advisory rather than an authenticated telemetry channel.

## iPhone touch and selection behavior (v0.5.21)
- Prevent accidental long-press selection/callouts on interface labels and buttons; editable fields, paste and user input remain selectable.
- Disable double-tap zoom on interactive controls. In standalone Home Screen mode, suppress pinch-zoom where WebKit allows it, without blocking ordinary scrolling.
- Browser Safari retains accessibility pinch zoom. Apple may override gesture prevention on some iOS versions; verify on device.
- No changes to SMS commands, heater logic, or stored vehicle data.

## Customer onboarding and simplified Settings (v0.5.20)
- Added "Первое подключение" customer card for a new unregistered GSM module. The customer buys/activates their own SIM, adds the car with module SIM number, enters the **sender iPhone's** number, confirms this is an unregistered module, and manually sends the validated `ACCLIM:+phone` via native Messages. The app does not access incoming SMS, verify registration, or send messages automatically. Existing authorized module-side firmware checks still govern permissions.
- Removed the lengthy customer-facing "Дополнительно · SMS, диагностика и резервные копии" content. Moved backup/export/import, history and local-data reset into the normal compact "Данные приложения" card. Documented that backups exclude SIM phone numbers and these must be entered again on restore.
- Retained legacy Apple Shortcuts transport switch and IMEI/link diagnostics in one collapsed "Сервисные настройки · для поддержки" section; obsolete experimental deep-link instructions and duplicate car shortcuts removed.
- Restoring a backup now returns to ordinary direct SMS mode with no stored module number until reentered; previous behavior silently forced Shortcuts mode. No change to firmware, active module registrations, or SMS sending permissions.

## Streamlined car and SIM settings (v0.5.19)
- Removed the redundant "Ваш номер / Не сохраняется" detail row from Settings > Автомобиль и SIM-карта; only the selected vehicle name and GSM module SIM number remain.
- Removed the obsolete UI binding and updated regression tests. No changes to SMS permissions, saved phone data, vehicle slots, or module protocol.

## Android-style Garage, simple vehicle editor (v0.5.18)
- Removed the Timer/Duration control from Add/Edit Vehicle. New cars use a local default of 30 minutes; editing existing cars preserves their previously saved duration. Runtime can be changed only on Home via TIME:XX SMS.
- Redesigned the full "Мой гараж" view to match the Home page: branded logo, blue background and white rounded cards, blue car icons, selected-car state, easy Edit/Add and Return to Home buttons, dark-mode support. Selected vehicle and saved SIM numbers are unchanged.
- The Home/Settings vehicle quick switcher and Add/Edit modal now use matching white/blue cards and buttons. Advanced legacy Apple Shortcuts slots remain internal and are shown only in that mode.
- No changes to firmware, Android application, command protocol, STATUS parsing, or outgoing SMS mechanics.

## Automatic local vehicle identifiers (v0.5.17)
- Vehicle add/edit form no longer asks for a slot. The next free internal slot is allocated automatically (maximum 50) and kept stable when editing an existing vehicle so saved SIM numbers and the advanced Apple Shortcuts mapping are not disturbed.
- Replaced the «Газель NEXT» example with a generic empty-name placeholder, «Введите название автомобиля». The field remains required.
- Direct SMS users no longer see slot numbers in the car list, car selector, selected-vehicle status, or direct-SMS configuration. The optional Apple Shortcuts mode still shows legacy slots where needed for linking its fixed dictionary.
- Existing saved vehicles, SIM phone numbers and SMS commands are preserved without migration. No Android app or firmware changes.

## Android-style STATUS entry screen (v0.5.16)
- Redesigned the pending STATUS response screen to match the Home page: light-blue canvas, approved LARIN logo, green START sticker, white rounded blue-bordered card, circular refresh icon, Exo2 typography and the same green skewed action-button styling. In dark mode it follows the actual Android-style dark palette.
- Reduced instructional copy but retained explicit copy-from-SMS and unverified sender/time caveats.
- Preserved the *single interactive button*, pending SMS gate, focus management, app inertness while shown, clipboard update and fallback behavior. No SMS parsing or heater controls changed.

## Direct START and STOP home controls (v0.5.15)
- Home > START and Home > STOP immediately open iPhone Messages to the locally saved selected module's validated number with SMS draft `START` / `STOP` in direct-SMS mode; no intermediate PWA composer.
- User reviews recipient and command and taps Send manually. iOS may omit the draft body. A prepared SMS is not proof of delivery or actual heater state.
- The existing STATUS-return/copy import and unconfirmed-pending display are preserved; users can still send STOP from the unlocked Home.
- Optional Apple Shortcuts transport remains on its existing path, and the settings/other commands stay unchanged.

## Simplified iPhone Settings (v0.5.14)
- Removed the entire "Ответы модуля и уведомления" Settings card, including inactive iOS notification, background and sound controls and the redundant standalone clipboard STATUS button.
- Kept the actual STATUS import flow: after sending a STATUS SMS the return-to-app prompt can read a copied reply; Settings > Balance > "Вставить ответ GSM START" can still process manually pasted STATUS, balance and OK/error replies.
- Underlying protocol parsing, local history, heater countdown, SMS links and saved vehicles remain intact. No native iOS SMS permissions or notifications are implied.

## Direct allowed-number SMS actions (v0.5.13)
- Settings > Allowed numbers > List users directly opens a Messages draft for `ACCLIMLIST` using the selected module's validated local SIM number, with no intermediate PWA dialog.
- Add user, remove user, transfer master retain the single-field Android-style modal. Pressing Prepare SMS validates the entered phone, builds the correct `ACCLIMADD:+...`, `ACCLIMDEL:+...` or `ACCLIM:+...` command, then directly opens Messages (no second PWA screen).
- This direct path only applies to the direct-SMS transport. The optional Apple Shortcuts transport retains its separate fallback; USSD and other Settings dialogs are unchanged.
- iOS may omit the draft body from a custom `sms:` URL; the user must inspect recipient and command and manually press Send. The app does not claim delivery or apply changes before receiving a verified response.

## Direct STATUS home control (v0.5.12)
- The Home STATUS state tile now directly opens a Messages draft for the selected GSM module with the literal `STATUS` via `nativeSmsUrl` without any PWA dialog in direct SMS mode.
- The existing pending STATUS import prompt on return is preserved, to process a real user-copied SMS; no promise of automatic iOS SMS reading.
- Previously selected protected Apple Shortcuts mode retains its prior command routing.
- SMS draft recipient and body must be verified by the user in Messages, and the sender manually taps Send. The body parameter is not guaranteed by iOS.

## Direct TIME duration tiles (v0.5.11)
- Tapping any of the Home time-choice buttons (15, 30, 45, 60, 90, 120 minutes) immediately opens the iOS Messages draft to the current module with `TIME:XX` without an intermediate PWA dialog in direct SMS mode.
- Both user choice and outgoing command are validated. The local duration changes at tap, but draft preparation is explicitly not evidence that the module accepted the command. SMS delivery requires the user to confirm Send.
- Shortcuts-only installations preserve their previous action dispatch. Existing balance tile and settings remain unchanged.
- As with the balance tile, SMS body prefill is iOS dependent and must be confirmed on-device.

## Direct BALANCE home tile (v0.5.10)
- A single tap on Home > Balance uses the direct native `sms:<stored-device-number>&body=BALANCE` URL with no intermediate modal, while preserving the general SMS compose flow for other actions and compact Android-style admin screens in Settings.
- Recipient uses the selected car's locally stored and validated SIM number. Shortcuts-only mode cannot open a direct SMS without a locally saved recipient and redirects to settings instead.
- No automatic SMS transmission or success claim. iOS does not officially guarantee the body parameter; verify draft text and recipient before manually sending. Hardware and native iPhone test is still required.

## Compact Android-style administration (v0.5.9)
- Settings > Add user / Delete user / Transfer master use a centered Android-style dialog with one telephone input, Cancel and Prepare SMS. The first step has no SMS preview, verbose copy guidance or extra buttons.
- Configure USSD uses the same dialog with one USSD input. Query/remove USSD, check balance and list users use a compact two-button confirmation.
- Prepare SMS validates the exact GSM command and advances to an existing user-controlled Messages draft step, with an explicit copy/paste fallback. No silent send, and PWA cannot verify delivery.
- A separate, strictly validated nativeAdminSmsUrl prepares privileged SMS drafts. Shortcuts-only users without a local recipient still have a copy and manual Messages fallback.
- The STATUS entry overlay is reserved for heater-control requests and STATUS; administrative/USSD/balance/IMEI requests no longer show an irrelevant STATUS gate.
- No changes to Android, firmware, app icons, other screens, installed PWA data or QR URL.

## Android functional parity upgrade (v0.5.8)
- Direct mode confirms the module phone and SMS command in an app-owned modal. Fast `sms:<number>&body=<command>` prefill remains experimental (not documented by Apple). A reliable separate copy-text and official `sms:<number>` recipient-only fallback is provided.
- Calls now require explicit confirmation explaining that calling toggles heater state; no PWA claim of successful switching.
- The Messages shortcut opens the selected module conversation instead of an empty new-message view.
- In Settings, a user can paste a real SMS response and parse STATUS, balance and OK/error, with explicit unverified-source warnings. A parsed balance is saved locally per car and shown on Home and Settings; never fabricated. Native iOS SMS inbox reading is not available in a PWA.
- Backup still excludes direct-mode recipient numbers; any PWA URL change/origin migration may separate saved data. No old Apple Shortcuts or automations are needed for direct mode.
- For administrative SMS (master, add/delete user, BALCODE/USSD), the app now supplies a recipient-only Messages shortcut after command preview/copy. Sending and checking the recipient are explicitly performed by the owner; privileged SMS is never dispatched automatically.
- Existing approved Android and module firmware remain untouched.

## Simple QR onboarding (v0.5.7)
- Fresh installs default to direct SMS mode, no Apple Shortcuts required. Existing saved choice is preserved.
- Client scans one QR, opens Safari, adds PWA to Home Screen, creates a car and enters module SIM phone directly in the car edit dialog with explicit local storage/privacy acknowledgement.
- SMS composer still requires user review/send; direct URL body prefill is iOS dependent. STATUS requires manual reply copy/paste since PWA cannot read inbound SMS.
- Apple Shortcuts remains an advanced optional mode; no automatic installation of third-party personal automations is claimed.
- Printed QR for the existing `setup.html` URL stays valid.

## QR onboarding (v0.5.6)
- `setup.html` is a public client setup landing page on the same origin as the PWA.
- `setup-config.json` contains an optional *verified* Apple iCloud Shortcut share URL; the field is null until a real owner signs/shares and verifies one on iPhone.
- iOS Home Screen installation and personal automations cannot be silently installed through QR; user consent and manual setup are required.
- QR contains no customer phone, vehicle or SMS text. Client configures each phone locally.
- Optional Message automation copies STATUS from a selected GSM module contact to clipboard only; background reliability is unverified. It must not send START/STOP.
- Staging installation URL: https://serdjey-larin.github.io/Autonomous-/setup.html . Use a permanent controlled domain before printing many labels.

## Release 0.5.5
The optional heater-start reminder feature and its interface were removed from the PWA. Existing iOS Shortcuts or Clock automations/alarms, if created manually, are not controlled by the PWA and must be disabled in those native apps by the device owner. START, STOP, SMS, CALL, STATUS and heating timer remain unchanged.

## Default protected mode: ZERO servers / internet for SMS control
- Hosting is required only to install/update the PWA shell, which can later open from offline cache.
- Phone numbers of GSM START modules are entered independently by the owner in a local Apple Shortcuts **Dictionary**: key = slot number, value = SIM module number in international format, e.g. `1` -> `+79991234567`.
- In protected Shortcuts mode, the PWA stores only **vehicle name**, **slot ID 1..50**, duration, manual status and local history. It never needs a module phone number.
- In protected mode, the PWA may request ONLY a restricted action code like `1|S`, `1|O`, `1|Q`, `1|C`, `1|T|60` by Apple’s `shortcuts://run-shortcut` URL.
- Apple Shortcuts must **independently** validate the input, look up the recipient in its local Dictionary, build a literal SMS body from its own fixed table, display the full recipient/body in a confirmation dialog and only then use native **Send Message** (or native **Call** for `C`).
- Under no circumstances must Shortcuts pass raw PWA input as the SMS body or recipient. Unknown or invalid action/slot must abort.
- Only native GSM SMS/phone calls reach SIM800L. The heater module remains independent.
- SIM800L firmware continues enforcing approved caller/SMS sender numbers.

## Shortcuts action protocol — browser requests are NOT SMS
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

Neither mode generates administration SMS such as ACCLIM, ACCLIMADD, ACCLIMDEL or BALCODE. Customers should use the built-in Messages app and instructions to register a master number. This is intentionally separate from the website.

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
Deploy static `ios-pwa/` directory on an isolated HTTPS test URL, not into the current live website without staging. Open in Safari, Add to Home Screen, then configure the **Larin GSM** shortcut with local numbers, map cars to slots, and test STATUS before START/STOP.

No App Store, developer signing, server or internet needed during GSM SMS use; the PWA installation and updating require internet.

## Optional native Messages mode (v0.3.3, EXPERIMENTAL)

Settings → 'Как открывать SMS' → 'Сразу в Сообщения'. Add the verified module SIM number for the selected vehicle slot **on that iPhone** and explicitly accept the privacy warning. Do not turn this on silently for existing installations.

- PWA constructs sms:+...&body=STATUS (or START / STOP / TIME etc.) and opens the iOS Messages compose screen **directly**, avoiding an intermediate Shortcuts screen. The user must inspect recipient and exact text and tap Send manually. Body prefill is not guaranteed by Apple's official URL scheme docs; test it on the target iPhone.
- CALL uses tel:+... and should invoke iOS confirmation. CALL toggles the module heater state, so always verify before calling.
- The module number is stored separately in localStorage under larin_gsm_ios_direct_v1, keyed by local slot. It is not uploaded by intended app code or included in JSON export; **any JavaScript served to this PWA origin could read or exfiltrate it if the site is compromised**. This mode is less secure than Shortcuts-only mode.
- You can switch back to Shortcuts without removing that saved local number, or delete it explicitly in Settings. Deleting all application data clears these numbers too. Reassigning/removing a car slot clears the corresponding saved number.
- No mode can verify SMS delivery or parse incoming replies automatically. Never mark SMS as sent when iOS shows 'Not Delivered'.
- The in-app update checker reads version.json over the network and reloads the new app shell. Local vehicles remain in IndexedDB/localStorage. You must still open the app with internet at least once to upgrade from pre-0.3.3 versions.
