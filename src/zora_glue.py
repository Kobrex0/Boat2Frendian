# Verbindung zwischen dem Zelda Launcher und ZORA (MIT, github.com/tetraly/zora).
# Aufruf: python -I zora_glue.py <zora-ordner>  (Anfrage als JSON auf stdin, Antwort als JSON auf stdout)
# Nutzt dieselben Funktionen wie die Webseite zora.gg (zora_web/api.py).
import json
import sys


def main() -> int:
    sys.path.insert(0, sys.argv[1])
    req = json.loads(sys.stdin.read() or "{}")
    from zora_web.api import flag_form, generate_rom, identify_rom
    cmd = req.get("cmd")
    if cmd == "meta":
        meta = flag_form.metadata()
        out = {k: meta[k] for k in ("fields", "zora", "presets", "defaultFlags", "version", "spoilerLevelField")}
        out["state"] = flag_form.form_state(meta["defaultFlags"], "")
    elif cmd == "state":
        out = flag_form.form_state(req.get("flags", ""), req.get("zora", ""))
    elif cmd == "change":
        out = flag_form.form_change(req["flags"], req["values"], req.get("zora", ""))
    elif cmd == "zchange":
        out = flag_form.zora_form_change(req["flags"], req["zvalues"])
    elif cmd == "gen":
        with open(req["rom"], "rb") as f:
            data = f.read()
        ident = identify_rom(data)
        seed = int(req.get("seed") or 0)
        if not seed:
            import random
            seed = random.randint(1, 2 ** 31 - 1)
        result = generate_rom(req["flags"], seed, data, zora_flag_string=req.get("zora", ""))
        with open(req["out"], "wb") as f:
            f.write(result.rom)
        out = {"ok": True, "file": req["out"], "seed": result.seed, "flags": result.flag_string,
               "zora": result.zora_flag_string, "code": list(result.code), "rom": ident}
    else:
        out = {"ok": False, "error": "unknown command"}
    sys.stdout.write("\n@@ZL@@" + json.dumps(out, default=str))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # Fehlermeldung an den Launcher
        sys.stdout.write("\n@@ZL@@" + json.dumps({"ok": False, "error": f"{type(exc).__name__}: {exc}"}))
        sys.exit(1)
