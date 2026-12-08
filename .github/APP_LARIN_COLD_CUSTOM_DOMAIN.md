# LARIN COLD GSM START iPhone — custom subdomain rollout

## Goal
Use **https://app.larin-cold.ru/** as the actual origin of the iPhone PWA and the
Shortcuts STATUS link, without showing the GitHub project URL to customers.

Current QA origin: `https://serdjey-larin.github.io/Autonomous-/`.
Deployment: `.github/workflows/gsm-start-iphone-pages.yml` publishes `ios-pwa/`
via GitHub Actions. Existing `larin-cold.ru` website stays on Netlify.

## Verified admin routing
- The main website is a Netlify site with custom domain `larin-cold.ru`.
- Its DNS is **not managed by Netlify**; don't activate Netlify DNS or replace
  the name servers just for this subdomain.
- Previous domain setup uses **Timeweb** DNS (NS `ns1.timeweb.ru`,
  `ns2.timeweb.ru`, `ns3.timeweb.org`, `ns4.timeweb.org`).
- The GitHub project Pages workflow is on
  `Serdjey-Larin/Autonomous-`, branch `prototype/gsm-start-iphone-pwa`.

## Important: keep QA operational until the cutover
**DO NOT enable a Pages Custom Domain or change PWA/Shortcuts links until
the intended cutover window.** An origin change can redirect the existing
GitHub Pages URL and cause the currently tested iPhone installation to lose
access to its old same-origin IndexedDB/localStorage. The migration will not
automatically transfer car/SIM data. An app backup deliberately does not
include module SIM numbers, so those must be re-entered if necessary.

## DNS and Pages cutover (two admin panels)
1. On GitHub, go to `Serdjey-Larin/Autonomous-` -> **Settings** -> **Pages**.
   Under **Custom domain**, set `app.larin-cold.ru` and **Save**.
   GitHub Actions publishes the site, so GitHub does NOT require a committed
   `CNAME` file; committing one alone would not configure the domain.
2. At Timeweb, open `larin-cold.ru` -> **Домены и SSL** ->
   **Мои домены** -> **Редактор DNS** (panel labels may differ).
   Add a **CNAME** record for the **app** host:

   | Record | Name (relative to zone) | Target |
   | --- | --- | --- |
   | CNAME | app | serdjey-larin.github.io |

   If the panel needs a full host, use `app.larin-cold.ru`.
   **Do not** put `Autonomous-`, `https://`, a path, or a trailing slash
   in the record target. Don't touch records for `@`, `www` or mail.
3. Confirm that `app.larin-cold.ru` resolves as a CNAME to
   `serdjey-larin.github.io`. Confirm that GitHub Pages displays a healthy
   custom-domain DNS check; turn on **Enforce HTTPS** after the certificate
   is issued (which can take time).
4. Test `https://app.larin-cold.ru/`, `/index.html`,
   `/receive-status.html`, `/setup.html`, `/version.json` in Safari,
   plus offline PWA installation under the new origin.
5. On the *test iPhone*, install/open the app using the new origin, add the
   test car and **re-enter its SIM number**. The previously installed PWA
   on `github.io` may retain data isolated from the new origin.
6. Only after tests, update the universal Apple Shortcut's **Text** action
   from
   `https://serdjey-larin.github.io/Autonomous-/index.html#gsm-from=`
   to
   `https://app.larin-cold.ru/index.html#gsm-from=`.
   Append the existing separately URL-encoded sender and message variables.
7. Test a new SMS `STATUS` from the saved module SIM and verify both
   heater timer and battery in the new app. Verify that automations can
   open Safari vs Home Screen PWA and the locked-phone behavior.
8. Update installation QR codes and user-facing instructions only after
   new-origin testing. Do not silently change existing users' origin.

## Release blockers
- No verified iCloud-shared Shortcut URL yet; independent publishing and
  real iPhone validation are required.
- The PWA cannot verify that an outgoing SMS draft was actually sent.
- The current five-minute pending-request window reduces, but does not
  eliminate, delayed stale reply risk.
- No DNS or GitHub Pages custom domain change was made by adding this
  document.

## Sources
- GitHub Pages: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- Timeweb DNS: https://timeweb.com/ru/docs/domeny/resursnye-zapisi-domena-dns-zapisi/nastrojka-dns-zapisej/cname/
