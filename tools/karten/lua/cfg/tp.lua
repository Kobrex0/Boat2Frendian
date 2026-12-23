local set = { smhowlingstone = 1, lhhowlingstone = 1, dmhowlingstone = 1, nfwhowlingstone = 1, hvhowlingstone = 1, uzrhowlingstone = 1, hcopen = 0, hcbknone = 0, ptopen = 3, opendooroftimeon = 1, gmscon = 0, hcscon = 0, gmopen = 2, skiplakebedentranceon = 1, skiparbitersentranceon = 1, skipsnowpeakentranceon = 1, skipcityintheskyentranceon = 1, faronwoodsopen = 1, openmapon = 0, skipbridgedonationon = 0, transformanywhereon = 1, ttnone = 3, skipprologueon = 1, skipmdhon = 1, tutorialenabled = 0, glitcheson = 1, bkvanilla = 1, skvanilla = 1,
  youthsscent = 1, iliascent = 1, poescent = 1, medicinescent = 1, faronvesseloflight = 1, eldinvesseloflight = 1, lanayruvesseloflight = 1, faronwoodskey = 1, gatekey = 1, corokey = 1, bckey = 1, foresttemplesmallkey = 4, bigkeyft = 1, gmsmallkey = 3, gmbigkey = 3, lakebedtemplesmallkey = 3, ltbigkey = 1, agsmallkey = 5, agbigkey = 1, srsmallkey = 4, bedroomkey = 1, ordonpumpkin = 1, cheese = 1, ttsmallkey = 3, ttbigkey = 1, cssmallkey = 1, csbigkey = 1, ptsmallkey = 7, ptbigkey = 1, hcsmallkey = 3, hcbigkey = 1, poesoul = 60, bugamount = 24, horsecall_ = nil }
for i = 0, 23 do set["bug" .. i] = 1 end
return { pack = "Kizugaya_TPRAP_poptracker", variant = "standard", cap = 8, set = set, frames = 12, skip = function(id) return id:match("^Tutorial") end,
  patch = function(p, s)
    s = s:gsub("Graph%.debugVerbose = true", "Graph.debugVerbose = false"):gsub("ENABLE_DEBUG_LOG = true", "ENABLE_DEBUG_LOG = false"):gsub("if not exclude then", "if true then")
    if p:match("graph%.lua$") then s = s:gsub("\nlocal function startCompute", [[

function Graph:reachable(m, node)
  m[self.spawn] = 6
  if not MEMO then MEMO = {}; for k, f in pairs(_G) do if type(f) == "function" then local i = debug.getinfo(f, "Su"); if i.source:match("control%%.lua") and i.nparams == 0 and not i.isvararg then _G[k] = function() local r = MEMO[k]; if r == nil then r = f(); MEMO[k] = r == nil and false or r end return r end end end end end
  local E = self.list; if not E then E = {}; for _, e in pairs(self.edges) do E[#E + 1] = e end self.list = E end
  local run = true
  while run do run = false; for k in pairs(MEMO) do MEMO[k] = nil end
    for _, e in ipairs(E) do if m[e.from] == 6 and m[e.to] ~= 6 and e.rules then local r = e.rules; local ok = not r[1] or not r[1][1]; if not ok then local v = r[1][1](); ok = v == true or type(v) == "number" and v > 0 end if ok then m[e.to] = 6; run = true end end end
  end
  return m[node] or 0, true
end

local function startCompute]], 1) end
    return s
  end,
  items = { { "rod", function(n) P_.r = n; P_.put("fishingrod", n == 0 and 0 or n + (P_.e or 0)) end }, { "sword", { "woodensword", "ordonsword", "mastersword", "lightmastersword" } }, { "shield", { "ordonshield", "hylianshield" } }, { "zarmor", "zoraarmor" }, { "marmor", "magicarmor" }, { "boots", "ironboots" }, { "slingshot", "slingshot" }, { "lantern", "lantern" }, { "galeboom", "galeboomerang" }, { "bow", { "bow", "mediumquiver", "largequiver" }, lv = { 1 } }, { "hawkeye", "hawkeye" }, { "bombs", "bombbag+waterbomb" }, { "clawshot", { "clawshot", "doubleclawshot" } }, { "spinner", "spinner" }, { "ballchain", "ballandchain" }, { "dominion", { "dominionrod", "powereddominionrod" } }, { "crystal", "shadowcrystal" }, { "flute", "horsecall" }, { "bottle", "bottle" }, { "memo", "aurumemo+asheisketch" }, { "letter", "renadosletter+invoice+woodenstatue+iliascharm" }, { "earring", function(n) P_.e = n; P_.put("reekfishscent", n); P_.put("fishingrod", (P_.r or 0) == 0 and 0 or P_.r + n) end }, { "skybook", function(n) P_.sb = n; P_.put("skybook", math.min(7, n + (P_.sc or 0))) end }, { "skychars", function(n) P_.sc = n; P_.put("skybook", math.min(7, n + (P_.sb or 0))) end, lv = { 6 } },
    { "forest1", "fusedshadow+completedft" }, { "fire2", "completedgm" }, { "water3", "completedlt" }, { "mirror", function(n) P_.put("mirrorshard", n) for i, c in ipairs { "completedag", "completedsr", "completedtt", "completedcs" } do P_.put(c, n >= i and 1 or 0) end end, lv = { 1, 2, 3, 4 } }, { "wallet", function(n) P_.put("wallet", n) end, lv = { 1, 2 } }, { "skills", "hiddenskill", lv = { 1, 2, 3, 4, 5, 6, 7 } }, { "sols", function() end } } }
