HIER = arg[0]:match("^(.*/)") or "./"; PACKS = assert(os.getenv("PACKS"), "PACKS fehlt") .. "/"; OUT = assert(os.getenv("OUT"), "OUT fehlt") .. "/"
-- Rechnet für ein Paket aus, welche unserer Items ein Fundort braucht (kleinste ausreichende Kombinationen).
-- lua5.4 gen.lua <spiel> [liste|test]   Ergebnis: out/<spiel>.txt
local P = dofile(HIER .. "pop.lua")
local key, mode = arg[1], arg[2]
local C = dofile(HIER .. "cfg/" .. key .. ".lua")
P.patch = C.patch
P_ = P; P.starEach = C.starEach
local ok, e = xpcall(function() P.open(PACKS .. C.pack, C.variant) end, debug.traceback)
if not ok then P.print("Laden:", e:sub(1, 400)) end
-- code setzen: "x" an/aus, "x=3" Stufe/Anzahl
local function obj(c) local l = P.byCode[c] or P.byCode[c:lower()]; return l and l[1] end
local function put(c, n)
  local it = obj(c); if not it then local o = P.find(c); if o then local ok = pcall(function() o.CurrentStage = n; o.AcquiredCount = n; o:Set("active", n > 0) end) return end error("unbekannter Code " .. c) end
  local p = it.pub
  if it.Type == "consumable" then p.AcquiredCount = n
  elseif it.stages then
    if it.j.type == "progressive" then p.CurrentStage = n else p.Active = n > 0; p.CurrentStage = math.max(0, n - 1) end
  else p.Active = n > 0 end
end
P.put = put
P.batch(function() for c, n in pairs(C.set or {}) do put(c, n) end end)
P.batch(function() if C.setup then C.setup(P, put) end end); P.frame(3)
-- „zeige“: kleine Sammelsachen, die das Paket nur bei passender Randomizer-Einstellung zeigt, im normalen Spiel aber immer da sind
if C.zeige then local vis = P.vis; P.vis = function(o) if o.secs then for _, s in ipairs(o.secs) do if C.zeige(s.path) then return true end end elseif C.zeige(o.path) then return true end return vis(o) end end
-- Fundorte sammeln
local L, seen = {}, {}
for _, l in ipairs(P.locs) do
  for _, s in ipairs(l.secs) do
    local id = s.path
    if not s.ref and P.vis(s) and not seen[id] and not (C.skip and C.skip(id, s, l)) and (s.n > 0 or C.zeige and C.zeige(id) or C.hosted and s.j.hosted_item and C.hosted(s.j.hosted_item)) then seen[id] = true; L[#L + 1] = s end
  end
end
-- unsere Items: C.items = { { "id", "code" oder { "code1", "code2" } oder function(n) end, stufen = {2, 9} } }
local V = {}
for _, it in ipairs(C.items) do
  local id, m = it[1], it[2]; local lv = it.lv
  local ap
  if type(m) == "function" then ap = m; lv = lv or { 1 }
  elseif type(m) == "table" then lv = lv or (function() local t = {}; for i = 1, #m do t[i] = i end return t end)(); ap = function(n) local it = obj(m[1]); if it and it.stages and it == obj(m[2]) then put(m[1], n) return end for i, c in ipairs(m) do for x in c:gmatch("[^+]+") do put(x, n >= i and 1 or 0) end end end
  else lv = lv or { 1 }; ap = function(n) for x in m:gmatch("[^+]+") do put(x, n) end end end
  V[#V + 1] = { id = id, lv = lv, ap = ap, cur = -1 }
end
local cache, evals = {}, 0
local function eval(st)
  local k = table.concat(st, ","); local r = cache[k]; if r then return r end
  evals = evals + 1
  P.batch(function() for i, v in ipairs(V) do local n = st[i] == 0 and 0 or v.lv[st[i]]; if v.cur ~= n then v.cur = n; v.ap(n) end end if C.after then C.after(st) end end)
  if C.frames then P.frame(C.frames) end
  P.newTick(); r = {}
  for i, s in ipairs(L) do if P.secAcc(s) >= 6 then r[i] = true end end
  cache[k] = r; return r
end
local full, zero = {}, {}; for i, v in ipairs(V) do full[i] = #v.lv; zero[i] = 0 end
local function copy(t) return table.move(t, 1, #t, 1, {}) end
local F = eval(full)
if mode == "fn" then for i = 3, #arg do local f, e = load("return " .. arg[i]); P.print(arg[i], pcall(f)) end return end
if mode == "pins" then
  local f = io.open(OUT .. key .. ".pins", "w")
  for _, l in ipairs(P.locs) do if l.maps then local ix = {}
    if P.vis(l) then for i, m in ipairs(l.maps) do local r = m.restrict_visibility_rules; if not (r and #r > 0 and P.evalRules(r) == 0) and not (m.force_invisibility_rules and #m.force_invisibility_rules > 0 and P.evalRules(m.force_invisibility_rules) ~= 0) then ix[#ix + 1] = i - 1 .. ":" .. tostring(m.map) end end end
    if #ix > 0 then local ss = {}; for _, x in ipairs(l.secs) do if P.vis(x) and (x.n > 0 or x.ref or C.zeige and C.zeige(x.path) or C.hosted and x.j.hosted_item and C.hosted(x.j.hosted_item)) then ss[#ss + 1] = x.name .. (x.ref and "@" .. x.ref or "") .. (x.j.hosted_item and "#" .. x.j.hosted_item or "") .. (x.n > 1 and "*" .. x.n or "") end end
      if #ss > 0 then f:write(l.path, "\t", table.concat(ix, "|"), "\t", #l.maps, "\t", table.concat(ss, "|"), "\n") end end end end
  f:close() return
end
if mode == "test" then
  local Z, a, b = eval(zero), 0, 0; local un = {}
  for i, s in ipairs(L) do if F[i] then a = a + 1 else un[#un + 1] = s.path end if Z[i] then b = b + 1 end end
  P.print(key, "Fundorte", #L, "mit allem erreichbar", a, "ohne alles", b); P.print("  nie:", #un, table.concat(un, " | "):sub(1, tonumber(arg[3]) or 1500))
  local t0 = os.clock(); for i = 1, math.min(10, #V) do local s = copy(full); s[i] = 0; eval(s) end; P.print("  je Zustand", (os.clock() - t0) / 10)
  local m = {}; for k in pairs(P.missing) do m[#m + 1] = k end; P.print("  unbekannt:", table.concat(m, " "):sub(1, 400))
  return
end
-- mit allem außer einem: wie weit muss jedes Item mindestens sein?
local need = {}; for i in ipairs(L) do need[i] = copy(zero) end
for x, v in ipairs(V) do for lv = #v.lv - 1, 0, -1 do local s = copy(full); s[x] = lv; local r = eval(s); for i in ipairs(L) do if F[i] and not r[i] and need[i][x] < lv + 1 then need[i][x] = lv + 1 end end end end
local function shrink(i, st) -- weitere Items absenken, solange es reicht
  st = copy(st)
  for x = #V, 1, -1 do while st[x] > need[i][x] do st[x] = st[x] - 1; if not eval(st)[i] then st[x] = st[x] + 1 break end end end
  return st
end
local CAP = C.cap or 10
local function solve(i)
  if eval(need[i])[i] then return { need[i] } end
  local M, have = {}, {}
  local function add(st) local m = shrink(i, st); local k = table.concat(m, ","); if have[k] then return false end have[k] = true; M[#M + 1] = m return true end
  add(full)
  local tries, found = 0, true
  while found and #M < CAP do
    found = false
    -- aus jeder bekannten Lösung ein Item wegnehmen und schauen, ob es trotzdem geht
    local function go(k, st)
      if found or tries > (C.tries or 400) then return end
      if k > #M then tries = tries + 1; if eval(st)[i] then found = add(st) end return end
      local hit = false; for x in ipairs(V) do if st[x] < M[k][x] then hit = true break end end
      if hit then return go(k + 1, st) end
      for x in ipairs(V) do if M[k][x] > need[i][x] then local s = copy(st); s[x] = M[k][x] - 1; if eval(s)[i] then go(k + 1, s) end if found then return end end end
    end
    go(1, full)
  end
  table.sort(M, function(a, b) local x, y = 0, 0; for j = 1, #V do x = x + (a[j] > 0 and 1 or 0); y = y + (b[j] > 0 and 1 or 0) end if x ~= y then return x < y end return table.concat(a, ",") > table.concat(b, ",") end)
  return M, #M >= CAP or tries > (C.tries or 400)
end
local out, memo, big, never = {}, {}, 0, 0
os.execute("mkdir -p '" .. OUT .. "'"); local f = io.open(OUT .. key .. ".txt", "w")
for i, s in ipairs(L) do
  local r
  if not F[i] then r = "?"; never = never + 1
  else
    local M, capped = solve(i); if capped then big = big + 1 end
    local alts = {}
    for _, m in ipairs(M) do local t = {}; for x, v in ipairs(V) do if m[x] > 0 then local n = v.lv[m[x]]; t[#t + 1] = v.id .. (n > 1 and ":" .. n or "") end end alts[#alts + 1] = table.concat(t, ",") end
    r = table.concat(alts, "/")
  end
  f:write(s.path, "\t", r, "\t", s.n, "\n")
end
f:close(); P.print(key, "Fundorte", #L, "nie", never, "gekappt", big, "Zustände", evals, ("%.1fs"):format(os.clock()))
