"""Build the offline gallery from the read-only photo collection beside this repo."""

import base64
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from fractions import Fraction
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
import struct
import subprocess
from tempfile import NamedTemporaryFile, TemporaryDirectory


SITE = Path(__file__).resolve().parent.parent
SOURCE = SITE.parent
IMAGE = SITE / "img"
CACHE = IMAGE / ".build"
SRGB = Path("/System/Library/ColorSync/Profiles/sRGB Profile.icc")
COMPACT_SRGB = SITE / "tools/sRGB-v4.icc"
RECIPE = 5
CWEBP = "/opt/homebrew/bin/cwebp"
ICC_ID = b"ICC_PROFILE\0"
SCAN_END = re.compile(rb"\xff+[^\xff\x00\xd0-\xd7]")
SOF = set(range(0xC0, 0xD0)) - {0xC4, 0xC8, 0xCC}


def jpeg_segments(stream):
    if stream.read(2) != b"\xff\xd8":
        raise ValueError("Not a JPEG")
    while True:
        start = stream.tell()
        if stream.read(1) != b"\xff":
            raise ValueError("Invalid JPEG marker")
        code = stream.read(1)
        while code == b"\xff":
            code = stream.read(1)
        if not code:
            raise ValueError("Truncated JPEG marker")
        marker = code[0]
        if marker in (0x01, 0xD9) or 0xD0 <= marker <= 0xD7:
            yield marker, b"", start, stream.tell()
            if marker == 0xD9:
                return
            continue
        size = int.from_bytes(stream.read(2), "big") - 2
        payload = stream.read(max(0, size))
        if size < 0 or len(payload) != size:
            raise ValueError("Truncated JPEG segment")
        yield marker, payload, start, stream.tell()
        if marker == 0xDA:
            # Stuffed FF bytes and restart markers belong to the compressed scan.
            start = stream.tell()
            next_marker = SCAN_END.search(stream.read())
            if next_marker is None:
                raise ValueError("Unterminated JPEG scan")
            stream.seek(start + next_marker.start())


def tiff_exif(tiff):
    endian = {b"II": "<", b"MM": ">"}.get(tiff[:2])
    if endian is None or len(tiff) < 8:
        return {}

    def number(kind, offset):
        return struct.unpack_from(endian + kind, tiff, offset)[0]

    def directory(offset, tags):
        values = {}
        if offset < 8 or offset + 2 > len(tiff):
            return values
        for i in range(number("H", offset)):
            entry = offset + 2 + 12 * i
            if entry + 12 > len(tiff):
                break
            tag, kind, count = struct.unpack_from(endian + "HHI", tiff, entry)
            size = {2: 1, 3: 2, 4: 4, 5: 8}.get(kind, 0) * count
            if tag not in tags or not size:
                continue
            pos = entry + 8 if size <= 4 else number("I", entry + 8)
            if pos + size > len(tiff):
                continue
            if kind == 2:
                value = tiff[pos:pos + size].split(b"\0", 1)[0].decode("utf-8", "replace").strip()
            elif kind in (3, 4):
                value = number("H" if kind == 3 else "I", pos)
            else:
                numerator, denominator = struct.unpack_from(endian + "II", tiff, pos)
                value = Fraction(numerator, denominator) if denominator else None
            if value is not None and value != "":
                values[tag] = value
        return values

    if number("H", 2) != 42:
        return {}
    primary = directory(number("I", 4), {0x0110, 0x0112, 0x8769})
    exif_offset = primary.get(0x8769)
    if isinstance(exif_offset, int):
        primary.update(directory(exif_offset, {0xA434, 0x829D, 0x829A, 0x8827, 0x920A, 0x9003}))
    return primary


def read_exif(path):
    try:
        with path.open("rb") as stream:
            for marker, payload, _, _ in jpeg_segments(stream):
                if marker == 0xDA:
                    break
                if marker == 0xE1 and payload.startswith(b"Exif\0\0"):
                    return tiff_exif(payload[6:])
    except ValueError:
        pass
    return {}


def display_exif(exif):
    aperture, shutter = exif.get(0x829D), exif.get(0x829A)
    focal, iso = exif.get(0x920A), exif.get(0x8827)
    stamp = exif.get(0x9003)
    try:
        date = datetime.strptime(stamp[:10], "%Y:%m:%d").date().isoformat() if isinstance(stamp, str) else None
    except ValueError:
        date = None
    exposure = None
    if isinstance(shutter, (int, Fraction)) and shutter > 0:
        exposure = f"{float(shutter):g}s" if shutter >= 1 else f"1/{float(1 / shutter):g}"
    return {
        "cam": exif.get(0x0110) if isinstance(exif.get(0x0110), str) else None,
        "lens": exif.get(0xA434) if isinstance(exif.get(0xA434), str) else None,
        "f": f"f/{float(aperture):g}" if isinstance(aperture, (int, Fraction)) and aperture > 0 else None,
        "t": exposure,
        "iso": iso if isinstance(iso, int) and iso > 0 else None,
        "mm": round(focal) if isinstance(focal, (int, Fraction)) and focal > 0 else None,
        "date": date,
    }


def slug(stem):
    if re.fullmatch(r"[0-9a-f]{16,}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", stem, re.I):
        return stem[:8].lower()
    ascii_slug = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")
    if stem.isascii() and ascii_slug:
        return ascii_slug
    return hashlib.md5(stem.encode("utf-8")).hexdigest()[:8]


def read_picks():
    chapters = re.findall(r"\bid:\s*['\"]([a-z0-9-]+)['\"]", (SITE / "data/chapters.js").read_text(encoding="utf-8"))
    rows, used, covers = [], set(), Counter()
    for line in (SITE / "picks.tsv").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        relative, chapter, raw_tags = line.split("\t")
        path = SOURCE / relative
        if Path(relative).is_absolute() or not path.resolve().is_relative_to(SOURCE) or not path.is_file():
            raise ValueError(f"Missing or out-of-folder photo: {relative}")
        if chapter not in chapters:
            raise ValueError(f"Unknown chapter: {chapter}")
        tags = [tag.strip() for tag in raw_tags.split(",") if tag.strip()]
        covers[chapter] += "cover" in tags
        base = f"{chapter}-{slug(path.stem)}"
        photo_id = base
        if photo_id in used:
            base += "-" + hashlib.md5(relative.encode("utf-8")).hexdigest()[:8]
            photo_id = base
        suffix = 2
        while photo_id in used:
            photo_id = f"{base}-{suffix}"
            suffix += 1
        used.add(photo_id)
        rows.append((path, chapter, tags, photo_id))
    for chapter in chapters:
        if covers[chapter] != 1:
            raise ValueError(f"{chapter}: expected one cover, found {covers[chapter]}")
    return rows


def sips(*args):
    result = subprocess.run(["/usr/bin/sips", *map(str, args)], capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or result.stdout.strip())
    return result.stdout


def source_info(paths):
    unique = list(dict.fromkeys(paths))
    result = {}
    for start in range(0, len(unique), 48):
        batch = unique[start:start + 48]
        output = sips("-g", "pixelWidth", "-g", "pixelHeight", "-g", "orientation", *batch)
        found = re.findall(r"^(/.*)\n  pixelWidth: (\d+)\n  pixelHeight: (\d+)\n  orientation: (\d+|<nil>)$", output, re.M)
        info = {Path(path): (int(w), int(h), 1 if o == "<nil>" else int(o)) for path, w, h, o in found}
        for path in batch:
            if path not in info or min(info[path]) < 1 or info[path][2] > 8:
                raise ValueError(f"sips could not read size and orientation: {path}")
            result[path] = info[path]
        # Wide-gamut sources (e.g. iPhone "Apple Wide Color Sharing Profile") keep their own profile;
        # forcing them to sRGB clips saturated reds/greens. Browsers color-manage embedded ICC.
        profiles = dict(re.findall(r"^(/.*)\n  profile: (.*)$", sips("-g", "profile", *batch), re.M))
        for path in batch:
            prof = profiles.get(str(path), "")
            result[path] = (*result[path], bool(prof) and not prof.startswith("sRGB") and prof != "<nil>")
    return result


def icc_segment(path):
    profile = path.read_bytes()
    if profile[36:40] != b"acsp" or int.from_bytes(profile[:4], "big") != len(profile):
        raise ValueError(f"Invalid ICC profile: {path}")
    payload = ICC_ID + b"\x01\x01" + profile
    return struct.pack(">HH", 0xFFE2, len(payload) + 2) + payload


def clean_jpeg(path, profile=None):
    data = path.read_bytes()
    kept, cursor, size = [], 0, None
    for marker, payload, start, end in jpeg_segments(BytesIO(data)):
        if marker in (0xE1, 0xED) or (
            profile is not None and marker == 0xE2 and payload.startswith(ICC_ID)
        ):
            kept.append(data[cursor:start])
            cursor = end
        elif marker in SOF and size is None:
            # sips can omit APP2 on sRGB JPEGs. Write it before the first frame, after JFIF.
            if profile is not None:
                kept.extend((data[cursor:start], profile))
                cursor = start
            h, w = struct.unpack_from(">HH", payload, 1)
            size = (w, h)
        elif marker == 0xD9:
            kept.append(data[cursor:end])
    if size is None:
        raise ValueError(f"JPEG has no pixel size: {path.name}")
    return b"".join(kept), size


def upright(path, orientation, temp):
    if orientation == 1:
        return path
    operations = {
        2: [("-f", "horizontal")], 3: [("-r", "180")], 4: [("-f", "vertical")],
        5: [("-r", "90"), ("-f", "horizontal")], 6: [("-r", "90")],
        7: [("-r", "90"), ("-f", "vertical")], 8: [("-r", "270")],
    }
    # ImageIO can auto-orient on decode. Neutralize that on a working copy before applying the explicit transform.
    neutral = temp / "unoriented.jpg"
    neutral.write_bytes(clean_jpeg(path)[0])
    path = neutral
    for i, operation in enumerate(operations[orientation]):
        output = temp / f"upright-{i}.png"
        sips(*operation, "-s", "format", "png", path, "--out", output)
        path = output
    return path


def cached_record(path, signature, outputs, updated):
    try:
        if all(output.stat().st_mtime_ns > updated for output in outputs):
            record = json.loads(path.read_text(encoding="utf-8"))
            if record["signature"] == signature:
                return record
    except (FileNotFoundError, ValueError, KeyError, TypeError):
        pass
    return None


def build_photo(row, info, srgb, compact_srgb):
    path, chapter, tags, photo_id = row
    long, mid, thumb = (IMAGE / size / f"{photo_id}.webp" for size in ("l", "m", "s"))
    cache = CACHE / f"{photo_id}.json"
    stat = path.stat()
    source_key = hashlib.sha256(str(path.relative_to(SOURCE)).encode("utf-8")).hexdigest()
    signature = [RECIPE, source_key, stat.st_mtime_ns, stat.st_size]
    record = cached_record(cache, signature, (long, mid, thumb), stat.st_mtime_ns)
    reused = record is not None
    if not reused:
        w, h, orientation, wide = info
        exif = read_exif(path)
        # ImageIO can omit an orientation property exposed by the EXIF directory.
        if orientation == 1 and exif.get(0x0112) in range(2, 9):
            orientation = exif[0x0112]
        with TemporaryDirectory(dir=CACHE) as scratch:
            temp = Path(scratch)
            source = upright(path, orientation, temp)
            converted = []
            # sips resizes/colour-converts to a temporary PNG (no intermediate JPEG loss), cwebp encodes it.
            # 3840 is only fetched by the lightbox; 1920 = hero + big tiles; 960 = thumbs; 20 = LQIP (JPEG).
            for edge, quality, profile in ((3840, 88, srgb), (1920, 86, srgb), (960, 86, srgb), (20, 45, compact_srgb)):
                resize = ("-Z", edge) if max(w, h) > edge else ()
                keep = wide and edge > 20
                if edge == 20:
                    output = temp / f"{edge}.jpg"
                    sips("--matchTo", SRGB, "-s", "format", "jpeg", "-s", "formatOptions", quality, *resize, source, "--out", output)
                    clean, size = clean_jpeg(output, profile)
                    output.write_bytes(clean)
                    converted.append((output, size))
                    continue
                png = temp / f"{edge}.png"
                sips(*(() if keep else ("--matchTo", SRGB)), "-s", "format", "png", *resize, source, "--out", png)
                size = struct.unpack(">II", png.read_bytes()[16:24])
                output = temp / f"{edge}.webp"
                # keep = wide-gamut source: carry its ICC; otherwise no metadata at all (browsers assume sRGB).
                result = subprocess.run([CWEBP, "-quiet", "-q", str(quality), "-m", "6", "-sharp_yuv",
                                         "-metadata", "icc" if keep else "none", png, "-o", output],
                                        capture_output=True, text=True)
                if result.returncode:
                    raise RuntimeError(result.stderr.strip())
                png.unlink()
                converted.append((output, size))
            (large_file, (width, height)), (mid_file, _), (thumb_file, _), (mini_file, _) = converted
            lqip = "data:image/jpeg;base64," + base64.b64encode(mini_file.read_bytes()).decode("ascii")
            if len(lqip) >= 3000:
                raise ValueError(f"{photo_id}: LQIP exceeds 3000 characters")
            record = dict(signature=signature, w=width, h=height, lqip=lqip, exif=display_exif(exif))
            temp_cache = temp / "record.json"
            temp_cache.write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
            large_file.replace(long)
            mid_file.replace(mid)
            thumb_file.replace(thumb)
            temp_cache.replace(cache)
    return dict(id=photo_id, ch=chapter, tags=tags, w=record["w"], h=record["h"],
                src=long.relative_to(SITE).as_posix(), mid=mid.relative_to(SITE).as_posix(), thumb=thumb.relative_to(SITE).as_posix(),
                lqip=record["lqip"], exif=record["exif"]), reused


def main():
    rows = read_picks()
    info = source_info(row[0] for row in rows)
    srgb, compact_srgb = icc_segment(SRGB), icc_segment(COMPACT_SRGB)
    for directory in (IMAGE / "l", IMAGE / "m", IMAGE / "s", CACHE):
        directory.mkdir(parents=True, exist_ok=True)
    for stale in IMAGE.glob("[lms]/*.jpg"):
        stale.unlink()
    photos = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        work = pool.map(lambda row: build_photo(row, info[row[0]], srgb, compact_srgb), rows)
        for i, (photo, reused) in enumerate(work, 1):
            print(f"[{i:03}/{len(rows):03}] {photo['id']} {'cached' if reused else 'built'}", flush=True)
            photos.append(json.dumps(photo, ensure_ascii=False, separators=(",", ":")))
    manifest = SITE / "data/photos.js"
    content = "window.PHOTOS = [\n" + ",\n".join(photos) + "\n];\n"
    if not manifest.exists() or manifest.read_text(encoding="utf-8") != content:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=manifest.parent, delete=False) as temporary:
            temporary.write(content)
        Path(temporary.name).replace(manifest)


if __name__ == "__main__":
    main()
