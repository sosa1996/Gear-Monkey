# Item cache

Repository-owned copy of all 13,297 Forever item records from Napalmsteak/WoW-Classic-Item-Caches at commit 7796d3ddcadc246e2e2e5ed6bb166856eac772d7 (November 28, 2026), stored as ordered JSON array shards without altering records. Source registry is preserved. `reviewed-discoveries.json` contains the 158 existing reviewed discoveries, including raid loot. `wowhead-direct.json` is reserved for fresh Forever tooltip records discovered directly from Wowhead. A tooltip alone is not evidence of obtainability; unverified items stay out of Auto-fill. The manifest records provenance and scan status. No Classic Era fallback.

The hourly workflow checks the upstream revision as a fallback and mirrors newer revisions only after validation. Direct Wowhead list access returned HTTP 403 on December 14, 2026; the scanner preserves existing data and pauses direct requests for 24 hours when blocked. Completeness is not claimed until a successful, untruncated direct scan.

## Local item artwork

The hourly refresh also saves accessible JPEGs for reviewed discoveries and directly discovered items in `icons/<icon-name>.jpg`. These files are preserved if the CDN is unavailable. To manually provide a verified original icon, save the JPEG as `icons/item-<item-id>.jpg` (for example, `icons/item-278555.jpg`); this takes precedence over remote artwork. The build copies the directory into the deployed static assets and records which files exist. If an external icon fails to load, the website uses the cached JPEG when available, otherwise the local `missing.svg` question mark. No guessed artwork is used. Run `npm run cache:icons` to populate the image cache manually when CDN access is available.
