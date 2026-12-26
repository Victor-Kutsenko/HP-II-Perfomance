"""Generate one self-contained service worker per static build."""
import base64
import hashlib
import json
import os
import re
import shutil
from pathlib import Path

BLOCK = Path(__file__).resolve().parents[1] / "web/blocks/offline"


def resource_url(name, digest):
    if name == "index.html" or name.endswith("/index.html"):
        return name.removesuffix("index.html") or "./"
    if (name.endswith((".js", ".css", ".json")) and name != "sw.js"
            or name.startswith(("bottles/", "cocktail-photos/"))):
        return name + "?v=" + digest.hexdigest()[:16]
    return name


def worker(output):
    # Match the exact URLs built by build_assets, including photo versions.
    assets = {}
    for path in sorted(output.rglob("*")):
        if not path.is_file() or path.name in {"_headers", "sw.js", "revision.txt"}:
            continue
        name = path.relative_to(output).as_posix()
        digest = hashlib.sha256(path.read_bytes())
        assets[resource_url(name, digest)] = "sha256-" + base64.b64encode(digest.digest()).decode("ascii")

    source = (BLOCK / "sw.js.in").read_text(encoding="utf-8")
    release = json.loads((BLOCK.parents[2] / "package.json").read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", release):
        raise ValueError("Invalid version")
    source = source.replace("__RELEASE__", release)
    source = source.replace("__ASSETS__", json.dumps(assets, indent=2))
    version = hashlib.sha256(source.encode()).hexdigest()
    revision = os.environ.get("GITHUB_SHA") or version
    if not re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", revision):
        raise ValueError("Invalid build revision")
    return source.replace("__VERSION__", version), revision + "\n"


def generate(output):
    for filename in ("manifest.webmanifest", "icon-192.png", "icon-512.png"):
        shutil.copyfile(BLOCK / filename, output / filename)
    source, revision = worker(output)
    (output / "sw.js").write_text(source, encoding="utf-8")
    (output / "revision.txt").write_text(revision, encoding="utf-8")
