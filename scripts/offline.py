"""Generate one self-contained service worker per static build."""
import base64
import hashlib
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

BLOCK = Path(__file__).resolve().parents[1] / "web/blocks/offline"
SIZE = re.compile(r'(<span class="offline__size">)\d+,\d(</span>)')
VERSION = r"[0-9]+\.[0-9]+\.[0-9]+"
RELEASE_SUBJECT = re.compile(rf"v\.?\s*({VERSION})(?:\s+[-–—]\s+.*)?", re.I)


def resource_url(name, digest):
    if name == "index.html" or name.endswith("/index.html"):
        return name.removesuffix("index.html") or "./"
    if (name.endswith((".js", ".css", ".json")) and name != "sw.js"
            or name.startswith(("bottles/", "cocktail-photos/"))):
        return name + "?v=" + digest.hexdigest()[:16]
    return name


def cached_files(output):
    for path in sorted(output.rglob("*")):
        if path.is_file() and path.name not in {"_headers", "sw.js", "revision.txt"}:
            yield path


def write_size(output):
    # The label itself is cached. Recheck rounding if its byte length changes.
    paths = list(cached_files(output))
    pages = [path for path in paths if path.suffix == ".html"]
    total = sum(path.stat().st_size for path in paths)
    while True:
        size = f"{total / 1_000_000:.1f}".replace(".", ",")
        previous = total
        for path in pages:
            html = path.read_text(encoding="utf-8")
            updated = SIZE.sub(rf"\g<1>{size}\g<2>", html)
            if updated != html:
                total += len(updated) - len(html)  # Only ASCII digits change.
                path.write_text(updated, encoding="utf-8")
        if total == previous:
            return


def release_version(root=BLOCK.parents[2]):
    """Keep the last release on this branch across unnumbered commits."""
    if (root / ".git").exists():
        try:
            subjects = subprocess.check_output(
                ["git", "log", "--first-parent", "--format=%s"], cwd=root,
                encoding="utf-8", errors="replace", stderr=subprocess.DEVNULL)
        except (FileNotFoundError, subprocess.CalledProcessError):
            subjects = ""
        for subject in subjects.split("\n"):
            match = RELEASE_SUBJECT.fullmatch(subject.strip())
            if match:
                return match.group(1)

    return archive_version(root)


def archive_version(root):
    """Fallback used when the archive has no numbered Git commit."""
    release = json.loads((root / "package.json").read_text(encoding="utf-8")).get("version")
    if not isinstance(release, str) or not re.fullmatch(VERSION, release):
        raise ValueError("package.json — ожидается версия X.Y.Z")
    return release


def worker(output, release=None):
    # Match the exact URLs built by build_assets, including photo versions.
    assets = {}
    for path in cached_files(output):
        name = path.relative_to(output).as_posix()
        digest = hashlib.sha256(path.read_bytes())
        assets[resource_url(name, digest)] = "sha256-" + base64.b64encode(digest.digest()).decode("ascii")

    source = (BLOCK / "sw.js.in").read_text(encoding="utf-8")
    source = source.replace("__RELEASE__", release if release is not None else release_version())
    source = source.replace("__ASSETS__", json.dumps(assets, indent=2))
    version = hashlib.sha256(source.encode()).hexdigest()
    revision = os.environ.get("GITHUB_SHA") or version
    if not re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", revision):
        raise ValueError("Invalid build revision")
    return source.replace("__VERSION__", version), revision + "\n"


def generate(output, release=None):
    for filename in ("manifest.webmanifest", "icon-192.png", "icon-512.png"):
        shutil.copyfile(BLOCK / filename, output / filename)
    write_size(output)
    source, revision = worker(output, release)
    (output / "sw.js").write_text(source, encoding="utf-8")
    (output / "revision.txt").write_text(revision, encoding="utf-8")
