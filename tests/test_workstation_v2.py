"""
Tests for the v2 workstation backend: workspace store, files/media service,
privacy-browser filtering helpers, new bridge slots and schema migrations.
"""

import io
import json
import struct
import zipfile
import uuid

import pytest

from backend.bridge import backend_bridge
from backend.database_manager import db_manager
from backend.modules.workspace_service import workspace_service
from backend.modules.files_service import files_service, AudioTagReader, DocumentLoader
from backend.privacy_browser import _registrable, _matches_blocklist, TRACKER_DOMAINS


# --------------------------------------------------------------------------- workspace store
def test_kv_roundtrip_and_delete():
    key = f"test.kv.{uuid.uuid4().hex[:6]}"
    assert workspace_service.kv_set(key, json.dumps({"a": 1, "b": [1, 2]}))
    assert workspace_service.kv_get(key) == {"a": 1, "b": [1, 2]}
    assert workspace_service.kv_get_all()[key]["b"] == [1, 2]
    assert workspace_service.kv_delete(key)
    assert workspace_service.kv_get(key) is None


def test_kv_rejects_invalid_json():
    with pytest.raises(ValueError):
        workspace_service.kv_set("test.bad", "{not json")


def test_collections_put_list_update_delete():
    col = f"test.col.{uuid.uuid4().hex[:6]}"
    a = workspace_service.put_item(col, json.dumps({"name": "first", "order": 2}))
    b = workspace_service.put_item(col, json.dumps({"name": "second", "order": 1}))
    items = workspace_service.list_items(col)
    assert [i["name"] for i in items] == ["second", "first"]  # sorted by order
    a["name"] = "renamed"
    workspace_service.put_item(col, json.dumps(a))
    assert {i["name"] for i in workspace_service.list_items(col)} == {"renamed", "second"}
    assert workspace_service.delete_item(col, b["id"])
    assert len(workspace_service.list_items(col)) == 1
    assert workspace_service.clear_collection(col) == 1


def test_export_import_roundtrip():
    col = f"test.exp.{uuid.uuid4().hex[:6]}"
    workspace_service.put_item(col, json.dumps({"id": "x1", "v": 42}))
    dump = workspace_service.export_all()
    assert col in dump["collections"]
    workspace_service.clear_collection(col)
    res = workspace_service.import_all(json.dumps({"settings": {}, "collections": {col: dump["collections"][col]}}))
    assert res["items"] == 1
    assert workspace_service.list_items(col)[0]["v"] == 42
    workspace_service.clear_collection(col)


# --------------------------------------------------------------------------- files & media
def _id3_file(tmp_path):
    def frame(fid, payload):
        return fid.encode() + struct.pack(">I", len(payload)) + b"\x00\x00" + payload
    png = b"\x89PNG\r\n\x1a\nfakepng"
    frames = frame("TIT2", b"\x03Night Drive") + frame("TPE1", b"\x03Synth Artist") + frame("TALB", b"\x03Neon Album") \
        + frame("TRCK", b"\x033/12") + frame("APIC", b"\x00image/png\x00\x03cover\x00" + png)
    size = len(frames)
    syncsafe = bytes([(size >> 21) & 0x7F, (size >> 14) & 0x7F, (size >> 7) & 0x7F, size & 0x7F])
    p = tmp_path / "01 - track.mp3"
    p.write_bytes(b"ID3\x03\x00\x00" + syncsafe + frames + b"\xff\xfb" + b"\x00" * 64)
    return p


def test_id3_tag_reader_extracts_text_and_cover(tmp_path):
    p = _id3_file(tmp_path)
    tags = AudioTagReader.read(str(p))
    assert tags["title"] == "Night Drive"
    assert tags["artist"] == "Synth Artist"
    assert tags["album"] == "Neon Album"
    assert tags["track"] == "3"
    assert tags["cover"].startswith("data:image/png;base64,")


def test_audio_meta_falls_back_to_filename(tmp_path):
    p = tmp_path / "Artist Name - Song Title.ogg"
    p.write_bytes(b"OggS" + b"\x00" * 100)
    meta = files_service.read_audio_meta(str(p), include_cover=False)
    assert meta["artist"] == "Artist Name" and meta["title"] == "Song Title"


def test_list_media_and_sidecars(tmp_path):
    (tmp_path / "a.mp3").write_bytes(b"x")
    (tmp_path / "movie.webm").write_bytes(b"x")
    (tmp_path / "movie.srt").write_text("1\n00:00:01,000 --> 00:00:02,000\nHello\n")
    (tmp_path / "a.lrc").write_text("[00:01.00]Line one")
    assert [m["name"] for m in files_service.list_media(str(tmp_path), "audio")] == ["a.mp3"]
    assert [m["name"] for m in files_service.list_media(str(tmp_path), "video")] == ["movie.webm"]
    sc = files_service.find_sidecars(str(tmp_path / "movie.webm"))
    assert sc["subtitles"][0]["name"] == "movie.srt"
    assert files_service.find_sidecars(str(tmp_path / "a.mp3"))["lyrics"].startswith("[00:01.00]")


def test_docx_to_html(tmp_path):
    doc = ('<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'
           '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Report</w:t></w:r></w:p>'
           '<w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Bold</w:t></w:r><w:r><w:t> text</w:t></w:r></w:p>'
           '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>')
    p = tmp_path / "r.docx"
    with zipfile.ZipFile(p, "w") as z:
        z.writestr("word/document.xml", doc)
    out = DocumentLoader.docx_to_html(str(p))
    assert "<h1>Report</h1>" in out["html"]
    assert "<strong>Bold</strong>" in out["html"]
    assert "<td><p>Cell</p></td>" in out["html"]
    assert out["words"] == 4


@pytest.mark.parametrize("name,content,kind", [
    ("n.md", "# Hi", "markdown"), ("d.csv", "a,b\n1,2", "table"), ("x.json", '{"a":1}', "json"),
    ("s.py", "print(1)", "code"), ("p.html", "<b>x</b>", "html"),
])
def test_load_document_kinds(tmp_path, name, content, kind):
    p = tmp_path / name
    p.write_text(content)
    d = files_service.load_document(str(p))
    assert d["kind"] == kind and d["name"] == name


def test_thumbnail_and_data_url(tmp_path):
    from PIL import Image
    src = tmp_path / "big.png"
    Image.new("RGB", (1200, 800), (200, 30, 30)).save(src)
    th = files_service.thumbnail(str(src), 200)
    with Image.open(th) as im:
        assert max(im.size) == 200
    assert files_service.thumbnail(str(src), 200) == th  # cached
    out = files_service.write_data_url(str(tmp_path / "o.txt"), "data:text/plain;base64,aGVsbG8=")
    assert (tmp_path / "o.txt").read_text() == "hello" and out["size"] == 5
    info = files_service.image_info(str(src))
    assert info["width"] == 1200 and info["format"] == "PNG"


# --------------------------------------------------------------------------- privacy browser filtering
def test_registrable_domain():
    assert _registrable("www.bbc.co.uk") == "bbc.co.uk"
    assert _registrable("a.b.example.com") == "example.com"
    assert _registrable("localhost") == "localhost"


def test_blocklist_matching():
    bl = set(TRACKER_DOMAINS) | {"evil.test/track"}
    assert _matches_blocklist("stats.g.doubleclick.net", "/x", bl) == "doubleclick.net"
    assert _matches_blocklist("www.google-analytics.com", "/collect", bl) == "google-analytics.com"
    assert _matches_blocklist("cdn.example.org", "/app.js", bl) is None
    assert _matches_blocklist("evil.test", "/track/pixel", bl) == "evil.test/track"


# --------------------------------------------------------------------------- bridge slots & migrations
def test_bridge_store_and_kv_slots():
    col = f"test.bridge.{uuid.uuid4().hex[:6]}"
    item = json.loads(backend_bridge.storePut(col, json.dumps({"x": 1})))
    assert json.loads(backend_bridge.storeList(col))[0]["x"] == 1
    assert backend_bridge.storeDelete(col, item["id"]) is True
    assert backend_bridge.kvSet("test.slot", json.dumps(True))
    assert json.loads(backend_bridge.kvGetAll())["test.slot"] is True
    backend_bridge.kvDelete("test.slot")


def test_workspace_search_and_full_note_save():
    marker = f"zebra{uuid.uuid4().hex[:5]}"
    note = json.loads(backend_bridge.saveNoteFull(json.dumps({"id": 0, "title": f"Note {marker}", "content": "body", "notebook": "Research", "tags": "a,b"})))
    try:
        assert note["notebook"] == "Research"
        res = json.loads(backend_bridge.searchWorkstationContent(marker, 5))
        assert any(r["type"] == "note" and r["id"] == note["id"] for r in res["results"])
        all_notes = json.loads(backend_bridge.listAllNotes())
        assert any(n["id"] == note["id"] for n in all_notes)
    finally:
        backend_bridge.deleteNote(note["id"])


def test_task_extended_fields_persist():
    t = json.loads(backend_bridge.createTask(json.dumps({"title": "v2 task", "subtasks": [{"t": "step", "done": True}], "project": "Alpha", "due_time": "17:30", "recurrence": "weekly", "status": "Completed"})))
    try:
        assert json.loads(t["subtasks"])[0]["t"] == "step"
        assert t["project"] == "Alpha" and t["due_time"] == "17:30" and t["recurrence"] == "weekly"
        assert t["completed_at"]
    finally:
        backend_bridge.deleteTask(t["id"])


def test_contact_update_is_none_safe():
    c = json.loads(backend_bridge.createContact(json.dumps({"first_name": "Ada", "last_name": None, "tags": "vip"})))
    try:
        u = json.loads(backend_bridge.updateContact(c["id"], json.dumps({"organization": None, "social": "@ada"})))
        assert u["organization"] == "" and u["social"] == "@ada" and u["tags"] == "vip"
    finally:
        backend_bridge.deleteContact(c["id"])


def test_calendar_all_day_and_waypoint_delete():
    e = json.loads(backend_bridge.createCalendarEvent(json.dumps({"title": "Holiday", "start_time": "2026-12-25 00:00:00", "end_time": "2026-12-26 00:00:00", "all_day": 1})))
    assert e["all_day"] == 1
    backend_bridge.deleteCalendarEvent(e["id"])
    w = json.loads(backend_bridge.addWaypoint("Test Point", 18.5, 73.8, "Favorite", ""))
    assert backend_bridge.deleteWaypoint(w["id"]) is True


def test_migrations_are_idempotent():
    assert db_manager.ensure_columns("planner.db", "tasks", {"subtasks": "TEXT DEFAULT '[]'"}) == []
