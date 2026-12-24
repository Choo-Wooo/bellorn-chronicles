"""Copy the approved cinematics without transcoding or regenerating manifests."""
import hashlib
import json
import shutil

# The original two manifests pin all 24 hero and highlight assets.
MANIFESTS = {
    "cinematic-manifest.js": (7_784, "adc9df01b865821f7a46c0fe008db324b61965cfdcb1bb6020f9641aad0e6493"),
    "cinematic-manifest.json": (7_755, "de9daa0cf5a806b5681089fbc58eb1124b51e12bd16dd61337cbf12147d7f476"),
}
TRAILER = {
    "bellorn-official-teaser-v3.mp4": (78_414_866, "766a88cd7c896aee88cfd727dcea08ba365d84990714a821b2b62efc035018fe"),
    "bellorn-official-teaser-v3.webm": (64_534_322, "e998b4d68924b6c8cdb55dafe4f43e91f417476eaf7f87d496501200afbfd3ad"),
    "teaser-poster.jpg": (814_910, "4d5cc28b81911389db4a22c6157e0418bf4f4fb1e6108ed27aefcebe780f631f"),
    "teaser-thumbnail-16x9.png": (2_221_459, "e8ba7a14c7341a081dc7cba0d0dcbc60301b60a6520dcf4e4f8e740148647f82"),
}


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verify(folder):
    def check(name, size, digest):
        path = folder / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size != size or sha(path) != digest:
            raise ValueError(f"Cinematic differs from the approved file: {name}")

    for name, (size, digest) in (MANIFESTS | TRAILER).items():
        check(name, size, digest)
    info = json.loads((folder / "cinematic-manifest.json").read_text())
    js = (folder / "cinematic-manifest.js").read_text()
    index, _ = json.JSONDecoder().raw_decode(js.removeprefix("window.CINEMATIC = "))
    if info["files"] != index["fileIndex"]:
        raise ValueError("Cinematic manifests disagree")
    names = set(MANIFESTS) | set(TRAILER)
    for row in info["files"]:
        check(row["relativePath"], row["bytes"], row["sha256"])
        names.add(row["relativePath"])
    if {p.name for p in folder.iterdir()} != names:
        raise ValueError("Unexpected cinematic inventory")
    return names


def build(source, target):
    names = verify(source)
    target.mkdir(parents=True, exist_ok=True)
    for name in names:
        shutil.copyfile(source / name, target / name)
