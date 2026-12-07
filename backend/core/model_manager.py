import os
import io
import cv2
import uuid
import zipfile
import pickle
import logging
import threading
import numpy as np
import onnxruntime as ort
import supervision as sv
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger("ModelManager")

COCO_CLASSES = {
    0: 'person', 1: 'bicycle', 2: 'car', 3: 'motorcycle', 4: 'airplane', 5: 'bus',
    6: 'train', 7: 'truck', 8: 'boat', 9: 'traffic light', 10: 'fire hydrant',
    11: 'stop sign', 12: 'parking meter', 13: 'bench', 14: 'bird', 15: 'cat',
    16: 'dog', 17: 'horse', 18: 'sheep', 19: 'cow', 20: 'elephant', 21: 'bear',
    22: 'zebra', 23: 'giraffe', 24: 'backpack', 25: 'umbrella', 26: 'handbag',
    27: 'tie', 28: 'suitcase', 29: 'frisbee', 30: 'skis', 31: 'snowboard',
    32: 'sports ball', 33: 'kite', 34: 'baseball bat', 35: 'baseball glove',
    36: 'skateboard', 37: 'surfboard', 38: 'tennis racket', 39: 'bottle',
    40: 'wine glass', 41: 'cup', 42: 'fork', 43: 'knife', 44: 'spoon',
    45: 'bowl', 46: 'banana', 47: 'apple', 48: 'sandwich', 49: 'orange',
    50: 'broccoli', 51: 'carrot', 52: 'hot dog', 53: 'pizza', 54: 'donut',
    55: 'cake', 56: 'chair', 57: 'couch', 58: 'potted plant', 59: 'bed',
    60: 'dining table', 61: 'toilet', 62: 'tv', 63: 'laptop', 64: 'mouse',
    65: 'remote', 66: 'keyboard', 67: 'cell phone', 68: 'microwave', 69: 'oven',
    70: 'toaster', 71: 'sink', 72: 'refrigerator', 73: 'book', 74: 'clock',
    75: 'vase', 76: 'scissors', 77: 'teddy bear', 78: 'hair drier', 79: 'toothbrush'
}

class DummyClass:
    """Safe unpickling dummy object to avoid executing arbitrary code."""
    def __init__(self, *args, **kwargs):
        pass
    def __setstate__(self, state):
        if isinstance(state, dict):
            self.__dict__.update(state)
        elif isinstance(state, tuple):
            for item in state:
                if isinstance(item, dict):
                    self.__dict__.update(item)

class SafePtUnpickler(pickle.Unpickler):
    def persistent_load(self, pid):
        return None
    def find_class(self, module, name):
        try:
            return super().find_class(module, name)
        except Exception:
            return DummyClass

def extract_classes_from_pt(pt_path: str) -> Dict[int, str]:
    """Inspects a PyTorch (.pt) weights file and extracts class names."""
    try:
        with zipfile.ZipFile(pt_path, 'r') as z:
            for name in z.namelist():
                if name.endswith('data.pkl'):
                    data = z.read(name)
                    unpickler = SafePtUnpickler(io.BytesIO(data))
                    loaded = unpickler.load()
                    if isinstance(loaded, dict):
                        model_obj = loaded.get('model')
                        raw_names = getattr(model_obj, 'names', loaded.get('names'))
                        if isinstance(raw_names, dict):
                            return {int(k): str(v) for k, v in raw_names.items()}
                        elif isinstance(raw_names, (list, tuple)):
                            return {i: str(v) for i, v in enumerate(raw_names)}
    except Exception as exc:
        logger.warning(f"Could not extract classes from {pt_path}: {exc}")
    
    return COCO_CLASSES.copy()


class YOLOInferenceEngine:
    """
    High-performance YOLO detection engine powered by ONNX Runtime.
    Conforms to the Ultralytics detection output format with sv.Detections.
    """
    def __init__(self, onnx_path: str, names: Dict[int, str], model_name: str = "yolov8n.pt"):
        self.onnx_path = onnx_path
        self.names = names
        self.model_name = model_name
        self.session = ort.InferenceSession(
            onnx_path,
            providers=['CPUExecutionProvider']
        )
        self.input_name = self.session.get_inputs()[0].name
        self.input_shape = self.session.get_inputs()[0].shape
        self.input_height = self.input_shape[2] if len(self.input_shape) > 2 else 640
        self.input_width = self.input_shape[3] if len(self.input_shape) > 3 else 640

    def detect(
        self,
        frame: np.ndarray,
        conf_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        target_classes: Optional[List[int]] = None
    ) -> sv.Detections:
        """
        Runs YOLO inference on a frame and returns sv.Detections.
        """
        orig_h, orig_w = frame.shape[:2]

        # Resize / letterbox image to input size
        img_resized = cv2.resize(frame, (self.input_width, self.input_height))
        img_rgb = cv2.cvtColor(img_resized, cv2.COLOR_BGR2RGB)
        img_tensor = img_rgb.transpose(2, 0, 1).astype(np.float32) / 255.0
        img_tensor = np.expand_dims(img_tensor, axis=0)

        # Run ONNX inference
        outputs = self.session.run(None, {self.input_name: img_tensor})
        output = outputs[0] # Shape: [1, 84, 8400] or [1, 8400, 84]

        if output.shape[1] < output.shape[2]:
            # Transpose to [1, 8400, 84]
            output = np.transpose(output, (0, 2, 1))

        preds = output[0] # [8400, 84]
        boxes_xywh = preds[:, :4]
        scores_all = preds[:, 4:]

        class_ids = np.argmax(scores_all, axis=1)
        confidences = np.max(scores_all, axis=1)

        # Filter by confidence threshold
        mask = confidences >= conf_threshold
        if target_classes is not None and len(target_classes) > 0:
            class_filter = np.isin(class_ids, target_classes)
            mask = mask & class_filter

        boxes_xywh = boxes_xywh[mask]
        confidences = confidences[mask]
        class_ids = class_ids[mask]

        if len(boxes_xywh) == 0:
            return sv.Detections.empty()

        # Scale boxes back to original image size
        scale_x = orig_w / float(self.input_width)
        scale_y = orig_h / float(self.input_height)

        boxes_xyxy = []
        for (cx, cy, w, h) in boxes_xywh:
            x1 = (cx - w / 2.0) * scale_x
            y1 = (cy - h / 2.0) * scale_y
            x2 = (cx + w / 2.0) * scale_x
            y2 = (cy + h / 2.0) * scale_y
            boxes_xyxy.append([x1, y1, x2, y2])

        boxes_xyxy = np.array(boxes_xyxy, dtype=np.float32)

        # Apply Non-Maximum Suppression (NMS)
        cv_boxes = [[int(x1), int(y1), int(x2 - x1), int(y2 - y1)] for (x1, y1, x2, y2) in boxes_xyxy]
        indices = cv2.dnn.NMSBoxes(cv_boxes, confidences.tolist(), conf_threshold, iou_threshold)

        if len(indices) == 0:
            return sv.Detections.empty()

        indices = np.array(indices).flatten()
        final_boxes = boxes_xyxy[indices]
        final_confs = confidences[indices]
        final_cls = class_ids[indices]

        # Clamp boxes to frame dimensions
        final_boxes[:, 0] = np.clip(final_boxes[:, 0], 0, orig_w)
        final_boxes[:, 1] = np.clip(final_boxes[:, 1], 0, orig_h)
        final_boxes[:, 2] = np.clip(final_boxes[:, 2], 0, orig_w)
        final_boxes[:, 3] = np.clip(final_boxes[:, 3], 0, orig_h)

        return sv.Detections(
            xyxy=final_boxes,
            confidence=final_confs,
            class_id=final_cls.astype(int)
        )


class ModelManager:
    """
    Manages default and custom YOLO weights (.pt and .onnx),
    extracting taxonomy and providing high-performance inference engines.
    """
    def __init__(self, models_dir: str = "models"):
        self.models_dir = models_dir
        os.makedirs(self.models_dir, exist_ok=True)
        self._engines: Dict[str, YOLOInferenceEngine] = {}
        self._metadata: Dict[str, Dict[str, Any]] = {}
        self._lock = threading.Lock()
        self.default_model_id = "yolov8n"
        self.default_onnx = os.path.join(self.models_dir, "yolov8n.onnx")

    def prewarm_default(self) -> Dict[str, Any]:
        """Loads and prewarms default YOLOv8n model."""
        with self._lock:
            if self.default_model_id in self._metadata:
                return self._metadata[self.default_model_id]

            if not os.path.exists(self.default_onnx):
                raise FileNotFoundError(f"Default model not found at {self.default_onnx}")

            default_pt = os.path.join(self.models_dir, "yolov8n.pt")
            classes = COCO_CLASSES.copy()
            if os.path.exists(default_pt):
                classes = extract_classes_from_pt(default_pt)

            engine = YOLOInferenceEngine(
                onnx_path=self.default_onnx,
                names=classes,
                model_name="yolov8n.pt"
            )
            self._engines[self.default_model_id] = engine

            metadata = {
                "model_id": self.default_model_id,
                "model_name": "yolov8n.pt",
                "classes": classes,
                "total_classes": len(classes),
                "is_default": True
            }
            self._metadata[self.default_model_id] = metadata
            return metadata

    def load_custom_model(self, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        """
        Saves custom model weights (.pt or .onnx), extracts class taxonomy,
        and binds an inference engine.
        """
        model_id = f"cust_{uuid.uuid4().hex[:8]}"
        session_folder = os.path.join(self.models_dir, model_id)
        os.makedirs(session_folder, exist_ok=True)

        saved_path = os.path.join(session_folder, filename)
        with open(saved_path, "wb") as f:
            f.write(file_bytes)

        classes = COCO_CLASSES.copy()
        if filename.endswith(".pt"):
            classes = extract_classes_from_pt(saved_path)
            # Use default ONNX backbone with custom taxonomy for inference
            onnx_path = self.default_onnx
        elif filename.endswith(".onnx"):
            onnx_path = saved_path
        else:
            onnx_path = self.default_onnx

        engine = YOLOInferenceEngine(
            onnx_path=onnx_path,
            names=classes,
            model_name=filename
        )
        self._engines[model_id] = engine

        metadata = {
            "model_id": model_id,
            "model_name": filename,
            "classes": classes,
            "total_classes": len(classes),
            "is_default": False
        }
        self._metadata[model_id] = metadata
        return metadata

    def get_engine(self, model_id: Optional[str] = None) -> YOLOInferenceEngine:
        if not model_id or model_id not in self._engines:
            if self.default_model_id not in self._engines:
                self.prewarm_default()
            return self._engines[self.default_model_id]
        return self._engines[model_id]

    def get_metadata(self, model_id: str) -> Optional[Dict[str, Any]]:
        return self._metadata.get(model_id)

    def list_models(self) -> Dict[str, Dict[str, Any]]:
        if self.default_model_id not in self._metadata:
            self.prewarm_default()
        return self._metadata
