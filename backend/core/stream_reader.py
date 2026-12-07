import os
import cv2
import time
import threading
import logging
from typing import Optional, Tuple, Dict, Any

logger = logging.getLogger("FreshFrameStream")


def _open_capture(src: Any) -> cv2.VideoCapture:
    """Opens cv2.VideoCapture, using DirectShow for local webcams on Windows."""
    if os.name == "nt" and isinstance(src, int):
        cap = cv2.VideoCapture(src, cv2.CAP_DSHOW)
        if cap.isOpened():
            return cap
    return cv2.VideoCapture(src)


class FreshFrameStream:
    """
    A low-latency, thread-safe video reader that continuously consumes frames
    from an RTSP/HLS/webcam source, always discarding stale buffered frames
    and keeping only the freshest frame for real-time inference.
    """
    _active_lock = threading.Lock()
    _active_streams: Dict[Any, "FreshFrameStream"] = {}
    def __init__(self, source: str, reconnect_interval: float = 3.0):
        # Convert integer strings like "0" or "1" to integer for local webcam
        if isinstance(source, str) and source.isdigit():
            self.source = int(source)
        else:
            self.source = source

        self.reconnect_interval = reconnect_interval
        self.cap: Optional[cv2.VideoCapture] = None
        self.latest_frame: Optional[cv2.Mat] = None
        self.frame_time: float = 0.0
        self.frame_count: int = 0
        self.dropped_count: int = 0

        self.running: bool = False
        self.lock = threading.Lock()
        self.new_frame_event = threading.Event()
        self.thread: Optional[threading.Thread] = None

        self.width: int = 0
        self.height: int = 0
        self.fps: float = 30.0

    @staticmethod
    def test_connection(source: str, timeout_sec: float = 5.0) -> Tuple[bool, Optional[cv2.Mat], int, int, float, str]:
        """
        Attempts a quick handshake with the video source within timeout_sec.
        Returns (success, first_frame, width, height, fps, error_message).
        """
        src = int(source) if (isinstance(source, str) and source.isdigit()) else source
        # Stop any active stream on the same source before testing
        FreshFrameStream.stop_active_for_source(src)

        start_time = time.time()
        cap = _open_capture(src)

        if not cap.isOpened():
            return False, None, 0, 0, 0.0, "Could not open video capture device/stream"

        frame = None
        # Try reading frame with timeout
        while time.time() - start_time < timeout_sec:
            ret, frame = cap.read()
            if ret and frame is not None and frame.size > 0:
                width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
                height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
                fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
                cap.release()
                return True, frame, width, height, fps, ""
            time.sleep(0.05)

        cap.release()
        return False, None, 0, 0, 0.0, f"Connection timed out after {timeout_sec}s without receiving a valid frame"

    @classmethod
    def stop_active_for_source(cls, source: Any):
        with cls._active_lock:
            existing = cls._active_streams.get(source)
            if existing is not None:
                cls._active_streams.pop(source, None)
            else:
                existing = None
        if existing is not None:
            logger.info(f"Stopping previous stream for source: {source}")
            existing.stop()

    def start(self):
        """Starts the background frame reader thread."""
        if self.running:
            return
        FreshFrameStream.stop_active_for_source(self.source)
        with FreshFrameStream._active_lock:
            FreshFrameStream._active_streams[self.source] = self
        self.running = True
        self.thread = threading.Thread(target=self._capture_worker, daemon=True)
        self.thread.start()

    def _init_capture(self) -> bool:
        if self.cap is not None:
            try:
                self.cap.release()
            except Exception:
                pass

        logger.info(f"Opening capture source: {self.source}")
        self.cap = _open_capture(self.source)
        if not self.cap.isOpened():
            logger.warning(f"Failed to open source: {self.source}")
            return False

        # Attempt to set minimal buffer size to reduce OpenCV internal buffer lag
        try:
            self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)
        except Exception:
            pass

        self.width = int(self.cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or 640
        self.height = int(self.cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 480
        self.fps = self.cap.get(cv2.CAP_PROP_FPS) or 30.0
        return True

    def _capture_worker(self):
        consecutive_failures = 0
        while self.running:
            if self.cap is None or not self.cap.isOpened():
                if not self._init_capture():
                    time.sleep(self.reconnect_interval)
                    continue

            ret, frame = self.cap.read()
            if not ret or frame is None or frame.size == 0:
                consecutive_failures += 1
                if consecutive_failures > 30: # ~1 second of continuous drop
                    logger.warning("Stream disconnected or stalled. Attempting reconnect...")
                    if self.cap:
                        self.cap.release()
                        self.cap = None
                    consecutive_failures = 0
                    time.sleep(self.reconnect_interval)
                else:
                    time.sleep(0.01)
                continue

            consecutive_failures = 0
            with self.lock:
                self.latest_frame = frame
                self.frame_time = time.time()
                self.frame_count += 1
                self.new_frame_event.set()

        if self.cap is not None:
            self.cap.release()
            self.cap = None

    def read_fresh(self, timeout: float = 2.0) -> Tuple[bool, Optional[cv2.Mat]]:
        """
        Retrieves the latest available frame. Waits up to timeout seconds
        for a new frame if none is ready.
        """
        if not self.running:
            return False, None

        has_new = self.new_frame_event.wait(timeout=timeout)
        if not has_new and self.latest_frame is None:
            return False, None

        with self.lock:
            self.new_frame_event.clear()
            if self.latest_frame is not None:
                return True, self.latest_frame.copy()
            return False, None

    def stop(self):
        """Stops the reader thread and releases resources."""
        self.running = False
        self.new_frame_event.set() # Unblock any waiting read
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=2.0)
        if self.cap:
            try:
                self.cap.release()
            except Exception:
                pass
            self.cap = None
        with FreshFrameStream._active_lock:
            if FreshFrameStream._active_streams.get(self.source) is self:
                FreshFrameStream._active_streams.pop(self.source, None)

