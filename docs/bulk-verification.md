# Bulk verification

Run `npm run verify:bulk` (Node 22+) or use Actions → Bulk item verification → Run workflow. The workflow is scheduled hourly at minute 23 UTC and runs after relevant main-branch changes. GitHub may delay scheduled runs.

Inputs:
- Repository-owned Wowhead Forever snapshot, direct records and reviewed entries. Existing Wowhead rate-limit handling is unchanged.
- [WoW Forever Knowledge Base](https://github.com/gBlaku/wow-forever-kb): documented JSON items, quests and item_sources, with metadata counts and a consistent snapshot check. Includes estimated Classic items, Questie and vmangos data (GPLv3/GPLv2); derived stats may differ.
- [ForeverDB](https://github.com/foreverfraddons/forever-db): schema-1 latest compressed JSON release. Client tables, Questie, AllTheThings, Classic databases and observed loot. Shared upstreams are not independent evidence. See their README and licenses.

The read-only audit joins by numeric item ID across all nine classes, compares identity, levels, quality, slot, primary stats, armor, class mask and applicable weapon speed/DPS, and records acquisition leads, restrictions, quest levels, prerequisite hints and provenance. Direct and upstream Wowhead records remain distinguishable. Source leads can be incomplete, inherited from Classic, or out of date; no source is accepted solely because two feeds agree. Item effects, random affixes, set bonuses, full quest chains and route restrictions still require additional checks.

Status definitions:
- reviewed-corroborated: a previously approved reviewed route and non-estimated KB identity with no detected comparison discrepancy; not a new independent live verification.
- partial: catalog or external evidence exists but full acquisition verification is not established.
- conflict: comparable fields disagree; investigate against current Wowhead/Forever observations.
- missing-candidate: external equipment record with useful non-estimated identity or observed loot, absent from normalized catalog; investigate before adding.
- excluded: known rejection or indicated outside scope; inspect evidence before permanent exclusion.
- unverified: insufficient evidence, including Classic-only candidates.

Unknown required levels are not zero for scope purposes; lower-level quest candidates with uncertain requirements remain pending. External sources do not replace Wowhead stats or bypass filters. A separate source evidence snapshot marks observed loot and vendor listings independently of overall item verification; corroborated quest links are shown separately. Only an observed ordinary-dungeon drop with a mapped dungeon, a matching current tooltip signature, no data conflict, and no unresolved restrictions can automatically advance to supported equipment. Other observations remain visible while eligibility is reviewed. The report always has coverageComplete=false until a separate complete verification process is established.

Outputs: local `verification cache/report.json` (all per-item evidence), `summary.json`, and `last-attempt.json`; partial runs use `partial-report.json` and fail visibly. GitHub Actions publishes these as private repository artifacts for 14 days, with summary in the run. The workflow commits a compact, derived source-evidence snapshot to item cache/source-evidence.json after successful complete scans, if the relevant catalog inputs have not changed. The full bulk report is not committed or published on the site. ForeverDB evidence is attributed to its upstream project; source terms and licenses are described in its documentation. A successful full-feed report supersedes a prior one locally; CI runs are fresh checkouts, so earlier successful reports remain in earlier run artifacts until retention expiry. This is a full comparison each run, not yet incremental. Check the feed metadata/hash and errors before relying on a report.
