"""Assemble the isolated web tree or validate a checkout without the source server."""
import argparse
import filecmp
import json
import os
import re
import shutil
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit

from cinematic import build, read_manifests, sha

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "site"
TEXT = {".html", ".css", ".js", ".json", ".vtt", ".txt"}
SKILL_PATH = "media/class-skills/"
MOVED_STYLES = ("portal.css", "download.css")
TEASER_DIR = Path("media/teaser-3min")
TEASER_FILES = {
    "bellorn-official-teaser-3min.mp4": (77_437_942, "af0b47b24c3da440eb92a8c0d4e0ee6fffd03dcac9c20509b81b51e14b39d923"),
    "bellorn-official-teaser-3min.webm": (72_903_135, "5bd65a791d334c4f2d97f5e52107f1f9acc8212861045c44d8d7787a71303d6a"),
    "teaser-poster.jpg": (1_060_491, "085de333acdeb8a99925c6e6d47acc427893c1a33c6100ddc0837b12ed3e1154"),
    "teaser-thumbnail-16x9.png": (3_104_737, "46fad1bffe9943280e2e907d963a8db7a3937b46a7b7fd70a6d4f3dd2dce6af7"),
}
CSP = ("default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data: blob:; media-src 'self' blob: data:; "
       "connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
FAVICON = '<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Cpath fill=%22%23101615%22 d=%22M0 0h32v32H0z%22/%3E%3Cpath fill=%22%23e5c38b%22 d=%22m16 3 11 7-2 12-9 7-9-7-2-12z%22/%3E%3Cpath fill=%22%23213730%22 d=%22m16 8 6 4-1 8-5 4-5-4-1-8z%22/%3E%3C/svg%3E">'
POLICY = re.compile(r'<meta\s+http-equiv="Content-Security-Policy"[^>]*>', re.I)
STYLE_URL = re.compile(r'url\(\s*(["\']?)(.*?)\1\s*\)', re.I)


def prepare_text(path, text):
    text = text.replace("../class-skill-previews-v7/", SKILL_PATH)
    # Strip private build-machine directories from provenance, preserving filenames and credits.
    if path.name in {"audio-credits.json", "armor-data.js"}:
        text = re.sub(r'"/Users/[^"\r\n]+/([^/"\r\n]+)"', r'"\1"', text)
    if path.suffix == ".html":
        if path.name == "classes.html" or path.as_posix().endswith(SKILL_PATH + "index.html"):
            # Metadata-only playback cancels the 206 response mid-stream in desktop Chrome.
            text = text.replace('id="player" controls playsinline preload="metadata"',
                                'id="player" controls playsinline preload="auto"')
        for name in MOVED_STYLES:
            text = text.replace('href="assets/' + name + '"', 'href="' + name + '"')
        tag = '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">'
        if POLICY.search(text):
            text = POLICY.sub(tag, text)
        else:
            text = text.replace("<head>", "<head>" + tag, 1)
        if 'rel="icon"' not in text:
            text = text.replace("</head>", FAVICON + "</head>", 1)
        if path.as_posix().endswith(SKILL_PATH + "index.html"):
            text = text.replace("추추서버", "벨로른 연대기")
    if path.name in MOVED_STYLES and path.parent == Path("."):
        text = text.replace("../media/", "media/")
    return text


def verify_teaser(folder):
    if {p.name for p in folder.iterdir()} != TEASER_FILES.keys():
        raise ValueError("Unexpected teaser inventory")
    for name, (size, digest) in TEASER_FILES.items():
        asset = folder / name
        if asset.is_symlink() or not asset.is_file() or asset.stat().st_size != size or sha(asset) != digest:
            raise ValueError(f"Teaser differs from the approved file: {name}")


def install_tree(source, stage, prefix, excluded=()):
    for current, dirs, files in os.walk(source, followlinks=True):
        folder = Path(current)
        rel = folder.relative_to(source)
        dirs[:] = [d for d in dirs if not d.startswith(".") and d not in {"tools", "__pycache__"}
                   and rel / d not in excluded]
        for name in files:
            if name.startswith(".") or name.endswith((".py", ".cjs", ".sh", ".pyc")):
                continue
            original = folder / name
            relative = prefix / rel / name
            if relative.parent == Path("assets") and name in MOVED_STYLES:
                relative = Path(name)
            target = stage / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            if target.exists():
                raise ValueError(f"Output collision: {relative}")
            if original.suffix in TEXT:
                target.write_text(prepare_text(relative, original.read_text()))
            else:
                shutil.copyfile(original, target)


class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls = []
        self.csp = None

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        self.urls.extend(values[key] for key in ("src", "href", "poster", "action")
                         if values.get(key))
        if tag == "meta" and values.get("http-equiv", "").lower() == "content-security-policy":
            self.csp = values.get("content")


def check_url(root, page, url):
    if url.startswith(("https://", "http://", "data:", "blob:", "#")):
        return
    parts = urlsplit(url)
    if parts.scheme or parts.netloc or parts.path.startswith("/") or "\\" in parts.path:
        raise ValueError(f"Non-portable URL in {page.relative_to(root)}: {url[:90]}")
    if parts.path and not (page.parent / unquote(parts.path)).is_file():
        raise FileNotFoundError(f"{page.relative_to(root)}: {url[:90]}")


def validate(site):
    pages = {"index", "classes", "weapons", "armor", "guide", "cp-calculator", "cosmetics",
             "furniture", "download", "world"}
    if not all((site / (name + ".html")).is_file() for name in pages) or not (site / ".nojekyll").is_file():
        raise ValueError("Incomplete public site")
    count = total = maximum = 0
    for file in site.rglob("*"):
        if file.is_symlink() or (file.name.startswith(".") and file.name != ".nojekyll"):
            raise ValueError(f"Unexpected hidden file or symlink: {file}")
        if not file.is_file():
            continue
        if "tools" in file.relative_to(site).parts or file.suffix in {".py", ".pyc", ".sh", ".cjs"}:
            raise ValueError(f"Development file in public artifact: {file}")
        size = file.stat().st_size
        total += size
        maximum = max(maximum, size)
        count += 1
        is_teaser = file.parent == site / TEASER_DIR and file.name in TEASER_FILES
        if size >= (100_000_000 if is_teaser else 50_000_000) or file.stat().st_nlink != 1:
            raise ValueError(f"File too large or has a shared inode: {file}")
        if file.suffix not in TEXT:
            continue
        text = file.read_text()
        if re.search(r"""(?:["'`(=])/(?:media/|assets/|data/|[A-Za-z-]+\.html\b)""", text):
            raise ValueError(f"Origin-root URL in {file.relative_to(site)}")
        if "../" in text or "/Users/" in text:
            raise ValueError(f"Unresolved parent or local path: {file.relative_to(site)}")
        if file.suffix == ".html":
            refs = References()
            refs.feed(text)
            if refs.csp != CSP:
                raise ValueError(f"Missing HTTPS content policy: {file}")
            for url in refs.urls:
                check_url(site, file, url)
        elif file.suffix == ".css":
            for _, url in STYLE_URL.findall(text):
                check_url(site, file, url)
    verify_teaser(site / TEASER_DIR)
    folder = site / "media/cinematic"
    info, _, _, _ = read_manifests(folder)
    rows = info["files"]
    if {p.name for p in folder.iterdir()} != {r["relativePath"] for r in rows} | {"cinematic-manifest.json","cinematic-manifest.js"}:
        raise ValueError("Cinematic inventory differs from the manifests")
    for row in rows:
        path = folder / row["relativePath"]
        if path.stat().st_size != row["bytes"] or sha(path) != row["sha256"]:
            raise ValueError(f"Streaming manifest mismatch: {path.name}")
    tracked = subprocess.check_output(["git", "-C", str(ROOT), "ls-files", "-z"])
    ancillary = {ROOT / os.fsdecode(item) for item in tracked.split(bytes([0])) if item}
    ancillary.update(p for name in ("scripts", ".github") for p in (ROOT / name).rglob("*")
                     if p.is_file() and "__pycache__" not in p.parts)
    ancillary.update([ROOT / "README.md", ROOT / ".gitignore"])
    repository_bytes = total + sum(p.stat().st_size for p in ancillary
                                   if not p.is_relative_to(PUBLIC) and p.is_file())
    if repository_bytes >= 600_000_000:
        raise ValueError("Repository content exceeds the 600 MB budget")
    print(f"{count} files, {total:,} bytes, largest {maximum:,} bytes; "
          f"{len(rows)} cinematic assets and {len(TEASER_FILES)} teaser files verified", flush=True)


def install_verified(stage, backup):
    if not PUBLIC.exists():
        stage.rename(PUBLIC)
        return
    if PUBLIC.is_symlink() or any(p.is_symlink() for p in PUBLIC.rglob("*")):
        raise ValueError("Unexpected symlink inside the existing release")
    current = {p.relative_to(PUBLIC) for p in PUBLIC.rglob("*") if p.is_file()}
    incoming = {p.relative_to(stage) for p in stage.rglob("*") if p.is_file()}
    changed = {name for name in current & incoming
               if not filecmp.cmp(PUBLIC / name, stage / name, shallow=False)}
    saved, installed = [], []
    try:
        for name in sorted((current - incoming) | changed):
            destination = backup / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            (PUBLIC / name).rename(destination)
            saved.append(name)
        for directory in sorted((p for p in PUBLIC.rglob("*") if p.is_dir()),
                                key=lambda p: len(p.parts), reverse=True):
            if not (stage / directory.relative_to(PUBLIC)).is_dir() and not any(directory.iterdir()):
                directory.rmdir()
        for name in sorted((incoming - current) | changed):
            destination = PUBLIC / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            (stage / name).rename(destination)
            installed.append(name)
    except BaseException:
        for name in reversed(installed):
            (PUBLIC / name).unlink()
        for name in reversed(saved):
            destination = PUBLIC / name
            if destination.is_dir():
                destination.rmdir()
            destination.parent.mkdir(parents=True, exist_ok=True)
            (backup / name).rename(destination)
        raise


def synchronize(source):
    portal = source / "official-site"
    library = source / "class-skill-previews-v7"
    if not (portal / "index.html").is_file() or not (library / "previews.json").is_file():
        raise FileNotFoundError("Expected official-site and class-skill-previews-v7 under BELLORN_DIST")
    if ROOT.is_relative_to(source) or source.is_relative_to(ROOT):
        raise ValueError("Source and publishing repository must be separate")
    verify_teaser(portal / TEASER_DIR)
    cache = Path(os.environ.get("XDG_CACHE_HOME", Path.home() / ".cache")) / "bellorn-chronicles/encodes"
    with tempfile.TemporaryDirectory(prefix=".sync-", dir=ROOT) as work:
        stage = Path(work) / "site"
        stage.mkdir()
        install_tree(portal, stage, Path(), excluded=(Path("media/cinematic"), TEASER_DIR))
        (stage / TEASER_DIR).mkdir(parents=True, exist_ok=True)
        for name in TEASER_FILES:
            shutil.copyfile(portal / TEASER_DIR / name, stage / TEASER_DIR / name)
        install_tree(library, stage, Path(SKILL_PATH))
        encoded = build(portal / "media/cinematic", stage / "media/cinematic", cache)
        (stage / ".nojekyll").touch()
        validate(stage)
        install_verified(stage, Path(work) / "previous")
    print(f"New video encodes: {encoded}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--validate-only", action="store_true")
    args = parser.parse_args()
    if args.validate_only:
        validate(PUBLIC)
    else:
        import fcntl
        lock_path = subprocess.check_output(["git", "-C", str(ROOT), "rev-parse", "--absolute-git-dir"], text=True).strip()
        with (Path(lock_path) / "bellorn-sync.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            default = ROOT.parent / "MineCraft_Server/dist"
            synchronize(Path(os.environ.get("BELLORN_DIST", default)).resolve())
