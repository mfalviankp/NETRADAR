import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.history.repository import prepare_traffic
from app.history.storage_service import HistoryStorageService
from app.main import app
from app.settings.service import SettingsService


class HistoryMaintenanceTests(unittest.TestCase):
    def setUp(self):
        temporary = self.enterContext(tempfile.TemporaryDirectory())
        root = Path(temporary)
        settings = SettingsService(root / "settings.json")
        self.storage = HistoryStorageService(root / "history.sqlite3")
        self.enterContext(patch("app.main.settings_service", settings))
        self.enterContext(patch("app.main.history_storage", self.storage))
        self.enterContext(patch("app.main.telemetry_service"))
        self.enterContext(patch("app.main.telemetry_service.start", new_callable=AsyncMock))
        self.enterContext(patch("app.main.telemetry_service.stop", new_callable=AsyncMock))
        self.enterContext(patch("app.routes.history_routes.history_storage", self.storage))
        self.client = self.enterContext(TestClient(
            app, base_url="http://127.0.0.1:8000", client=("127.0.0.1", 50000),
        ))
        self.headers = {"X-NETRADAR-Settings": "1", "Origin": "http://127.0.0.1:5173"}

    def test_status_and_confirmed_maintenance(self):
        # Stop the temporary writer before inserting expired fixtures.
        self.storage.stop()
        now = datetime.now(timezone.utc)
        self.storage.repository.write_batch([
            ("traffic", prepare_traffic("test", {"timestamp": stamp.isoformat()}))
            for stamp in [now - timedelta(days=31), now]
        ])
        status = self.client.get("/api/history/status")
        self.assertEqual(status.status_code, 200)
        self.assertEqual(status.json()["records"]["traffic_samples"], 2)
        self.assertGreater(status.json()["database"]["database_size_bytes"], 0)

        for action in ("cleanup", "clear"):
            route = f"/api/history/{action}"
            self.assertEqual(self.client.post(route, json={"confirmed": True}).status_code, 403)
            self.assertEqual(
                self.client.post(route, json={"confirmed": False}, headers=self.headers).status_code, 422,
            )
            foreign = {**self.headers, "Origin": "https://untrusted.example"}
            self.assertEqual(
                self.client.post(route, json={"confirmed": True}, headers=foreign).status_code, 403,
            )

        for action in ("cleanup", "clear"):
            response = self.client.post(f"/api/history/{action}", json={"confirmed": True}, headers=self.headers)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["deleted_records"], 1)
            self.assertEqual(response.headers["access-control-allow-origin"], self.headers["Origin"])
            self.assertEqual(response.headers["x-content-type-options"], "nosniff")

        self.assertEqual(sum(self.storage.repository.counts().values()), 0)
