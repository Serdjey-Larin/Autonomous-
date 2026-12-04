# Research: Parking Heater Remote — iPhone SMS / Apple Shortcuts

Saved for future LARIN COLD GSM START iPhone PWA development on 2026-12-04.

## Primary sources
- Developer Christian Bumberger, official product page: https://www.bumberger.at/en/standheizung/
- App Store listing: https://apps.apple.com/us/app/id6816491689
- Official shared Shortcut — **Parking Heater SMS**: https://www.icloud.com/shortcuts/11d45c77e75f45f7b1df476047e7b364
- Official shared Shortcut — **Parking Heater Reply**: https://www.icloud.com/shortcuts/d0bd1b47c843450299c9c6d970abeee7
- SMS command reference: https://www.bumberger.at/en/standheizung/sms-commands/
- Apple Shortcuts user guide: https://support.apple.com/guide/shortcuts/welcome/ios

## Findings verified from developer's site

Parking Heater Remote is a **native iOS app**, not a PWA. It provides SMS-based control of Webasto ThermoCall TC3/TC4 and beta Eberspächer EasyStart Call, including SMS replies, battery voltage and remaining runtime.

The author distributes five Apple Shortcuts:
1. **Parking Heater SMS** — sends START/STATUS etc. as cellular SMS. The module phone number comes from a **custom action exposed by the native iOS app** (“Heater phone number”). Author suggests disabling “Show When Run” for automatic sends — do **not** copy this uncritically into LARIN safety requirements.
2. **Parking Heater Reply** — automation triggered by an incoming text from the heater's phone number, passes SMS content to a **custom action in the native app** to parse it. Sender must be configured in the iPhone's Messages automation.
3. **Parking Heater Evening Routine** — next-day schedule.
4. **Parking Heater Start Check** — checks heater response against planned start.
5. **Parking Heater Parking Spot** — CarPlay disconnect / parking coordinates.

The two linked iCloud shortcut URLs were present in the official page, but their full actions could not be inspected with public page preview; actual contents require import/inspection on an iPhone.

## Critical limitation for our PWA

A PWA cannot provide native App Intents/Shortcuts actions like “Heater phone number” or “Process SMS Reply”. Therefore native Parking Heater Remote **cannot be copied 1:1** into LARIN's PWA without building a separate native companion app.

Apple can trigger an automation on incoming SMS, but reliable *automatic* handoff to an installed PWA while offline/backgrounded **remains unverified**. Explore user-initiated offline transfer through clipboard, and a test-only deep link with a URL fragment (`#`) containing status data; check installed-PWA link handling, locked-screen behavior, and whether fragment payload exposes sensitive data via other channels. Do not promise this works until tested on actual iPhone.

## LARIN COLD security and architectural decisions

- **No server or internet for heater operations.** Only GSM SMS and phone calls. Internet is for initial PWA installation / updates.
- All SMS recipients (module SIM numbers) must be **fixed locally in Apple's Shortcuts app** via Dictionary mapping slot IDs to phone numbers, NEVER supplied by the website/PWA.
- PWA passes **restricted action codes only**, e.g. `1|S`, `1|O`, `1|Q`, `1|T|60`.
- Apple Shortcut independently checks slot and action, composes literal SMS content, and presents full recipient + command for local approval. Unknown requests fail closed.
- The module firmware independently checks authorized SMS senders.
- Website compromise cannot select an arbitrary recipient if local Shortcut is implemented correctly; however, it can still request allowed actions/slots, so **keep per-SMS confirmation** enabled and implement a directly usable offline fallback from Shortcuts or native Messages.
- No current working .shortcut bundle; the design in `ios-pwa/SHORTCUTS_SETUP.html` is a manual draft, not verified on real iPhone.
- SMS “Heater: ON” only confirms controller output, not actual combustion.

## Follow-up experiments on real iPhone
1. Inspect both publicly shared Shortcuts **inside Apple's Shortcuts** to determine precise supported actions and permissions.
2. Set up our local `LARIN GSM` Dictionary of fixed GSM numbers, action-code parser and SMS confirmation.
3. Verify status SMS and STOP/START with airplane mode *off* but cellular data/Wi-Fi disabled (normal SMS service available).
4. Test incoming-message automation with precise sender filter and whether iOS can copy reply data to clipboard when locked.
5. Test opening an installed PWA via callback/deep link carrying status in a URL fragment; verify iOS actually returns to the standalone installed instance and works offline.
6. If automatic PWA receipt is blocked, retain clear **manual clipboard paste** while evaluating a future native companion app.
7. Test fail-closed cases: unknown slots, code injection, malicious web deep links, replay, permissions, cancellations, wrong/changed SIM numbers.
