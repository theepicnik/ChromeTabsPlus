# ChromeTabsPlus

An open-source, privacy-first Manifest V3 browser extension for Google Chrome that automatically organizes and color-codes tabs into groups using local domain and wildcard rules.

![ChromeTabsPlus Demo](./assets/demo.gif)

## Key Features
- **Rule-Based Auto-Grouping & Ungrouping:** Automatically groups tabs matching configured domains or wildcard patterns (such as `*.github.com`, `aws.amazon.com`, or `*.azure.com`) and ungroups tabs when navigating away to non-matching URLs.
- **Custom Group Names & Colors:** Assigns custom group titles and Chrome tab group colors (`grey`, `blue`, `red`, `yellow`, `green`, `pink`, `purple`, `cyan`, `orange`).
- **One-Click Settings Access:** Click the **ChromeTabsPlus** icon in the toolbar or Extensions menu to open the settings page directly.
- **Top-Placed Backup & Restore:** Quick access to export or import rule sets directly below the rule editor form.
- **100% Local Storage:** Stores rules on-device in `chrome.storage.local` with zero external servers, accounts, or sync dependencies.
- **Validated JSON Import & Export:** Back up and restore rule sets with file-size limits, rule/pattern caps, non-empty pattern checks, and allowed color validation.

## Security & Permissions
ChromeTabsPlus uses a least-privilege Manifest V3 architecture:
- `tabs` — Reads tab URLs, group IDs, and window context to apply matching rules.
- `tabGroups` — Creates, updates, and ungroups tab groups in the active window.
- `storage` — Saves and loads user-defined rules locally via `chrome.storage.local`.

No host permissions, content scripts, external network requests, remote code execution, or analytics telemetry are used. URL evaluation is restricted strictly to `http:` and `https:` schemes with bounded wildcard matching, options UI elements are built using DOM APIs (`replaceChildren`, `createElement`, and `textContent`) without `innerHTML`, and `manifest.json` enforces `script-src 'self'; object-src 'none';`.

## Installation (Manual / Unpacked)
1. Download or clone the repository to a local folder.
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode**, click **Load unpacked**, and select the project folder.

## Building a Clean Release Package (`v1.2.0`)
```bash
rm -f ChromeTabsPlus-v1.2.0.zip SHA256SUMS.txt
find . -name ".DS_Store" -o -name "._*" -o -name "__MACOSX" -exec rm -rf {} +
zip -r ChromeTabsPlus-v1.2.0.zip manifest.json background.js options.html options.js icons/ LICENSE -x "*.DS_Store" -x "*__MACOSX*" -x "*/._*"
shasum -a 256 ChromeTabsPlus-v1.2.0.zip > SHA256SUMS.txt