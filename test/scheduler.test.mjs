import test from 'node:test';
import { section, run } from './lua.mjs';

const setup = `
local now, ready, nativeSell, browseVisible = 100, true, false, false
local cfg = {enabled=true,sweep=2,maxStock=0,undercut=false}
local db = {stockLimits={},watch={},blacklist={},book={}}
local S = {ahOpen=true,commoditySnapshots={},deals={},seen={},autoChecked={}}
local queries, timers, handlers = {}, {}, {}
local focus, auto, watch, synchronous = nil, {id=123,line=10,market=100}, nil, nil
local canQuery, lastQueryAt
local undercutTicker
local watchByID = {}
local processed = {}
local function num(value) return tonumber(value) end
local function freshMedian(samples) return samples and samples[1] end
function S.marketReference(id) return freshMedian(db.book[id] and db.book[id].s) end
function S.salesPolicy() end
local function processBrowseRows(rows) processed[#processed+1]=rows end
local function GetTime() return now end
local function time() return now end
local function record(kind,id) queries[#queries+1]={kind=kind,id=id,t=now} end
local function after(delay,fn) timers[#timers+1]={at=now+delay,fn=fn} end
local C_Timer = {NewTicker=function(period,fn)
    return {period=period,fn=fn,Cancel=function(self) self.cancelled=true end}
end}
local function advance(target)
    local steps=0
    while true do
        local index
        for i,timer in ipairs(timers) do
            if timer.at<=target and (not index or timer.at<timers[index].at) then index=i end
        end
        if not index then break end
        local timer=table.remove(timers,index)
        now=timer.at; timer.fn(); steps=steps+1
        assert(steps<200,"recursive wake loop")
    end
    now=target
end
local function push(list,cap,value) list[#list+1]=value end
local function throttleGate() return ready end
local function commodityFor() return true end
local function requestItemSearch(id)
    record("target",id)
    if synchronous then synchronous(id) end
end
local function recordGate() end
local function requestItemLoad() end
local function err() end
local function printf() end
local function dbg() end
local function focusedDeal() return focus end
local function rebuildWatch() end
local function nextWatchKey()
    if watch then return {itemID=watch},watch,{maxPrice=10} end
end
local function nextAutoTarget() return auto end
local function blizzardBrowseActive() return browseVisible end
local function discoveryScope(cat) return {classID=cat.classID},cat.name,false end
local function updateScanPage() end
local function refreshFeed() end
local function feedTick() end
local function checkUndercuts() end
local function onOwnedAuctionsUpdated() end
function S.nativeSellActive() return nativeSell end
local C_AuctionHouse = {
    SendSearchQuery=function() end,
    SendBrowseQuery=function(query) record("browse",query.itemClassFilters[1].classID) end,
    RequestMoreCommoditySearchResults=function(id) record("page",id) end,
    HasFullBrowseResults=function() return false end,
    RequestMoreBrowseResults=function() record("deep page") end,
}
local function onOptional(event,fn) handlers[event]=fn end
local on = onOptional
`;

const production = section('local SCAN_CATEGORIES =', '\nif db.boughtAt == nil')
  + section('function S.observeBatchFloor(', '\n-- request the client to cache')
  + section('local throttleReady, pagePending', '\nS.autoChecked =')
  + section('local function queryPacing()', '\nlocal function requestItemSearch')
  + section('canQuery = function(paging, urgent)', '\nlocal function discoveryScope')
  + section('do\n    -- Seed only,', '\ndo\n    function S.failBatch')
  + section('do\n    function S.failBatch', '\nlocal function sweepQuery()')
  + section('local function sweepQuery()', '\n-- DEEP')
  + section('-- DEEP SCAN (/fsn deepscan', '\nfunction S.wakeSweep(')
  + section('function S.wakeSweep(', '\n\n-- BATCH RELIST:')
  + section('stopRelisting = function()', '\nlocal function startRelisting')
  + section('do\nlocal function readDeepBrowse', '\n-- Event-driven throttle')
  + section('onOptional("OWNED_AUCTIONS_UPDATED"', '\nlocal function onReplicateUpdated()');
const helpers = `
local function complete()
    S.autoSearch,S.watchSearch,S.liveCandidate=nil,nil,nil
    pagePending,S.sweeping,throttleReady=false,false,true
end
local function count(kind,id)
    local total=0
    for _,query in ipairs(queries) do
        if query.kind==kind and (not id or query.id==id) then total=total+1 end
    end
    return total
end
local function slots(n)
    for i=1,n do complete(); now=now+1; sweepQuery() end
end
`;
function check(code) { run(setup + production + helpers + code); }

test('near-miss sample waits for readiness and consumes one ordinary slot; only diagnostic depth is stored', () => check(`
  S.ahDecisions={}
  S.depthSamplePending={id=321,at=now,floor=75,reference=100,ceiling=70}
  ready=false; sweepQuery(); assert(#queries==0 and S.depthSamplePending)
  ready=true; sweepQuery()
  assert(count("target",321)==1 and S.autoSearch.sample and not S.liveCandidate)
  local function readCommodityTiers() return {tiers={{price=110,quantity=2},{price=74,quantity=1},
    {price=90,quantity=5},{price=74,quantity=3},{price=15,quantity=0}}} end
  ${section('local function onCommodityResults(itemID)', '\non("COMMODITY_SEARCH_RESULTS_UPDATED"')}
  onCommodityResults(321)
  local r=S.ahDecisions.depthSamples[1]
  assert(not S.autoSearch and not S.commoditySnapshots[321] and #processed==0)
  assert(r.floor==74 and r.floorQty==4 and r.nextPrice==90 and r.nextQty==5 and r.atOrBelowReference==9)
  S.depthSamplePending={id=321,at=now}
  slots(3);assert(count("target",321)==1)
`));

test('liquidity adds a bounded priority boost without starving older candidates', () => check(`
  function S.salesPolicy(id) if id==1 then return {rate=1,daily=100000} end end
  assert(S.candidatePriority({id=1,t=now})==2)
  assert(S.candidatePriority({id=2,t=now-8})>S.candidatePriority({id=1,t=now,profit=1000000000}))
`));

test('a manual snapshot waits for a ready slot, expires, and does not override a hard blocker', () => check(`
  local started=0
  requestReplicate=function() started=started+1; S.manualSnapshotUntil=nil; return true end
  S.manualSnapshotUntil=now+30; ready=false; sweepQuery(); assert(started==0)
  ready=true; sweepQuery(); assert(started==1 and #queries==0 and not S.manualSnapshotUntil)
  S.manualSnapshotUntil=now; sweepQuery(); assert(started==1 and not S.manualSnapshotUntil)
  complete(); now=now+2
  requestReplicate=function() return nil,'snapshot request cooldown' end
  S.manualSnapshotUntil=now+30; sweepQuery(); assert(not S.manualSnapshotUntil)
`));

test('only explicit snapshots may pass an expired focus window, with quote, prebuy, retry and ownership gates intact', () => check(`
  ${section('local SCAN_COOLDOWN =', '\n-- scanner monitor:')}
  C_AuctionHouse.GetNumReplicateItems=function() return 0 end
  C_AuctionHouse.ReplicateItems=function() record("snapshot") end
  focus={id=123}; S.dealFocus={deal=focus}
  assert(not requestReplicate(true))
  S.dealFocus.buyWindowUntil=now+5;assert(not requestReplicate(true))
  now=now+5;assert(not requestReplicate())
  cfg.prebuy=true; S.prebuyCheck={t=now-3,finished=true,completedAt=now-1};assert(not requestReplicate(true));S.prebuyCheck=nil
  S.remainderRetry={expires=now+1};assert(not requestReplicate(true));S.remainderRetry=nil
  db.unsettledPurchase={};assert(not requestReplicate(true));db.unsettledPurchase=nil
  S.batchSearch={};assert(not requestReplicate(true));S.batchSearch=nil
  ready=false;assert(not requestReplicate(true));ready=true
  assert(requestReplicate(true) and count("snapshot")==1)
`));

test('hardware-origin remainder recovery forces a new search ahead of focus and discovery debt', () => check(`
  local retry={id=456,expires=110}
  S.remainderRetry=retry
  S.liveCandidates={[456]={id=456,t=now,line=10,market=100,remainder=retry,forceSearch=true}}
  focus={id=123,line=10}; S.dealFocus={deal=focus,buyWindowUntil=105}
  S.discoveryDue=true
  requestItemSearch=function(id,commodity,separateOwner,forceSearch)
    assert(id==456 and commodity and separateOwner and forceSearch)
    record('target',id)
  end
  sweepQuery()
  assert(count('target',456)==1 and count('browse')==0 and S.discoveryDue)
  assert(S.liveCandidate.remainder==retry and not S.liveCandidates[456])
`));

test('remainder recovery retains pacing, ownership, native-form and purchase gates', () => {
  for (const change of ['ready=false', 'nativeSell=true', 'S.scanning=true', 'S.snipePending={}',
    'db.unsettledPurchase={}', 'S.ahOpen=false', 'cfg.enabled=false', 'lastQueryAt=now',
    'S.liveCandidate={id=999,t=now}', 'S.batchSearch={t=now}']) check(`
    local retry={id=456,expires=110}; S.remainderRetry=retry
    S.liveCandidates={[456]={id=456,t=now,remainder=retry,forceSearch=true}}
    ${change}
    sweepQuery(); assert(#queries==0, '${change}')
  `);
});

test('expired or blacklisted recovery never dispatches its queued request', () => {
  for (const change of ['now=110', 'db.blacklist[456]=true']) check(`
    local retry={id=456,expires=110}; S.remainderRetry=retry
    S.liveCandidates={[456]={id=456,t=now,remainder=retry,forceSearch=true}}
    ${change}
    sweepQuery()
    assert(count('target',456)==0 and not S.remainderRetry and not S.liveCandidates[456])
  `);
});

test('stopping the scanner revokes recovery before a restart', () => check(`
  S.remainderRetry={id=456,expires=110}
  stopSweeping()
  assert(not S.remainderRetry)
`));

test('sales caps refresh owned stock with the manual cap off', () => check(`
  cfg.sales=true; local sent=0
  function S.requestSellingOwned() sent=sent+1; return true end
  sweepQuery(); assert(sent==1 and #queries==0)
`));

test('a focused validated offer gets one five-second ready window, then discovery resumes', () => check(`
  focus={id=123,line=10,market=100}; S.dealFocus={deal=focus}
  sweepQuery(); assert(#queries==0 and S.dealFocus.buyWindowUntil==105)
  now=104.9; sweepQuery(); assert(#queries==0)
  now=105; sweepQuery(); assert(#queries==1)
  complete(); now=106; sweepQuery(); assert(#queries==2)
  assert(S.dealFocus.buyWindowUntil==105)
`));

test('the focused click window begins at live readiness, not while the AH is busy', () => check(`
  focus={id=123,line=10,market=100}; S.dealFocus={deal=focus}
  ready=false; sweepQuery(); assert(not S.dealFocus.buyWindowUntil)
  now=110; ready=true; sweepQuery()
  assert(S.dealFocus.buyWindowUntil==115 and #queries==0)
`));

test('focused click windows never interrupt owned result pagination', () => check(`
  focus={id=123,line=10,market=100}; S.dealFocus={deal=focus}
  S.liveCandidate={id=456,t=now,needsPage=true}
  sweepQuery(); assert(count("page",456)==1)
  assert(not S.dealFocus.buyWindowUntil)
`));

const queuedPrebuy = `
  cfg.prebuy=true
  local check={id=123,line=10,t=now}
  S.prebuyCheck=check
  S.liveCandidates={[123]={id=123,line=10,market=100,t=now,prebuy=check}}
  focus={id=123,line=10,market=100}; S.dealFocus={deal=focus,buyWindowUntil=now+5}
`;

test('an explicit prebuy press dispatches before the unused focus click window', () => check(queuedPrebuy + `
  S.discoveryDue=true
  S.liveCandidates[456]={id=456,line=10,t=now-10,profit=100000}
  sweepQuery()
  assert(count('target',123)==1, 'the hardware-requested search must not wait five seconds')
  assert(S.liveCandidate.prebuy==check and not S.liveCandidates[123])
  assert(S.discoveryDue and S.liveCandidates[456], 'routine work must remain queued')
`));

test('prebuy priority retains readiness, pacing, purchase locks and owned pages', () => {
  for (const guard of [
    'ready=false', 'lastQueryAt=now', 'S.snipePending={}',
    'db.unsettledPurchase={}', 'cfg.enabled=false', 'S.ahOpen=false',
    'nativeSell=true', 'S.batchSearch={t=now}',
  ]) check(queuedPrebuy + `
    ${guard}; sweepQuery(); assert(#queries==0)
    assert(S.liveCandidates[123].prebuy==check)
  `);
  check(queuedPrebuy + `
    S.liveCandidate={id=456,t=now,needsPage=true}
    sweepQuery(); assert(count('page',456)==1 and count('target',123)==0)
  `);
});

test('disabled, stale or superseded prebuy checks cannot bypass the click window', () => {
  for (const change of [
    'cfg.prebuy=false', 'check.t=now-15', 'check.finished=true',
    'S.prebuyCheck={id=123,t=now}', 'db.blacklist[123]=true',
  ]) check(queuedPrebuy + `
    ${change}; sweepQuery(); assert(#queries==0)
  `);
});

test('prebuy priority respects targeted scope and preserves explicit watches', () => {
  for (const scope of ['nil', '{}']) check(queuedPrebuy + `
    cfg.targeted=true
    function S.targetedPool() return ${scope} end
    sweepQuery(); assert(#queries==0)
  `);
  for (const allowed of ['pool[123]=true', 'watchByID[123]=true']) check(queuedPrebuy + `
    cfg.targeted=true
    local pool={}; ${allowed}
    function S.targetedPool() return pool end
    sweepQuery(); assert(count('target',123)==1)
  `);
});

test('deep pages preserve the completed prebuy second-press window without a focused offer', () => check(`
  startDeepScan(true)
  local tick=S.deepScan.ticker.fn
  complete(); now=105
  cfg.prebuy=true; S.prebuyCheck={completedAt=now}
  local sent=#queries
  tick(); assert(#queries==sent, 'deep scan must leave the second-press window free')
  now=107; tick(); assert(#queries==sent)
  now=107.1; tick(); assert(#queries>sent, 'deep scanning must resume after two seconds')
`));

test('ready events refresh purchase controls before scheduling another search', () => check(`
  local refreshed=0
  function S.refreshPurchasePresentation()
    refreshed=refreshed+1
    assert(not S.sweepWake)
  end
  S.sweepTicker={}
  handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY()
  assert(refreshed==1 and S.sweepWake)
  S.sweepWake=nil
  handlers.AUCTION_HOUSE_THROTTLED_MESSAGE_RESPONSE_RECEIVED()
  assert(refreshed==2 and S.sweepWake)
`));

const batchSetup = `
  cfg.batch=true; cfg.minUnit=1; cfg.freshMins=45; cfg.armAfter=2
  local resultRows, full, submit = {}, true, nil
  C_AuctionHouse.MakeItemKey=function(id) return {itemID=id} end
  C_AuctionHouse.SearchForItemKeys=function(keys)
    record("batch",#keys)
    if submit then submit(keys) end
  end
  C_AuctionHouse.GetBrowseResults=function() return resultRows end
  C_AuctionHouse.HasFullBrowseResults=function() return full end
  for id=1,205 do db.book[id]={s={100}} end
`;
function batchCheck(code) { check(batchSetup + code); }

const targetedSetup = `
  cfg.targeted=true
  ForeverSniperTSM={marketIdentity=function() return "normal-horde","forever-eu" end}
  function S.marketReference() return 10000 end
  auto=nil
`;
function targetedCheck(code) { batchCheck(targetedSetup + code); }

test('targeted seed contains 101 materials and bootstraps without changing the book', () => targetedCheck(`
  db.book={}
  local n=0; for id in pairs(S.targetedPool()) do assert(id>0 and id%1==0); n=n+1 end
  assert(n==101 and S.targetedItems[2592] and S.targetedItems[12360])
  assert(S.startBatch() and S.batchSearch.count==100)
  assert(next(db.book)==nil)
`));

test('targeted batches cover all 101 keys without the broad cooldown or discovery slots', () => targetedCheck(`
  local seen={}
  submit=function(keys)
    assert(#keys<=100)
    for _,key in ipairs(keys) do assert(S.targetedItems[key.itemID]); seen[key.itemID]=true end
    S.readBatch()
  end
  slots(2)
  local n=0; for _ in pairs(seen) do n=n+1 end
  assert(n==101 and count("batch")==2 and count("browse")==0)
  slots(6)
  assert(count("batch")==8 and count("browse")==0 and count("target")==0)
  assert(S.targetedStatus():find("101 distinct batch checks",1,true))
`));

test('real individual selector honours the target pool, budget and zero revisit cooldown', () => targetedCheck(`
  function S.purchaseBudget() return 10000 end
  local function dealLine(market) return market*.7 end
  local function infoOf() return {quality=2,stackable=true} end
  local function absorbVelocity() end
  local function movementScore() return 0 end
  ${section('local function nextAutoTarget(', '\n-- one watched item')}
  local pool={[2592]=true,[2775]=true}
  db.book={}; S.autoChecked[2592]=now; db.blacklist[2775]=true
  local target=nextAutoTarget(pool,0)
  assert(target and target.id==2592 and target.line==7000)
  assert(nextAutoTarget(pool,10)==nil)
  function S.purchaseBudget() return 6999 end
  assert(nextAutoTarget(pool,0)==nil)
  function S.purchaseBudget() return 10000 end
  commodityFor=function() return false end
  assert(nextAutoTarget(pool,0)==nil)
`));

test('targeted mode checks market identity and never falls through to broad searches', () => {
  for (const identity of [
    'return "normal-alliance","forever-eu"', 'return "hardcore-horde","forever-hc-eu"',
    'return "normal-horde","forever-us"', 'return nil,nil',
  ]) targetedCheck(`
    ForeverSniperTSM.marketIdentity=function() ${identity} end
    slots(8); assert(#queries==0 and not S.targetedPool())
  `);
  targetedCheck('ForeverSniperTSM=nil; slots(4); assert(#queries==0)');
});

test('targeted eligibility retains live commodity, blacklist, watch and reference checks', () => targetedCheck(`
  S.targetedItems={[1]=true,[2]=true,[3]=true,[4]=true,[5]=true,[6]=true}
  watchByID[1]={}; db.blacklist[2]=true
  local warmed=0
  requestItemLoad=function(id) assert(id==4); warmed=warmed+1 end
  commodityFor=function(id) if id==4 then return nil end return id~=3 end
  function S.marketReference(id) if id==5 then return 0 end return 10000 end
  submit=function(keys) assert(#keys==1 and keys[1].itemID==6) end
  assert(S.startBatch() and warmed==1)
`));

test('targeted candidates get detail checks before another summary, without discovery debt', () => targetedCheck(`
  local id=2592
  S.discoveryDue=true
  S.liveCandidates={[id]={id=id,t=now,line=10,market=10000},[999]={id=999,t=now}}
  slots(1)
  assert(count("target",id)==1 and count("batch")==0 and not S.discoveryDue)
  assert(not S.liveCandidates[999])
`));

test('targeted batch failure and missing APIs restrict individual fallback to the seed pool', () => {
  for (const change of ['S.batchDisabled="failed"', 'cfg.batch=false', 'C_AuctionHouse.SearchForItemKeys=nil']) targetedCheck(`
    ${change}
    nextAutoTarget=function(pool,cooldown)
      assert(pool==S.targetedItems and cooldown==0)
      return {id=2592,line=10,market=10000}
    end
    slots(8)
    assert(count("target",2592)==8 and count("browse")==0 and count("batch")==0)
  `);
});

test('targeted mode with no eligible keys idles instead of running a broad query', () => targetedCheck(`
  function S.marketReference() end
  slots(8); assert(#queries==0)
`));

test('targeted summaries retain candidate-only processing and buy locks', () => {
  targetedCheck(`
    submit=function(keys)
      resultRows={{itemKey=keys[1],minPrice=10,totalQuantity=50}}
      S.readBatch()
    end
    slots(1)
    assert(#processed==1 and next(S.commoditySnapshots)==nil and #S.deals==0)
  `);
  for (const change of ['db.unsettledPurchase={}', 'S.quote={}', 'S.batchBuy={pending=true}', 'ready=false', 'nativeSell=true']) {
    targetedCheck(`${change}; slots(4); assert(#queries==0)`);
  }
});

test('targeted batches retain shared one-second and rolling-minute pacing', () => targetedCheck(`
  submit=function() S.readBatch() end
  for i=0,700 do now=100+i/10; sweepQuery() end
  for i,query in ipairs(queries) do
    if i>1 then assert(query.t-queries[i-1].t>=1) end
    local n=0
    for j=i,1,-1 do if query.t-queries[j].t>=60 then break end n=n+1 end
    assert(n<=60)
  end
  assert(count("batch")>=60 and count("browse")==0)
`));

test('targeted command preserves saved watches and in-flight ownership', () => {
  const command = section('    elseif cmd == "targeted" then', '\n    elseif cmd == "sweep" then')
    .replace('elseif cmd', 'if cmd');
  targetedCheck(`
    local function command(rest)
      local cmd="targeted"
      ${command}
      end
    end
    db.watch[2592]={maxPrice=100}; local watches=db.watch
    assert(S.startBatch()); local owner=S.batchSearch
    command("off"); assert(not cfg.targeted and S.batchSearch==owner)
    S.discoveryDue=true; command("on")
    assert(cfg.targeted and not S.discoveryDue and db.watch==watches)
    command("invalid"); assert(cfg.targeted and S.batchSearch==owner)
    S.readBatch(); assert(S.targetedSeen and not S.batchSearch)
  `);
});

test('batch targets can use a trusted reference before local history has warmed up', () => batchCheck(`
  db.book={[123]={s={}}}
  function S.marketReference(id) assert(id==123); return 10000 end
  assert(S.startBatch() and S.batchSearch.ids[123])
`));

test('owner-approved default enables batching without overriding explicit saved choices', () => {
  const init = section('local DEFAULTS =', '\n-- one-time retune:');
  for (const setting of ['nil', 'false', 'true']) run(`
    ForeverSniperDB={config={batch=${setting}}}
    ${init}
    assert(db.config.batch==${setting === 'nil' ? 'true' : setting})
  `);
});

test('targeted mode is opt-in and preserves explicit saved choices', () => {
  const init = section('local DEFAULTS =', '\n-- one-time retune:');
  for (const setting of ['nil', 'false', 'true']) run(`
    ForeverSniperDB={config={targeted=${setting}}}
    ${init}
    assert(db.config.targeted==${setting === 'nil' ? 'false' : setting})
  `);
});

test('prebuy test is opt-in and preserves explicit saved choices', () => {
  const init = section('local DEFAULTS =', '\n-- one-time retune:');
  for (const setting of ['nil', 'false', 'true']) run(`
    ForeverSniperDB={config={prebuy=${setting}}}
    ${init}
    assert(db.config.prebuy==${setting === 'nil' ? 'false' : setting})
  `);
});

test('prebuy holds a bounded second-press window without starting a purchase', () => check(`
  cfg.prebuy=true; S.prebuyCheck={completedAt=100}
  now=101; sweepQuery(); assert(#queries==0)
  now=102; sweepQuery(); assert(#queries==0)
  now=102.1; sweepQuery(); assert(count("target")==1)
`));

test('forced prebuy dispatch bypasses cached-result refresh and owns synchronous replies', () => check(`
  ${section('local function requestItemSearch(', '\nlocal function searchListing').replace('local function requestItemSearch(', 'requestItemSearch = function(')}
  local refreshed,sent=0,0
  C_AuctionHouse.MakeItemKey=function(id) return {itemID=id} end
  C_AuctionHouse.HasSearchResults=function() return true end
  C_AuctionHouse.RefreshCommoditySearchResults=function() refreshed=refreshed+1 end
  C_AuctionHouse.SendSearchQuery=function(key)
    assert(S.liveCandidate and S.liveCandidate.id==key.itemID and S.liveCandidate.prebuy)
    assert(S.searchMethods[key.itemID]=='new item search')
    sent=sent+1
  end
  sendTargetSearch('autoSearch',{id=123})
  assert(refreshed==1 and sent==0 and S.searchMethods[123]=='refresh commodity')
  complete(); now=101
  sendTargetSearch('liveCandidate',{id=123,prebuy={}})
  assert(refreshed==1 and sent==1 and S.liveCandidate.searchStartedAt==101)
`));

test('batch command toggles future requests without abandoning an in-flight owner', () => {
  const command = section('    elseif cmd == "batch" then', '\n    elseif cmd == "prebuy" then')
    .replace('elseif cmd', 'if cmd');
  batchCheck(`
    local function command(rest)
      local cmd="batch"
      ${command}
      end
    end
    S.batchDisabled="failed"
    command("invalid"); assert(S.batchDisabled=="failed")
    command("on"); assert(cfg.batch and not S.batchDisabled)
    assert(S.startBatch()); local owner=S.batchSearch
    command("off"); assert(not cfg.batch and S.batchSearch==owner)
    S.readBatch(); assert(not S.batchSearch)
  `);
});

test('batch requests fill each slot with the oldest eligible keys without a per-item cooldown', () => batchCheck(`
  local batches={}
  submit=function(keys) batches[#batches+1]=keys end
  slots(5)
  -- Complete each summary before allowing the next target opportunity.
  assert(count("batch")==1 and #batches[1]==100)
  assert(batches[1][1].itemID==1 and batches[1][100].itemID==100)
  S.readBatch(); now=now+1; assert(S.startBatch())
  assert(#batches[2]==100 and batches[2][1].itemID==101)
  S.readBatch(); now=now+1; assert(S.startBatch())
  assert(#batches[3]==100 and batches[3][1].itemID==201 and batches[3][6].itemID==1)
  S.readBatch(); now=now+1; assert(S.startBatch())
  assert(batches[4][1].itemID==96)
  assert(S.sweepStats.batchKeys==300)
`));

test('batch mode preserves broad discovery opportunities', () => batchCheck(`
  submit=function() S.readBatch() end
  slots(8)
  assert(count("batch")==6 and count("browse")==2 and count("target")==0)
`));

test('205-item cadence comparison retains discovery slots and bounds every item revisit', () => batchCheck(`
  local checked, maxGap, repeats, totalGap = {},0,0,0
  submit=function(keys)
    for _,key in ipairs(keys) do
      local previous=checked[key.itemID]
      if previous then
        local gap=now-previous
        maxGap=math.max(maxGap,gap); repeats=repeats+1; totalGap=totalGap+gap
      end
      checked[key.itemID]=now
    end
    S.readBatch()
  end
  slots(40)
  print(string.format('CADENCE 205 items/40 slots: batches=%d keys=%d broad=%d individual=%d mean=%.2fs max=%.2fs',
    count('batch'), S.sweepStats.batchKeys, count('browse'), count('target'), totalGap/repeats, maxGap))
  assert(count('batch')==30 and count('browse')==10 and count('target')==0)
  assert(maxGap<=4)
  for id=1,205 do assert(checked[id] and now-checked[id]<=4) end
`));

test('continuous broad batches retain the shared request ceiling', () => batchCheck(`
  submit=function() S.readBatch() end
  for i=0,700 do
    now=100+i/10
    pagePending=false; S.sweeping=false
    sweepQuery()
  end
  for i,query in ipairs(queries) do
    if i>1 then assert(query.t-queries[i-1].t>=1) end
    local n=0
    for j=i,1,-1 do if query.t-queries[j].t>=60 then break end n=n+1 end
    assert(n<=60)
  end
  assert(count('batch')>=50 and count('browse')>=17 and count('target')==0)
`));

test('event-driven broad rotation sustains coverage with delayed replies and no watchdog ticks', () => batchCheck(`
  local checked,maxGap={},0
  submit=function(keys)
    after(0.3,function()
      for _,key in ipairs(keys) do
        if checked[key.itemID] then maxGap=math.max(maxGap,now-checked[key.itemID]) end
        checked[key.itemID]=now
      end
      S.readBatch()
    end)
  end
  C_AuctionHouse.GetBrowseResults=function() return {} end
  C_AuctionHouse.SendBrowseQuery=function(query)
    record('browse',query.itemClassFilters[1].classID)
    after(0.3,handlers.AUCTION_HOUSE_BROWSE_RESULTS_UPDATED)
  end
  startSweeping(); advance(140)
  assert(count('batch')>=29 and count('browse')>=9 and count('target')==0, 'query counts')
  assert(maxGap>0 and maxGap<=4.05, 'revisit gap '..maxGap)
  for id=1,205 do assert(checked[id] and now-checked[id]<=4.05, 'coverage '..id) end
  for i=2,#queries do assert(queries[i].t-queries[i-1].t>=1, 'spacing '..(queries[i].t-queries[i-1].t)) end
`));

test('large eligible pools retain oldest-first fairness across successive passes', () => batchCheck(`
  for id=206,1000 do db.book[id]={s={100}} end
  local checked,maxGap={},0
  submit=function(keys)
    assert(#keys==100)
    for _,key in ipairs(keys) do
      if checked[key.itemID] then maxGap=math.max(maxGap,now-checked[key.itemID]) end
      checked[key.itemID]=now
    end
    S.readBatch()
  end
  slots(80)
  assert(count('batch')==60 and count('browse')==20 and maxGap<=14)
  for id=1,1000 do assert(checked[id] and now-checked[id]<=14) end
`));

test('batch revisit metrics exclude individual validation and do not invent a first revisit', () => batchCheck(`
  db.book={[123]={s={100}}}
  assert(S.startBatch()); S.readBatch()
  assert(not S.sweepStats.batchRevisitCount)
  now=101; S.noteRevisit(123)
  now=103; assert(S.startBatch()); S.readBatch()
  assert(S.sweepStats.batchRevisitLast==3 and S.sweepStats.batchRevisitCount==1)
  assert(S.sweepStats.batchRevisitTotal==3 and S.sweepStats.batchRevisitMax==3)
`));

test('a continuous vendor backlog leaves a batch slot and repays category discovery debt', () => batchCheck(`
  submit=function() S.readBatch() end
  for i=1,40 do
    complete(); now=now+1
    S.liveCandidates={[123]={id=123,t=now,kind="vendor",line=99,market=100}}
    sweepQuery()
  end
  assert(count("batch")==10, "batches under load: "..count("batch"))
  assert(count("browse")>=9 and count("target")>=19 and #queries==40)
`));

test('mixed backlog gives AH validation a turn without crowding out vendor checks or discovery', () => batchCheck(`
  submit=function() S.readBatch() end
  for i=1,40 do
    complete(); now=now+1
    S.liveCandidates={
      [123]={id=123,t=now-15,kind="vendor"},
      [124]={id=124,t=now,kind="vendor",ahExit={kind="market"}},
    }
    sweepQuery()
  end
  assert(count('target',124)==10 and S.sweepStats.ahPromotions==10)
  assert(count('target',123)>=9 and count('batch')==10 and count('browse')>=9 and #queries==40)
`));

test('routine-only measurements exclude crossing a deep scan but retain its wall-clock gap', () => batchCheck(`
  db.book={[123]={s={100}}}
  assert(S.startBatch()); S.readBatch()
  now=102; assert(S.startBatch()); S.readBatch()
  S.deepScan={idx=4,completed=3,started=102,rows=0}; now=180; deepNext()
  now=181; assert(S.startBatch()); S.readBatch()
  now=184; assert(S.startBatch()); S.readBatch()
  local all=S.sweepStats.batchLanes.coverage; local clean=db.routineRevisits.coverage
  assert(all.count==3 and all.max==79 and clean.count==2 and clean.total==5 and clean.max==3)
`));

test('complete batch absence or higher floor re-arms a same-price return, not unchanged rows', () => batchCheck(`
  db.book={[123]={s={100}}}
  local function reply(price)
    resultRows=price and {{itemKey={itemID=123},minPrice=price,totalQuantity=4}} or {}
    assert(S.startBatch()); S.readBatch(); now=now+1
  end
  for _,disappearance in ipairs({false,100}) do
    local o={price=10,at=now}
    S.observedOffers={[123]=o}; S.seen['123:10']=now
    reply(10); assert(not o.absent and S.seen['123:10'])
    reply(disappearance); assert(o.absent and S.seen['123:10'])
    reply(10); assert(o.returned and not S.seen['123:10'])
  end
`));

for (const priority of [false, true]) test(`1146-item broad coverage benchmark with material priority ${priority}`, () => batchCheck(`
  for id=206,1146 do db.book[id]={s={100}} end
  local seed={}; for id=1,101 do seed[id]=true end
  S.targetedItems=seed
  ${priority ? 'ForeverSniperTSM={marketIdentity=function() return "normal-horde","forever-eu" end}' : ''}
  local checked,metrics={},{{total=0,count=0,max=0},{total=0,count=0,max=0}}
  submit=function(keys)
    local seen={}
    for _,key in ipairs(keys) do
      local id=key.itemID
      assert(not seen[id]); seen[id]=true
      if checked[id] then
        local m=metrics[seed[id] and 1 or 2]; local gap=now-checked[id]
        m.total,m.count,m.max=m.total+gap,m.count+1,math.max(m.max,gap)
      end
      checked[id]=now
    end
    S.readBatch()
  end
  slots(180)
  for id=1,1146 do assert(checked[id] and now-checked[id]<=26) end
  assert(count('batch')==135 and count('browse')==45 and count('target')==0)
  for lane,m in ipairs(metrics) do
    print(string.format('COVERAGE priority=${priority} lane=%d mean=%.2fs max=%.2fs repeats=%d',lane,m.total/m.count,m.max,m.count))
  end
  if ${priority} then
    assert(metrics[1].total/metrics[1].count<4 and metrics[1].max<=4)
    assert(metrics[2].max<=26 and S.sweepStats.batchPriorityEligible==101)
    assert(S.sweepStats.batchLanes.priority and S.sweepStats.batchLanes.coverage)
  else assert(metrics[1].total/metrics[1].count>14) end
`));

test('priority slots retain eligibility, fill unused capacity and require the matching market', () => batchCheck(`
  S.targetedItems={[123]=true,[124]=true,[125]=true,[126]=true}
  ForeverSniperTSM={marketIdentity=function() return 'normal-horde','forever-eu' end}
  db.blacklist[124]=true; watchByID[125]={}
  commodityFor=function(id) return id~=126 end
  assert(S.startBatch() and S.batchSearch.count==100)
  assert(S.batchSearch.priorityIDs[123] and not S.batchSearch.ids[124] and not S.batchSearch.ids[125] and not S.batchSearch.ids[126])
  assert(S.sweepStats.batchPriorityEligible==1)
  S.readBatch(); now=now+1
  ForeverSniperTSM.marketIdentity=function() return 'normal-alliance','forever-eu' end
  assert(S.startBatch() and S.batchSearch.count==100 and not next(S.batchSearch.priorityIDs))
`));

const fastValidationSetup = `
  db.book={[123]={s={100}}}
  local queuedOnce=false
  processBrowseRows=function()
    if queuedOnce then return end
    queuedOnce=true
    S.liveCandidates={[123]={id=123,t=now,detectedAt=now,line=10,market=100}}
  end
  submit=function() after(0.54,function() S.readBatch() end) end
  synchronous=function() S.liveCandidate=nil; S.wakeSweep() end
`;

test('a completed batch advances fresh validation and repays the pacing loan before monitoring', () => batchCheck(fastValidationSetup + `
  requestItemSearch=function(id,commodity,separate,force)
    assert(id==123 and force)
    record('target',id); synchronous()
  end
  startSweeping(); advance(101)
  assert(#queries==2 and queries[1].kind=='batch' and queries[2].kind=='target')
  local wait=queries[2].t-(queries[1].t+0.54)
  assert(wait>=0 and wait<0.02)
  assert(S.sweepStats.validationSaved>0.4)
  print(string.format('VALIDATION queue wait %.2fs versus 0.46s fixed-spacing baseline',wait))
  advance(102); assert(#queries==2)
  advance(102.03); assert(#queries==3 and queries[3].t-queries[1].t>=2)
`));

test('urgent validation cannot exceed 60 attempts in any rolling minute under repeated ready events', () => batchCheck(`
  db.book={[123]={s={100}}}
  processBrowseRows=function()
    S.liveCandidates={[123]={id=123,t=now,detectedAt=now,line=10,market=100}}
  end
  submit=function() after(0.3,function() S.readBatch() end) end
  synchronous=function() S.liveCandidate=nil; S.wakeSweep() end
  C_AuctionHouse.SendBrowseQuery=function(query)
    record('browse',query.itemClassFilters[1].classID)
    after(0.3,handlers.AUCTION_HOUSE_BROWSE_RESULTS_UPDATED)
  end
  startSweeping()
  for i=1,1800 do advance(100+i/10); handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY() end
  assert(count('target')>30 and count('browse')>15)
  for i,query in ipairs(queries) do
    local n=0
    for j=i,1,-1 do if query.t-queries[j].t>=60 then break end n=n+1 end
    assert(n<=60,'rolling minute exceeded: '..n)
  end
`));

test('urgent validation preserves ownership, focus, discovery debt, purchase locks and live readiness', () => {
  for (const change of ['ready=false', 'nativeSell=true', 'S.snipePending={}', 'db.unsettledPurchase={}',
    'S.ahOpen=false', 'cfg.enabled=false', 'S.liveCandidate={id=999,t=now}', 'S.batchSearch={t=now}',
    'S.discoveryDue=true', 'focus={id=999}; S.dealFocus={deal=focus}', 'db.blacklist[123]=true']) batchCheck(`
    local candidate={id=123,t=now,detectedAt=now,line=10,market=100,forceSearch=true}
    S.liveCandidates={[123]=candidate}; S.fastValidationCandidate=candidate
    lastQueryAt=now-0.4
    ${change}
    sweepQuery(); assert(count('target',123)==0,'${change}')
  `);
});

test('cancelled and old batch candidates cannot retain an urgent pacing loan', () => batchCheck(`
  local candidate={id=123,t=now,detectedAt=now}
  S.liveCandidates={[123]=candidate}; S.fastValidationCandidate=candidate
  assert(S.fastValidation()==candidate)
  S.liveCandidates[123]=nil; assert(not S.fastValidation())
  S.liveCandidates[123]=candidate; now=now+1; assert(not S.fastValidation())
`));

test('manual owned queries must repay validation debt and obey the rolling request cap', () => check(`
  ${section('    local function queryOwned(', '\n    function S.lowOwnedSnapshot(')}
  C_AuctionHouse.QueryOwnedAuctions=function() record('owned') end
  lastQueryAt=now-1.1; queryPacing().nextAt=now+0.5
  assert(not S.requestSellingOwned() and #queries==0)
  now=now+0.5; assert(S.requestSellingOwned() and count('owned')==1)
  now=now+2
  local p=queryPacing(); p.requests={}
  for i=1,60 do p.requests[i]=now-59+i/100 end
  assert(not S.requestSellingOwned() and count('owned')==1)
`));

test('only stock maintenance may use a gap between deep pages', () => check(`
  ${section('    local function queryOwned(', '\n    function S.lowOwnedSnapshot(')}
  C_AuctionHouse.QueryOwnedAuctions=function() record('owned') end
  S.deepScan={lastReq=now-2}; lastQueryAt=now-2
  assert(not S.requestSellingOwned(nil,true))
  S.deepScan.wantsPage=true
  assert(not S.requestSellingOwned() and not S.requestSellingOwned(function() end,true))
  ready=false; assert(not S.requestSellingOwned(nil,true))
  ready=true; assert(S.requestSellingOwned(nil,true) and count('owned')==1)
  assert(S.deepScan.wantsPage)
`));

test('batch replies use the shared candidate pipeline, never a tier snapshot', () => batchCheck(`
  submit=function(keys)
    assert(S.batchSearch and S.batchSearch.ids[keys[1].itemID])
    resultRows={{itemKey=keys[1], minPrice=10,totalQuantity=50}}
    handlers.AUCTION_HOUSE_BROWSE_RESULTS_UPDATED()
  end
  slots(1)
  assert(S.batchSearch==nil and #processed==1)
  assert(processed[1][1].minPrice==10)
  assert(next(S.commoditySnapshots)==nil and #S.deals==0)
  assert(S.sweepStats.batchCompleted==1 and S.sweepStats.batchRows==1)
`));

test('missing or disabled batch API preserves individual checks', () => {
  for (const change of [
    'cfg.batch=false', 'C_AuctionHouse.SearchForItemKeys=nil',
    'C_AuctionHouse.MakeItemKey=nil', 'C_AuctionHouse.HasFullBrowseResults=nil',
  ]) batchCheck(`${change}; slots(1); assert(count("target")==1 and count("batch")==0)`);
});

test('batch eligibility excludes watches, blacklist, stale history and noncommodities', () => batchCheck(`
  db.book={ [1]={s={100}},[2]={s={100}},[3]={s={100}},[4]={s={}},[5]={s={100}} }
  watchByID[1]={}; db.blacklist[2]=true
  commodityFor=function(id) return id~=3 end
  submit=function(keys) assert(#keys==1 and keys[1].itemID==5) end
  assert(S.startBatch())
`));

test('uncached or invalid item keys cannot starve later valid batch keys', () => batchCheck(`
  C_AuctionHouse.MakeItemKey=function(id)
    if id<=100 then error("uncached") end
    return {itemID=id}
  end
  submit=function(keys)
    assert(#keys==100 and keys[1].itemID==101 and keys[100].itemID==200)
  end
  assert(S.startBatch())
`));

test('batch ownership blocks new searches, inspection gates and deep requests', () => batchCheck(`
  slots(1)
  assert(S.batchSearch and not canQuery() and not canQuery(true))
  now=now+1; sweepQuery(); assert(#queries==1)
  startDeepScan(true); now=now+1; S.deepScan.ticker.fn()
  assert(#queries==1)
`));

test('batch mode still honours all purchase, readiness and native-form gates', () => {
  for (const change of [
    'S.snipePending={}', 'db.unsettledPurchase={}', 'S.quote={}',
    'S.batchBuy={pending=true}', 'nativeSell=true', 'ready=false',
    'S.pending={}', 'S.buying=true', 'cfg.enabled=false', 'S.ahOpen=false',
  ]) batchCheck(`${change}; slots(1); assert(#queries==0)`);
});

test('manual watches and displayed deal refreshes keep priority over batches', () => batchCheck(`
  watch=456; slots(1)
  assert(count("target",456)==1 and count("batch")==0)
  focus={id=999,line=10,market=100}; S.dealFocus={deal=focus}
  complete(); now=now+1; sweepQuery()
  assert(count("target",999)==0 and S.dealFocus.buyWindowUntil==now+5)
  now=now+5
  slots(1); assert(count("batch")==1)
  S.readBatch(); slots(1)
  assert(count("target",999)==1 and count("batch")==1)
`));

test('bad, foreign, duplicate and incomplete summaries trigger fallback without processing', () => {
  for (const reply of [
    'full=false', 'resultRows=false', 'resultRows={false}',
    'resultRows={{itemKey={itemID=999},minPrice=1,totalQuantity=1}}',
    'resultRows={{itemKey={itemID=1},minPrice=-1,totalQuantity=1}}',
    'resultRows={{itemKey={itemID=1},minPrice=1,totalQuantity=0.5}}',
    'resultRows={{itemKey={itemID=1},minPrice=1,totalQuantity=1},{itemKey={itemID=1},minPrice=1,totalQuantity=1}}',
  ]) batchCheck(`
    slots(1); ${reply}
    handlers.AUCTION_HOUSE_BROWSE_RESULTS_UPDATED()
    assert(S.batchDisabled and not S.batchSearch and #processed==0)
    assert(next(S.batchChecked)==nil)
    slots(2); assert(count("target")==2 and count("batch")==1)
  `);
});

test('batch submission errors, timeouts and dropped requests use paced individual fallback', () => {
  for (const failure of [
    'submit=function() error("unsupported") end; slots(1)',
    'slots(1); now=now+5; sweepQuery()',
    'slots(1); handlers.AUCTION_HOUSE_THROTTLED_MESSAGE_DROPPED()',
    'slots(1); handlers.AUCTION_HOUSE_BROWSE_FAILURE()',
  ]) batchCheck(`
    ${failure}
    assert(S.batchDisabled and not S.batchSearch)
    local before=#queries; sweepQuery(); assert(#queries==before)
    slots(2); assert(count("batch")==1 and count("target")>=1)
    assert(S.sweepStats.batchFailures==1)
  `);
});

test('turning off batches or stopping does not leave a stale owner', () => batchCheck(`
  startSweeping(); advance(100.01); assert(S.batchSearch)
  cfg.batch=false
  assert(not canQuery())
  S.readBatch(); assert(not S.batchSearch)
  cfg.batch=true; now=now+1; assert(S.startBatch())
  stopSweeping(); assert(S.batchSearch) -- a timer restart must retain ownership
  S.ahOpen=false; stopSweeping(); assert(not S.batchSearch)
`));

test('unchanged summaries remain eligible on the next revisit, including quantity changes below 1%', () => batchCheck(`
  db.book={[1]={s={100}}}
  resultRows={{itemKey={itemID=1},minPrice=10,totalQuantity=1000}}
  assert(S.startBatch()); S.readBatch()
  now=now+10
  assert(S.startBatch()); S.readBatch()
  now=now+10; resultRows[1].totalQuantity=1001
  assert(S.startBatch()); S.readBatch()
  assert(#processed==3)
`));

test('candidate value boost is bounded so aging prevents starvation', () => check(`
  S.liveCandidates={
    [1]={id=1,t=now,line=10,profit=1000000},
    [2]={id=2,t=now,line=10,profit=1},
  }
  slots(1); assert(count("target",1)==1)
  S.liveCandidates[1]={id=1,t=now+10,line=10,profit=100000000}
  complete(); now=now+11; sweepQuery(); complete(); now=now+1; sweepQuery()
  assert(count("target",2)==1)
`));

test('weighted category rotation spreads classes without changing their shares', () => check(`
  local counts,previous={},nil
  for i=1,20 do
    local cat=nextCategory()
    assert(cat.classID~=previous,"adjacent duplicate category")
    counts[cat.classID]=(counts[cat.classID] or 0)+1
    previous=cat.classID
  end
  assert(counts[7]==6 and counts[0]==6 and counts[3]==4 and counts[8]==4)
`));

test('Forever discovery and deep scans cover live reagent and miscellaneous classes', () => run(
  setup + 'local WOW_PROJECT_CAMELOT,WOW_PROJECT_ID=100,100\n' + production + `
  local counts={}
  for i=1,10 do local id=nextCategory().classID; counts[id]=(counts[id] or 0)+1 end
  assert(counts[7]==3 and counts[0]==3 and counts[5]==2 and counts[15]==2)
  assert(SCAN_CATEGORIES[3].classID==5 and SCAN_CATEGORIES[4].classID==15)
`));

test('a timed-out deep pass keeps its cutoff and rotates first class without claiming completion', () => check(`
  startDeepScan(true); local first=S.deepScan
  now=now+121; first.ticker.fn()
  assert(not S.deepScan and not db.lastDeepScan)
  startDeepScan(true); assert(S.deepScan.idx==2)
  deepNext(); assert(S.deepScan.idx==3)
  deepNext(); assert(S.deepScan.idx==4)
  deepNext(); assert(S.deepScan.idx==1 and not db.lastDeepScan)
  deepNext(); assert(not S.deepScan and db.lastDeepScan==now)
`));

test('discovery receives every fourth slot with automatic targets available', () => check(`
  slots(16)
  assert(count("browse")==4 and count("target",123)==12)
`));

test('a displayed deal cannot stop discovery and only takes bounded refresh slots', () => check(`
  focus={id=999,line=10,market=100,kind="market"}
  S.dealFocus={deal=focus}
  sweepQuery(); assert(#queries==0 and S.dealFocus.buyWindowUntil==105)
  now=105
  slots(40)
  assert(count("browse")==10)
  assert(count("target",999)>0 and count("target",999)<=3)
  assert(count("target",123)>=27)
`));

test('manual watches retain their slot while discovery and automatic checks continue', () => check(`
  watch=456
  slots(16)
  assert(count("target",456)==4 and count("target",123)==8 and count("browse")==4)
`));

test('continuous candidates can defer discovery by only one slot', () => check(`
  S.liveCandidates={}
  for id=1,20 do S.liveCandidates[id]={id=id,t=now,line=10,market=100} end
  slots(9)
  assert(count("browse")==2 and count("target")==7)
  assert(queries[4].kind=="target" and queries[5].kind=="browse")
  assert(queries[8].kind=="target" and queries[9].kind=="browse")
`));

test('a fresh bargain borrows discovery then repays before another candidate', () => check(`
  slots(3)
  S.liveCandidates={[789]={id=789,t=now,detectedAt=now,line=10,market=100}}
  slots(1)
  assert(count("target",789)==1 and count("browse")==0 and S.discoveryDue)
  assert(S.sweepStats.queueLast==1 and S.sweepStats.queueMax==1)
  S.liveCandidates[790]={id=790,t=now,line=10,market=100}
  slots(1)
  assert(count("browse")==1 and count("target",790)==0 and not S.discoveryDue)
  slots(1); assert(count("target",790)==1)
`));

test('queued bargains precede background refresh after the existing click window', () => check(`
  slots(2)
  focus={id=999,line=10,market=100}; S.dealFocus={deal=focus,buyWindowUntil=now}
  S.liveCandidates={[789]={id=789,t=now,line=10,market=100}}
  slots(1); assert(count("target",789)==1 and count("target",999)==0)
`));

test('borrowing never bypasses throttle or an owned search', () => check(`
  slots(3)
  S.liveCandidates={[789]={id=789,t=now,line=10,market=100}}
  complete(); ready=false; now=now+1; sweepQuery()
  assert(#queries==3 and not S.discoveryDue)
  ready=true; S.autoSearch={id=123,t=now}; sweepQuery()
  assert(#queries==3 and not S.discoveryDue)
  complete(); sweepQuery(); assert(count("target",789)==1 and S.discoveryDue)
`));

test('failed borrowed validation still reserves the next discovery slot', () => check(`
  slots(3)
  S.liveCandidates={[789]={id=789,t=now,line=10,market=100}}
  requestItemSearch=function() error("submission failed") end
  slots(1); assert(S.discoveryDue and not S.liveCandidate)
  S.liveCandidates[790]={id=790,t=now,line=10,market=100}
  slots(1); assert(count("browse")==1 and not S.discoveryDue)
`));

test('discovery borrowing is disabled while deep or native browse owns the channel', () => {
  for (const owner of ['S.deepScan={}', 'browseVisible=true']) check(`
    slots(3)
    S.liveCandidates={[789]={id=789,t=now,line=10,market=100}}
    ${owner}
    slots(1)
    assert(not S.discoveryDue and count("target",789)==0 and S.liveCandidates[789])
    slots(1); assert(count("target",789)==1)
  `);
});

test('queued bargains use the next monitoring slot ahead of watches and speculative searches', () => check(`
  watch=456
  slots(1); assert(count("target",456)==1)
  S.liveCandidates={[789]={id=789,t=now,line=10,market=100,detectedAt=now}}
  slots(1); assert(count("target",789)==1 and count("browse")==0)
  assert(S.liveCandidate.detectedAt==101)
`));

test('oldest batch coverage precedes a newer hot-item sighting', () => batchCheck(`
  db.book={[1]={s={now,80}},[2]={s={now,100}}}
  function S.marketReference() return 100 end
  S.batchChecked={[1]=now-10,[2]=now-12}
  submit=function(keys) assert(keys[1].itemID==2) end
  assert(S.startBatch()); S.readBatch()
  now=now+10; S.batchChecked[2]=now-16
  submit=function(keys) assert(keys[1].itemID==2) end
  assert(S.startBatch())
`));

test('completed checks record actual revisit intervals, not submission counts', () => check(`
  S.noteRevisit(123); assert(not S.sweepStats.revisitCount)
  now=now+7; S.noteRevisit(123)
  now=now+11; S.noteRevisit(123)
  assert(S.revisitByID[123]==11 and S.checkedAt[123]==now)
  assert(S.sweepStats.revisitCount==2 and S.sweepStats.revisitTotal==18)
  assert(S.sweepStats.revisitMax==11)
`));

test('deep pages yield to fresh candidates and have bounded background spacing', () => check(`
  startDeepScan(true); local scan=S.deepScan; scan.wantsPage=true
  now=103; scan.ticker.fn(); assert(count("deep page")==0)
  now=104; S.liveCandidates={[789]={id=789,t=now}}
  scan.ticker.fn(); assert(count("deep page")==0)
  S.liveCandidates=nil; scan.ticker.fn(); assert(count("deep page")==1)
  scan.wantsPage=true; now=107; scan.ticker.fn(); assert(count("deep page")==1)
  now=108; scan.ticker.fn(); assert(count("deep page")==2)
`));

test('an unrelated in-flight search can finish paging while a deal is displayed', () => check(`
  focus={id=999}; S.dealFocus={deal=focus}
  S.autoSearch={id=123,t=now,needsPage=true}
  sweepQuery()
  assert(count("page",123)==1 and count("target")==0 and count("browse")==0)
  now=now+1; sweepQuery()
  assert(#queries==1,"must wait for the in-flight page")
`));

test('ready events dispatch at minimum spacing rather than waiting for the watchdog', () => check(`
  startSweeping(); advance(100.01)
  assert(#queries==1)
  complete(); now=100.2
  handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY()
  advance(101)
  assert(#queries==1)
  advance(101.02)
  assert(#queries==2 and queries[2].t<102)
  assert(queries[2].t-queries[1].t>=1)
`));

test('focus window resumes at its deadline without another ready event or watchdog tick', () => check(`
  focus={id=123,line=10,market=100}; S.dealFocus={deal=focus}
  startSweeping(); advance(100.01)
  assert(#queries==0)
  advance(105); assert(#queries==0)
  advance(105.02); assert(#queries==1 and queries[1].t<=105.02)
`));

test('an earlier wake replaces a later deadline without duplicate dispatch', () => check(`
  S.sweepTicker={}; lastQueryAt=100
  S.wakeSweep(105)
  advance(101); assert(#queries==0)
  S.wakeSweep()
  advance(101.02); assert(#queries==1)
  advance(105.1); assert(#queries==1)
`));

test('a watchdog overtaking a scheduled wake re-arms the next spacing deadline', () => check(`
  startSweeping(); advance(100.01); complete()
  S.wakeSweep()
  now=101.01; S.sweepTicker.fn(); complete()
  advance(101.02); assert(#queries==2)
  advance(102.02); assert(#queries==3)
  assert(queries[3].t-queries[2].t>=1)
`));

test('prebuy expiry wakes discovery while preserving the full second-press window', () => check(`
  cfg.prebuy=true; S.prebuyCheck={completedAt=100}
  startSweeping(); advance(102)
  assert(#queries==0)
  advance(102.02); assert(#queries==1)
`));

test('deadline wake still respects a purchase begun during the click window', () => {
  for (const change of ['S.snipePending={}', 'db.unsettledPurchase={}', 'ready=false', 'S.ahOpen=false', 'cfg.enabled=false']) check(`
    focus={id=123,line=10,market=100}; S.dealFocus={deal=focus}
    startSweeping(); advance(100.01)
    ${change}
    advance(106); assert(#queries==0)
  `);
});

test('bursts of ready events coalesce without duplicate requests', () => check(`
  S.sweepTicker={}; lastQueryAt=now
  for i=1,20 do
    handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY()
    handlers.AUCTION_HOUSE_THROTTLED_MESSAGE_RESPONSE_RECEIVED()
  end
  assert(#timers==1)
  advance(101)
  assert(#queries==1)
`));

test('server readiness is checked again when a scheduled wake fires', () => check(`
  S.sweepTicker={}; lastQueryAt=now
  handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY()
  ready=false
  advance(101)
  assert(#queries==0 and #timers==0)
`));

test('a stale sent-event flag cannot veto live readiness after minimum spacing', () => check(`
  S.sweepTicker={}; lastQueryAt=now
  handlers.AUCTION_HOUSE_THROTTLED_MESSAGE_SENT()
  now=100.9; sweepQuery(); assert(#queries==0)
  now=101; sweepQuery(); assert(#queries==1)
`));

test('out-of-order queued events cannot add a five-second wait after a ready wake', () => check(`
  S.sweepTicker={}; lastQueryAt=now
  handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY()
  handlers.AUCTION_HOUSE_THROTTLED_MESSAGE_QUEUED()
  advance(101)
  assert(#queries==1)
`));

test('live busy readiness still blocks queries regardless of cached readiness', () => check(`
  S.sweepTicker={}; lastQueryAt=now
  handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY()
  ready=false
  advance(101); assert(#queries==0)
  now=106; sweepQuery(); assert(#queries==0)
`));

test('feed distinguishes owned batch and browse replies from idle throttle waits', () => {
  check(`
    local function countKeys(t) local n=0 for _ in pairs(t) do n=n+1 end return n end
    local function recentGateReasons() return nil,{} end
    local function fmtMoney(v) return tostring(v) end
    local function historyReadiness() return {ready=0,warming=0,stale=0} end
    S.session={}; cfg.armAfter=2
    ${section('local function feedOverview(visibleCount)', '\nlocal function refreshFeed()')}
    ready=false
    S.batchSearch={t=now}
    assert(feedOverview(0):find("Waiting for batch summaries",1,true))
    S.batchSearch=nil; S.sweeping=true
    assert(feedOverview(0):find("Waiting for discovery results",1,true))
    S.sweeping=false
    assert(feedOverview(0):find("Waiting for AH throttle",1,true))
    S.batchSearch={t=now}; S.snipePending={}
    assert(feedOverview(0):find("Purchase pending",1,true))
  `);
});

test('all purchase, disabled, closed, ownership, and native-form gates survive event wakes', () => {
  for (const change of [
    'S.snipePending={}', 'db.unsettledPurchase={}', 'S.quote={}',
    'S.batchBuy={pending=true}', 'cfg.enabled=false', 'S.ahOpen=false',
    'nativeSell=true', 'S.scanning=true', 'S.harvestOwner={}',
    'S.pending={}', 'S.buying=true', 'S.autoSearch={id=123,t=now}',
  ]) check(`
    S.sweepTicker={}; lastQueryAt=now; S.wakeSweep()
    ${change}
    advance(101)
    assert(#queries==0)
  `);
});

test('stopping or restarting invalidates old scheduled wakes', () => check(`
  startSweeping(); local old=S.sweepTicker
  stopSweeping(); advance(101)
  assert(#queries==0 and old.cancelled)
  startSweeping(); stopSweeping(); startSweeping()
  advance(101.1)
  assert(#queries==1)
`));

test('the fallback ticker still progresses when ready events are absent', () => check(`
  startSweeping(); advance(100.01); complete()
  now=102; S.sweepTicker.fn()
  assert(#queries==2)
`));

test('a watchdog request cannot be followed too closely by an already queued wake', () => check(`
  startSweeping(); advance(100.01); complete()
  S.wakeSweep()
  now=101.01; S.sweepTicker.fn()
  complete(); advance(101.02)
  assert(#queries==2)
  assert(queries[2].t-queries[1].t>=1)
`));

test('synchronous cached replies schedule the next request without recursive dispatch', () => check(`
  synchronous=function()
    complete()
    S.wakeSweep()
    S.wakeSweep()
  end
  startSweeping(); advance(100.01)
  assert(#queries==1 and #timers==1)
  advance(101.02)
  assert(#queries==2 and queries[2].t-queries[1].t>=1)
`));

test('deep discovery continues past a displayed deal without replacing live target ownership', () => check(`
  focus={id=999}; S.dealFocus={deal=focus}
  startDeepScan(true)
  assert(count("browse")==1)
  local scan=S.deepScan
  scan.wantsPage=true; now=101
  S.autoSearch={id=123,t=now}
  scan.ticker.fn(); assert(count("deep page")==0)
  S.autoSearch=nil
  scan.ticker.fn(); assert(count("deep page")==0)
  now=106
  scan.ticker.fn(); assert(count("deep page")==1)
`));

test('deep discovery still pauses for pending and unresolved purchases', () => {
  for (const change of ['S.snipePending={}', 'db.unsettledPurchase={}']) check(`
    focus={id=999}; S.dealFocus={deal=focus}
    startDeepScan(true)
    local scan=S.deepScan
    scan.wantsPage=true; now=101
    ${change}
    scan.ticker.fn()
    assert(count("browse")==1 and count("deep page")==0)
    assert(S.deepScan==scan)
  `);
});

test('failed search submissions consume spacing rather than triggering a retry burst', () => check(`
  requestItemSearch=function() record("failed target"); error("unavailable") end
  startSweeping(); advance(100.01)
  assert(count("failed target")==1 and S.autoSearch==nil)
  for i=1,10 do handlers.AUCTION_HOUSE_THROTTLED_SYSTEM_READY() end
  advance(100.9); assert(#queries==1)
  advance(101.02); assert(#queries==2 and queries[2].kind=="failed target")
`));

test('dropped requests wake a paced recovery rather than bypassing spacing', () => check(`
  S.sweepTicker={}; lastQueryAt=now; pagePending=true; throttleReady=false
  handlers.AUCTION_HOUSE_THROTTLED_MESSAGE_DROPPED()
  advance(100.9); assert(#queries==0)
  advance(101); assert(#queries==1)
`));
