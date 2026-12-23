HIER = arg[0]:match("^(.*/)") or "./"; PACKS = assert(os.getenv("PACKS"), "PACKS fehlt") .. "/"; OUT = assert(os.getenv("OUT"), "OUT fehlt") .. "/"
-- Zu jedem Spiel: geladene Karten- und Fundortdateien
local P = dofile(HIER .. "pop.lua")
local g = dofile(HIER .. "games.lua")[arg[1]]; P.patch = g[3]
local real = io.open; local L = {}
io.open = function(p, m) local f = real(p, m); if f and p:match("%.jsonc?$") then L[#L + 1] = p:sub(#(PACKS .. g[1] .. "/") + 1) end return f end
pcall(function() P.open(PACKS .. g[1], g[2]) end)
for _, f in ipairs(L) do local t = real(PACKS .. g[1] .. "/" .. f):read("a"); if t:match('"location_size"') and t:match('"img"%s*:') and not t:match('"map_locations"') then io.write("K\t", f, "\n") end end
for _, m in ipairs(P.maps) do io.write("M\t", tostring(m.name), "\t", tostring(m.img), "\t", tostring(m.location_size), "\t", tostring(m.location_border_thickness), "\t", tostring(m.location_shape), "\n") end
local s = {}; for _, l in ipairs(P.locs) do if l.j.__file and not s[l.j.__file] then s[l.j.__file] = 1; io.write("L\t", l.j.__file, "\n") end end
