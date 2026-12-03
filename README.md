# Shift Checklist

An iPhone web app for support workers. Pick a client, record what happened with each task on the shift, then turn the shift into a plain case note to paste into your organisation's system.

**Open it:** https://ayblergb.github.io/shift-checklist/ in Safari, then tap Share → Add to Home Screen.

- Everything stays on the phone (IndexedDB). Nothing is sent anywhere unless you tap Copy, Share or Export Backup.
- Works offline once opened.
- Light and dark mode follow the phone.
- Sample data only (Declan R.). Check with your organisation before putting real client details in. This app isn't the official record.

## How it's built

- [Framework7](https://framework7.io) 9.4.0, iOS theme, copied into `vendor/` so there's no build step.
- `js/notegen.js`: the case note templates (spec section 05). Fixed sentences, no AI.
- `js/db.js` and `js/model.js`: on-device storage and shift rules.
- `js/screens/`: one file per screen, numbered like the wireframe.
- `js/security.js`, `js/backup.js`: welcome screen and encrypted backup (the app passcode was removed).
- `sw.js`: offline cache. Bump `VERSION` when files change so phones pick up the update.

## Tests

```
node tests/notegen.test.mjs          # case note wording
python3 -m http.server 8765 &        # then, with Playwright installed:
node tests/e2e.cjs light "iPhone 13" screenshots
```
