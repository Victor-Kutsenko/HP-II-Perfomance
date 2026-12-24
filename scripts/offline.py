"""Generate one self-contained service worker per static build."""
import base64
import hashlib
import json
import os
import re
import shutil
from pathlib import Path

BLOCK = Path(__file__).resolve().parents[1] / "web/blocks/offline"


def generate(output):
    for filename in ("manifest.webmanifest", "icon-192.png", "icon-512.png"):
        shutil.copyfile(BLOCK / filename, output / filename)

    # Match the exact URLs built by build_assets, including photo versions.
    assets = {}
    for path in sorted(output.rglob("*")):
        if not path.is_file() or path.name in {"_headers", "sw.js", "revision.txt"}:
            continue
        name = path.relative_to(output).as_posix()
        digest = hashlib.sha256(path.read_bytes())
        if path.name == "index.html":
            name = name.removesuffix("index.html") or "./"
        elif path.suffix in {".js", ".css", ".json"} or name.startswith(("bottles/", "cocktail-photos/")):
            name += "?v=" + digest.hexdigest()[:16]
        assets[name] = "sha256-" + base64.b64encode(digest.digest()).decode("ascii")

    source = (BLOCK / "sw.js.in").read_text(encoding="utf-8")
    source = source.replace("__ASSETS__", json.dumps(assets, indent=2))
    version = hashlib.sha256(source.encode()).hexdigest()
    (output / "sw.js").write_text(source.replace("__VERSION__", version), encoding="utf-8")
    revision = os.environ.get("GITHUB_SHA") or version
    if not re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", revision):
        raise ValueError("Invalid build revision")
    (output / "revision.txt").write_text(revision + "\n", encoding="utf-8")
