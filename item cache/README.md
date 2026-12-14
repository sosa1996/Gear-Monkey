# Item cache

Repository-owned copy of all 13,297 Forever item records from Napalmsteak/WoW-Classic-Item-Caches at commit 7796d3ddcadc246e2e2e5ed6bb166856eac772d7 (November 28, 2026), stored as ordered JSON array shards without altering records. Source registry is preserved. `reviewed-discoveries.json` contains the 158 existing reviewed discoveries, including raid loot. `wowhead-direct.json` is reserved for fresh Forever tooltip records discovered directly from Wowhead. A tooltip alone is not evidence of obtainability; unverified items stay out of Auto-fill. The manifest records provenance and scan status. No Classic Era fallback.

The hourly workflow checks the upstream revision as a fallback and mirrors newer revisions only after validation. Direct Wowhead list access returned HTTP 403 on December 14, 2026; the scanner preserves existing data and pauses direct requests for 24 hours when blocked. Completeness is not claimed until a successful, untruncated direct scan.

## Local item artwork

The hourly refresh also saves accessible JPEGs for reviewed discoveries and directly discovered items in `icons/<icon-name>.jpg`. These files are preserved if the CDN is unavailable. To manually provide a verified original icon, save the JPEG as `icons/item-<item-id>.jpg` (for example, `icons/item-278555.jpg`); this takes precedence over remote artwork. The build copies the directory into the deployed static assets and records which files exist. The website prefers locally saved original artwork, then uses the external CDN for named icons without local artwork or as a fallback if a local image fails, and finally the local `missing.svg` question mark. No guessed artwork is used. Run `npm run cache:icons` to populate the image cache manually when CDN access is available.

### Game-client equipment library

Deepscar Knucklebreaker (278555) now has its original local image from the uploaded WoW Forever client: FileDataID 8095489, `inv_mace_1h_raidbarrowc60_d_01`. The item-specific JPEG is stored alongside the named JPEG.

Optional bulk equipment archives belong directly in `icons/`: `equipment-manifest.json` and its `equipment-icons-NNN.json.gz` shards. The prepared format is a gzip-compressed JSON array of [FileDataID, icon name, optional item ID, base64 JPEG]. The build verifies shard checksums and publishes only currently referenced icon names and independently confirmed FileDataIDs. The other weapon, armor and accessory textures stay available in the repository for future catalog updates. Missing or ambiguous mappings are not guessed. Manually saved JPEGs take precedence over imported ones.

The deployed build now also resolves numeric icon names as FileDataIDs, preserves item-specific overrides, and includes a small reviewed-item lookup to repair placeholders left in old browser catalogs. Build logs report local image coverage for reviewed discoveries. The archive does not supply a full item-to-texture database, so records without a verified name or texture ID still require a mapping rather than guessed artwork.
