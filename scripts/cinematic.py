"""Build the streaming renditions and re-index both manifest formats."""
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def checked_file(folder, name):
    if Path(name).name != name or not name:
        raise ValueError(f"Unexpected cinematic filename: {name}")
    return folder / name


def video_args(ext):
    shared = ["-map", "0:v:0", "-map", "0:a:0", "-map_metadata", "-1", "-vf",
              "scale=1280:720:flags=lanczos,setsar=1,fps=30", "-pix_fmt", "yuv420p",
              "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
              "-threads", "4", "-g", "60", "-ar", "48000", "-ac", "2"]
    if ext == ".mp4":
        return shared + ["-c:v", "libx264", "-preset", "medium", "-crf", "21",
                         "-maxrate", "3200k", "-bufsize", "4800k", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "128k"]
    return shared + ["-c:v", "libvpx-vp9", "-crf", "32", "-b:v", "1900k", "-maxrate", "2300k", "-bufsize", "3200k",
                     "-row-mt", "1", "-cpu-used", "4", "-c:a", "libopus", "-b:a", "96k"]


def encode_cached(source, target, cache, source_hash):
    args = video_args(source.suffix)
    key = hashlib.sha256(json.dumps([source_hash, args]).encode()).hexdigest()
    cached = cache / (key + source.suffix)
    checksum = cached.with_suffix(".sha256")
    if cached.is_file() and checksum.is_file() and sha(cached) == checksum.read_text().strip():
        shutil.copyfile(cached, target)
        return False
    with tempfile.TemporaryDirectory(dir=cache) as work:
        output = Path(work) / ("out" + source.suffix)
        subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-i",
                        str(source), *args, str(output)], check=True)
        record = Path(work) / "sha256"
        record.write_text(sha(output))
        output.replace(cached)
        record.replace(checksum)
    shutil.copyfile(cached, target)
    return True


def read_manifests(folder):
    info = json.loads((folder / "cinematic-manifest.json").read_text())
    js = (folder / "cinematic-manifest.js").read_text()
    prefix = "window.CINEMATIC = "
    if not js.startswith(prefix):
        raise ValueError("Unknown cinematic JS wrapper")
    data, end = json.JSONDecoder().raw_decode(js[len(prefix):])
    suffix = js[len(prefix) + end:]
    if info["files"] != data["fileIndex"]:
        raise ValueError("Cinematic input manifests disagree")
    return info, data, prefix, suffix


def build(source, target, cache):
    info, data, prefix, suffix = read_manifests(source)
    cache.mkdir(parents=True, exist_ok=True)
    target.mkdir(parents=True, exist_ok=True)
    def render(row):
        original = checked_file(source, row["relativePath"])
        output = target / original.name
        if original.stat().st_size != row["bytes"] or sha(original) != row["sha256"]:
            raise ValueError(f"Source differs from manifest: {original.name}")
        encoded = False
        if original.suffix in (".mp4", ".webm"):
            encoded = encode_cached(original, output, cache, row["sha256"])
        else:
            shutil.copyfile(original, output)
        return {**row, "bytes": output.stat().st_size, "sha256": sha(output)}, encoded
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(render, info["files"]))
    info["files"] = data["fileIndex"] = [row for row, _ in results]
    (target / "cinematic-manifest.json").write_text(json.dumps(info, ensure_ascii=False, indent=2) + "\n")
    (target / "cinematic-manifest.js").write_text(prefix + json.dumps(data, ensure_ascii=False) + suffix)
    return sum(encoded for _, encoded in results)
