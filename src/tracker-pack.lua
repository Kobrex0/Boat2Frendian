-- Boat2Frendian: Item-Tracker für die normalen Spiele. Diese Datei und daten.lua schreibt der Launcher (src/tracker.js).
-- Reiter „Jetzt holbar“: feste Kartenplätze s1..sN, die immer die nächsten holbaren Items zeigen.
-- Reiter „Alle Items“: ein Symbol je Item (Code a_<kürzel>), dort liegt auch der gespeicherte Stand.
-- Reiter „Karte“ (nicht bei jedem Spiel): Fundorte als Pins. Ein Pin kann mit einem Item verbunden sein, dann gilt ein Klick für beide.
ScriptHost:LoadScript("scripts/daten.lua") -- setzt GAME, ITEMS, SLOTS, KARTE, FILTER, REGELN, REITER, ORTE

local S, BY, GRID, SLOT = {}, {}, {}, {}
local undo, dirty, live = {}, true, "aus"
local shown = {}
local statusItem, undoItem, moreItem, mapItem

local function img(p) return ImageReference:FromPackRelativePath("images/" .. p .. ".png") end
local function at(list, n) return list[math.min(n + 1, #list)] end

for _, it in ipairs(ITEMS) do BY[it.id] = it; S[it.id] = 0 end

local function met(need)
  if #need == 0 then return true end
  for _, alt in ipairs(need) do
    local ok = true
    for _, t in ipairs(alt) do if S[t[1]] < t[2] then ok = false break end end
    if ok then return true end
  end
  return false
end
local function canGet(it) return S[it.id] < it.max and met(at(it.need, S[it.id])) end

-- ---------- Fundorte auf der Karte ----------
-- ORTE["L…/Ort/Teil"] = { r = Regel, id = Item, n = Stufe }, n = 0: eine von mehreren gleichen, Reihenfolge egal. z = abgehakt
-- w = Stück je Pin (ohne w: 1), f = Nummer des Knopfs über der Karte
-- m = true: ein Pin mit mehreren Stück eines Zähl-Items, k davon sind geholt
local PINS, stand, erlaubt, pruefen = {}, {}, {}, true
for p, o in pairs(ORTE) do
  if o.id and BY[o.id] then PINS[o.id] = PINS[o.id] or {}; table.insert(PINS[o.id], p) else o.id = nil end
end
for _, it in ipairs(ITEMS) do stand[it.id] = 0 end
local function regel(n)
  if erlaubt[n] == nil then erlaubt[n] = met(REGELN[n + 1]) end
  return erlaubt[n]
end
-- Zugangsregel der Pins: "$b2f|<Nummer der Regel>"
function b2f(n) return regel(math.floor(tonumber(n))) and 1 or 0 end
-- Sichtbarkeit der Pins: "$b2fz|<Nummer des Knopfs>". Ist ein Knopf über der Karte gedrückt, zeigt die Karte nur diese Sammelsachen
local nur = 0
function b2fz(n) return (nur == 0 or math.floor(tonumber(n)) == nur) and 1 or 0 end

local function sammelt(o) return o.n == 0 or BY[o.id].count end
local function gefunden(id) -- wie viele Stück dieses Items sind auf der Karte abgehakt?
  local c = 0
  for _, p in ipairs(PINS[id]) do if ORTE[p].z then c = c + (ORTE[p].w or 1) end end
  return c
end
local function haken(p, z)
  local o = ORTE[p]
  if (o.z or false) == z then return end
  local s = Tracker:FindObjectForCode("@" .. p)
  if not s then return end
  o.z = z -- vor dem Ändern, damit ortGeklickt unsere eigenen Änderungen erkennt
  s.AvailableChestCount = z and 0 or s.ChestCount
end
local function stelle(p, n)
  local o, s = ORTE[p], Tracker:FindObjectForCode("@" .. p)
  if not s then return end
  n = math.min(n, s.ChestCount)
  if (o.k or 0) == n then return end
  o.k, o.z = n, n == s.ChestCount
  s.AvailableChestCount = s.ChestCount - n
end
-- Items haben sich geändert: passende Pins nachziehen
local function abgleich()
  for _, it in ipairs(ITEMS) do
    local id, neu, alt = it.id, S[it.id], stand[it.id]
    if neu ~= alt then
      stand[id] = neu
      for _, p in ipairs(PINS[id] or {}) do
        local o = ORTE[p]
        if o.m then stelle(p, neu)
        elseif sammelt(o) then
          if neu == it.max then haken(p, true) end
        elseif o.n <= neu and o.n > alt then haken(p, true)
        elseif o.n > neu and o.n <= alt then haken(p, false) end
      end
    end
  end
end

-- Was fehlt noch? (kürzeste Möglichkeit, für den Hinweis beim Darüberfahren)
local function missing(it)
  local best
  for _, alt in ipairs(at(it.need, S[it.id])) do
    local m = {}
    for _, t in ipairs(alt) do
      if S[t[1]] < t[2] then
        local o = BY[t[1]]
        m[#m + 1] = o.count and (o.names[1] .. " (" .. t[2] .. ")") or at(o.names, t[2] - 1)
      end
    end
    if not best or #m < #best then best = m end
  end
  return best and table.concat(best, ", ") or ""
end

-- Wofür ist es noch nötig? Nur was man noch nicht hat.
local function usedFor(it)
  local out, dup = {}, {}
  for _, o in ipairs(ITEMS) do
    for lv, alts in ipairs(o.need) do
      if lv > S[o.id] and S[o.id] < o.max then
        for _, alt in ipairs(alts) do
          for _, t in ipairs(alt) do
            local n = at(o.names, lv - 1)
            if t[1] == it.id and t[2] > S[it.id] and not dup[n] then dup[n] = true; out[#out + 1] = n end
          end
        end
      end
    end
  end
  if #out > 8 then local r = #out - 8; out = { table.unpack(out, 1, 8) }; out[9] = "und " .. r .. " mehr" end
  return #out > 0 and "Nötig für: " .. table.concat(out, ", ") or ""
end

local function set(id, n)
  local it = BY[id]
  n = math.max(0, math.min(it.max, math.floor(n)))
  if S[id] == n then return false end
  S[id] = n
  erlaubt = {}
  dirty = true
  return true
end
local function merken(u)
  undo[#undo + 1] = u
  if #undo > 200 then table.remove(undo, 1) end
end
local function byHand(id, d)
  local old = S[id]
  if set(id, old + d) then merken({ id, old }) end
end

local seen = {} -- was zuletzt vom Launcher kam
-- Ein Pin wurde angeklickt (oder PopTracker lädt einen gespeicherten Stand)
local function ortGeklickt(s)
  local p = s.FullID
  local o = ORTE[p]
  if not o then
    if string.sub(p, 1, 2) == "Du" and s.AvailableChestCount == 0 then s.AvailableChestCount = 1 end -- der Pin der Spielfigur lässt sich nicht abhaken
    return
  end
  local z = s.AvailableChestCount == 0
  if o.m then
    local k, alt = s.ChestCount - s.AvailableChestCount, S[o.id]
    if k == (o.k or 0) then return end
    o.k, o.z = k, z
    if set(o.id, k) then merken({ o.id, alt }) end
    return
  end
  if z == (o.z or false) then return end
  local id, old = o.id, o.id and S[o.id]
  o.z = z
  dirty = true
  if id then
    if sammelt(o) then
      local c = math.min(gefunden(id), BY[id].max)
      if z and c > old then set(id, c)
      elseif not z and old == math.min(c + (o.w or 1), BY[id].max) and not seen[id] then set(id, c) end
    elseif z and old < o.n then set(id, o.n)
    elseif not z and old >= o.n then set(id, o.n - 1) end
  end
  merken({ id, old, p, not z })
end

local function lua(code, name)
  local i = ScriptHost:CreateLuaItem()
  i.Name = name
  i.ItemState = {}
  i.PotentialCodes = { code }
  i.CanProvideCodeFunc = function(_, c) return c == code end
  i.ProvidesCodeFunc = function() return 0 end
  i.AdvanceToCodeFunc = function() end
  i.OnLeftClickFunc = function() end
  i.OnRightClickFunc = function() end
  i.OnMiddleClickFunc = function() end
  i.SaveFunc = function() return {} end
  i.LoadFunc = function() return true end
  i.PropertyChangedFunc = function() end
  return i
end

for _, it in ipairs(ITEMS) do
  local g = lua("a_" .. it.id, it.names[1])
  g.ProvidesCodeFunc = function(_, c) return c == "a_" .. it.id and S[it.id] or 0 end
  g.OnLeftClickFunc = function() if S[it.id] < it.max then byHand(it.id, 1) elseif not it.count then byHand(it.id, -it.max) end end
  g.OnRightClickFunc = function() byHand(it.id, -1) end
  g.OnMiddleClickFunc = function() if it.count then byHand(it.id, 10) end end
  -- Das Kürzel mitspeichern: PopTracker ordnet Gespeichertes nach der Reihenfolge zu, und die kann sich mit einer neuen Liste ändern
  g.SaveFunc = function() return { id = it.id, n = S[it.id] } end
  g.LoadFunc = function(_, d) if type(d) == "table" and BY[d.id] and tonumber(d.n) then set(d.id, tonumber(d.n)) end pruefen = true return true end
  g:SetOverlayBackground("#c0000000")
  g:SetOverlayFontSize(11)
  GRID[it.id] = g
end
for i = 1, SLOTS do
  local s = lua("s" .. i, "")
  s.OnLeftClickFunc = function() if shown[i] then byHand(shown[i], 1) end end
  s.OnRightClickFunc = function() if shown[i] and BY[shown[i]].count then byHand(shown[i], -1) end end
  s.OnMiddleClickFunc = function() if shown[i] and BY[shown[i]].count then byHand(shown[i], 10) end end
  s:SetOverlayFontSize(13)
  SLOT[i] = s
end

statusItem = lua("st", "")
undoItem = lua("undo", "Letzten Klick rückgängig machen")
undoItem.Icon = img("undo")
undoItem.OnLeftClickFunc = function()
  local u = table.remove(undo)
  if not u then return end
  if u[1] then set(u[1], u[2]) end
  if u[3] then haken(u[3], u[4]); dirty = true end
end
moreItem = lua("more", "")
mapItem = lua("orte", "")
local KNOPF = {}
for i in ipairs(FILTER) do
  local f = lua("f_" .. i, "")
  f.OnLeftClickFunc = function() nur = nur == i and 0 or i; dirty = true end
  f.OnRightClickFunc = function() nur = 0; dirty = true end
  f:SetOverlayBackground("#c0000000")
  f:SetOverlayFontSize(11)
  KNOPF[i] = f
end

local last = {} -- zuletzt gesetzte Bilder und Texte, damit nur Änderungen neu gezeichnet werden
local function put(item, key, icon, name, overlay)
  local l = last[key] or {}
  if l[1] ~= icon then item.Icon = img(icon) end
  if l[2] ~= name then item.Name = name end
  if l[3] ~= overlay then item:SetOverlay(overlay) end
  last[key] = { icon, name, overlay }
end

-- PopTracker zeigt den Namen beim Darüberfahren oben rechts in zwei schmalen Zeilen: kürzen, sonst fehlt der Anfang
local function cut(t, n)
  local len = utf8.len(t)
  if not len or len <= n then return t end
  return string.sub(t, 1, utf8.offset(t, n) - 1) .. "…"
end
local function hint(a, b) return cut(a, 64) .. (b ~= "" and "\n" .. cut(b, 64) or "") end

local function draw()
  local list, total, got = {}, 0, 0
  for pass = 1, 2 do -- erst einzelne Items, dann große Sammelsachen
    for _, it in ipairs(ITEMS) do
      if (it.big and 2 or 1) == pass and canGet(it) then list[#list + 1] = it end
    end
  end
  for _, it in ipairs(ITEMS) do
    local n, can = S[it.id], canGet(it)
    if not it.count then total = total + it.max; got = got + n end
    local look = n >= it.max and "x" or (can and "j" or (n > 0 and "x" or "n"))
    local name = n >= it.max and at(it.names, it.max - 1) or at(it.names, n)
    if n < it.max then
      if can then name = hint(name .. ": " .. at(it.where, n), usedFor(it)) else name = hint(name, "Braucht noch: " .. missing(it)) end
    end
    -- Bild der Stufe: was als Nächstes zu holen ist, sonst das Beste, was man schon hat
    local stufe = math.min(look == "x" and math.max(n - 1, 0) or n, #it.names - 1)
    put(GRID[it.id], "a_" .. it.id, it.id .. "_" .. look .. (stufe > 0 and "_" .. stufe or ""), name, it.max > 1 and (n .. "/" .. it.max) or "")
  end
  for i = 1, SLOTS do
    local it = list[i]
    shown[i] = it and it.id or nil
    if it then
      local n = S[it.id]
      put(SLOT[i], "s" .. i, "k_" .. it.id .. "_" .. math.min(n, it.cards - 1),
        hint(usedFor(it) ~= "" and usedFor(it) or at(it.names, n), it.count and "Klick: +1, Rechtsklick: −1, Mausrad: +10" or "Anklicken, wenn du es hast"),
        it.count and (n .. "/" .. it.max) or "")
    else
      put(SLOT[i], "s" .. i, "leer", "", "")
    end
  end
  if KARTE then
    local frei, offen, je = 0, 0, {}
    for i in ipairs(FILTER) do je[i] = { 0, 0 } end
    for p, o in pairs(ORTE) do
      local n = o.z and 0 or 1
      if o.m and n > 0 then local s = Tracker:FindObjectForCode("@" .. p); n = s and s.AvailableChestCount or 1 end
      if n > 0 then
        local j, w = je[o.f], n * (o.w or 1)
        offen = offen + 1
        if j then j[1] = j[1] + w end
        if regel(o.r) then
          frei = frei + 1
          if j then j[2] = j[2] + w end
        end
      end
    end
    for i, f in ipairs(FILTER) do
      local an = nur == i
      put(KNOPF[i], "f_" .. i, f.bild .. (an and "_j" or nur == 0 and "_x" or "_n"), (an and "Wieder alles zeigen\n" or "Nur zeigen: " .. f.name .. "\n") .. je[i][1] .. " noch offen, " .. je[i][2] .. " jetzt erreichbar", tostring(je[i][1]))
    end
    put(mapItem, "orte", "orte", frei .. " Fundorte sind jetzt erreichbar,\n" .. offen .. " insgesamt noch offen.", tostring(frei))
  end
  local rest = #list - SLOTS
  put(moreItem, "more", rest > 0 and "mehr" or "leer2", rest > 0 and "Weitere holbare Items:\nReiter „Alle Items“, goldener Rahmen" or "", rest > 0 and ("+" .. rest) or "")
  local text = live == "an" and "Was der Launcher nicht erkennt, klickst du an."
    or live == "warten" and "Sobald ein Spielstand da ist, hakt der Launcher selbst ab."
    or "Klick ein Item an, sobald du es hast."
  put(statusItem, "st", live == "an" and "st_an" or live == "warten" and "st_warten" or "st_aus",
    text .. "\nNeues Spiel begonnen? F5 leert den Tracker.", got .. "/" .. total)
end

-- Stand vom Launcher: "kürzel=3" gilt genau, "kürzel+1" gilt mindestens (Tauschgegenstände, die wieder verschwinden)
local function fromLauncher(text)
  for id, op, n in string.gmatch(text or "", "([%w_]+)([=+])(%d+)") do
    n = tonumber(n)
    if BY[id] and seen[id] ~= n then
      seen[id] = n
      if op == "=" or n > S[id] then set(id, n) end
    end
  end
end
local orteAlt
-- Fundorte, die der Launcher im Spielstand als erledigt erkennt: abhaken. Zurückgenommen wird nur, was er mit Minus meldet (kommt im Spiel wieder)
local function orteVomLauncher(text)
  if not KARTE or not text or text == orteAlt then return end
  orteAlt = text
  for weg, nr in string.gmatch(text, "(%-?)(%d+)") do
    local p = NUMMER[tonumber(nr)]
    if weg == "-" then
      if p and ORTE[p].z ~= false and not ORTE[p].m then ORTE[p].z = true; haken(p, false); dirty = true end
    elseif p and not ORTE[p].z and not ORTE[p].m then haken(p, true); dirty = true end -- m: folgt schon der Zahl des Items
  end
end
-- Wo die Spielfigur ist: "Karte Spalte Zeile", nur "Karte" (Stelle unbekannt) oder "". Die Rasterpins haben die Regel "pm<Karte>,px<Spalte>,py<Zeile>" (src/trackerlage.js)
local POS, posAlt, posKarte = {}, nil, nil
local posItem = REITER and lua("pos", "")
if posItem then
  posItem.PotentialCodes = nil -- sonst fragt PopTracker nur nach dem Code "pos"
  posItem.CanProvideCodeFunc = function(_, c) return string.match(c, "^p[mxy]%d+$") ~= nil end
  posItem.ProvidesCodeFunc = function(_, c) return POS[string.sub(c, 2, 2)] == string.sub(c, 3) and 1 or 0 end
end
local function posVomLauncher(text)
  if not posItem or not text or text == posAlt then return end
  posAlt = text
  local m, x, y = string.match(text, "^(%d+) (%d+) (%d+)$")
  local karte = tonumber(m or string.match(text, "^%d+$"))
  POS = m and { m = m, x = x, y = y } or {}
  posItem:Set("pos", text) -- PopTracker prüft die Regeln neu
  if karte and karte ~= posKarte and REITER[karte] then -- neues Gebiet: passende Karte zeigen
    posKarte = karte
    for _, t in ipairs(REITER[karte]) do Tracker:UiHint("ActivateTab", t) end
  end
end
if AutoTracker and ScriptHost.AddVariableWatch then
  ScriptHost:AddVariableWatch("b2f", { "items", "live", "game", "orte", "pos" }, function(store)
    if store:ReadVariable("game") ~= GAME then return end -- ein zweites Launcher-Fenster mit einem anderen Spiel
    local l = store:ReadVariable("live")
    if l and l ~= live then live = l; dirty = true end
    fromLauncher(store:ReadVariable("items"))
    orteVomLauncher(store:ReadVariable("orte"))
    posVomLauncher(store:ReadVariable("pos"))
  end)
end

local function neu()
  if KARTE and pruefen then -- nach dem Start und nach dem Laden: welche Pins sind schon abgehakt?
    pruefen, undo = false, {}
    for p, o in pairs(ORTE) do
      local s = Tracker:FindObjectForCode("@" .. p)
      o.z = s and s.AvailableChestCount == 0 or false
      o.k = s and s.ChestCount - s.AvailableChestCount or 0
    end
    for _, it in ipairs(ITEMS) do stand[it.id] = 0 end -- alles, was man hat, noch einmal abhaken
  end
  if dirty then
    dirty = false
    abgleich()
    draw()
  end
end
ScriptHost:AddOnFrameHandler("b2f", function()
  if not dirty and not pruefen then return end
  -- PopTracker soll die Regeln erst neu rechnen, wenn alles geändert ist. BulkUpdate muss danach in jedem Fall wieder aus.
  Tracker.BulkUpdate = true
  local ok, err = pcall(neu)
  Tracker.BulkUpdate = false
  if not ok then print("Boat2Frendian: " .. tostring(err)) end
end)

if KARTE then
  Tracker:AddMaps("maps/maps.json")
  Tracker:AddLocations("locations/locations.json")
  ScriptHost:AddOnLocationSectionChangedHandler("b2f", ortGeklickt)
end
Tracker:AddLayouts("layouts/tracker.json")
draw()
