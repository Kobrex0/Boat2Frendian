# Verbindung zwischen dem Launcher und dem Skyward Sword Randomizer (MIT, github.com/ssrando/ssrando).
# Der Randomizer kann in der Kommandozeile zwar mischen, aber die ISO weder entpacken noch wieder zusammenbauen
# (das macht sonst nur sein Fenster). Das übernimmt hier dieselbe Bibliothek, die auch der Randomizer nutzt: disc-riider-py.
# Aufruf: python -I ss_glue.py   (Anfrage als JSON auf stdin)
#   {"cmd": "extract", "iso": ..., "dir": <Programmordner>, "dol": <SHA-1 der main.dol von US 1.00>}
#   {"cmd": "pack", "dir": <Programmordner>, "out": <neue ISO>}
import json
import os
import shutil
import sys

sys.stdout.reconfigure(encoding="utf-8")


def progress(text, start, span):
    last = [-1]

    def cb(value):
        now = int(start + span * min(max(float(value), 0.0), 100.0) / 100)
        if now != last[0]:
            last[0] = now
            print(f"@@P {now} {text}", flush=True)
    return cb


def has_dol(folder):
    return os.path.isfile(os.path.join(folder, "DATA", "sys", "main.dol"))


def extract(req):
    import disc_riider_py
    actual = os.path.join(req["dir"], "actual-extract")
    modified = os.path.join(req["dir"], "modified-extract")
    # Erst in einen Zwischenordner, damit nach einem Abbruch nichts Halbes liegen bleibt
    if not has_dol(actual):
        tmp = actual + ".neu"
        shutil.rmtree(tmp, ignore_errors=True)
        ex = disc_riider_py.WiiIsoExtractor(req["iso"])
        ex.prepare_extract_section("DATA")
        # Hinweis-Videos weglassen, Abspann behalten (genau wie im Randomizer)
        ex.remove_files_by_callback("DATA", lambda x: x.startswith("THP") and "Demo" not in x)
        if bytes(ex.get_dol_hash("DATA")).hex() != req["dol"]:
            raise RuntimeError("Das ist nicht die US-Version 1.00 von Skyward Sword (oder die ISO ist beschädigt). Der Randomizer braucht genau diese Version.")
        ex.extract_to(tmp, progress("Entpacke die ISO (nur beim ersten Mal) …", 0, 60))
        shutil.rmtree(actual, ignore_errors=True)
        os.rename(tmp, actual)
    if not has_dol(modified):
        tmp = modified + ".neu"
        shutil.rmtree(tmp, ignore_errors=True)
        total = sum(len(files) for _, _, files in os.walk(actual)) or 1
        done, cb = [0], progress("Lege die Arbeitskopie an (nur beim ersten Mal) …", 60, 40)

        def copy(src, dst):
            shutil.copy(src, dst)
            done[0] += 1
            cb(done[0] / total * 100)
        shutil.copytree(actual, tmp, copy_function=copy)
        shutil.rmtree(modified, ignore_errors=True)
        os.rename(tmp, modified)


def pack(req):
    import disc_riider_py
    tmp = req["out"] + ".neu"
    if os.path.exists(tmp):
        os.remove(tmp)
    disc_riider_py.rebuild_from_directory(os.path.join(req["dir"], "modified-extract"), tmp, progress("Baue die neue ISO …", 0, 100))
    os.replace(tmp, req["out"])


if __name__ == "__main__":
    try:
        request = json.loads(sys.stdin.read())
        {"extract": extract, "pack": pack}[request["cmd"]](request)
        print("@@OK", flush=True)
    except Exception as exc:  # Fehlermeldung an den Launcher
        print("@@ERR " + " ".join(str(exc).split()), flush=True)
        sys.exit(1)
