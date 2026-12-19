"""
Files & Media Service
=====================
Local file-system helpers used by the media, document and image modules:

* folder scanning for audio / video / image files
* lightweight, dependency-free audio tag reading (ID3v2, FLAC, Ogg Vorbis) incl. cover art
* sidecar discovery (.lrc lyrics, .srt/.vtt subtitles)
* document loading for the viewer (text, code, CSV, JSON, DOCX, HTML, PDF passthrough)
* image thumbnails + EXIF (Pillow)
* safe writes of text / data-URL payloads chosen through native save dialogs
"""

import os
import io
import re
import json
import base64
import struct
import hashlib
import zipfile
import logging
import datetime
from html import escape
from typing import Any, Dict, List, Optional

logger = logging.getLogger("FilesService")

AUDIO_EXT = {".mp3", ".flac", ".ogg", ".oga", ".opus", ".wav", ".m4a", ".aac", ".weba"}
VIDEO_EXT = {".mp4", ".webm", ".mkv", ".mov", ".m4v", ".ogv", ".avi"}
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp", ".svg", ".avif", ".tif", ".tiff", ".ico"}
TEXT_EXT = {
    ".txt", ".md", ".markdown", ".rst", ".log", ".ini", ".cfg", ".conf", ".toml", ".yaml", ".yml",
    ".py", ".js", ".ts", ".tsx", ".jsx", ".mjs", ".cjs", ".java", ".c", ".h", ".cpp", ".hpp", ".cc", ".cs",
    ".go", ".rs", ".rb", ".php", ".swift", ".kt", ".kts", ".scala", ".sh", ".bash", ".zsh", ".fish", ".ps1",
    ".sql", ".css", ".scss", ".less", ".xml", ".svg", ".lua", ".r", ".m", ".pl", ".dart", ".vue", ".svelte",
    ".dockerfile", ".gitignore", ".env.example", ".tex", ".bib", ".srt", ".vtt", ".lrc", ".gradle", ".makefile",
}
KIND_BY_EXT = {**{e: "audio" for e in AUDIO_EXT}, **{e: "video" for e in VIDEO_EXT}, **{e: "image" for e in IMAGE_EXT}}

MAX_TEXT_BYTES = 12 * 1024 * 1024
THUMB_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "thumbnails"))


def _canon(path: str) -> str:
    if path.startswith("file://"):
        from urllib.parse import unquote, urlparse
        path = unquote(urlparse(path).path)
    return os.path.realpath(os.path.abspath(os.path.expanduser(path)))


# =============================================================================
# Audio tag readers (no third-party deps)
# =============================================================================
class AudioTagReader:
    ID3_TEXT = {"TIT2": "title", "TPE1": "artist", "TALB": "album", "TCON": "genre", "TYER": "year",
                "TDRC": "year", "TRCK": "track", "TPE2": "album_artist", "TPOS": "disc", "TCOM": "composer",
                "TT2": "title", "TP1": "artist", "TAL": "album", "TCO": "genre", "TYE": "year", "TRK": "track"}

    @staticmethod
    def _decode(enc: int, data: bytes) -> str:
        try:
            if enc == 0:
                s = data.decode("latin-1")
            elif enc == 1:
                s = data.decode("utf-16")
            elif enc == 2:
                s = data.decode("utf-16-be")
            else:
                s = data.decode("utf-8")
        except Exception:
            s = data.decode("utf-8", "replace")
        return s.replace("\x00", " ").strip()

    @staticmethod
    def _syncsafe(b: bytes) -> int:
        return (b[0] << 21) | (b[1] << 14) | (b[2] << 7) | b[3]

    @classmethod
    def read_id3(cls, f) -> Dict[str, Any]:
        f.seek(0)
        head = f.read(10)
        if len(head) < 10 or head[:3] != b"ID3":
            return {}
        ver = head[3]
        flags = head[5]
        size = cls._syncsafe(head[6:10])
        body = f.read(size)
        if flags & 0x80 and ver < 4:  # unsynchronisation (whole tag)
            body = body.replace(b"\xff\x00", b"\xff")
        pos = 0
        if flags & 0x40:  # extended header
            ext = cls._syncsafe(body[0:4]) if ver == 4 else struct.unpack(">I", body[0:4])[0]
            pos = ext if ver == 4 else ext + 4
        tags: Dict[str, Any] = {}
        id_len, hdr_len = (3, 6) if ver == 2 else (4, 10)
        while pos + hdr_len <= len(body):
            fid = body[pos:pos + id_len]
            if not fid.strip(b"\x00") or not re.match(rb"^[A-Z0-9]+$", fid):
                break
            if ver == 2:
                fsize = int.from_bytes(body[pos + 3:pos + 6], "big")
            elif ver == 4:
                fsize = cls._syncsafe(body[pos + 4:pos + 8])
            else:
                fsize = struct.unpack(">I", body[pos + 4:pos + 8])[0]
            data = body[pos + hdr_len:pos + hdr_len + fsize]
            pos += hdr_len + fsize
            key = fid.decode("latin-1")
            if key in cls.ID3_TEXT and data:
                tags[cls.ID3_TEXT[key]] = cls._decode(data[0], data[1:])
            elif key in ("APIC", "PIC") and data and "cover" not in tags:
                try:
                    enc = data[0]
                    if key == "APIC":
                        mime_end = data.index(b"\x00", 1)
                        mime = data[1:mime_end].decode("latin-1") or "image/jpeg"
                        p = mime_end + 2
                    else:
                        fmt = data[1:4].decode("latin-1").lower()
                        mime = "image/png" if fmt == "png" else "image/jpeg"
                        p = 5
                    term = b"\x00\x00" if enc in (1, 2) else b"\x00"
                    end = data.index(term, p)
                    if enc in (1, 2) and (end - p) % 2:
                        end += 1
                    img = data[end + len(term):]
                    if img:
                        tags["cover"] = f"data:{mime};base64," + base64.b64encode(img).decode()
                except Exception:
                    pass
            elif key in ("USLT", "ULT") and data and "lyrics" not in tags:
                try:
                    enc = data[0]
                    rest = data[4:]
                    term = b"\x00\x00" if enc in (1, 2) else b"\x00"
                    idx = rest.index(term)
                    if enc in (1, 2) and idx % 2:
                        idx += 1
                    tags["lyrics"] = cls._decode(enc, rest[idx + len(term):])
                except Exception:
                    pass
        if "track" in tags:
            tags["track"] = tags["track"].split("/")[0]
        if "genre" in tags:
            tags["genre"] = re.sub(r"^\((\d+)\)", "", tags["genre"]).strip() or tags["genre"]
        return tags

    @staticmethod
    def _vorbis_comments(block: bytes) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        try:
            vlen = struct.unpack("<I", block[0:4])[0]
            p = 4 + vlen
            n = struct.unpack("<I", block[p:p + 4])[0]
            p += 4
            mapping = {"TITLE": "title", "ARTIST": "artist", "ALBUM": "album", "GENRE": "genre", "DATE": "year",
                       "TRACKNUMBER": "track", "ALBUMARTIST": "album_artist", "COMPOSER": "composer",
                       "LYRICS": "lyrics", "UNSYNCEDLYRICS": "lyrics"}
            for _ in range(min(n, 500)):
                ln = struct.unpack("<I", block[p:p + 4])[0]
                p += 4
                kv = block[p:p + ln].decode("utf-8", "replace")
                p += ln
                if "=" in kv:
                    k, v = kv.split("=", 1)
                    k = k.upper()
                    if k in mapping and mapping[k] not in out:
                        out[mapping[k]] = v
                    elif k == "METADATA_BLOCK_PICTURE" and "cover" not in out:
                        pic = base64.b64decode(v)
                        out.update(AudioTagReader._flac_picture(pic))
        except Exception:
            pass
        return out

    @staticmethod
    def _flac_picture(block: bytes) -> Dict[str, Any]:
        try:
            p = 4
            mlen = struct.unpack(">I", block[p:p + 4])[0]; p += 4
            mime = block[p:p + mlen].decode("latin-1"); p += mlen
            dlen = struct.unpack(">I", block[p:p + 4])[0]; p += 4 + dlen
            p += 16
            ilen = struct.unpack(">I", block[p:p + 4])[0]; p += 4
            return {"cover": f"data:{mime or 'image/jpeg'};base64," + base64.b64encode(block[p:p + ilen]).decode()}
        except Exception:
            return {}

    @classmethod
    def read_flac(cls, f) -> Dict[str, Any]:
        f.seek(0)
        if f.read(4) != b"fLaC":
            return {}
        tags: Dict[str, Any] = {}
        while True:
            hdr = f.read(4)
            if len(hdr) < 4:
                break
            last = hdr[0] & 0x80
            btype = hdr[0] & 0x7F
            blen = int.from_bytes(hdr[1:4], "big")
            block = f.read(blen)
            if btype == 0 and len(block) >= 18:
                sr = (block[10] << 12) | (block[11] << 4) | (block[12] >> 4)
                total = ((block[13] & 0x0F) << 32) | struct.unpack(">I", block[14:18])[0]
                if sr:
                    tags["duration"] = round(total / sr, 2)
                    tags["sample_rate"] = sr
            elif btype == 4:
                tags.update({k: v for k, v in cls._vorbis_comments(block).items() if k not in tags})
            elif btype == 6 and "cover" not in tags:
                tags.update(cls._flac_picture(block))
            if last:
                break
        return tags

    @classmethod
    def read_ogg(cls, f) -> Dict[str, Any]:
        f.seek(0)
        data = f.read(512 * 1024)
        for marker in (b"\x03vorbis", b"OpusTags"):
            i = data.find(marker)
            if i >= 0:
                return cls._vorbis_comments(data[i + len(marker):])
        return {}

    @classmethod
    def read(cls, path: str) -> Dict[str, Any]:
        ext = os.path.splitext(path)[1].lower()
        try:
            with open(path, "rb") as f:
                if ext == ".flac":
                    return cls.read_flac(f)
                if ext in (".ogg", ".oga", ".opus"):
                    return cls.read_ogg(f)
                return cls.read_id3(f)
        except Exception as e:
            logger.debug("tag read failed for %s: %s", path, e)
            return {}


# =============================================================================
# Document loading
# =============================================================================
class DocumentLoader:
    W_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

    @classmethod
    def docx_to_html(cls, path: str) -> Dict[str, Any]:
        import xml.etree.ElementTree as ET
        with zipfile.ZipFile(path) as z:
            xml = z.read("word/document.xml")
            props = {}
            try:
                core = ET.fromstring(z.read("docProps/core.xml"))
                for el in core:
                    tag = el.tag.split("}")[-1]
                    if el.text:
                        props[tag] = el.text
            except Exception:
                pass
        root = ET.fromstring(xml)
        body = root.find(f"{cls.W_NS}body")
        out: List[str] = []
        words = 0
        list_open = False

        def run_html(r) -> str:
            nonlocal words
            text = "".join((t.text or "") for t in r.iter(f"{cls.W_NS}t"))
            if r.find(f"{cls.W_NS}tab") is not None:
                text = "\t" + text
            if r.find(f"{cls.W_NS}br") is not None:
                text += "\n"
            if not text:
                return ""
            words += len(text.split())
            h = escape(text).replace("\n", "<br>")
            rpr = r.find(f"{cls.W_NS}rPr")
            if rpr is not None:
                if rpr.find(f"{cls.W_NS}b") is not None:
                    h = f"<strong>{h}</strong>"
                if rpr.find(f"{cls.W_NS}i") is not None:
                    h = f"<em>{h}</em>"
                if rpr.find(f"{cls.W_NS}u") is not None:
                    h = f"<u>{h}</u>"
                if rpr.find(f"{cls.W_NS}strike") is not None:
                    h = f"<s>{h}</s>"
            return h

        def para_html(p) -> str:
            nonlocal list_open
            ppr = p.find(f"{cls.W_NS}pPr")
            style = ""
            is_list = False
            if ppr is not None:
                ps = ppr.find(f"{cls.W_NS}pStyle")
                if ps is not None:
                    style = ps.get(f"{cls.W_NS}val", "")
                is_list = ppr.find(f"{cls.W_NS}numPr") is not None
            inner = "".join(run_html(r) for r in p.iter(f"{cls.W_NS}r"))
            m = re.match(r"(?i)heading\s*(\d)|title", style)
            prefix = ""
            if is_list and not list_open:
                prefix, list_open = "<ul>", True
            elif not is_list and list_open:
                prefix, list_open = "</ul>", False
            if is_list:
                return prefix + f"<li>{inner}</li>"
            if m:
                lvl = int(m.group(1)) if m.group(1) else 1
                return prefix + f"<h{min(lvl, 6)}>{inner}</h{min(lvl, 6)}>"
            if style.lower() in ("quote", "intensequote"):
                return prefix + f"<blockquote>{inner}</blockquote>"
            return prefix + (f"<p>{inner}</p>" if inner else "<p>&nbsp;</p>")

        for child in list(body) if body is not None else []:
            tag = child.tag.replace(cls.W_NS, "")
            if tag == "p":
                out.append(para_html(child))
            elif tag == "tbl":
                if list_open:
                    out.append("</ul>")
                    list_open = False
                rows = []
                for tr in child.iter(f"{cls.W_NS}tr"):
                    cells = []
                    for tc in tr.iter(f"{cls.W_NS}tc"):
                        cells.append("<td>" + "".join(para_html(p) for p in tc.iter(f"{cls.W_NS}p")) + "</td>")
                    rows.append("<tr>" + "".join(cells) + "</tr>")
                out.append("<table>" + "".join(rows) + "</table>")
        if list_open:
            out.append("</ul>")
        return {"html": "\n".join(out), "words": words, "properties": props}

    @staticmethod
    def pdf_info(path: str) -> Dict[str, Any]:
        info: Dict[str, Any] = {}
        try:
            import pypdf
            r = pypdf.PdfReader(path)
            info["pages"] = len(r.pages)
            meta = r.metadata or {}
            info["title"] = str(meta.get("/Title", "") or "")
            info["author"] = str(meta.get("/Author", "") or "")
            info["producer"] = str(meta.get("/Producer", "") or "")
            info["encrypted"] = bool(r.is_encrypted)
            outline = []

            def walk(items, depth=0):
                for it in items:
                    if isinstance(it, list):
                        walk(it, depth + 1)
                    else:
                        try:
                            outline.append({"title": str(it.title), "page": r.get_destination_page_number(it) + 1, "depth": depth})
                        except Exception:
                            pass
                    if len(outline) > 300:
                        return
            try:
                walk(r.outline)
            except Exception:
                pass
            info["outline"] = outline
        except Exception as e:
            info["error"] = str(e)
        return info

    @staticmethod
    def pdf_text(path: str, max_pages: int = 400) -> List[str]:
        try:
            import pypdf
            r = pypdf.PdfReader(path)
            return [(p.extract_text() or "") for p in r.pages[:max_pages]]
        except Exception as e:
            return [f"[text extraction failed: {e}]"]


class FilesService:
    # ------------------------------------------------------------------ text io
    def read_text(self, path: str, max_bytes: int = MAX_TEXT_BYTES) -> Dict[str, Any]:
        p = _canon(path)
        size = os.path.getsize(p)
        with open(p, "rb") as f:
            raw = f.read(max_bytes)
        text = None
        for enc in ("utf-8", "utf-16", "latin-1"):
            try:
                text = raw.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        return {"path": p, "name": os.path.basename(p), "size": size, "truncated": size > max_bytes,
                "text": text if text is not None else raw.decode("utf-8", "replace")}

    def write_text(self, path: str, content: str) -> Dict[str, Any]:
        p = _canon(path)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(content)
        return {"path": p, "size": os.path.getsize(p)}

    def write_data_url(self, path: str, data_url: str) -> Dict[str, Any]:
        p = _canon(path)
        m = re.match(r"^data:([^;,]*)(;base64)?,(.*)$", data_url, re.S)
        if not m:
            raise ValueError("not a data URL")
        payload = base64.b64decode(m.group(3)) if m.group(2) else m.group(3).encode()
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "wb") as f:
            f.write(payload)
        return {"path": p, "size": len(payload)}

    def stat(self, path: str) -> Dict[str, Any]:
        p = _canon(path)
        st = os.stat(p)
        ext = os.path.splitext(p)[1].lower()
        return {"path": p, "name": os.path.basename(p), "ext": ext, "size": st.st_size, "is_dir": os.path.isdir(p),
                "modified": datetime.datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"),
                "kind": KIND_BY_EXT.get(ext, "text" if ext in TEXT_EXT else "file")}

    # ------------------------------------------------------------------ scanning
    def list_media(self, folder: str, kind: str = "audio", recursive: bool = True, limit: int = 5000) -> List[Dict[str, Any]]:
        root = _canon(folder)
        if not os.path.isdir(root):
            return []
        exts = {"audio": AUDIO_EXT, "video": VIDEO_EXT, "image": IMAGE_EXT}.get(kind, AUDIO_EXT | VIDEO_EXT | IMAGE_EXT)
        out: List[Dict[str, Any]] = []
        walker = os.walk(root) if recursive else [(root, [], os.listdir(root))]
        for dirpath, dirnames, files in walker:
            dirnames[:] = [d for d in dirnames if not d.startswith(".")]
            for fn in sorted(files):
                ext = os.path.splitext(fn)[1].lower()
                if ext in exts and not fn.startswith("."):
                    fp = os.path.join(dirpath, fn)
                    try:
                        st = os.stat(fp)
                    except OSError:
                        continue
                    out.append({"path": fp, "name": fn, "ext": ext, "size": st.st_size, "folder": os.path.basename(dirpath),
                                "modified": datetime.datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds")})
                    if len(out) >= limit:
                        return out
        return out

    def read_audio_meta(self, path: str, include_cover: bool = True) -> Dict[str, Any]:
        p = _canon(path)
        tags = AudioTagReader.read(p)
        if not include_cover:
            tags.pop("cover", None)
        stem = os.path.splitext(os.path.basename(p))[0]
        if not tags.get("title"):
            m = re.match(r"^\s*(?:\d+[\s.\-_]+)?(.+?)\s+-\s+(.+)$", stem)
            if m and not tags.get("artist"):
                tags["artist"], tags["title"] = m.group(1).strip(), m.group(2).strip()
            else:
                tags["title"] = stem
        if "cover" not in tags and include_cover:
            folder = os.path.dirname(p)
            for name in ("cover.jpg", "folder.jpg", "cover.png", "front.jpg", "Cover.jpg", "Folder.jpg", "album.jpg"):
                cp = os.path.join(folder, name)
                if os.path.exists(cp):
                    tags["cover_path"] = cp
                    break
        tags["path"] = p
        return tags

    def find_sidecars(self, path: str) -> Dict[str, Any]:
        p = _canon(path)
        base = os.path.splitext(p)[0]
        folder = os.path.dirname(p)
        stem = os.path.basename(base)
        found: Dict[str, Any] = {"subtitles": [], "lyrics": None}
        try:
            for fn in os.listdir(folder):
                fl = fn.lower()
                if fl.startswith(stem.lower()) and fl.endswith((".srt", ".vtt", ".ass")):
                    fp = os.path.join(folder, fn)
                    found["subtitles"].append({"path": fp, "name": fn, "text": self.read_text(fp, 4 * 1024 * 1024)["text"]})
        except OSError:
            pass
        lrc = base + ".lrc"
        if os.path.exists(lrc):
            found["lyrics"] = self.read_text(lrc, 512 * 1024)["text"]
        return found

    # ------------------------------------------------------------------ documents
    def load_document(self, path: str) -> Dict[str, Any]:
        p = _canon(path)
        if not os.path.exists(p):
            raise FileNotFoundError(path)
        st = self.stat(p)
        ext = st["ext"]
        doc: Dict[str, Any] = {**st, "url": "file://" + p}
        if ext == ".pdf":
            doc["kind"] = "pdf"
            doc["info"] = DocumentLoader.pdf_info(p)
        elif ext == ".docx":
            doc["kind"] = "docx"
            doc.update(DocumentLoader.docx_to_html(p))
        elif ext in (".csv", ".tsv"):
            doc["kind"] = "table"
            doc["text"] = self.read_text(p)["text"]
            doc["delimiter"] = "\t" if ext == ".tsv" else ","
        elif ext in (".json", ".geojson", ".ipynb"):
            doc["kind"] = "json"
            doc["text"] = self.read_text(p)["text"]
        elif ext in (".md", ".markdown"):
            doc["kind"] = "markdown"
            doc["text"] = self.read_text(p)["text"]
        elif ext in (".html", ".htm"):
            doc["kind"] = "html"
            doc["text"] = self.read_text(p)["text"]
        elif ext in IMAGE_EXT:
            doc["kind"] = "image"
        elif ext in AUDIO_EXT:
            doc["kind"] = "audio"
        elif ext in VIDEO_EXT:
            doc["kind"] = "video"
        else:
            r = self.read_text(p)
            sample = r["text"][:4000]
            binary = "\x00" in sample
            doc["kind"] = "binary" if binary else "code"
            doc["text"] = "" if binary else r["text"]
            doc["truncated"] = r["truncated"]
        return doc

    def pdf_text(self, path: str) -> List[str]:
        return DocumentLoader.pdf_text(_canon(path))

    # ------------------------------------------------------------------ images
    def image_info(self, path: str) -> Dict[str, Any]:
        p = _canon(path)
        info = self.stat(p)
        try:
            from PIL import Image, ExifTags
            with Image.open(p) as im:
                info.update({"width": im.width, "height": im.height, "format": im.format, "mode": im.mode})
                exif = {}
                gps = {}
                try:
                    raw = im.getexif()
                    for k, v in raw.items():
                        name = ExifTags.TAGS.get(k, str(k))
                        if isinstance(v, bytes):
                            continue
                        exif[name] = str(v)[:200]
                    try:
                        sub = raw.get_ifd(0x8769)
                        for k, v in sub.items():
                            name = ExifTags.TAGS.get(k, str(k))
                            if not isinstance(v, bytes):
                                exif[name] = str(v)[:200]
                    except Exception:
                        pass
                    try:
                        g = raw.get_ifd(0x8825)
                        if g:
                            def dms(vals, ref):
                                d, m, s = [float(x) for x in vals]
                                val = d + m / 60 + s / 3600
                                return -val if ref in ("S", "W") else val
                            gps = {"lat": dms(g[2], g[1]), "lon": dms(g[4], g[3])}
                    except Exception:
                        pass
                except Exception:
                    pass
                info["exif"] = exif
                if gps:
                    info["gps"] = gps
        except Exception as e:
            info["error"] = str(e)
        return info

    def thumbnail(self, path: str, size: int = 360) -> str:
        """Returns a file path to a cached JPEG thumbnail (generated on first request)."""
        p = _canon(path)
        ext = os.path.splitext(p)[1].lower()
        if ext in (".svg", ".gif", ".ico"):
            return p
        st = os.stat(p)
        key = hashlib.sha1(f"{p}|{st.st_mtime}|{st.st_size}|{size}".encode()).hexdigest()
        os.makedirs(THUMB_DIR, exist_ok=True)
        out = os.path.join(THUMB_DIR, key + ".jpg")
        if os.path.exists(out):
            return out
        try:
            from PIL import Image, ImageOps
            with Image.open(p) as im:
                im = ImageOps.exif_transpose(im)
                im.thumbnail((size, size))
                if im.mode not in ("RGB", "L"):
                    bg = Image.new("RGB", im.size, (20, 20, 24))
                    im = im.convert("RGBA")
                    bg.paste(im, mask=im.split()[-1])
                    im = bg
                im.save(out, "JPEG", quality=82, optimize=True)
            return out
        except Exception as e:
            logger.debug("thumbnail failed for %s: %s", p, e)
            return p


files_service = FilesService()
