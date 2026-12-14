# All-class item verification — batch 1 (2026-12-14)

Baseline: main commit 1bfcaf6d411e93b1e0475afe1be2897ab0ade247.

## Cache integrity
- All 17 upstream JSON shards read and parsed; all counts and Git blob SHAs match the manifest.
- 13,297 raw records; all IDs positive safe integers and all version labels Forever; no duplicate IDs within any shard. Cross-shard duplicates have not been independently checked across all 17 shards.
- Source registry: 628 entries. Reviewed additions: 158 records, 158 distinct IDs; no basic schema failures (ID, name, version, classes, routes, finite stats).
- Upstream snapshot dated 2026-11-28T12:30:16Z. The direct Wowhead cache has zero records and no complete scan; HTTP 403 recorded 2026-12-14T08:52:18.312Z. Respect the existing backoff until 2026-12-15T08:52:18.312Z.

## Normalizer test (first two shards only)
Ran the repository's normalizeAll and isCatalogGear functions against 1,400 raw records with its full source registry and guide data, without applying supplemental/reviewed merges. 786 normalized equipment entries, 185 supported and 601 pending. No invalid normalized schemas or approved unknown-level entries. 95 quest-level-unverified records. Omissions: 490 outside scope or not equipment (457 below floor, 33 parsing exclusions), 122 non-player records and two tooltip identity mismatches. Zero unmatched source references. These are subset counts, not complete catalog counts or independent obtainability confirmations.

## Individually researched Wowhead Forever items
| ID | Item | Quest evidence | Minimum quest level | Decision |
|---|---|---|---:|---|
| 260210 | A Bigger Shield | [Alliance](https://www.wowhead.com/forever/quest=89015), [Horde](https://www.wowhead.com/forever/quest=91611); [Alliance prerequisite](https://www.wowhead.com/forever/quest=89228), [Horde prerequisite](https://www.wowhead.com/forever/quest=91610) | 50 | In scope; source verified, confirm/model fishing and prerequisite restrictions before promotion. |
| 274720 | Abandoned Boots | [Leather for Inclement Weather](https://www.wowhead.com/forever/quest=90854), Horde | 54 | In scope; source verified, exact leatherworking requirement unresolved; keep pending. |
| 276332 | Abigail's Hope | [Wood Remains](https://www.wowhead.com/forever/quest=97007), Horde; [Sawyer's Legacy](https://www.wowhead.com/forever/quest=97001) | 54 | In scope; source verified, confirm initial prerequisite chain before promotion. |
| 3582 | Acidproof Cloak | [A Recipe For Death](https://www.wowhead.com/forever/quest=451), Horde | 9 | Item level 18; below floor; candidate for reviewed exclusion once all routes are checked. |
| 16607 | Acolyte's Sacrificial Robes | [Garments of Darkness](https://www.wowhead.com/forever/quest=5650), Undead Priest | 5 | Item level 5; below floor; candidate for reviewed exclusion once all routes are checked. |

Item identity and tooltip were confirmed on each corresponding Wowhead Forever item page. Quest level is not the same as minimum required character level. Keep unknown requirements pending; do not treat missing required level as zero. No production acquisition rules or class profiles changed in this batch.

## Outstanding
Full cross-shard duplicate check and full normalized catalog test, omitted-equipment audit (including parser failures and tooltip identity mismatches), per-item stats and acquisition checks, faction/race/class/raid/profession requirements, random affixes, and completeness against current Wowhead discovery. A successful cache checksum does not establish that all items are obtainable or that all current items are present. Do not mark the audit complete until these checks are resolved.
