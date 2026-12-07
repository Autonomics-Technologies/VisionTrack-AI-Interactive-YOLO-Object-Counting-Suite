import time
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)

print("1. Testing Health & Model Endpoints...")
res_health = client.get("/api/health")
print("Health:", res_health.json())
assert res_health.status_code == 200

res_default = client.get("/api/models/default")
print("Default model status:", res_default.status_code)
model_data = res_default.json()
print("Model ID:", model_data["model_id"], "Total classes:", model_data["total_classes"])
assert model_data["total_classes"] > 0

print("\n2. Testing Demo Video Generation...")
res_demo = client.post("/api/media/generate-demo")
demo_data = res_demo.json()
print("Demo media_id:", demo_data["media_id"], "Dimensions:", demo_data["width"], "x", demo_data["height"])

print("\n3. Testing Video Batch Processing Pipeline...")
payload = {
    "media_id": demo_data["media_id"],
    "model_id": "yolov8n",
    "classes": [2, 3, 5, 7],
    "line": {
        "x1": 480,
        "y1": 50,
        "x2": 480,
        "y2": 500
    },
    "conf": 0.2,
    "iou": 0.45
}
res_proc = client.post("/api/process/video", json=payload)
proc_data = res_proc.json()
task_id = proc_data["task_id"]
print("Task ID created:", task_id, "Status:", proc_data["status"])

print("\n4. Polling Task Status...")
completed = False
for _ in range(60):
    time.sleep(1.0)
    res_status = client.get(f"/api/process/status/{task_id}")
    status_data = res_status.json()
    cur = status_data.get("current_frame", 0)
    tot = status_data.get("total_frames", 0)
    prog = status_data.get("progress", 0)
    inc = status_data.get("in_count", 0)
    outc = status_data.get("out_count", 0)
    st = status_data.get("status")
    print(f"Frame: {cur}/{tot} | Progress: {prog} | In: {inc} | Out: {outc} | Status: {st}")
    if st == "completed":
        completed = True
        print("\nSUCCESS! Processed output URL:", status_data["output_url"])
        break
    elif st == "failed":
        print("FAILED:", status_data.get("error"))
        break

assert completed, "Task failed to complete in time"
print("\nALL INTEGRATION TESTS PASSED!")

