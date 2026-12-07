import os
import sys
import cv2
import json
import time
import uuid
import asyncio
import logging

# Ensure backend directory is in sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from typing import Dict, List, Optional, Set
from fastapi import FastAPI, File, UploadFile, Query, Request, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from core.model_manager import ModelManager
from core.stream_reader import FreshFrameStream
from core.tracker import VisionTrackerPipeline
from core.video_processor import VideoProcessorManager

# Logging setup
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("VisionTrackAI")

# Directories
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")
SNAPSHOTS_DIR = os.path.join(STATIC_DIR, "snapshots")
OUTPUTS_DIR = os.path.join(STATIC_DIR, "outputs")
MODELS_DIR = os.path.join(BASE_DIR, "models")
VIDEOS_DIR = os.path.join(BASE_DIR, "videos")

for d in [STATIC_DIR, SNAPSHOTS_DIR, OUTPUTS_DIR, MODELS_DIR, VIDEOS_DIR]:
    os.makedirs(d, exist_ok=True)

app = FastAPI(
    title="VisionTrack AI API",
    description="Interactive YOLO Object Counting Suite with MOT & Bidirectional Line-Crossing",
    version="1.0.0"
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Static Files
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

FRONTEND_DIST = os.path.join(os.path.dirname(BASE_DIR), "frontend", "dist")
if os.path.exists(FRONTEND_DIST):
    assets_dir = os.path.join(FRONTEND_DIST, "assets")
    if os.path.exists(assets_dir):
        app.mount("/assets", StaticFiles(directory=assets_dir), name="frontend_assets")
    app.mount("/app", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend_app")


# Managers
model_manager = ModelManager(models_dir=MODELS_DIR)
video_processor = VideoProcessorManager(output_dir=OUTPUTS_DIR)

# WebSocket Connection Manager for Telemetry
class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}
        self.latest_telemetry: Dict[str, Dict] = {}

    async def connect(self, session_id: str, websocket: WebSocket):
        await websocket.accept()
        if session_id not in self.active_connections:
            self.active_connections[session_id] = set()
        self.active_connections[session_id].add(websocket)
        logger.info(f"WebSocket client connected to session: {session_id}")

    def disconnect(self, session_id: str, websocket: WebSocket):
        if session_id in self.active_connections:
            self.active_connections[session_id].discard(websocket)
            if not self.active_connections[session_id]:
                del self.active_connections[session_id]
        logger.info(f"WebSocket client disconnected from session: {session_id}")

    async def broadcast(self, session_id: str, data: dict):
        self.latest_telemetry[session_id] = data
        if session_id in self.active_connections:
            dead_sockets = set()
            for ws in self.active_connections[session_id]:
                try:
                    await ws.send_json(data)
                except Exception:
                    dead_sockets.add(ws)
            for ws in dead_sockets:
                self.active_connections[session_id].discard(ws)

ws_manager = ConnectionManager()

# Pydantic Schemas
class StreamInitRequest(BaseModel):
    stream_url: str

class LineCoordinates(BaseModel):
    x1: int
    y1: int
    x2: int
    y2: int

class ProcessVideoRequest(BaseModel):
    media_id: str
    model_id: Optional[str] = "yolov8n"
    classes: Optional[List[int]] = None
    line: LineCoordinates
    conf: Optional[float] = 0.25
    iou: Optional[float] = 0.45
    tracker: Optional[str] = "bytetrack.yaml"


@app.on_event("startup")
async def startup_event():
    logger.info("Initializing VisionTrack AI backend...")
    import threading
    def _prewarm():
        try:
            model_manager.prewarm_default()
            logger.info("Default YOLOv8n model pre-warmed successfully.")
        except Exception as exc:
            logger.warning(f"Default model pre-warming deferred: {exc}")
    threading.Thread(target=_prewarm, daemon=True).start()


@app.get("/api/health")
def health_check():
    return {
        "app": "VisionTrack AI",
        "status": "online",
        "version": "1.0.0"
    }

@app.get("/")
def root_redirect():
    from fastapi.responses import RedirectResponse
    return RedirectResponse(url="/app/")


# ==========================================
# 3.1 Model Management Endpoints
# ==========================================

@app.get("/api/models/default")
def get_default_model():
    """Retrieves default YOLO model classes."""
    try:
        metadata = model_manager.prewarm_default()
        return metadata
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load default model: {str(e)}")

@app.post("/api/models/upload")
async def upload_custom_model(file: UploadFile = File(...)):
    """Uploads and inspects custom YOLO model (.pt or .onnx)."""
    if not (file.filename.endswith(".pt") or file.filename.endswith(".onnx")):
        raise HTTPException(status_code=400, detail="Only PyTorch (.pt) or ONNX (.onnx) weights are supported")

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    try:
        metadata = model_manager.load_custom_model(content, file.filename)
        return metadata
    except Exception as exc:
        logger.error(f"Error loading custom weights: {exc}")
        raise HTTPException(status_code=400, detail=str(exc))

@app.get("/api/models/list")
def list_available_models():
    """Lists loaded/cached models."""
    return model_manager.list_models()


# ==========================================
# 3.2 Video Ingestion & Snapshot Generation
# ==========================================

def file_safe_name(name: str) -> str:
    return "".join(c for c in name if c.isalnum() or c in "._- ")

@app.post("/api/media/upload")
async def upload_video(video: UploadFile = File(...)):
    """
    Uploads video file, saves to videos/{media_id}/input.mp4,
    extracts Frame 0 snapshot, and returns native dimensions.
    """
    media_id = f"vid_{uuid.uuid4().hex[:8]}"
    media_dir = os.path.join(VIDEOS_DIR, media_id)
    os.makedirs(media_dir, exist_ok=True)

    input_filename = f"input_{file_safe_name(video.filename)}"
    input_path = os.path.join(media_dir, input_filename)

    with open(input_path, "wb") as f:
        content = await video.read()
        f.write(content)

    # Extract Frame 0
    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        raise HTTPException(status_code=400, detail="Could not decode video file")

    ret, frame_0 = cap.read()
    if not ret or frame_0 is None:
        cap.release()
        raise HTTPException(status_code=400, detail="Failed to read initial frame from video")

    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 1
    cap.release()

    # Save snapshot
    snapshot_filename = f"{media_id}_frame0.jpg"
    snapshot_path = os.path.join(SNAPSHOTS_DIR, snapshot_filename)
    cv2.imwrite(snapshot_path, frame_0)

    return {
        "media_id": media_id,
        "width": width,
        "height": height,
        "fps": round(fps, 2),
        "total_frames": total_frames,
        "snapshot_url": f"/static/snapshots/{snapshot_filename}",
        "video_path": input_path
    }

@app.post("/api/stream/init")
async def init_stream(req: StreamInitRequest):
    """
    Validates live stream (RTSP/HLS/webcam) with 5s timeout,
    extracts a live snapshot frame, and returns native resolution.
    """
    stream_url = req.stream_url.strip()
    if not stream_url:
        raise HTTPException(status_code=400, detail="Stream URL cannot be empty")

    success, frame, width, height, fps, err = FreshFrameStream.test_connection(stream_url, timeout_sec=5.0)
    if not success or frame is None:
        raise HTTPException(status_code=400, detail=f"Failed to connect to stream: {err}")

    media_id = f"stream_{uuid.uuid4().hex[:8]}"
    snapshot_filename = f"{media_id}_frame0.jpg"
    snapshot_path = os.path.join(SNAPSHOTS_DIR, snapshot_filename)
    cv2.imwrite(snapshot_path, frame)

    return {
        "media_id": media_id,
        "width": width,
        "height": height,
        "fps": round(fps, 2),
        "snapshot_url": f"/static/snapshots/{snapshot_filename}",
        "stream_url": stream_url
    }

@app.post("/api/media/generate-demo")
def generate_demo_video():
    """
    Generates a realistic traffic simulation video for instant testing.
    """
    media_id = "demo_sample"
    media_dir = os.path.join(VIDEOS_DIR, media_id)
    os.makedirs(media_dir, exist_ok=True)
    input_path = os.path.join(media_dir, "input_demo.mp4")

    width, height = 960, 540
    fps = 30.0
    duration_sec = 12
    total_frames = int(fps * duration_sec)

    fourcc = cv2.VideoWriter_fourcc(*'mp4v')
    writer = cv2.VideoWriter(input_path, fourcc, fps, (width, height))

    import numpy as np
    vehicles = [
        {"x": 100, "y": 140, "dx": 5, "dy": 0, "w": 110, "h": 55, "color": (50, 140, 240), "label": "car"},
        {"x": 800, "y": 320, "dx": -6, "dy": 0, "w": 130, "h": 65, "color": (220, 100, 40), "label": "truck"},
        {"x": 250, "y": 200, "dx": 4, "dy": 0, "w": 100, "h": 50, "color": (70, 200, 100), "label": "car"},
        {"x": 700, "y": 390, "dx": -5, "dy": 0, "w": 160, "h": 70, "color": (180, 60, 200), "label": "bus"},
        {"x": 50,  "y": 230, "dx": 7, "dy": 0, "w": 60,  "h": 35, "color": (40, 220, 240), "label": "motorcycle"},
    ]

    for frame_i in range(total_frames):
        img = np.zeros((height, width, 3), dtype=np.uint8)
        # Asphalt roadway
        cv2.rectangle(img, (0, 80), (width, 460), (45, 48, 52), -1)
        # Yellow dividing double line
        cv2.line(img, (0, 270), (width, 270), (0, 215, 255), 2)
        cv2.line(img, (0, 274), (width, 274), (0, 215, 255), 2)
        # White lane dashes
        for y_lane in [175, 365]:
            for x_dash in range(0, width, 80):
                cv2.line(img, (x_dash, y_lane), (x_dash + 45, y_lane), (220, 220, 220), 2)

        # Curbs & grass
        cv2.rectangle(img, (0, 0), (width, 80), (40, 90, 45), -1)
        cv2.rectangle(img, (0, 460), (width, height), (40, 90, 45), -1)

        # Update and render vehicles
        for v in vehicles:
            vx = int(v["x"] + v["dx"] * frame_i) % (width + 200) - 100
            vy = int(v["y"])
            # Vehicle body
            cv2.rectangle(img, (vx, vy), (vx + v["w"], vy + v["h"]), v["color"], -1)
            # Windshield
            wx = vx + 15 if v["dx"] > 0 else vx + v["w"] - 35
            cv2.rectangle(img, (wx, vy + 8), (wx + 20, vy + v["h"] - 8), (20, 20, 20), -1)
            # Label
            cv2.putText(img, v["label"], (vx + 5, vy - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)

        writer.write(img)

    writer.release()

    # Frame 0
    cap = cv2.VideoCapture(input_path)
    ret, frame_0 = cap.read()
    cap.release()
    snapshot_filename = f"{media_id}_frame0.jpg"
    snapshot_path = os.path.join(SNAPSHOTS_DIR, snapshot_filename)
    cv2.imwrite(snapshot_path, frame_0)

    return {
        "media_id": media_id,
        "width": width,
        "height": height,
        "fps": fps,
        "total_frames": total_frames,
        "snapshot_url": f"/static/snapshots/{snapshot_filename}",
        "video_path": input_path
    }


# ==========================================
# 3.4 & 3.5 Live Streaming & Telemetry
# ==========================================

@app.get("/api/stream/live")
async def live_stream_mjpeg(
    request: Request,
    stream_url: str,
    x1: int,
    y1: int,
    x2: int,
    y2: int,
    model_id: Optional[str] = "yolov8n",
    classes: Optional[str] = None,
    conf: float = 0.18,
    iou: float = 0.45,
    session_id: Optional[str] = None
):
    """
    Delivers real-time MJPEG stream (multipart/x-mixed-replace)
    annotated with ByteTrack MOT and LineZone crossing counters.
    Broadcasts telemetry packets to active WebSockets.
    """
    selected_classes = None
    if classes:
        try:
            selected_classes = [int(c.strip()) for c in classes.split(",") if c.strip()]
        except Exception:
            pass

    try:
        engine = model_manager.get_engine(model_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Model error: {str(exc)}")

    stream_reader = FreshFrameStream(stream_url)
    stream_reader.start()

    pipeline = VisionTrackerPipeline(
        engine=engine,
        line_coords=(x1, y1, x2, y2),
        classes=selected_classes,
        conf=conf,
        iou=iou
    )

    async def frame_generator():
        last_t = time.time()
        fps_calc = 30.0
        last_telemetry_emit = 0.0

        try:
            while stream_reader.running:
                if await request.is_disconnected():
                    logger.info("Live stream client disconnected (request closed).")
                    break

                success, frame = await asyncio.get_event_loop().run_in_executor(
                    None, stream_reader.read_fresh, 1.5
                )
                if not stream_reader.running:
                    break
                if not success or frame is None:
                    await asyncio.sleep(0.02)
                    continue

                curr_t = time.time()
                dt = curr_t - last_t
                if dt > 0:
                    fps_calc = 0.85 * fps_calc + 0.15 * (1.0 / dt)
                last_t = curr_t

                annotated_frame, telemetry = await asyncio.get_event_loop().run_in_executor(
                    None, pipeline.process_frame, frame, fps_calc
                )

                if session_id and (curr_t - last_telemetry_emit >= 0.2):
                    last_telemetry_emit = curr_t
                    asyncio.create_task(ws_manager.broadcast(session_id, telemetry))

                ret, jpeg = cv2.imencode('.jpg', annotated_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 80])
                if not ret:
                    continue

                frame_bytes = jpeg.tobytes()
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + frame_bytes + b'\r\n')

        except (GeneratorExit, asyncio.CancelledError):
            logger.info("Live stream client disconnected.")
        finally:
            stream_reader.stop()

    return StreamingResponse(
        frame_generator(),
        media_type="multipart/x-mixed-replace; boundary=frame"
    )


# ==========================================
# 3.4 & 3.5 Prerecorded Video Batch Processing
# ==========================================

@app.post("/api/process/video")
def process_video_endpoint(req: ProcessVideoRequest):
    """
    Triggers asynchronous video processing with MOT & LineZone counting.
    """
    media_dir = os.path.join(VIDEOS_DIR, req.media_id)
    if not os.path.exists(media_dir):
        raise HTTPException(status_code=404, detail="Media ID not found")

    input_video_path = None
    for fname in os.listdir(media_dir):
        if fname.startswith("input_"):
            input_video_path = os.path.join(media_dir, fname)
            break

    if not input_video_path or not os.path.exists(input_video_path):
        raise HTTPException(status_code=404, detail="Input video file not found in media session")

    try:
        engine = model_manager.get_engine(req.model_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Model error: {str(exc)}")

    line_tuple = (req.line.x1, req.line.y1, req.line.x2, req.line.y2)

    task_id = video_processor.start_processing(
        input_video_path=input_video_path,
        engine=engine,
        line_coords=line_tuple,
        classes=req.classes,
        conf=req.conf or 0.25,
        iou=req.iou or 0.45,
        tracker_type=req.tracker or "bytetrack.yaml"
    )

    return {
        "task_id": task_id,
        "status": "processing"
    }

@app.get("/api/process/status/{task_id}")
def get_processing_status(task_id: str):
    """
    Retrieves progress and counts for an asynchronous video processing task.
    """
    status = video_processor.get_task_status(task_id)
    if not status:
        raise HTTPException(status_code=404, detail="Task not found")
    return status


# ==========================================
# WebSocket Telemetry
# ==========================================

@app.websocket("/ws/telemetry/{session_id}")
async def websocket_telemetry(websocket: WebSocket, session_id: str):
    """
    Emits continuous telemetry packets (fps, in_count, out_count, total_count, active_tracks).
    """
    await ws_manager.connect(session_id, websocket)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        ws_manager.disconnect(session_id, websocket)
    except Exception as exc:
        logger.warning(f"WebSocket error: {exc}")
        ws_manager.disconnect(session_id, websocket)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
