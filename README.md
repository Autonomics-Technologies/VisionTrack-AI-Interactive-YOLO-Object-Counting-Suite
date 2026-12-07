# VisionTrack AI — Interactive YOLO Object Counting Suite

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**VisionTrack AI** is an end-to-end computer vision web platform for real-time object detection, multi-object tracking (MOT), and interactive bidirectional line-crossing counting across both pre-recorded video files and live camera/RTSP streams.

---

## Key Features

- **Dynamic Model & Taxonomy Management:** Pre-warmed default YOLOv8n model (`yolov8n.onnx` / `yolov8n.pt`) with support for uploading custom `.pt` or `.onnx` weights and inspecting class taxonomies.
- **Selective Class Filtering:** Searchable class checklist with one-click presets (Vehicles, Pedestrians) to track only target object categories.
- **Dual Media Ingestion:**
  - **Pre-recorded Video:** Upload `.mp4`, `.mov`, `.avi`, or `.mkv` files (or generate a synthetic demo clip) for asynchronous batch processing and annotated MP4 export.
  - **Live Streams:** Connect RTSP, HLS, or local webcam (`0`) feeds using `FreshFrameStream` to drop stale frames and minimize latency.
- **Interactive Counting Line Canvas:** Drag either endpoint independently, translate the line by its center handle, adjust rotation/length sliders, or flip `IN` / `OUT` crossing directions with visual normal arrows.
- **MOT & Bidirectional Counting:** Velocity-aware IoU + center-distance tracking (`SimpleByteTracker`) paired with Roboflow `supervision.LineZone` for `IN`, `OUT`, and `Total` crossing counts.
- **Live Telemetry:** Real-time WebSocket updates (`/ws/telemetry/{session_id}`) broadcasting FPS, active tracks, and directional counts alongside an MJPEG video stream.

---

## System Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Frontend Layer (React / Vite)                   │
│   Model/Class Picker  │  Interactive Line Canvas  │  Live Tally & Feed │
└────────────┬──────────────────────┬───────────────────────▲────────────┘
             │ HTTP POST            │ HTTP POST             │ MJPEG / WS
             ▼                      ▼                       │
┌────────────────────────────────────────────────────────────────────────┐
│                   API & Orchestration Layer (FastAPI)                  │
│   Dynamic Model Manager    │    Stream & Batch Pipeline Controller     │
└────────────┬───────────────┴──────────────────────┬────────────────────┘
             ▼                                      ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      Computer Vision Core Engine                       │
│   ONNX Runtime (YOLO)  ──►  SimpleByteTracker  ──►  Supervision        │
│                                                     LineZone           │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Project Structure

```text
├── backend/
│   ├── core/
│   │   ├── model_manager.py     # Weight loading, taxonomy extraction, ONNX inference
│   │   ├── stream_reader.py     # Threaded FreshFrameStream (RTSP / HLS / Webcam)
│   │   ├── tracker.py           # Velocity-aware MOT & Supervision LineZone pipeline
│   │   └── video_processor.py   # Asynchronous batch video processing
│   ├── models/                  # Default & uploaded model weights
│   ├── main.py                  # FastAPI routes, MJPEG stream, WebSocket telemetry
│   └── requirements.txt         # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── components/          # Canvas, ModelSelector, ClassFilter, Players, Tally
│   │   └── App.jsx              # Main application state & layout
│   ├── package.json
│   └── vite.config.js
├── run_app.py                   # Single-process launcher (API + built frontend)
├── start.bat                    # Windows full-stack launcher (Backend + Frontend)
├── stop.bat                     # Windows full-stack shutdown script
├── LICENSE
└── README.md
```

---

## Getting Started

### Prerequisites

- **Python** 3.10+
- **Node.js** 18+ (for the Vite frontend dev server)

### 1. Install Dependencies

```bash
pip install -r backend/requirements.txt

cd frontend
npm install
cd ..
```

### 2. Run the Application

#### Option A: Windows Batch Scripts (Full Stack)
Double-click `start.bat` or run from a terminal:

```cmd
start.bat
```

- Starts the FastAPI backend on `http://localhost:8000`
- Starts the React/Vite frontend on `http://localhost:5173`
- Automatically opens the Web UI in your browser

To stop both servers cleanly:

```cmd
stop.bat
```

#### Option B: Single Python Launcher
```bash
python run_app.py
```

---

## API Reference

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Server health check |
| `/api/models/default` | `GET` | Get default YOLO model metadata and classes |
| `/api/models/upload` | `POST` | Upload custom `.pt` or `.onnx` weights |
| `/api/models/list` | `GET` | List loaded/cached models |
| `/api/media/upload` | `POST` | Upload video and extract Frame 0 snapshot |
| `/api/media/generate-demo` | `POST` | Generate a synthetic test video |
| `/api/stream/init` | `POST` | Validate RTSP/HLS/webcam source and grab snapshot |
| `/api/stream/live` | `GET` | Live annotated MJPEG stream (`multipart/x-mixed-replace`) |
| `/api/process/video` | `POST` | Start asynchronous batch video processing |
| `/api/process/status/{task_id}` | `GET` | Poll batch processing progress and counts |
| `/ws/telemetry/{session_id}` | `WS` | Real-time JSON telemetry (`fps`, `in_count`, `out_count`, `active_tracks`) |

---

## License

This project is licensed under the [MIT License](LICENSE).
