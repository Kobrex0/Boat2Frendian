-- Boat2Frendian: Item-Tracker für die normalen Spiele. Diese Datei und daten.lua schreibt der Launcher (src/tracker.js).
-- Reiter „Jetzt holbar“: feste Kartenplätze s1..sN, die immer die nächsten holbaren Items zeigen.
-- Reiter „Alle Items“: ein Symbol je Item (Code a_<kürzel>), dort liegt auch der gespeicherte Stand.
ScriptHost:LoadScript("scripts/daten.lua") -- setzt GAME, ITEMS, SLOTS

local S, BY, GRID, SLOT = {}, {}, {}, {}
local undo, dirty, live = {}, true, "aus"
local shown = {}
local statusItem, undoItem, moreItem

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
  dirty = true
  return true
end
local function byHand(id, d)
  local old = S[id]
  if set(id, old + d) then
    undo[#undo + 1] = { id, old }
    if #undo > 200 then table.remove(undo, 1) end
  end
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
  g.LoadFunc = function(_, d) if type(d) == "table" and BY[d.id] and tonumber(d.n) then set(d.id, tonumber(d.n)) end return true end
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
  if u then set(u[1], u[2]) end
end
moreItem = lua("more", "")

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
local function hint(a, b) return cut(a, 72) .. (b ~= "" and "\n" .. cut(b, 72) or "") end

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
    put(GRID[it.id], "a_" .. it.id, it.id .. "_" .. look, name, it.max > 1 and (n .. "/" .. it.max) or "")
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
  local rest = #list - SLOTS
  put(moreItem, "more", rest > 0 and "mehr" or "leer2", rest > 0 and "Weitere holbare Items:\nReiter „Alle Items“, goldener Rahmen" or "", rest > 0 and ("+" .. rest) or "")
  local text = live == "an" and "Was der Launcher nicht erkennt, klickst du an."
    or live == "warten" and "Sobald ein Spielstand da ist, hakt der Launcher selbst ab."
    or "Klick ein Item an, sobald du es hast."
  put(statusItem, "st", live == "an" and "st_an" or live == "warten" and "st_warten" or "st_aus",
    text .. "\nNeues Spiel begonnen? F5 leert den Tracker.", got .. "/" .. total)
end

-- Stand vom Launcher: "kürzel=3" gilt genau, "kürzel+1" gilt mindestens (Tauschgegenstände, die wieder verschwinden)
local seen = {}
local function fromLauncher(text)
  for id, op, n in string.gmatch(text or "", "([%w_]+)([=+])(%d+)") do
    n = tonumber(n)
    if BY[id] and seen[id] ~= n then
      seen[id] = n
      if op == "=" or n > S[id] then set(id, n) end
    end
  end
end
if AutoTracker and ScriptHost.AddVariableWatch then
  ScriptHost:AddVariableWatch("b2f", { "items", "live", "game" }, function(store)
    if store:ReadVariable("game") ~= GAME then return end -- ein zweites Launcher-Fenster mit einem anderen Spiel
    local l = store:ReadVariable("live")
    if l and l ~= live then live = l; dirty = true end
    fromLauncher(store:ReadVariable("items"))
  end)
end

ScriptHost:AddOnFrameHandler("b2f", function()
  if dirty then dirty = false; draw() end
end)

Tracker:AddLayouts("layouts/tracker.json")
draw()
