import logging
import queue
import threading
import time
from contextlib import nullcontext

from app.settings.service import settings_service

from pathlib import Path

from app.history.database import (
    DATABASE_PATH,
    initialize_database,
)

from app.history.repository import (
    RETENTION_DAYS,
    HistoryRepository,
    prepare_traffic,
    prepare_latency,
    prepare_wifi,
    prepare_alert_event,
)


logger = logging.getLogger(__name__)


# ==========================================
# STORAGE CONFIGURATION
# ==========================================

TRAFFIC_STORAGE_INTERVAL = 10.0

WIFI_STORAGE_INTERVAL = 10.0

RETENTION_CHECK_INTERVAL = 3600.0

MAX_QUEUE_SIZE = 4096

MAX_BATCH_SIZE = 100

MAX_WRITE_ATTEMPTS = 3


PREPARERS = {
    "traffic": prepare_traffic,
    "latency": prepare_latency,
    "wifi": prepare_wifi,
}


# ==========================================
# HISTORY STORAGE SERVICE
# ==========================================

class HistoryStorageService:

    def __init__(
        self,
        path: Path = DATABASE_PATH,
        retention_days=lambda: RETENTION_DAYS,
        retention_lock=None,
    ):

        self.path = Path(path)

        self.repository = HistoryRepository(
            self.path
        )

        self.queue = queue.Queue(
            maxsize=MAX_QUEUE_SIZE
        )

        self.lock = threading.Lock()
        self.writer_lock = threading.Lock()
        self.retention_days = retention_days
        self.retention_lock = retention_lock or nullcontext()

        self.stop_event = threading.Event()

        self.thread = None

        self.accepting = False

        self.last_samples = {}

        self.accepted_records = 0
        self.written_records = 0
        self.duplicate_records = 0
        self.dropped_records = 0
        self.pruned_records = 0

        self.last_error = None


    # ======================================
    # STARTUP
    # ======================================

    def start(self):

        with self.lock:

            if self.thread is not None:

                if self.accepting:
                    return

                if self.thread.is_alive():
                    raise RuntimeError(
                        "History writer is still stopping."
                    )

            initialize_database(self.path)

            self.stop_event.clear()

            self.last_samples.clear()

            self.last_error = None

            self.thread = threading.Thread(
                target=self.writer_loop,
                name="netradar-history-writer",
                daemon=True,
            )

            self.accepting = True

            try:
                self.thread.start()

            except Exception:
                self.accepting = False
                self.thread = None
                raise

        logger.info(
            "NETRADAR history storage started."
        )


    # ======================================
    # SHUTDOWN
    # ======================================

    def stop(self):

        with self.lock:

            self.accepting = False

            self.stop_event.set()

            thread = self.thread

        # Drain accepted records before returning.

        if thread is not None:

            thread.join()

        with self.lock:

            if self.thread is thread:
                self.thread = None

        logger.info(
            "NETRADAR history storage stopped."
        )


    # ======================================
    # QUEUE MANAGEMENT
    # ======================================

    def enqueue_locked(self, record):

        if not self.accepting:
            return False

        try:

            self.queue.put_nowait(record)

            self.accepted_records += 1

            return True

        except queue.Full:

            self.dropped_records += 1

            self.last_error = "History queue is full."

            return False


    # ======================================
    # RECORD TELEMETRY
    # ======================================

    def record_sample(
        self,
        source,
        session_id,
        data,
    ):

        if source not in PREPARERS:
            return False

        if not isinstance(data, dict):
            return False

        values = PREPARERS[source](
            session_id,
            data,
        )

        now = time.monotonic()

        with self.lock:

            if not self.accepting:
                return False

            previous = self.last_samples.get(
                source
            )

            # Wi-Fi state uses normalized values.

            signature = (
                values[2],
                values[3],
            ) if source == "wifi" else None

            interval = (
                TRAFFIC_STORAGE_INTERVAL
                if source == "traffic"
                else WIFI_STORAGE_INTERVAL
                if source == "wifi"
                else 0.0
            )

            if previous is not None:

                old_session, last_time, old_signature = (
                    previous
                )

                same_session = (
                    old_session == session_id
                )

                unchanged = (
                    signature == old_signature
                )

                if (
                    same_session
                    and unchanged
                    and now - last_time < interval
                ):
                    return False

            accepted = self.enqueue_locked(
                (source, values)
            )

            if accepted:

                self.last_samples[source] = (
                    session_id,
                    now,
                    signature,
                )

            return accepted


    # ======================================
    # RECORD ALERT EVENT
    # ======================================

    def record_event(
        self,
        event,
        session_id,
    ):

        values = prepare_alert_event(
            session_id,
            event,
        )

        with self.lock:

            return self.enqueue_locked(
                ("alert", values)
            )


    # ======================================
    # BATCH DATABASE WRITE
    # ======================================

    def write_records(self, records):

        for attempt in range(
            MAX_WRITE_ATTEMPTS
        ):

            try:

                written = (
                    self.repository.write_batch(records)
                )

                with self.lock:

                    self.written_records += written

                    self.duplicate_records += (
                        len(records) - written
                    )

                    self.last_error = None

                return

            except Exception:

                logger.exception(
                    "History database write failed."
                )

                if attempt + 1 < MAX_WRITE_ATTEMPTS:

                    time.sleep(
                        0.25 * (attempt + 1)
                    )

        # Preserve real-time monitoring even
        # when history storage is unavailable.

        with self.lock:

            self.dropped_records += len(records)

            self.last_error = (
                "Database write failed after retries."
            )


    # ======================================
    # RETENTION
    # ======================================

    def apply_retention(self):
        with self.writer_lock, self.retention_lock:
            deleted = self.repository.prune(self.retention_days())
            with self.lock:
                self.pruned_records += deleted
            return deleted

    def clear_history(self):
        # Serialize with batches and block producers until the clear commits.
        with self.writer_lock, self.lock:
            deleted = self.repository.clear()
            queued = 0
            while not self.queue.empty():
                self.queue.get_nowait()
                self.queue.task_done()
                queued += 1
            self.last_samples.clear()
            return {"deleted_records": deleted, "discarded_queued_records": queued}

    def writer_loop(self):
        next_cleanup = 0.0
        previous_retention = None

        while not self.stop_event.is_set() or not self.queue.empty():
            now = time.monotonic()
            try:
                retention = self.retention_days()
                if now >= next_cleanup or retention != previous_retention:
                    previous_retention = retention
                    next_cleanup = now + RETENTION_CHECK_INTERVAL
                    self.apply_retention()
            except Exception:
                logger.exception("History retention cleanup failed.")
                with self.lock:
                    self.last_error = "Retention cleanup failed."

            with self.writer_lock:
                batch = []
                while len(batch) < MAX_BATCH_SIZE:
                    try:
                        batch.append(self.queue.get_nowait())
                    except queue.Empty:
                        break
                if batch:
                    try:
                        self.write_records(batch)
                    finally:
                        for _ in batch:
                            self.queue.task_done()

            if not batch:
                self.stop_event.wait(0.25)

    # ======================================
    # STORAGE STATUS
    # ======================================

    def status(self):
        retention_days = self.retention_days()

        with self.lock:

            running = (
                self.thread is not None
                and self.thread.is_alive()
            )

            return {

                "status": (
                    "degraded"
                    if running and (
                        self.last_error
                        or self.dropped_records > 0
                    )
                    else "running"
                    if running and self.accepting
                    else "stopping"
                    if running
                    else "stopped"
                ),

                "queue_size": self.queue.qsize(),

                "queue_capacity": MAX_QUEUE_SIZE,

                "accepted_records": self.accepted_records,

                "written_records": self.written_records,

                "duplicate_records": self.duplicate_records,

                "dropped_records": self.dropped_records,

                "pruned_records": self.pruned_records,

                "retention_days": retention_days,

                "last_error": self.last_error,
            }


# ==========================================
# SHARED STORAGE INSTANCE
# ==========================================

history_storage = HistoryStorageService(
    retention_days=lambda: settings_service.get_settings().storage.retention_days,
    retention_lock=settings_service.lock,
)
