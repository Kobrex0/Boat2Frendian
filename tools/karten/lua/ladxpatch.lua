-- Das Paket benutzt Orte, die erst eine spätere Datei anlegt: Platzhalter anlegen und beim Anlegen weiterverwenden
local pre = [[
Ladx_location.add_two_ways = Ladx_location.connect_two_ways
Ladx_location.add_one_way = Ladx_location.connect_one_way
do local ph = {}
setmetatable(_G, { __index = function(_, k) if type(k) == "string" and k:match("^[a-z][%w_]*$") and debug.getinfo(2, "S").source:match("overworld") or k == "graveyard" then ph[k] = ph[k] or Ladx_location.new() return ph[k] end end,
  __newindex = function(t, k, v) local p = ph[k]; if p and type(v) == "table" and v.exits then for n, x in pairs(named_locations) do if x == v then named_locations[n] = p end end for _, e in ipairs(v.exits) do p.exits[#p.exits + 1] = e end v = p end rawset(t, k, v) end })
end
]]
return function(p, s)
  s = s:gsub('%.connect_two_ways%("[^"]*", ', ":connect_two_ways("):gsub("function Ladx_location:connect_two_ways%(exit, rule%)", "%0 if type(self) == 'string' then return end if type(exit) == 'string' then exit = Ladx_location.new(exit) end")
  s = s:gsub("entrance_door_stuck%(name, exit, rule1, rule2%)", "%0 if type(exit) ~= 'table' then return end")
  s = s:gsub("Location%(%)%.add%(", "Ladx_location.new("):gsub("([=%(,]%s*)Location%(", "%1Ladx_location.new(")
  if p:match("logic/location$") then s = s .. "\n" .. pre end
  return s
end
