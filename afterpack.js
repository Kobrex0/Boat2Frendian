// Setzt das Triforce-Icon in die .exe (ohne Wine, mit resedit)
const fs = require("fs"), path = require("path");
exports.default = async function (ctx) {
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
