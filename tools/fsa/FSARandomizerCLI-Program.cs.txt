// Kommandozeilen-Version des FSA Randomizers (MIT, EverydaySimpleDev) für den Zelda Launcher.
// Ablauf wie im Original-Programm: ISO öffnen, Item-Orte finden, mischen, neue ISO schreiben.
using System.Text.Json;
using FSARandomizer.Models;
using FSARandomizer.Services;

static class Cli
{
    static int Main(string[] args)
    {
        string? iso = null, outPath = null, settingsPath = null, spoiler = null; int? seed = null;
        for (int i = 0; i < args.Length - 1; i++)
        {
            switch (args[i])
            {
                case "--iso": iso = args[++i]; break;
                case "--out": outPath = args[++i]; break;
                case "--settings": settingsPath = args[++i]; break;
                case "--spoiler": spoiler = args[++i]; break;
                case "--seed": seed = int.Parse(args[++i]); break;
            }
        }
        if (iso == null || outPath == null) { Console.Error.WriteLine("Usage: --iso in.iso --out out.iso [--settings s.json] [--seed n] [--spoiler log.json]"); return 2; }
        if (string.Equals(Path.GetFullPath(iso), Path.GetFullPath(outPath), StringComparison.OrdinalIgnoreCase)) { Console.Error.WriteLine("Output equals input"); return 3; }
        try
        {
            var s = settingsPath != null
                ? JsonSerializer.Deserialize<RandomizerSettings>(File.ReadAllText(settingsPath), new JsonSerializerOptions { PropertyNameCaseInsensitive = true }) ?? new RandomizerSettings()
                : new RandomizerSettings();
            s.Seed = seed ?? (s.Seed > 0 ? s.Seed : new Random().Next(1, 999999));
            if (s.ShuffleLevelOrder && s.ShuffleStageOrder) s.ShuffleStageOrder = false;
            var progress = new Progress<string>(m => Console.WriteLine(m));
            var levels = new LevelService();
            var game = levels.OpenIso(iso, progress);
            var locations = levels.FindItemLocations(game);
            Console.WriteLine($"Loaded {game.Levels.Count} levels, {locations.Count} item checks.");
            var rando = new RandomizerService();
            rando.Randomize(locations, s);
            if (s.EnsureBeatable && s.ShuffleKeys)
            {
                var graph = new LevelGraphService();
                var baseline = graph.CheckAllLevels(game, locations, useOriginalIds: true).ToDictionary(r => r.LevelId, r => new HashSet<string>(r.Issues));
                int Fresh(List<ReachabilityReport> cur) => cur.Sum(r => r.Issues.Count(x => !(baseline.TryGetValue(r.LevelId, out var b) && b.Contains(x))));
                var rng = new Random(s.Seed); // fest aus dem Seed, damit im Rennen alle denselben Ersatz-Seed bekommen
                int bad = Fresh(graph.CheckAllLevels(game, locations));
                for (int a = 1; a < 20 && bad > 0; a++)
                {
                    foreach (var l in locations) l.RandomizedItemId = l.OriginalItemId;
                    s.Seed = rng.Next(1, 999999);
                    rando.Randomize(locations, s);
                    bad = Fresh(graph.CheckAllLevels(game, locations));
                }
                if (bad > 0) Console.WriteLine("Warning: key cycle remains");
            }
            if (s.RandomizeEnemies) Console.WriteLine($"{new EnemyRandomizerService().Randomize(game, s.Seed)} enemies swapped");
            if (spoiler != null) rando.ExportSpoilerLog(rando.BuildSpoilerLog(locations, s), spoiler);
            int[]? perm = s.StagePlacements != null ? DolPatcherService.PlacementsToPermutation(s.StagePlacements)
                : s.ShuffleLevelOrder ? DolPatcherService.BuildWorldPermutation(s.Seed)
                : s.ShuffleStageOrder ? DolPatcherService.BuildStagePermutation(s.Seed) : null;
            var patches = s.SkipIntro ? new[] { FSARandomizer.Archive.DolPatcher.SkipIntro } : Array.Empty<FSARandomizer.Archive.DolPatch>();
            levels.ApplyItemLocations(game, locations);
            levels.ExportIso(game, outPath, perm, patches, progress);
            Console.WriteLine($"SEED {s.Seed}");
            Console.WriteLine("Successfully Generated");
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine("Error: " + ex.Message);
            try { if (File.Exists(outPath)) File.Delete(outPath); } catch { }
            return 1;
        }
    }
}
