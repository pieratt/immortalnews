# wvrld (v1.2.0)

Chrome MV3 extension for [wvrld.com](https://wvrld.com). It:

1. **Adds the current tab** — YouTube, X, Instagram, Spotify, or Amazon —
   via **Add to wvrld**. Same filing path as a ⌘V paste on the site.
2. **Lists matching tabs** in this window so the site can pull them into
   the pending chip (`WVRLD_GET_TABS` / `WVRLD_TABS_CHANGED`).

Anything else (chat shares, PDFs, blogs, Gmail) stays ⌘V-only.

## Install (developer mode)

1. Open `chrome://extensions` in Chrome/Brave/Arc.
2. Toggle **Developer mode** on (top right).
3. Click **Load unpacked**.
4. Select the `extension/` folder from this repo.
5. Pin **wvrld** from the extensions menu (puzzle icon).

When you edit any file in `extension/`, click the circular refresh icon
on the extension card to reload, then refresh any open wvrld tab so the
content-script bridge is not stale.

## Chrome Web Store

Store installs only update through the developer dashboard.

1. Bump `version` in `manifest.json` (already `1.2.0` for this cut).
2. Zip the **contents** of `extension/` so `manifest.json` is at the zip root.
3. [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
   → the listing → **Package** → upload → submit for review.
4. Match the store name, description, and homepage to wvrld.com.

This version **removes** `downloads`, `scripting`, `storage`, and
`<all_urls>` (the old Mirror capture pipeline). Review is usually easier
when permissions shrink. Existing users will not get a new permission prompt.

## Use

### Add to wvrld (toolbar)

On a YouTube / X / Instagram / Spotify / Amazon tab, open the popup and
click **Add to wvrld**. That POSTs `/api/quotes` with the page URL
(`links: true`) using your wvrld session cookie.

If you are not signed in, it opens wvrld with `?add=` so the site can
stage the link after login.

### Tabs helper (on the site)

Visit `http://localhost:3010/` or `https://wvrld.com/` with the extension
installed. Matching tabs in the same window appear as **Tabs** in the
corner tools. Clicking one stages the same pending chip as a paste;
Enter files it.

## Message API

| `type`            | body     | reply                                      |
|-------------------|----------|--------------------------------------------|
| `wvrld/ping`      | —        | `{ version, ok }`                          |
| `WVRLD_GET_TABS`  | —        | `{ ok, tabs }` (desk URLs only)            |
| `wvrld/session`   | —        | `{ ok, signedIn, origin }`                 |
| `wvrld/add`       | `{ url }`| `{ ok, id, quote, origin }` or `{ error }` |

Broadcasts to open wvrld tabs:

| `type`               | payload                    |
|----------------------|----------------------------|
| `WVRLD_TABS_CHANGED` | `{ ok, tabs }`             |
| `wvrld/filed`        | `{ id, quote, url }`       |

## Permissions

- `tabs` — read titles/URLs of open tabs (filtered to mosaic desks).
- `host_permissions` for wvrld.com and localhost — POST quotes with the
  signed-in session, and run the page bridge.

## File layout

```
extension/
├── manifest.json
├── popup/
│   ├── popup.html
│   ├── popup.css
│   └── popup.js
├── background/
│   └── service-worker.js
├── content/
│   └── bridge.js
├── lib/
│   └── acceptedUrls.js     ← keep in sync with src/lib/wvrldAcceptedUrls.ts
└── README.md
```
