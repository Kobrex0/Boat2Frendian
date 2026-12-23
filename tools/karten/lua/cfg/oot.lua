local keys = { forest_temple_small_key = 5, fire_temple_small_key = 8, water_temple_small_key = 6, spirit_temple_small_key = 5, shadow_temple_small_key = 5, bottom_of_the_well_small_key = 3, gerudo_training_ground_small_key = 9, ganons_castle_small_key = 2, gerudo_fortress_small_key = 4,
  forest_temple_boss_key = 1, fire_temple_boss_key = 1, water_temple_boss_key = 1, spirit_temple_boss_key = 1, shadow_temple_boss_key = 1, ganons_castle_boss_key = 1 }
local set = { setting_closed_forest = 0, setting_kakariko_gate = 0, setting_door_of_time = 0, setting_zoras_fountain = 0, setting_jabu_jabu = 0, setting_fortress_carpenters = 0, setting_rainbow_bridge = 0, setting_shuffle_skull_tokens = 3, setting_shuffle_kokiri_sword = 1, setting_shuffle_master_sword = 1, setting_shuffle_ocarinas = 1, setting_shuffle_gerudo_membership_card = 1,
  setting_skip_child_zelda = 0, setting_skip_ganons_trials = 0, setting_bombchu_drops = 0, setting_blue_fire_arrows = 0, setting_sunlight_arrows = 0, setting_skip_scarecrows_song = 0, setting_shuffle_scrubs = 1, setting_skip_epona_race = 0, setting_complete_mask_quest = 0, setting_shuffle_100_gs_reward = 1, setting_shuffle_adult_trade_items = 1, setting_shuffle_songs = 1, setting_sleeping_waterfall = 0, setting_big_poe_target_count = 10, setting_shuffle_weird_egg = 0, setting_shuffle_dungeon_rewards = 1 }
for k, n in pairs(keys) do set[k] = n end
local function lv(c) return function(n) P_.put(c, n) end end
-- Wer das Master-Schwert hat, hatte schon alles für das Zeitportal
local A = {}
local function oc()
  local m = A.ms or 0
  P_.put("master_sword", m); P_.put("song_of_time", math.max(m, A.sot or 0)); P_.put("progressive_ocarina", (m > 0 or (A.o2 or 0) > 0) and 2 or A.o1 or 0)
  for _, c in ipairs { "kokiris_emerald", "gorons_ruby", "zoras_sapphire" } do P_.put(c, m) end
end
return { pack = "Brian0255_ship-of-harkinian-ap-tracker", variant = "map_tracker_horizontal", starEach = true, cap = 14, tries = 1500, set = set,
  items = { { "ksword", "kokiri_sword" }, { "dekushield", "deku_shield" }, { "hyliashield", "hylian_shield" }, { "msword", function(n) A.ms = n; oc() end }, { "gtunic", "goron_tunic" }, { "ztunic", "zora_tunic" }, { "ironboots", "iron_boots" }, { "hoverboots", "hover_boots" }, { "mshield", "mirror_shield" },
    { "slingshot", "progressive_slingshot" }, { "bombs", "progressive_bomb_bag" }, { "boomerang", "boomerang" }, { "ocarina", function(n) A.o1 = n; oc() end }, { "ootime", function(n) A.o2 = n; oc() end },
    { "bow", "progressive_bow" }, { "hookshot", lv "progressive_hookshot", lv = { 1, 2 } }, { "hammer", "megaton_hammer" }, { "lens", "lens_of_truth" }, { "bombchu", "bombchus_20" }, { "beans", "magic_bean_pack" }, { "firearrow", "fire_arrow" }, { "icearrow", "ice_arrow" }, { "lightarrow", "light_arrow" }, { "din", "dins_fire" }, { "nayru", "nayrus_love" },
    { "magic", "progressive_magic_meter" }, { "strength", lv "strength_upgrade", lv = { 1, 2, 3 } }, { "scale", function(n) P_.put("progressive_scale", n + 1) end, lv = { 1, 2 } }, { "wallet", function(n) P_.put("progressive_wallet", n + 1) end, lv = { 1, 2 } }, { "agony", "stone_of_agony" }, { "bottle", function(n) P_.put("empty_bottle", n) end },
    { "zletter", "zeldas_letter" }, { "letter", "bottle_with_rutos_letter" }, { "gcard", "gerudo_membership_card" }, { "forestmed", "forest_medallion" }, { "firemed", "fire_medallion" }, { "watermed", "water_medallion" }, { "shadowmed", "shadow_medallion" }, { "spiritmed", "spirit_medallion" },
    { "lullaby", "zeldas_lullaby" }, { "epona", "eponas_song" }, { "saria", "sarias_song" }, { "sun", "suns_song" }, { "sot", function(n) A.sot = n; oc() end }, { "storms", "song_of_storms" }, { "minuet", "minuet_of_forest" }, { "bolero", "bolero_of_fire" }, { "serenade", "serenade_of_water" }, { "nocturne", "nocturne_of_shadow" }, { "requiem", "requiem_of_spirit" }, { "prelude", "prelude_of_light" }, { "scarecrow", "scarecrow" },
    { "skull", "gold_skulltula_token", lv = { 10, 20, 30, 40, 50, 100 } } } }
