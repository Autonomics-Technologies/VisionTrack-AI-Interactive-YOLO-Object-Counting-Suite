# VisionTrack AI: Interactive YOLO Object Counting Suite

**VisionTrack AI** is an end-to-end computer vision web platform engineered for real-time object detection, multi-object tracking (MOT), and interactive bidirectional line-crossing counting.

---

## 🚀 Key Features

1. **Dynamic YOLO Weights Management:**
   - Pre-warmed default model (`yolov8n.pt` / `yolov8n.onnx`).
   - Dynamic file upload for custom PyTorch weights (`.pt`) and ONNX models (`.onnx`).
   - Automated taxonomy & class metadata extraction.

2. **Selective Taxonomy Filtering:**
   - Real-time search and filter through COCO or custom dataset class taxonomies.
   - Quick one-click category presets (Vehicles, Pedestrians, Animals).

3. **Dual Ingestion Engine:**
   - **Mode A (Prerecorded Video):** Ingest MP4, MOV, AVI, or MKV files, or generate instant demo simulation video.
   - **Mode B (Live Feeds):** Ultra-low-latency RTSP, HLS, or device webcam (`0`) stream ingestion with `FreshFrameStream` buffer-drop queue.

4. **Interactive Line Canvas Overlay:**
   - Real-time geometric line placement over Frame 0 snapshot.
   - **Continuous Rotational Slider** ($\theta \in [0^\circ, 360^\circ]$) & direct endpoint handle dragging.
   - **Length Slider** ($L$) and pivot center translation ($X_c, Y_c$).
   - Quick alignment presets (Horizontal, Vertical, 45° Diagonal, 135° Diagonal).
   - Clear visual arrows indicating the normal direction (`IN`) and opposite normal (`OUT`).

5. **Multi-Object Tracking (MOT) & Roboflow LineZone:**
   - ByteTrack IoU association engine with persistent `tracker_id` assignment.
   - Bidirectional crossing detection via `supervision.LineZone`.
   - Visual bounding box annotators, label annotators, and trajectory trail rendering.

6. **Real-Time Telemetry & Output:**
   - WebSocket streaming (`/ws/telemetry/{session_id}`) delivering instant FPS, active tracks, IN count, OUT count, and total crossings.
   - Real-time MJPEG live stream pipeline (`multipart/x-mixed-replace`).
   - Asynchronous batch video processor rendering annotated MP4 videos with direct browser playback and download.

---

## 🛠️ System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Frontend Layer (React / Vite)                   │
│                                                                        │
│   ┌────────────────────┐   ┌────────────────────┐   ┌──────────────┐   │
│   │ Model/Class Picker │   │ Interactive Canvas │   │ Live Display │   │
│   │ (Upload & Select)  │   │  (Line Transform)  │   │ & Tally Card │   │
│   └─────────┬──────────┘   └─────────┬──────────┘   └───────▲──────┘   │
└─────────────┼────────────────────────┼──────────────────────┼──────────┘
              │ HTTP POST (Weights)    │ HTTP POST (Coords)   │ MJPEG / WS
              ▼                        ▼                      │
┌─────────────────────────────────────────────────────────────┼──────────┐
│                   API & Orchestration Layer (FastAPI)       │          │
│                                                                        │
│   ┌───────────────────────┐       ┌─────────────────────────┴──────┐   │
│   │ Dynamic Model Manager │       │ Stream & Pipeline Controller   │   │
│   │ - Weights validation  │       │ - RTSP / MP4 ingestion         │   │
│   │ - Class extraction    │       │ - WebSocket tally broadcast    │   │
│   └───────────┬───────────┘       └─────────────────┬──────────────┘   │
└───────────────┼─────────────────────────────────────┼──────────────────┘
                │ Loaded YOLO Engine                  │ Frames
                ▼                                     ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      Computer Vision Core Engine                       │
│                                                                        │
│   ┌───────────────────┐    ┌─────────────────────┐   ┌─────────────┐   │
│   │ Ultralytics YOLO  ├───►│ ByteTrack / BoT-SORT├──►│ Supervision │   │
│   │ Inference Engine  │    │ Track ID Assignment │   │  LineZone   │   │
│   └───────────────────┘    └─────────────────────┘   └─────────────┘   │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 📦 Getting Started

### 1. Requirements
- Python 3.10+
- Node.js 18+ (for frontend development)

### 2. Launching with Batch Scripts (Windows)
Double-click or run from command line:
```cmd
start.bat
```
- Automatically terminates any previous stale process on port 8000.
- Launches the FastAPI backend server with Uvicorn.
- Serves the production React UI and automatically opens [http://localhost:8000/app/](http://localhost:8000/app/) in your browser.

To stop the server at any time, run:
```cmd
stop.bat
```

### 3. Launching via Python directly
```bash
python run_app.py
```
This runs the server on `http://localhost:8000/app/` with API documentation at `http://localhost:8000/docs`.

### 3. Frontend Development Server (Optional)
If you wish to modify the React frontend with Vite Hot Module Reloading:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser. All API and WebSocket calls are automatically proxied to `http://localhost:8000`.

---

## 🔌 API Endpoints Reference

| Endpoint | Method | Description |
|---|---|---|
| `/api/models/default` | `GET` | Retrieves pre-warmed default model metadata & class taxonomy |
| `/api/models/upload` | `POST` | Uploads `.pt` or `.onnx` custom weights and extracts class taxonomy |
| `/api/models/list` | `GET` | Lists all cached & active models |
| `/api/media/upload` | `POST` | Uploads video and returns Frame 0 snapshot URL & dimensions |
| `/api/media/generate-demo` | `POST` | Generates synthetic traffic simulation for instant testing |
| `/api/stream/init` | `POST` | Validates RTSP / HLS / Webcam feed and retrieves initial snapshot |
| `/api/stream/live` | `GET` | Real-time MJPEG video stream with dynamic MOT & LineZone annotations |
| `/api/process/video` | `POST` | Triggers background video tracking and rendering |
| `/api/process/status/{task_id}` | `GET` | Retrieves real-time batch video processing status and progress |
| `/ws/telemetry/{session_id}` | `WebSocket` | Real-time JSON telemetry stream (FPS, IN count, OUT count, tracks) |

