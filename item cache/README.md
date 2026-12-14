# Item cache

Repository-owned copy of all 13,297 Forever item records from Napalmsteak/WoW-Classic-Item-Caches at commit 7796d3ddcadc246e2e2e5ed6bb166856eac772d7 (November 28, 2026), stored as ordered JSON array shards without altering records. Source registry is preserved. `reviewed-discoveries.json` contains the 158 existing reviewed discoveries, including raid loot. `wowhead-direct.json` is reserved for fresh Forever tooltip records discovered directly from Wowhead. A tooltip alone is not evidence of obtainability; unverified items stay out of Auto-fill. The manifest records provenance and scan status. No Classic Era fallback.

The hourly workflow checks the upstream revision as a fallback and mirrors newer revisions only after validation. Direct Wowhead list access returned HTTP 403 on December 14, 2026; the scanner preserves existing data and pauses direct requests for 24 hours when blocked. Completeness is not claimed until a successful, untruncated direct scan.
