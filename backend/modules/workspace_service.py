"""
Workspace Service
=================
Generic persistence layer for the whole workstation, backed by ``workspace.db``.

* ``kv``     - settings and small state blobs (JSON values keyed by string).
* ``items``  - schemaless collections (playlists, live channels, timers, game stats, ...)
               so new features do not need a bespoke table each time.

Everything is JSON in / JSON out so the frontend can treat it like a document store.
"""

import json
import uuid
import logging
from typing import Any, Dict, List, Optional

from ..database_manager import db_manager

logger = logging.getLogger("WorkspaceService")

_MAX_VALUE_BYTES = 8 * 1024 * 1024  # hard ceiling per value, protects the DB from runaway writes


class WorkspaceService:
    DB = "workspace.db"

    # ------------------------------------------------------------------ KV
    def kv_get_all(self) -> Dict[str, Any]:
        rows = db_manager.execute_query(self.DB, "SELECT key, value FROM kv")
        out: Dict[str, Any] = {}
        for r in rows:
            try:
                out[r["key"]] = json.loads(r["value"])
            except (TypeError, ValueError):
                out[r["key"]] = r["value"]
        return out

    def kv_get(self, key: str) -> Any:
        rows = db_manager.execute_query(self.DB, "SELECT value FROM kv WHERE key = ?", (key,))
        if not rows:
            return None
        try:
            return json.loads(rows[0]["value"])
        except (TypeError, ValueError):
            return rows[0]["value"]

    def kv_set(self, key: str, value_json: str) -> bool:
        if not key:
            return False
        if len(value_json.encode("utf-8")) > _MAX_VALUE_BYTES:
            logger.warning("kv_set rejected oversized value for %s", key)
            return False
        json.loads(value_json)  # validate
        db_manager.execute_non_query(
            self.DB,
            "INSERT INTO kv (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
            (key, value_json),
        )
        return True

    def kv_delete(self, key: str) -> bool:
        return db_manager.execute_non_query(self.DB, "DELETE FROM kv WHERE key = ?", (key,)) > 0

    def kv_clear(self) -> bool:
        db_manager.execute_non_query(self.DB, "DELETE FROM kv")
        return True

    # ------------------------------------------------------------ Collections
    def list_items(self, collection: str) -> List[Dict[str, Any]]:
        rows = db_manager.execute_query(
            self.DB,
            "SELECT id, data, created_at, updated_at FROM items WHERE collection = ? ORDER BY sort_key, created_at",
            (collection,),
        )
        out = []
        for r in rows:
            try:
                data = json.loads(r["data"])
            except (TypeError, ValueError):
                continue
            if isinstance(data, dict):
                data["id"] = r["id"]
                data.setdefault("_created", r["created_at"])
                data["_updated"] = r["updated_at"]
                out.append(data)
        return out

    def put_item(self, collection: str, data_json: str) -> Dict[str, Any]:
        if not collection:
            raise ValueError("collection required")
        if len(data_json.encode("utf-8")) > _MAX_VALUE_BYTES:
            raise ValueError("item too large")
        data = json.loads(data_json)
        if not isinstance(data, dict):
            raise ValueError("item must be an object")
        item_id = str(data.get("id") or uuid.uuid4().hex[:12])
        data["id"] = item_id
        sort_key = data.get("order", 0)
        try:
            sort_key = float(sort_key)
        except (TypeError, ValueError):
            sort_key = 0.0
        payload = json.dumps({k: v for k, v in data.items() if not k.startswith("_")})
        db_manager.execute_non_query(
            self.DB,
            "INSERT INTO items (id, collection, data, sort_key) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(id, collection) DO UPDATE SET data = excluded.data, sort_key = excluded.sort_key, "
            "updated_at = CURRENT_TIMESTAMP",
            (item_id, collection, payload, sort_key),
        )
        return data

    def put_many(self, collection: str, items_json: str) -> int:
        items = json.loads(items_json)
        n = 0
        for it in items if isinstance(items, list) else []:
            self.put_item(collection, json.dumps(it))
            n += 1
        return n

    def delete_item(self, collection: str, item_id: str) -> bool:
        return db_manager.execute_non_query(
            self.DB, "DELETE FROM items WHERE collection = ? AND id = ?", (collection, str(item_id))
        ) > 0

    def clear_collection(self, collection: str) -> int:
        return db_manager.execute_non_query(self.DB, "DELETE FROM items WHERE collection = ?", (collection,))

    def list_collections(self) -> List[Dict[str, Any]]:
        return db_manager.execute_query(
            self.DB, "SELECT collection, COUNT(*) AS count FROM items GROUP BY collection ORDER BY collection"
        )

    # ------------------------------------------------------------ Export
    def export_all(self) -> Dict[str, Any]:
        cols: Dict[str, Any] = {}
        for c in self.list_collections():
            cols[c["collection"]] = self.list_items(c["collection"])
        return {"settings": self.kv_get_all(), "collections": cols}

    def import_all(self, payload_json: str) -> Dict[str, int]:
        payload = json.loads(payload_json)
        n_kv = n_items = 0
        for k, v in (payload.get("settings") or {}).items():
            self.kv_set(k, json.dumps(v))
            n_kv += 1
        for col, items in (payload.get("collections") or {}).items():
            for it in items:
                self.put_item(col, json.dumps(it))
                n_items += 1
        return {"settings": n_kv, "items": n_items}


workspace_service = WorkspaceService()
