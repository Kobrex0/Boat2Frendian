-- PopTracker-Nachbau für die Entwicklung: lädt ein Paket und rechnet aus, welche Fundorte erreichbar sind
local P = { root = "", variant = "standard", items = {}, locs = {}, maps = {}, watches = {}, frames = {}, secw = {}, missing = {}, quiet = true, layouts = {} }
local function readAll(p) local f = io.open(p, "rb"); if not f then return nil end local s = f:read("a"); f:close(); return s end
P.readAll = readAll
-- JSON mit Kommentaren und Kommas am Ende
local function json(s, name)
  local i = 1; if s:sub(1, 3) == "\239\187\191" then i = 4 end
  local val
  local function ws()
    while true do
      i = s:find("[^%s,]", i) or #s + 1
      if s:sub(i, i + 1) == "//" then i = s:find("\n", i, true) or #s + 1
      elseif s:sub(i, i + 1) == "/*" then i = select(2, s:find("*/", i, true)) + 1 else return end
    end
  end
  local esc = { n = "\n", t = "\t", r = "\r", b = "\b", f = "\f" }
  local function str()
    local out, j = {}, i + 1
    while true do
      local k = s:find('["\\]', j) or error("json string " .. name)
      out[#out + 1] = s:sub(j, k - 1)
      if s:sub(k, k) == '"' then i = k + 1; return table.concat(out) end
      local c = s:sub(k + 1, k + 1)
      if c == "u" then out[#out + 1] = utf8.char(tonumber(s:sub(k + 2, k + 5), 16)); j = k + 6 else out[#out + 1] = esc[c] or c; j = k + 2 end
    end
  end
  function val()
    ws(); local c = s:sub(i, i)
    if c == "{" then local t = {}; i = i + 1
      while true do ws(); if s:sub(i, i) == "}" then i = i + 1; return t end
        local k = str(); ws(); i = i + 1; t[k] = val() end
    elseif c == "[" then local t = {}; i = i + 1
      while true do ws(); if s:sub(i, i) == "]" then i = i + 1; return t end t[#t + 1] = val() end
    elseif c == '"' then return str()
    else local a, b = s:find("^[%w%+%-%.]+", i); if not a then error("json " .. name .. " @" .. i .. " " .. s:sub(i, i + 30)) end
      local w = s:sub(a, b); i = b + 1; if w == "true" then return true elseif w == "false" then return false elseif w == "null" then return nil end return tonumber(w) or w end
  end
  return val()
end
P.json = json
local function load_json(p) local s = readAll(P.root .. "/" .. P.variant .. "/" .. p) or readAll(P.root .. "/" .. p); if not s then print("FEHLT", p) return nil end if P.patch then s = P.patch(p, s) end return json(s, p) end
P.load_json = load_json

local changed, pump
local function codesOf(s) local t = {}; for c in tostring(s or ""):gmatch("[^,]+") do t[(c:gsub("^%s+", ""):gsub("%s+$", ""))] = true end return t end
local Item = {}
local function mkItem(j)
  local it = { j = j, Type = j.type, Name = j.name, codes = codesOf(j.codes), Active = false, CurrentStage = 0, AcquiredCount = 0, BadgeText = "", MinCount = j.min_quantity or 0, MaxCount = j.max_quantity or -1, Increment = j.increment or 1, Decrement = j.decrement or 1 }
  if j.type == "progressive" or j.type == "progressive_toggle" then
    it.stages = {}
    for k, s in ipairs(j.stages or {}) do local c = codesOf(s.codes); it.stages[k] = { own = c, inherit = s.inherit_codes ~= false, sec = codesOf(s.secondary_codes) } end
    it.CurrentStage = j.initial_stage_idx or 0
    if j.type == "progressive" then it.Active = (j.allow_disabled == false) or (j.initial_active_state == true) or (j.initial_stage_idx or 0) > 0 else it.Active = j.initial_active_state == true end
  elseif j.type == "consumable" then it.AcquiredCount = j.initial_quantity or 0
  elseif j.type == "static" then it.Active = true
  else it.Active = j.initial_active_state == true end
  local all = {}
  for c in pairs(it.codes) do all[c] = true end
  for _, s in ipairs(it.stages or {}) do for c in pairs(s.own) do all[c] = true end end
  it.all = all
  function it.count(c)
    local t = it.Type
    if t == "consumable" then return it.codes[c] and it.AcquiredCount or 0 end
    if it.stages then
      if not it.Active then return 0 end
      if it.codes[c] and t == "progressive_toggle" then return 1 end
      local n = 0
      for k = it.CurrentStage + 1, 1, -1 do local s = it.stages[k]; if not s then break end if s.own[c] then return 1 end if not s.inherit then break end end
      return 0
    end
    if t == "composite_toggle" then return it.codes[c] and 1 or 0 end
    return it.Active and it.codes[c] and 1 or 0
  end
  local off = j.type == "progressive" and j.allow_disabled ~= false -- Stufe 0 heißt dann „nicht vorhanden“
  it.off = off
  local pub = setmetatable({}, { __index = function(_, k)
      if off and k == "CurrentStage" then return it.Active and it.CurrentStage + 1 or 0 end
      if type(k) == "string" and k:sub(1, 10) == "SetOverlay" then return function() end end
      if k == "CanProvideCode" then return function(_, c) return all[c] or false end end
      return it[k] end,
    __newindex = function(_, k, v)
      if off and k == "CurrentStage" then v = math.max(0, math.min(#it.stages, v)); if v == (it.Active and it.CurrentStage + 1 or 0) then return end it.Active = v > 0; it.CurrentStage = math.max(0, v - 1); changed(it) return end
      if it[k] == v then return end
      if k == "AcquiredCount" and it.MaxCount and it.MaxCount >= 0 and v > it.MaxCount then v = it.MaxCount end
      if k == "CurrentStage" and it.stages then v = math.max(0, math.min(#it.stages - 1, v)); if it[k] == v then return end end
      it[k] = v
      if k == "Active" or k == "CurrentStage" or k == "AcquiredCount" then changed(it) end end })
  it.pub = pub
  return it
end
local byCode = {} -- code -> Liste
P.byCode = byCode
local function addItem(it) P.items[#P.items + 1] = it; for c in pairs(it.all) do byCode[c] = byCode[c] or {}; table.insert(byCode[c], it) end end
local luaItems = {}; P.lp = {}
local count
local fl, fn = {}, 0
local function findLuaItem(c)
  if fn ~= #luaItems then fl = {}; fn = #luaItems end
  local r = fl[c]; if r ~= nil then return r or nil end
  for _, l in ipairs(luaItems) do if l.CanProvideCodeFunc and l.CanProvideCodeFunc(l, c) then r = l break end end
  fl[c] = r or false; return r
end

function count(c)
  if c:sub(1, 1) == "@" then local o = P.find(c); return o and o.AccessibilityLevel or 0 end
  if c:sub(1, 1) == "$" then local r = P.call(c:sub(2)); return r end
  local n, l = 0, byCode[c] or byCode[c:lower()]
  if l then for _, it in ipairs(l) do n = n + it.count(c) end end
  local lp = P.lp[c]; if not lp or P.lpn ~= #luaItems then if P.lpn ~= #luaItems then P.lp = {}; P.lpn = #luaItems end lp = {}; for _, x in ipairs(luaItems) do if x.ProvidesCodeFunc and (not x.CanProvideCodeFunc or x.CanProvideCodeFunc(x, c)) then lp[#lp + 1] = x end end P.lp[c] = lp end
  for _, x in ipairs(lp) do if x.ProvidesCodeFunc then n = n + (tonumber(x.ProvidesCodeFunc(x, c)) or (x.ProvidesCodeFunc(x, c) == true and 1 or 0)) end end
  if not l and n == 0 then P.missing[c] = (P.missing[c] or 0) + 1 end
  return n
end
P.count = count
function P.call(s)
  local a = {}; for x in (s .. "|"):gmatch("([^|]*)|") do a[#a + 1] = x end
  local f = _G[a[1]]
  if not f then P.missing["$" .. a[1]] = (P.missing["$" .. a[1]] or 0) + 1 return 0 end
  local r = f(table.unpack(a, 2)); while type(r) == "function" do r = r() end if r == true then return P.lvl and 6 or 1 elseif not r then return 0 end return tonumber(r) or 0
end
-- Fundorte
local tick = 0
local NONE, PART, INSP, SEQ, NORM = 0, 1, 3, 5, 6
AccessibilityLevel = { None = 0, Partial = 1, Inspect = 3, SequenceBreak = 5, Normal = 6, Cleared = 7 }
local evalRules
local function secAcc(s) -- alle Regeln der Eltern mit
  if s.t == tick then return s.a end
  s.t = tick; s.a = 0
  local a = s.par and P.locAcc(s.par, true) or NORM
  if a > 0 then a = math.min(a, evalRules(s.rules)) end
  if s.ref then local o = P.find("@" .. s.ref); a = o and math.min(a, o.AccessibilityLevel) or a end
  s.a = a; return a
end
function P.locAcc(l, plain) -- plain: nur die eigenen Regeln, wie sie Abschnitte erben
  if l.t ~= tick then l.t = tick; l.a = 0
    local a = l.par and P.locAcc(l.par, true) or NORM
    if a > 0 then a = math.min(a, evalRules(l.rules)) end
    l.a = a end
  return l.a
end
local function one(tok) -- ein Teil einer Regel -> Stufe
  local opt, insp = false, false
  tok = tok:gsub("^%s+", ""):gsub("%s+$", "")
  if tok == "" then return NORM end
  if tok:sub(1, 1) == "[" then opt = true; tok = tok:gsub("^%[", ""):gsub("%]$", "") end
  if tok:sub(1, 1) == "^" then P.lvl = true; local r = P.call(tok:sub(3)); P.lvl = false; return r end
  if tok:sub(1, 1) == "@" then local o = P.find(tok); if not o then P.missing[tok] = 1 return 0 end local a = o.AccessibilityLevel; if opt and a == 0 then return SEQ end return a end
  local c, n = tok:match("^(.-):(%d+)$"); if tok:sub(1, 1) == "$" and not (tok:match(":%d+$")) then c = nil end
  c = c or tok; n = tonumber(n) or 1
  local ok = count(c) >= n
  return ok and NORM or (opt and SEQ or NONE)
end
function evalRules(R)
  if not R or #R == 0 then return NORM end
  local best = 0
  for _, r in ipairs(R) do
    local lv, insp = NORM, false
    if type(r) == "string" then local t = {}; for x in (r .. ","):gmatch("([^,]*),") do t[#t + 1] = x end r = t end
    for _, tok in ipairs(r) do
      tok = tok:gsub("^%s+", "")
      if tok:sub(1, 1) == "{" then insp = true; tok = tok:sub(2) end
      local close = tok:sub(-1) == "}"; if close then tok = tok:sub(1, -2) end
      if tok ~= "" then lv = math.min(lv, one(tok)) end
      if lv == 0 then break end
    end
    if insp and lv > INSP then lv = INSP end
    if lv > best then best = lv end
    if best >= NORM then break end
  end
  return best
end
P.evalRules = evalRules
local locByName, secByName = {}, {}
local function addLoc(j, par, path)
  local name = tostring(j.name or "")
  local full = path == "" and name or path .. "/" .. name
  local l = { j = j, name = name, path = full, rules = j.access_rules, vis = j.visibility_rules, par = par, secs = {}, maps = j.map_locations }
  P.locs[#P.locs + 1] = l
  l.pub = setmetatable({}, { __index = function(_, k) if k == "AccessibilityLevel" then return P.locAcc(l) end if k == "Name" then return name end if k=="FullID" then return full end if k == "Sections" then return l.secs end end })
  for _, s in ipairs(j.sections or {}) do
    local sec = { j = s, name = tostring(s.name or ""), par = l, rules = s.access_rules, vis = s.visibility_rules, ref = s.ref, n = s.item_count or (s.hosted_item and 0 or 1), left = nil }
    sec.path = full .. "/" .. sec.name; sec.left = sec.n; l.secs[#l.secs + 1] = sec
    local st = {}
    sec.pub = setmetatable({}, { __index = function(_, k)
      if k == "AccessibilityLevel" then return secAcc(sec) elseif k == "AvailableChestCount" then return sec.left elseif k == "ChestCount" then return sec.n elseif k == "FullID" then return sec.path elseif k == "Name" then return sec.name elseif k == "Owner" then return l.pub end return st[k] end,
      __newindex = function(_, k, v) if k == "AvailableChestCount" then sec.left = v else st[k] = v end end })
    if not s.ref then local a = l; local tail = sec.name
      secByName[sec.path] = secByName[sec.path] or sec
      while a do tail = a.name .. "/" .. tail; secByName[tail] = secByName[tail] or sec; a = a.par end end
  end
  local a, tail = l, nil
  while a do tail = tail and a.name .. "/" .. tail or a.name; locByName[tail] = locByName[tail] or l; a = a.par end
  for _, c in ipairs(j.children or {}) do addLoc(c, l, full) end
end
function P.find(c)
  if c:sub(1, 1) == "@" then
    local n = c:sub(2); local s = secByName[n]; if s then return s.pub end
    local l = locByName[n] or locByName[(n:gsub("/$", ""))]
    return l and l.pub or nil
  end
  local l = byCode[c]; if l then return l[1].pub end
  local x = findLuaItem(c); if x then return x end
  l = byCode[c:lower()]; if l then return l[1].pub end
end
P.secAcc = secAcc
function P.vis(o) -- sichtbar, Eltern eingeschlossen
  while o do if o.vis and #o.vis > 0 and evalRules(o.vis) == 0 then return false end o = o.par end return true
end
function P.newTick() tick = tick + 1 end

-- Ereignisse
local depth, queue, bulk = 0, {}, false
function changed(it)
  tick = tick + 1
  if P.nowatch then return end
  if P.pending then P.pending[it] = true return end
  if depth > 60 then return end
  depth = depth + 1
  local done = {}
  for c in pairs(it.all or {}) do for _, w in ipairs(P.watches[c] or {}) do if w.f and not done[w] then done[w] = 1; w.f(c) end end end
  for _, w in ipairs(P.watches["*"] or {}) do if w.f then w.f((next(it.all or {}))) end end
  depth = depth - 1
end
-- mehrere Änderungen auf einmal: Beobachter laufen danach je Code einmal, "*" ein einziges Mal
function P.batch(fn)
  P.pending = {}; fn(); local pend = P.pending; P.pending = nil; if not next(pend) then return end
  local star, done, any = P.watches["*"], {}, nil; P.watches["*"] = nil; tick = tick + 1
  for it in pairs(pend) do for c in pairs(it.all or {}) do any = any or c; for _, w in ipairs(P.watches[c] or {}) do if w.f and not done[w] then done[w] = 1; w.f(c) end end end end
  P.watches["*"] = star; for _, w in ipairs(star or {}) do if w.f then if P.starEach then for it in pairs(pend) do local c = tostring(it.j.codes or ""); if c == "" and it.j.stages then c = tostring(it.j.stages[1].codes or "") end w.f(c) end else w.f(any) end end end
  tick = tick + 1
end
function P.frame(n) for _ = 1, n or 3 do local l = {}; for k, f in pairs(P.frames) do l[#l + 1] = { k, f } end; table.sort(l, function(a, b) return a[1] < b[1] end) for _, x in ipairs(l) do if P.frames[x[1]] == x[2] then x[2](0.05) tick = tick + 1 end end end end

local TM = {
    AddItems = function(_, p) for _, j in ipairs(load_json(p) or {}) do addItem(mkItem(j)) end return true end,
    AddMaps = function(_, p) for _, m in ipairs(load_json(p) or {}) do P.maps[#P.maps + 1] = m end return true end,
    AddLocations = function(_, p) for _, j in ipairs(load_json(p) or {}) do j.__file = p; addLoc(j, nil, "") end return true end,
    AddLayouts = function(_, p) P.layouts[#P.layouts + 1] = p return true end,
    FindObjectForCode = function(_, c) return P.find(tostring(c)) end,
    ProviderCountForCode = function(_, c) return count(tostring(c)) end,
    UiHint = function() end,
  }
Tracker = setmetatable({}, { __index = function(_, k) if k == "ActiveVariantUID" then return P.variant end return TM[k] end })
local function hs() return { AddClearHandler = function() end, AddItemHandler = function() end, AddLocationHandler = function() end, AddScoutHandler = function() end, AddBouncedHandler = function() end, AddRetrievedHandler = function() end, AddSetReplyHandler = function() end, SetNotify = function() end, Get = function() end, LocationChecks = function() end, LocationScouts = function() end, StatusUpdate = function() end, PlayerNumber = -1, TeamNumber = -1, CheckedLocations = {}, MissingLocations = {}, GetPlayerAlias = function() return "" end, GetPlayerGame = function() return "" end } end
if P_AP ~= false then Archipelago = setmetatable({}, { __index = function(_, k) local v = P.ap[k]; return v end, __newindex = function() end }) end
P.ap = hs(); P.ap.AddClearHandler = function(_, n, f) P.clear = f end
local wid = 0
ScriptHost = {
  LoadScript = function(_, p) local s = readAll(P.root .. "/" .. P.variant .. "/" .. p) or readAll(P.root .. "/" .. p); if not s then print("FEHLT", p) return false end if P.patch then s = P.patch(p, s) end local f, e = load(s, "@" .. p); if not f then error(e) end f() return true end,
  CreateLuaItem = function() local st = {}; local l = { all = {} }
    local o = setmetatable({}, { __index = function(_, k)
        if k == "Set" then return function(self, a, b) st[a] = b; if l.PropertyChangedFunc then pcall(l.PropertyChangedFunc, self, a, b) end tick = tick + 1 end end
        if k == "Get" then return function(_, a) return st[a] end end
        if type(k) == "string" and k:sub(1, 10) == "SetOverlay" then return function() end end
        return l[k] end, __newindex = function(_, k, v) l[k] = v; tick = tick + 1 end })
    luaItems[#luaItems + 1] = o return o end,
  AddWatchForCode = function(_, n, c, f) if type(c)=="function" then c,f=n,c end P.watches[c] = P.watches[c] or {}; table.insert(P.watches[c], { n = n, f = f }) return n end,
  RemoveWatchForCode = function(_, n) for _, l in pairs(P.watches) do for _, w in ipairs(l) do if w.n == n then w.f = nil end end end end,
  AddOnFrameHandler = function(_, n, f) P.frames[n] = f return n end, RemoveOnFrameHandler = function(_, n) P.frames[n] = nil end,
  AddOnLocationSectionChangedHandler = function(_, n, f) P.secw[n] = f end, RemoveOnLocationSectionHandler = function(_, n) P.secw[n] = nil end,
  AddMemoryWatch = function() end, RemoveMemoryWatch = function() end, AddVariableWatch = function() end, RemoveVariableWatch = function() end, RunScriptAsync = function() end, RunStringAsync = function() end,
}
ImageReference = { FromPackRelativePath = function() return {} end, FromImageReference = function() return {} end }
AutoTracker = nil; PopVersion = "0.36.0"; PopTracker = nil
JsonItem, LuaItem, Location, LocationSection, Highlight = {}, {}, {}, {}, { None = 0, Unspecified = 1, NoPriority = 2, Avoid = 3, Priority = 4 }
AutoTracker = { GetConnectionState = function() return 0 end, ReadU8 = function() return 0 end, ReadU16 = function() return 0 end, ReadVariable = function() end, SelectedConnectorType = {} }
local loaded, realprint = {}, print
P.print = realprint
function require(n)
  if loaded[n] ~= nil then return loaded[n] end
  local tried = {}
  for _, b in ipairs { n, (n:gsub("%.", "/")) } do for _, pre in ipairs { "", "scripts/" } do for _, v in ipairs { P.variant .. "/", "" } do for _, suf in ipairs{ ".lua", "/init.lua" } do
    local s = readAll(P.root .. "/" .. v .. pre .. b .. suf)
    if s then if P.patch then s = P.patch(b, s) end local f, e = load(s, "@" .. b); if not f then error(e) end loaded[n] = true; local r = f(n); if r ~= nil then loaded[n] = r end return loaded[n] end
  end end end end
  error("require " .. n)
end
function P.open(root, variant) P.root, P.variant = root, variant; if P.quiet then print = function() end end ScriptHost:LoadScript("scripts/init.lua"); P.frame(5) end
P.changed = function() tick = tick + 1 end
return P
