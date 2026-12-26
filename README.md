<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg">
  <img alt="Forever Sniper" src=".github/assets/banner-light.svg" width="100%">
</picture>

<p align="center">
  <a href="#quick-start"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-1-dark.svg"><img src=".github/assets/btn-1-light.svg" height="34" alt="Quick Start"></picture></a>
  &nbsp;
  <a href="#pipeline"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-2-dark.svg"><img src=".github/assets/btn-2-light.svg" height="34" alt="Pipeline"></picture></a>
  &nbsp;
  <a href="https://github.com/Booyaka101/foreversniper/releases/tag/v0.7.0"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/btn-3-dark.svg"><img src=".github/assets/btn-3-light.svg" height="34" alt="Release v0.7.0"></picture></a>
</p>

<p align="center">
  <a href="https://github.com/Booyaka101/foreversniper/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Booyaka101/foreversniper?style=flat-square&label=release&labelColor=181816&color=c24d2c"></a>
  <a href="https://github.com/Booyaka101/foreversniper/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Booyaka101/foreversniper/ci.yml?branch=main&style=flat-square&label=ci&labelColor=181816&color=1f6f4a"></a>
  <img alt="WoW Forever Interface 16001" src="https://img.shields.io/badge/wow_forever-16001-5c5a54?style=flat-square&labelColor=181816">
  <img alt="Stack Lua and Node 22" src="https://img.shields.io/badge/stack-Lua_%2B_Node_22-5c5a54?style=flat-square&labelColor=181816">
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a>
  &nbsp;&middot;&nbsp;
  <a href="#pipeline">Pipeline</a>
  &nbsp;&middot;&nbsp;
  <a href="#commands">Commands</a>
  &nbsp;&middot;&nbsp;
  <a href="#telemetry">Telemetry</a>
  &nbsp;&middot;&nbsp;
  <a href="#reference">Reference</a>
</p>

**World of Warcraft Auction House addon** for WoW: Forever (unrelated to Call of Duty). It learns prices from client auction scans, validates complete live commodity tiers, and presents positions you can buy manually with a hardware click. TradeSkillMaster is optional.

- **Latest release:** [Download ForeverSniper-0.7.0.zip](https://github.com/Booyaka101/foreversniper/releases/download/v0.7.0/ForeverSniper-0.7.0.zip) ([v0.7.0 notes](https://github.com/Booyaka101/foreversniper/releases/tag/v0.7.0), MIT)
- **Game & install:** WoW: Forever beta `1.60.x` (`Interface: 16001`). Extract `ForeverSniper` into `Interface/AddOns/`, open the Auction House, and run `/fsn feed`.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-dark.svg">
  <img alt="Forever Sniper slash commands and desktop trace reader demo" src=".github/assets/demo-light.svg" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg">
  <img alt="" src=".github/assets/divider-light.svg" width="100%">
</picture>

<a id="quick-start"></a>

## Quick Start

Install the addon from the [latest release](https://github.com/Booyaka101/foreversniper/releases/tag/v0.7.0) (targets WoW Forever `Interface: 16001`; `TradeSkillMaster` is optional). Saved data is preserved when upgrading from `0.6.50`.

In game, open the Auction House and start scanning:

```text
/fsn feed             live deal window
/fsn scan             request a full snapshot (0..N-1)
/fsn watch [Item] 3g  absolute price rule
/fsn profit 10s       minimum estimated net profit
/fsn sell             selling view and owned-auction refresh
/fsn purchase         inspect an unresolved purchase
/fsn help             all commands
```

Run the dependency-free desktop tools with Node.js 22 or newer (keep every WoW client closed for briefing writes):

```powershell
# Read the latest SavedVariables purchase trace (read-only)
node tools/purchase-trace.mjs

# Refresh ForeverSniperBriefing with WoW closed
node tools/forever-desktop.mjs
```

Run the local test suite and strict simulator:

```text
npm ci
npm test
node <path-to-wow-addon-sim>/wow-addon-sim.mjs . --strict
```

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg">
  <img alt="" src=".github/assets/divider-light.svg" width="100%">
</picture>

<a id="pipeline"></a>

## Pipeline

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/pipeline-dark.svg">
  <img alt="Forever Sniper 5-stage pipeline: Scan, Reference, Validate, Optimise, Guard Buy" src=".github/assets/pipeline-light.svg" width="100%">
</picture>

Every deal starts from a client-observed snapshot, browse page, or 100-key commodity batch summary. Only complete live item tiers can validate a purchase. Candidate evaluation picks the highest estimated net profit prefix below the approved ceiling (or compares against a verified NPC merchant payout when both exits qualify), and every Buy requires a hardware click plus quote-time rechecks of unit price, exact total, budget, reserve, and stock exposure.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg">
  <img alt="" src=".github/assets/divider-light.svg" width="100%">
</picture>

<a id="commands"></a>

## Commands

| Command | Purpose |
| --- | --- |
| `/fsn scan` | Request a full snapshot (`0..N-1`); waits up to 30s if busy |
| `/fsn sweep <2-30>` | Set the fallback tick (seconds), not the event-driven interval |
| `/fsn feed` | Open the live deal window |
| `/fsn status` | Mode, pool sizes, revisit latencies, focused Buy reason |
| `/fsn diagnostics` | Matched purchase timing stages and retry records |
| `/fsn why` | Sampled AH ceiling/profit rejection arithmetic and near-miss depth |
| `/fsn batch on\|off` | Toggle 100-key commodity summary batches (default on) |
| `/fsn targeted on\|off` | Toggle the 101-material Normal Horde / Forever-EU seed |
| `/fsn prebuy on\|off` | Toggle two-press diagnostic comparison (default off) |
| `/fsn keep <amount>` | Reserve at least this much gold before spending |
| `/fsn max <amount>` | Set per-purchase spend cap |
| `/fsn thresh <pct>` | Set discovery ceiling (default 70% of trusted reference) |
| `/fsn profit <amount>` | Set minimum estimated net profit |
| `/fsn stock [item] [n\|inherit\|0]` | View or configure exposure caps and reservations |
| `/fsn received <itemID>` | Acknowledge all reserved purchases of an item collected |
| `/fsn watch [Item] <price>` | Add an absolute price rule |
| `/fsn tsm [itemID\|on\|off]` | Inspect or toggle optional TSM realm references |
| `/fsn sales [itemID\|on\|off\|rate N\|share N]` | Inspect or tune regional liquidity and exposure limits |
| `/fsn vendor [on\|off\|forget ID]` | Inspect verified NPC payouts and one-time merchant sale marks |
| `/fsn capture once\|off` | Arm a single local failure-overlay screenshot |
| `/fsn purchase` | Inspect an unresolved purchase |
| `/fsn sell` | Selling view and owned-auction refresh |
| `/fsn help` | List all slash commands |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg">
  <img alt="" src=".github/assets/divider-light.svg" width="100%">
</picture>

<a id="telemetry"></a>

## Telemetry

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/metrics-dark.svg">
  <img alt="Forever Sniper simulated scheduling metrics and policy defaults" src=".github/assets/metrics-light.svg" width="100%">
</picture>

Scheduling numbers come from deterministic simulations documented below (immediate responses, no purchase pauses), not measured live-client detection speed or guaranteed win rates. See [VERIFICATION.md](VERIFICATION.md) for regression logs and live-screenshot diagnostics.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/divider-dark.svg">
  <img alt="" src=".github/assets/divider-light.svg" width="100%">
</picture>

<a id="reference"></a>

## Reference

<details><summary><strong>Scan scheduling</strong></summary>

`/fsn scan` requests a full snapshot. If an item search or the shared throttle
is busy, one manual request can wait up to 30 seconds for a ready slot. A
focused deal keeps its five-second Buy window. After that window an explicit
scan may proceed; background snapshots still yield to focus. Purchases,
prebuy/retry windows, prepared sell forms, readiness and cooldowns take precedence.
The full scan reads client indices `0..N-1`, groups changed items once, and
uses the same discovery rules as browse before updating the price book. Only
complete live item tiers can validate a purchase, including a bulk dump.

Server-ready and result events wake the scanner without waiting for its fallback
timer. Event bursts are coalesced and deferred, including synchronous cached
replies. Routine queries retain one-second spacing. A newly detected batch bargain
can borrow its next pacing slot for a fresh detailed search as soon as the live
API is ready. The following routine request repays that time, and a rolling limit
keeps requests at no more than 60 attempts per 60 seconds. Server-readiness,
ownership, native-form, and purchase-lock checks remain mandatory. `/fsn sweep`
sets the fallback tick (2-30 seconds), not the event-driven request interval.
The live readiness API is authoritative: stale SENT/QUEUED event flags do not add
a five-second delay after the server reports ready. The feed distinguishes owned
batch/browse replies from idle shared-throttle waits.
Pacing and reserved click-window deadlines schedule their own wake, so an expired
wait does not need another server event or fallback tick to resume. Earlier ready
events can advance a pending wake; each dispatch rechecks the normal gates.

Routine scheduling reserves three monitoring slots per broad-discovery slot.
Queued bargains can borrow one discovery slot, repaid before another candidate.
Watches retain priority over speculative checks in one slot in four.
Weighted categories are spread across the rotation rather than clustered.
A displayed deal can use a target slot for a refresh no more often than once
every 15 seconds, after one five-second ready window for the player to buy.
An in-flight search can finish its pages before the next search starts. Deep
discovery also continues after that window, but pending or unresolved purchases
still stop queries.

Server delays, pagination, stock refreshes, history availability, and other addons
still affect coverage. These scheduling changes do not establish a measured
live-client detection speed or guarantee winning a contested listing.

</details>

<details><summary><strong>Purchase timing and new-search comparison</strong></summary>

`/fsn diagnostics` records matched purchase attempts with detection-to-search,
search-to-completion, validation-to-click, click-to-quote and detection-to-quote
times, query method and completed-result age at click. Missing stages are
`unknown`. A live API reread preserves the completed-search timestamp; neither
that timestamp nor a fast quote response tells us the age of server listings.

`validate-to-feed` and `feed-to-click` split the feed redraw wait from the time
after an eligible row was submitted to the visible feed UI. This is not a screen
paint or player-observation timestamp, and it does not measure popup or SNIPE-card
rendering. Unobserved stages remain `unknown`. Deferred feed redraws now schedule
their own quarter-second deadline rather than waiting for a scanner tick; actual
execution still depends on the client's frame/timer processing.

`/fsn prebuy on` enables an opt-in diagnostic comparison, not a faster purchase:

1. Press Buy (or the existing Buy binding) to queue a new `SendSearchQuery`,
   bypassing cached-result refresh. No purchase starts from its result callback.
2. After completion, press Buy again within two seconds to start the usual
   guarded quote. The button shows Check until this window is ready.

The explicit first press takes the next eligible query opportunity ahead of the
ordinary five-second click wait and routine discovery. Server readiness, pacing,
owned result pages and purchase locks still apply. Deep-scan pages also leave
the completed check's two-second second-press window free.

Diagnostics compare quantities and costs below the unchanged ceiling before and
after that search, plus queue and search-response time. Partial, invalid or
expired results do not authorize buying. The second press still rechecks the
live tiers, displayed position, budgets, reserve, eligibility and purchase locks.
Each completed check permits only one quote attempt. A fresh completed search
can still disagree with a purchase quote; the server exposes no snapshot age.

`/fsn prebuy off` restores normal one-press buying. Timing evidence remains on.
The setting is off by default and does not change the scanning strategy, saved
prices or purchase ceilings. `/fsn targeted off` selects broad scanning separately.

</details>

<details><summary><strong>Experimental batch discovery</strong></summary>

### Targeted Normal Horde materials

`/fsn targeted on` selects a single targeted-list strategy for routine scanning:
101 material IDs screened from the installed Forever-EU regional sales feed and
Normal Horde price feeds on November 17, 2026. It is opt-in and requires verified
Normal Horde / Forever-EU identity. Missing or mismatched identity pauses targeted
searches rather than silently switching to broad discovery. `/fsn targeted off`
restores the previous scheduler; neither command clears saved data or watches.

The seed was selected from 115 known crafting materials with positive sale-average
and daily/AH data, sale rate at least 5%, and a conservative reference of at least
1 silver. The reference used the lower positive faction market/recent/historical
prices and regional sale average. This is a fixed initial pool, not an automatic
daily ranking, an exhaustive commodity catalogue, or evidence of bargain frequency.
Regional daily/AH volume is not faction-specific demand or guaranteed personal sales.

Every available routine slot can search up to 100 eligible list keys. Keys use the
same oldest-completed-first rotation as broad-book batches. An eligible 101-key
pool can be covered in two batch replies, but actual
coverage depends on live eligibility, latency, detail searches and purchase pauses.
No routine broad-category query is sent in this mode. Manual watches, explicit
deep/full scans and existing displayed-offer refreshes remain available.

List IDs do not need to be in the learned book. Live commodity identity, current
trusted price references, minimum value and blacklist/watch exclusions still apply.
Unknown commodity information is requested from the client and retried later.
There are no hardcoded purchase prices. Local-history caps, complete-tier validation,
liquidity/exposure limits, budgets, quote ceilings and hardware-click purchase rules
are unchanged. If batching is disabled, unavailable or fails, individual checks use
the same list, not the broad book. This fallback is slower and retains the ordinary
automatic-check eligibility rules.

`/fsn targeted` and `/fsn status` show mode, verified scope and distinct list keys
with completed targeted batch replies this UI session (not necessarily all 101).
Existing batch key counts include repeat checks. `/fsn tsm ITEMID` shows the item's
last completed check and revisit interval. These metrics do not establish server
snapshot freshness, live profitability or a successful purchase.

### Broad-book batching

`/fsn batch on` enables known-commodity summary searches of up to 100 unique item
keys per request. It is **on by default** for the owner-approved rollout; Forever's
live response semantics still need validation. Existing explicit off settings are
preserved. `/fsn batch off` stops new batches; an in-flight request keeps
ownership until it completes or times out. `/fsn status` reports sent/completed
batches, requested keys in completed batches (including repeat visits), returned
rows, failures, and the last response time. Batch-only revisit last/mean/max
measures the interval between completed summaries for each requested item,
including empty complete replies. It excludes individual validation events;
the first check has no revisit interval, and counts include repeated items.

Batches use automatic target opportunities after queued candidates, watches and
due displayed-deal refreshes. Broad category discovery keeps its reserved slots
to find unfamiliar items. On verified Normal Horde / Forever-EU, each broad batch
first selects up to 75 eligible materials from the existing 101-material seed,
oldest-check-first. The remaining slots go to the oldest eligible keys across the
whole book, with at least 25 slots available for coverage. Unused priority capacity
returns to coverage. The seed sets monitoring priority, not evidence of current
sales, cheap listings or safe purchases. Other markets retain oldest-first rotation.
No new mode or saved setting is required. All keys still need fresh references,
verified commodity eligibility and the existing blacklist/watch checks.

This deliberately trades slower low-priority coverage for faster material revisits.
`/fsn status` reports eligible pool sizes and separate priority/coverage mean and
maximum revisit times; an overall mean can hide that tradeoff. There is no per-item
ten-second cooldown. Routine spacing and server readiness still apply. Deep scans retain their own browse
channel; batch requests do not run alongside them. Individual checks remain the
fallback when no batch is eligible, batching is off, or its APIs are unavailable.

Unreadable, incomplete, unexpected or duplicate rows, submission errors, dropped
requests and five-second timeouts disable batches for the current UI session.
Individual checks then resume through the usual readiness and spacing gates.
After investigating the failure, `/fsn batch on` can explicitly retry. Empty,
complete replies are accepted because none of the requested items may be listed.
The browse events have no request token; membership checks reject foreign keys
but cannot prove ownership against another addon's overlapping search. Avoid
running competing scanners during live validation.

Summary rows go through existing candidate gates, never directly into purchase
snapshots. Complete live tiers, quote checks, stock limits and reserves remain
mandatory. In-flight batches block purchases, inspection, full-scan requests and
sell-query preparation. Candidate validation uses age plus a bounded estimated
profit boost; summary profit is only a priority hint, not validated earnings.
There is no 1% change cutoff: unchanged summaries and small quantity changes
remain eligible on later visits. Existing duplicate-alert checks still apply.

In the earlier deterministic 205-item, 40-slot comparison (immediate replies, no candidates
or purchase pauses), continuous rotation checks 3,000 item keys versus 820 before,
with the same 10 broad queries and 40 total requests. Mean batch revisit falls
from 10.18s to 2.71s; maximum from 11s to 4s. Delayed-reply and 1,000-item tests also
cover rotation, spacing and fairness. These tests establish scheduling behavior,
not a measured live speedup.

A 1,146-item, 180-request comparison with 101 priority materials and the same
135 batches / 45 broad queries changes material revisit mean/max from
14.70/16.00s to 1.79/3.00s. Other items change from 15.34/16.00s to
55.73/56.00s. These are simulated intervals with immediate responses and no
purchase pauses, not live availability or a guaranteed win rate.

For a batch completing after 0.54s, the urgent-validation test reduces its extra
pacing wait from 0.46s to 0.01s. The borrowed time is repaid before monitoring
resumes. Only a newly queued batch candidate less than one second old can use
this path; existing ownership, discovery debt, focused Buy windows, prebuy and
remainder recovery take precedence. Batch candidates request a new detailed
search instead of refreshing cached tiers. Callbacks still cannot start a buy.
During the default-on rollout, compare batches on/off with the same
known items: completed keys per minute, revisit delays, candidate-to-alert time,
timeouts and stale-result rejections. Last response time is not listing age.

</details>

<details><summary><strong>Depth-based deal selection</strong></summary>

Market and dump candidates compare every complete price-tier prefix below the
existing approved ceiling. The highest estimated net profit wins; ties favour
less capital committed. Equal-price rows stay together. The optimiser never
raises the ceiling, splits a tier to fit a budget, or invents a higher resale
price when no competing listing exists.

Estimates use the lower of the supplied fresh market reference and the next
competing price minus one copper, less the configured AH cut and deposit reserve.
They are estimates, not proof of demand or realised profit. Existing quality,
competition, profit, complete-result, and freshness checks still apply. Absolute
watch rules and vendor exits retain their existing full-lot selection.

</details>

<details><summary><strong>Recovering remaining cheap stock</strong></summary>

### Local debugging

The last 250 diagnostic records, including requests, quote decisions and
purchase outcomes, are stored in `ForeverSniperTrace` inside the addon's
SavedVariables file. A sequence number orders events within the same second.
WoW writes this to disk on `/reload` or a clean logout. After closing the AH
and reloading, the desktop reader can show the records without modifying the
save or requiring the game to exit:

```sh
node tools/purchase-trace.mjs
node tools/purchase-trace.mjs --wait-save
```

The first command reads the latest disk save. The second waits for the next
save, prints one report and exits (ten-minute timeout). Use `--sv <file>` to
choose an account or `--wow-root <folder>` for a different installation.
Older saves without a separate trace use the legacy diagnostics if present.

For live debugging without reloading, run `node tools/purchase-trace.mjs
--wait-shot` on the desktop and `/fsn capture once` in game. On the next failed
purchase or refused quote, the addon shows a diagnostic overlay and requests
one **full game screenshot**, including other visible UI and chat. It stays in
WoW's local `Screenshots` folder; nothing is uploaded. The desktop watcher
reports the next screenshot path, so check for the Forever Sniper overlay to
distinguish it from a manual screenshot. The watcher exits after one file or
ten minutes. `/fsn capture off` disarms the in-game capture; reload also disarms
it. The client must support screenshots and have the UI visible.

An active debugging session can inspect the reported file immediately. These
tools do not run a permanent assistant or automatically change the addon.

### Smaller guarded retries

After a quote exceeds the approved unit price or exact total, the addon cancels
it and prioritises a new item search instead of refreshing the contradicted cache.
The original offer is retired. A complete result can produce a smaller **RETRY**
offer at the same or a lower ceiling:

- If fewer cheap units are reported, use that remaining quantity.
- If the failed quantity is still reported, try at most half the previous request,
  rounded down, with a minimum of one. This is a sizing strategy, not evidence
  that those units remain on the server.
- Press Buy or the existing Buy binding again for each new quote. The binding
  stays on the recovery item during its ten-second window. Another price rejection
  can reduce the quantity again, without extending that window. A rejected
  one-unit quote ends recovery. Skip, Clear, stopping the scanner or closing the
  AH cancels recovery as well.

The API requires confirmation to match the requested quantity; it cannot convert
an expensive four-unit quote into a one-unit purchase. Search callbacks never
start purchases. Each replacement quote retains exact total/unit caps and
rechecks budget, deposit, profit, liquidity, stock and item policies. Only a
server-confirmed outcome records spending and stock.

Recovery deliberately permits a partial cheap tier, unlike normal discovery's
complete-prefix selection. Profit uses no higher than the original exit reference,
and leftover cheap units count toward the competition limit. Cheap stock may
remain, so this is not a claim that the floor is cleared or that resale is assured.
`/fsn diagnostics` includes `remainder retry` and `remainder ready` records.

</details>

<details><summary><strong>Spending and stock controls</strong></summary>

```text
/fsn keep 10g             reserve at least 10g
/fsn max 100g             existing per-purchase spend cap
/fsn stock 200            default exposure cap of 200 units per item
/fsn stock 2589 100        override Linen Cloth to 100 units
/fsn stock 2589 inherit   remove the override
/fsn stock 2589 0         disable the cap for this item
/fsn stock                show settings and uncollected-purchase reservations
/fsn received 2589        acknowledge ALL reserved Linen Cloth purchases collected
```

Item links also work instead of numeric IDs. `keep` and the default stock cap
start at zero, so upgrading does not silently impose new limits. Options exposes
the reserve and default stock cap; item overrides use slash commands.

The purchase budget is the smallest of the spend cap, 95% of your wallet, and
your wallet minus the explicit reserve. The purchase **plus** relist deposit
reserve must fit. The original 5% wallet buffer remains in force.

Stock caps count client-reported inventory (including bank items known to the
client), fresh owned-auction quantities, and persistent reservations for purchases
settled by this version. This is not a complete account-wide inventory. Collect
older purchase mail before enabling caps. Unavailable inventory or owned-auction
data blocks capped items rather than assuming zero holdings. The scanner refreshes
owned auctions through its existing query pacing while caps are enabled.

Reservations are deliberately conservative: they survive reloads and may
double-count collected items until you acknowledge receipt. Only use
`/fsn received <ID>` after collecting **all** that item's reserved purchases.
It clears reservations, not inventory or owned-auction counts, and refuses to run
while a purchase outcome is unresolved. Selling or consuming items does not
automatically clear these reservations.

</details>

<details><summary><strong>Purchase safeguards</strong></summary>

### Candidate selection and history

#### Continuous monitoring and pricing mistakes

The routine scheduler now reserves three of every four available query slots for
monitoring, with the fourth reserved for broad discovery. Queued bargains receive
the next monitoring slot ahead of speculative searches. Existing owned result
pages and the bounded five-second focused Buy window still take precedence.
These are scheduling priorities, not faster server requests or instant alerts.

Batch summaries revisit up to 100 known eligible items per request, sharing
capacity between market-matched priority materials and oldest-first coverage
as described above. There is no per-item cooldown. Unknown items
still enter through broad discovery and full/deep scans, not a guessed item list.
Every deep-scan page now evaluates candidates before learning its own prices;
complete live tiers are still mandatory before admission. Deep browse requests
are spaced at least four seconds apart and yield to queued validation and the
focused click window. They retain browse ownership, so batches resume after the
deep scan rather than destroying its page set. Deep scans remain time-bounded.

`/fsn status` reports completed-check revisit last/mean/max and observed
candidate-to-validation delays. `/fsn tsm <itemID>` also shows that item's last
completed check and last revisit interval. These measurements do not establish
listing age, sale demand, or guaranteed detection-to-Buy time. Server readiness
and purchase locks can still delay a valid opportunity. No listing-created event
or promise of beating other buyers is implied.

#### TSM-backed first-scan discovery

When TSM and its AppHelper are enabled, Forever Sniper can use verified realm
prices immediately, without waiting for its local history to warm up. The first
browse sighting and the first full snapshot can both queue candidates. Deals
still require complete live commodity results and all existing risk checks.

The starting reference is the lower valid `DBMarket` / `DBRecent` value, provided
its realm/faction feed was downloaded within 12 hours. A valid `DBHistorical`
value downloaded within 48 hours can lower it, but cannot bootstrap an item by
itself. Mature, fresh local history also caps the reference. These are conservative
policy limits, not a guarantee of demand, sale price, or profit. Regional and
alternate-realm prices do not bootstrap candidates.

Forever market identity follows TSM's ruleset mapping (`Normal`, `PvP`,
`Roleplay`, `Roleplay PvP` or `Hardcore`) plus faction, not the physical realm
name. Missing or unreadable ruleset APIs fail closed rather than guessing Normal.
Provider status identifies the selected scope and separately reports stale,
future-dated, unmatched or unobserved timestamps.

Prices come from `TSM_API.GetCustomPriceValue`. Because that API exposes no data
timestamp, a read-only secure hook observes AppHelper's realm/faction metadata
while it loads. It does not execute the data payload, replace TSM functions, or
change TSM settings. Unknown layouts, data loaded before the observer, missing
prices, errors, stale or future timestamps all fall back to local history. The
verified layout is TSM 4.15.7's Forever realm feeds, which include stackables;
other feed layouts are not guessed. TSM is optional and is loaded before our
observer; AppHelper is deliberately not declared as an optional dependency so
its data can be observed when it subsequently loads.

- `/fsn tsm`: provider status.
- `/fsn tsm <itemID>`: selected reference and its source, including a local cap.
- `/fsn tsm off` / `/fsn tsm on`: persistently disable or enable TSM references.

These realm references change discovery only. Local history is not filled with TSM samples, and
selling/portfolio references keep their existing local-history rules. It does
not increase request rates or import TSM's saved operations. A candidate can
appear when its first live results arrive, not necessarily in the first second.

#### Regional sales and liquidity checks

Every **AH resale** deal (market, dump or watch) requires a positive
`DBRegionSoldPerDay` from a fresh TSM feed for the matching Forever region.
A regional average price or sale rate alone does not qualify.

- `DBRegionSaleAvg` only lowers an existing reference or resale estimate. Regional
  sales alone never create a discovery reference.
- A known `DBRegionSaleRate` below **5%** rejects the flip. This measures regional
  posting success, not the probability that your particular listing sells.
- Known `DBRegionSoldPerDay` limits total exposure to **10%** of average regional
  daily volume per AH, rounded down. Inventory/bank, owned auctions and pending
  purchases all count. A cap below one rejects the flip. Existing manual caps can
  tighten this further; setting a manual cap to zero does not disable sales caps.

These configurable defaults are conservative policy choices, not proven optimum
settings. Regional sale averages aggregate reported Accounting sales and purchases;
they are not a promised exit price on your realm. Daily volume is not realm-specific
or a guarantee of available buyers. A vendor flip needs no AH buyer: its
verified NPC sell value need only exceed the full purchase cost by **1 copper
per lot**. Neither the AH profit setting nor any old saved vendor minimum applies.
The quote is checked against that payout before confirmation. `/fsn vendor`
shows the count of verified NPC payouts. Discovery learns from single-item
native sell-price tooltips when available, and from actual merchant buybacks.

**Independent ceilings and diagnostics.**
The AH discovery ceiling uses only the resale reference and configured discount.
A merchant payout never raises it; a below-vendor listing can qualify separately
for a vendor exit. `/fsn why` and the saved trace reader include sampled AH
ceiling/profit rejection arithmetic in copper. Ceiling misses illustrate one unit,
summary estimates use reported volume (not guaranteed cheap stock), and live
validation examples use the actual rejected tier prefix. One example per reason
is retained and refreshed at most once a minute.

`/fsn why` also counts above-ceiling observations that would have a positive
one-unit margin at the reference price after cut and deposit, with qualifying
regional sales. The example includes the reference source. It does not request
tiers for every observation or change the ceiling. At most once every two
minutes the ordinary scheduler may spend one monitoring slot on a recent
commodity example. It yields to watches, candidate validation and shared AH
readiness, and skips sampling at 45 or more requests in the rolling minute.
`/fsn why` retains eight results: live floor and quantity, next distinct
price and quantity, and total competing units at or below reference. Only
complete results supply prices; partial replies and timeouts are inconclusive.
These checks do not generate offers.
`/fsn status` separates routine-only batch revisits from wall-clock revisits:
the routine-only numbers exclude intervals crossing deep/full scans or stops.

**Dump classification.** The complete commodity results must show at least 100 purchasable units in
the selected lot, all priced at or below 40% of its reference, in a crowded
market. Smaller lots use the ordinary competition limit. `/fsn why` reports
AH candidate outcomes, including admission and validation rejections and
comparisons that selected the NPC exit. Counts include repeated checks and
reflect the optimizer's final reason when it rejects all eligible prefixes.
The most recent session's counters are readable after `/reload` with
`node tools/purchase-trace.mjs`.

**Automatic exit choice.** When discovery finds both a vendor flip and an AH
flip, one complete search prices both. The NPC lot includes units below the
verified merchant payout. The AH optimizer can select a different quantity
within its own ceiling and demand, stock, budget and profit limits. The higher
total net wins; an exact tie goes to the guaranteed NPC payout. The comparison
is available in deal chat and on feed hover when both exits qualify. Buy requests
only the displayed winner. A server-confirmed NPC buy creates a merchant mark;
an AH buy does not. AH net is an estimate after cut and deposit, not a promised sale.

**One-time merchant sales.** New server-confirmed VENDOR purchases mark only the
quantity bought. Existing holdings, older purchase history, AH resale purchases
and manually reconciled buys do not create marks. Collect auction mail normally.
When the addon observes a matching buyer invoice (item, quantity and total)
disappear and the units arrive in your bags, it releases those units for sale.
If the client does not expose matching mail data, collect **all** reserved
purchases of that item first, then acknowledge with `/fsn received ITEMID`.

Opening a merchant sells up to the released quantity. For a mixed stack, keep
one regular backpack slot free so the addon can split and verify the smaller
stack. Identical items are fungible: quantities, not specific physical units,
are tracked. Observed bag-count decreases reduce the allowance. Sale attempts
consume their allowance before submission; an uncertain result is not retried
as a second sale. `/fsn vendor` lists pending/ready counts. `/fsn vendor forget ID`
clears one item's pending and ready units without selling anything. `/fsn vendor off`
clears all marks; `/fsn vendor on` tracks new purchases only.
Wallet, reserve, manual stock limits and price ceilings still apply.

Sales metadata must be observed for the matching `Forever-<region>` or
`Forever-HC-<region>` feed, no more than 48 hours old and not future-dated.
Missing, stale, unobserved or zero sales volume hides AH resale offers and blocks buying them.
Public API queries preserve fractional rates/volume and known zeroes.
Known volume requires fresh readable owned-auction stock, even without manual
stock caps. Complete-tier, Buy and quote-time guards remain authoritative.

- `/fsn sales <itemID>`: inspect coverage, values and liquidity policy.
- `/fsn sales on` / `/fsn sales off`: toggle the extra rate and exposure limits (default on). Positive volume is always required for AH resale.
- `/fsn sales rate 5`: set the minimum known rate to 5%.
- `/fsn sales share 10`: cap known exposure at 10% of regional daily/AH volume.

Rate/share accept percentages greater than zero and at most 100. `/fsn tsm off`
blocks AH resale deals because regional volume cannot be verified. Tooltips show sales values or why coverage is unknown.
Fresh rate/volume adds at most two seconds of candidate priority; aging still wins.
The addon does not import TSM operations, write its data or increase AH request rates.

The default discovery ceiling is now **70% of the trusted reference**, not
50%. An upgrade retunes exactly the former 50% setting once, records it in
`previousThreshold`, and prints how to restore it: `/fsn thresh 50`. Other saved
thresholds are preserved, and subsequent choices survive reloads. This is a
candidate-selection policy, not a promise that a 30% discount is profitable.
Complete live tiers still determine the position, estimated exit and net profit.

History retains at most 30 observations, spaced at least 90 seconds apart.
Repeated sightings within that interval can lower its price but cannot raise it
or renew its timestamp. Legacy dense samples are also grouped conservatively when
read. This prevents scan frequency from dominating the reference; it does not
create missing history, confirm demand, or preserve old prices indefinitely.
Without usable TSM data, the default two-observation warm-up needs at least
90 seconds of local evidence.
The 45-minute freshness limit still applies.

### Buying a displayed offer

Readiness events update existing Buy buttons immediately instead of waiting for
the full feed repaint. A live-validated focused offer receives one five-second
routine-search pause starting when the scanner can query again. Discovery then
resumes, and in-flight result paging is never abandoned. Other addons and the
server can still make the shared AH busy during that window.

Buy labels distinguish `BUSY` (live AH readiness), `N/A` (readiness unavailable),
`QUOTE`, `RESULT`, and `LOCK` (unknown purchase outcome). `/fsn status` reports
the focused offer's current action and reason. A disappearing offer can genuinely
have sold or become ineligible; the pause is not a reservation of its auctions.

A hardware Buy press approves one complete commodity position. Stock and budget
are checked before starting and again when the live quote arrives. The existing
price, age, ownership, enable/disable, and unknown-outcome locks remain in place.
Only a server outcome (or the existing explicit user reconciliation) settles a
purchase and reserves its units. API acceptance alone is not a purchase receipt.
Individual-listing purchases remain disabled.

</details>

<details><summary><strong>Desktop briefing helper</strong></summary>

With every WoW client closed, run the dependency-free helper with Node.js 22 or
newer:

```powershell
node tools/forever-desktop.mjs
node tools/forever-desktop.mjs --sv "D:/path/to/account/SavedVariables/ForeverSniper.lua"
```

By default it discovers accounts under `D:/WoW/World of Warcraft/_forever_`.
Use `--wow-root <path>` for a different installation or `--sv <path>` when more
than one account exists. It refuses writes if WoW is running or process detection
fails; there is no force override. Process detection requires Windows.

The helper parses SavedVariables as data, preserves the database text, and writes
only `ForeverSniperBriefing`. It uses a helper lock, rechecks the process list and
source before replacing the file, and saves a `.desktop-bak` backup plus per-account
`.desktop-state.json` history alongside it. Keep WoW closed throughout the run:
the helper lock cannot prevent the game from starting. Listing disappearances
are observations, not confirmed sales. Recheck live prices before buying.

</details>

<details><summary><strong>Development &amp; verification</strong></summary>

Version **0.7.0** rolls up all `main` changes since `0.6.50` (optional TSM realm and regional sales integration, vendor-flip and AH-exit comparisons, deep-coverage resume, purchase timing and `ForeverSniperTrace`, MIT license, and 296 Fengari tests). Saved data is preserved.

Version **0.6.50** preserves the owner's installed **0.6.49** as its baseline,
including changes that were absent from the older main branch. Saved data is
preserved when installing the release.

```text
npm ci
npm test
node <path-to-wow-addon-sim>/wow-addon-sim.mjs . --strict
```

Tests execute production Lua with Fengari across 12 specs (`test/*.test.mjs`),
including depth selection, all risk gates, quote-time policy changes,
complete-search events, and outcome accounting. They also compare the optimiser
against exhaustive prefix evaluation. Simulation cannot establish the real
client's protected-call contract or live trading results.

CI (`.github/workflows/ci.yml`) runs three jobs on `main` and pull requests:
`test` (Node 22 + Fengari), `lint` (`wow-secret-lint`), and `sim`
(`wow-addon-sim --strict` and `--scenario ah`).

</details>
