// Setzt das Triforce-Icon in die .exe (ohne Wine, mit resedit)
// und packt die mitgelieferten Randomizer (TP, FSA: zusammen über 2000 kleine Dateien) in je eine .7z-Datei.
// So hat das Launcher-Zip nur noch gut 100 Dateien und ist beim Entpacken auf dem PC viel schneller fertig.
// Der Launcher entpackt die .7z erst, wenn jemand den Randomizer zum ersten Mal einrichtet (rando.js).
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
function packTools(appOutDir) {
  const z = require("7zip-bin").path7za; try { fs.chmodSync(z, 0o755); } catch (e) {}
  for (const t of ["tp", "fsa"]) {
    const dir = path.join(appOutDir, "resources", "tools", t), out = dir + ".7z"; if (!fs.existsSync(dir)) continue;
    fs.rmSync(out, { force: true });
    execFileSync(z, ["a", "-t7z", "-mx=7", "-bd", "-bso0", out, "."], { cwd: dir, stdio: "inherit" });
    fs.rmSync(dir, { recursive: true, force: true });
    console.log("  • Randomizer gepackt:", path.basename(out), Math.round(fs.statSync(out).size / 1048576 * 10) / 10 + " MB");
  }
}
exports.default = async function (ctx) {
  packTools(ctx.appOutDir);
  const ResEdit = await import("resedit");
  const exe = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + ".exe");
  const data = fs.readFileSync(exe);
  const pe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, "src", "icon.ico")));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) { vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: "Boat2Frendian (inoffiziell, nicht von Nintendo)", ProductName: "Boat2Frendian" }); vi.outputToResourceEntries(res.entries); }
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
  console.log("  • Icon gesetzt:", exe);
};
