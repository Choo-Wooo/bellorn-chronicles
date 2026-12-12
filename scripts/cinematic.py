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
    "bellorn-official-teaser-v2.mp4": (75_070_094, "20091b5bcc1d093d135e09fff99e34584531f6d4d5e59fbe512820e4c71dd66e"),
    "bellorn-official-teaser-v2.webm": (74_287_157, "54f03adc3c9403e93fc4afa95db1850fb82fd9cf228fed8e4dae2be781ac88fd"),
    "teaser-poster.jpg": (453_009, "a8af19bcb76c63e55d19e352f4e1fbe3e70c57761e4944014e92b36fadc441b0"),
    "teaser-thumbnail-16x9.png": (1_993_190, "f1502959935f2409b5d183dfd51d3af7f9fb9d7a718026771762d67fef0f9ba9"),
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
