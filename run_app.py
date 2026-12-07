import os
import sys
import webbrowser
import uvicorn

if __name__ == "__main__":
    base_dir = os.path.dirname(os.path.abspath(__file__))
    backend_dir = os.path.join(base_dir, "backend")
    sys.path.insert(0, backend_dir)

    print("=" * 60)
    print(" VisionTrack AI - Interactive YOLO Object Counting Suite")
    print("=" * 60)
    print("Starting server on http://localhost:8000 ...")
    print("Web UI available at: http://localhost:8000/app/")
    print("API Documentation at: http://localhost:8000/docs")
    print("=" * 60)

    # Open browser once server is ready
    import threading
    def open_browser():
        import time
        import urllib.request
        for _ in range(60):
            try:
                with urllib.request.urlopen("http://localhost:8000/api/health", timeout=1) as resp:
                    if resp.status == 200:
                        webbrowser.open("http://localhost:8000/app/")
                        return
            except Exception:
                pass
            time.sleep(0.5)

    threading.Thread(target=open_browser, daemon=True).start()

    from backend.main import app
    uvicorn.run(app, host="0.0.0.0", port=8000)

