import os
import cv2
import time
import uuid
import logging
import threading
from typing import Dict, Any, List, Optional, Tuple
from core.model_manager import YOLOInferenceEngine
from core.tracker import VisionTrackerPipeline

logger = logging.getLogger("VideoProcessor")

class TaskStatus:
    QUEUED = "queued"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"

class VideoProcessorManager:
    """
    Manages asynchronous batch video processing tasks.
    Reads input video, runs tracking & line-crossing detection,
    writes annotated output video, and maintains task telemetry/status.
    """
    def __init__(self, output_dir: str = "static/outputs"):
        self.output_dir = output_dir
        os.makedirs(self.output_dir, exist_ok=True)
        self.tasks: Dict[str, Dict[str, Any]] = {}
        self.lock = threading.Lock()

    def start_processing(
        self,
        input_video_path: str,
        engine: YOLOInferenceEngine,
        line_coords: Tuple[int, int, int, int],
        classes: Optional[List[int]] = None,
        conf: float = 0.25,
        iou: float = 0.45,
        tracker_type: str = "bytetrack.yaml"
    ) -> str:
        task_id = str(uuid.uuid4())
        output_filename = f"processed_{task_id}.mp4"
        output_path = os.path.join(self.output_dir, output_filename)

        with self.lock:
            self.tasks[task_id] = {
                "task_id": task_id,
                "status": TaskStatus.QUEUED,
                "progress": 0.0,
                "current_frame": 0,
                "total_frames": 0,
                "in_count": 0,
                "out_count": 0,
                "total_count": 0,
                "fps": 0.0,
                "error": None,
                "output_path": output_path,
                "output_url": f"/static/outputs/{output_filename}",
                "start_time": time.time(),
                "end_time": None
            }

        thread = threading.Thread(
            target=self._process_worker,
            args=(task_id, input_video_path, output_path, engine, line_coords, classes, conf, iou, tracker_type),
            daemon=True
        )
        thread.start()
        return task_id

    def get_task_status(self, task_id: str) -> Optional[Dict[str, Any]]:
        with self.lock:
            return self.tasks.get(task_id)

    def _process_worker(
        self,
        task_id: str,
        input_path: str,
        output_path: str,
        engine: YOLOInferenceEngine,
        line_coords: Tuple[int, int, int, int],
        classes: Optional[List[int]],
        conf: float,
        iou: float,
        tracker_type: str
    ):
        try:
            with self.lock:
                self.tasks[task_id]["status"] = TaskStatus.PROCESSING

            cap = cv2.VideoCapture(input_path)
            if not cap.isOpened():
                raise RuntimeError(f"Could not open input video: {input_path}")

            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fps = cap.get(cv2.CAP_PROP_FPS) or 25.0

            with self.lock:
                self.tasks[task_id]["total_frames"] = total_frames

            # Setup VideoWriter - try H264 (avc1) first, fallback to mp4v
            fourcc = cv2.VideoWriter_fourcc(*'avc1')
            writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))
            if not writer.isOpened():
                fourcc = cv2.VideoWriter_fourcc(*'mp4v')
                writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

            pipeline = VisionTrackerPipeline(
                engine=engine,
                line_coords=line_coords,
                classes=classes,
                tracker_type=tracker_type,
                conf=conf,
                iou=iou
            )

            frame_idx = 0
            t_start = time.time()
            fps_calc = fps

            while cap.isOpened():
                ret, frame = cap.read()
                if not ret or frame is None:
                    break

                t_frame_start = time.time()
                annotated_frame, telemetry = pipeline.process_frame(frame, calc_fps=fps_calc)
                writer.write(annotated_frame)

                frame_idx += 1
                t_frame_end = time.time()
                fps_calc = 1.0 / max(0.001, t_frame_end - t_frame_start)

                # Update progress periodically
                if frame_idx % 5 == 0 or frame_idx == total_frames:
                    progress = min(1.0, frame_idx / total_frames)
                    with self.lock:
                        self.tasks[task_id]["progress"] = round(progress, 3)
                        self.tasks[task_id]["current_frame"] = frame_idx
                        self.tasks[task_id]["in_count"] = telemetry["in_count"]
                        self.tasks[task_id]["out_count"] = telemetry["out_count"]
                        self.tasks[task_id]["total_count"] = telemetry["total_count"]
                        self.tasks[task_id]["fps"] = round(fps_calc, 1)

            cap.release()
            writer.release()

            with self.lock:
                self.tasks[task_id]["status"] = TaskStatus.COMPLETED
                self.tasks[task_id]["progress"] = 1.0
                self.tasks[task_id]["end_time"] = time.time()

            logger.info(f"Task {task_id} completed in {time.time() - t_start:.2f}s")

        except Exception as exc:
            logger.exception(f"Error processing video for task {task_id}: {exc}")
            with self.lock:
                self.tasks[task_id]["status"] = TaskStatus.FAILED
                self.tasks[task_id]["error"] = str(exc)
                self.tasks[task_id]["end_time"] = time.time()
