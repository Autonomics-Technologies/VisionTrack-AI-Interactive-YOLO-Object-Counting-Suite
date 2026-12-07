import cv2
import inspect
import numpy as np
from typing import List, Optional, Tuple, Dict, Any
import supervision as sv
from core.model_manager import YOLOInferenceEngine

class SimpleByteTracker:
    """
    Multi-Object Tracker (MOT) combining velocity prediction, IoU association,
    and center-distance fallback so fast/normal-speed objects keep their track IDs.
    """
    def __init__(self, iou_threshold: float = 0.15, max_age: int = 30):
        self.iou_threshold = iou_threshold
        self.max_age = max_age
        self.next_id = 1
        # track_id -> {'box': np.ndarray, 'vel': np.ndarray, 'class_id': int, 'age': int, 'hits': int}
        self.tracks: Dict[int, Dict[str, Any]] = {}

    @staticmethod
    def _center(box: np.ndarray) -> np.ndarray:
        return np.array([(box[0] + box[2]) * 0.5, (box[1] + box[3]) * 0.5], dtype=np.float32)

    def _predict_box(self, track: Dict[str, Any]) -> np.ndarray:
        # Predict current position using smoothed velocity
        vx, vy = track['vel']
        shift = np.array([vx, vy, vx, vy], dtype=np.float32)
        return track['box'] + shift

    def update(self, detections: sv.Detections) -> sv.Detections:
        if len(detections) == 0:
            for tid in list(self.tracks.keys()):
                self.tracks[tid]['age'] += 1
                self.tracks[tid]['box'] = self._predict_box(self.tracks[tid])
                self.tracks[tid]['vel'] *= 0.85
                if self.tracks[tid]['age'] > self.max_age:
                    del self.tracks[tid]
            detections.tracker_id = np.array([], dtype=int)
            return detections

        det_boxes = detections.xyxy.astype(np.float32)
        det_classes = detections.class_id if detections.class_id is not None else np.zeros(len(detections), dtype=int)
        assigned_ids = np.zeros(len(detections), dtype=int)

        if len(self.tracks) > 0:
            track_ids = list(self.tracks.keys())
            pred_boxes = np.array([self._predict_box(self.tracks[tid]) for tid in track_ids], dtype=np.float32)
            ious = sv.box_iou_batch(pred_boxes, det_boxes)

            matched_tracks = set()
            matched_dets = set()

            # Stage 1: Greedy matching by IoU on velocity-predicted boxes
            sorted_indices = np.unravel_index(np.argsort(-ious, axis=None), ious.shape)
            for r, c in zip(sorted_indices[0], sorted_indices[1]):
                if ious[r, c] < self.iou_threshold:
                    break
                if r in matched_tracks or c in matched_dets:
                    continue
                tid = track_ids[r]
                self._update_track(tid, det_boxes[c], int(det_classes[c]))
                assigned_ids[c] = tid
                matched_tracks.add(r)
                matched_dets.add(c)

            # Stage 2: Center-distance fallback for fast-moving objects (IoU == 0)
            unmatched_tracks = [r for r in range(len(track_ids)) if r not in matched_tracks]
            unmatched_dets = [c for c in range(len(det_boxes)) if c not in matched_dets]

            if unmatched_tracks and unmatched_dets:
                candidates = []
                for r in unmatched_tracks:
                    tid = track_ids[r]
                    tr = self.tracks[tid]
                    p_box = pred_boxes[r]
                    p_center = self._center(p_box)
                    tw = max(1.0, p_box[2] - p_box[0])
                    th = max(1.0, p_box[3] - p_box[1])

                    for c in unmatched_dets:
                        if tr['class_id'] != int(det_classes[c]):
                            continue
                        d_box = det_boxes[c]
                        d_center = self._center(d_box)
                        dw = max(1.0, d_box[2] - d_box[0])
                        dh = max(1.0, d_box[3] - d_box[1])

                        dist = float(np.linalg.norm(p_center - d_center))
                        max_dist = max(140.0, 2.8 * max(tw, th, dw, dh)) * (1.0 + 0.15 * min(tr['age'], 5))
                        if dist <= max_dist:
                            candidates.append((dist, r, c))

                candidates.sort(key=lambda x: x[0])
                for dist, r, c in candidates:
                    if r in matched_tracks or c in matched_dets:
                        continue
                    tid = track_ids[r]
                    self._update_track(tid, det_boxes[c], int(det_classes[c]))
                    assigned_ids[c] = tid
                    matched_tracks.add(r)
                    matched_dets.add(c)

            # Age unmatched existing tracks
            for idx, tid in enumerate(track_ids):
                if idx not in matched_tracks:
                    self.tracks[tid]['age'] += 1
                    self.tracks[tid]['box'] = self._predict_box(self.tracks[tid])
                    self.tracks[tid]['vel'] *= 0.85
                    if self.tracks[tid]['age'] > self.max_age:
                        del self.tracks[tid]

        # Allocate new track IDs for unmatched detections
        for i in range(len(detections)):
            if assigned_ids[i] == 0:
                tid = self.next_id
                self.next_id += 1
                assigned_ids[i] = tid
                self.tracks[tid] = {
                    'box': det_boxes[i].copy(),
                    'vel': np.zeros(2, dtype=np.float32),
                    'class_id': int(det_classes[i]),
                    'age': 0,
                    'hits': 1
                }

        detections.tracker_id = assigned_ids
        return detections

    def _update_track(self, tid: int, new_box: np.ndarray, class_id: int):
        tr = self.tracks[tid]
        dt = max(1, tr['age'] + 1)
        inst_vel = (self._center(new_box) - self._center(tr['box'])) / float(dt)
        tr['vel'] = 0.55 * tr['vel'] + 0.45 * inst_vel
        tr['box'] = new_box.copy()
        tr['class_id'] = class_id
        tr['age'] = 0
        tr['hits'] += 1


class VisionTrackerPipeline:
    """
    Coordinates YOLO detection, ByteTrack MOT, and Supervision LineZone
    for bidirectional crossing counts and visual overlays.
    """
    def __init__(
        self,
        engine: YOLOInferenceEngine,
        line_coords: Tuple[int, int, int, int], # (x1, y1, x2, y2)
        classes: Optional[List[int]] = None,
        conf: float = 0.25,
        iou: float = 0.45,
        tracker_type: str = "bytetrack.yaml",
        trace_length: int = 25
    ):
        self.engine = engine
        self.x1, self.y1, self.x2, self.y2 = [int(v) for v in line_coords]
        self.classes = classes
        self.conf = conf
        self.iou = iou
        self.tracker_type = tracker_type

        # Multi-Object Tracker
        self.tracker = SimpleByteTracker(iou_threshold=0.25, max_age=30)

        # Supervision LineZone for bidirectional counting
        self.start_point = sv.Point(self.x1, self.y1)
        self.end_point = sv.Point(self.x2, self.y2)
        self.line_zone = sv.LineZone(start=self.start_point, end=self.end_point)

        # Annotators
        try:
            self.box_annotator = sv.BoxAnnotator(thickness=2)
        except Exception:
            self.box_annotator = None

        try:
            self.label_annotator = sv.LabelAnnotator(text_scale=0.5, text_thickness=1)
        except Exception:
            self.label_annotator = None

        try:
            self.line_zone_annotator = sv.LineZoneAnnotator(thickness=2, text_thickness=1, text_scale=0.6)
        except Exception:
            self.line_zone_annotator = None

        try:
            self.trace_annotator = sv.TraceAnnotator(trace_length=trace_length, thickness=2)
        except Exception:
            self.trace_annotator = None

        self.fps = 0.0

    def update_line(self, x1: int, y1: int, x2: int, y2: int):
        """Updates line coordinates while retaining current crossing counts."""
        self.x1, self.y1, self.x2, self.y2 = int(x1), int(y1), int(x2), int(y2)
        self.start_point = sv.Point(self.x1, self.y1)
        self.end_point = sv.Point(self.x2, self.y2)
        
        old_in = self.line_zone.in_count
        old_out = self.line_zone.out_count
        self.line_zone = sv.LineZone(start=self.start_point, end=self.end_point)
        self.line_zone.in_count = old_in
        self.line_zone.out_count = old_out

    def process_frame(self, frame: np.ndarray, calc_fps: float = 0.0) -> Tuple[np.ndarray, Dict[str, Any]]:
        """
        Runs detection -> tracking -> LineZone trigger -> visual annotation.
        Returns (annotated_frame, telemetry).
        """
        self.fps = calc_fps
        annotated_frame = frame.copy()

        # 1. Run YOLO inference
        detections = self.engine.detect(
            frame=frame,
            conf_threshold=self.conf,
            iou_threshold=self.iou,
            target_classes=self.classes
        )

        # 2. Update Multi-Object Tracker (MOT)
        detections = self.tracker.update(detections)

        # 3. Trigger LineZone bidirectional crossing check
        if detections.tracker_id is not None and len(detections.tracker_id) > 0:
            self.line_zone.trigger(detections=detections)

            # Build readable labels
            labels = []
            for i in range(len(detections)):
                tid = detections.tracker_id[i]
                cid = detections.class_id[i]
                conf = detections.confidence[i]
                cname = self.engine.names.get(cid, f"class_{cid}")
                labels.append(f"#{tid} {cname} {conf:.2f}")

            # Trace trail overlay
            if self.trace_annotator is not None:
                try:
                    annotated_frame = self.trace_annotator.annotate(
                        scene=annotated_frame,
                        detections=detections
                    )
                except Exception:
                    pass

            # Bounding boxes
            if self.box_annotator is not None:
                try:
                    annotated_frame = self.box_annotator.annotate(
                        scene=annotated_frame,
                        detections=detections
                    )
                except Exception:
                    pass

            # Labels
            if self.label_annotator is not None:
                try:
                    annotated_frame = self.label_annotator.annotate(
                        scene=annotated_frame,
                        detections=detections,
                        labels=labels
                    )
                except Exception:
                    pass

        # 4. Annotate Counting Line
        annotated_frame = self._annotate_line(annotated_frame)

        active_count = len(detections.tracker_id) if detections.tracker_id is not None else 0
        telemetry = {
            "fps": round(self.fps, 1),
            "in_count": int(self.line_zone.in_count),
            "out_count": int(self.line_zone.out_count),
            "total_count": int(self.line_zone.in_count + self.line_zone.out_count),
            "active_tracks": int(active_count)
        }

        return annotated_frame, telemetry

    def _annotate_line(self, frame: np.ndarray) -> np.ndarray:
        """Renders the line zone with count badge."""
        if self.line_zone_annotator is not None:
            try:
                sig = inspect.signature(self.line_zone_annotator.annotate)
                if "frame" in sig.parameters:
                    return self.line_zone_annotator.annotate(frame=frame, line_counter=self.line_zone)
                elif "scene" in sig.parameters:
                    return self.line_zone_annotator.annotate(scene=frame, line_counter=self.line_zone)
                else:
                    return self.line_zone_annotator.annotate(frame, self.line_zone)
            except Exception:
                pass

        # Fallback OpenCV rendering
        cv2.line(frame, (self.x1, self.y1), (self.x2, self.y2), (0, 255, 255), 3)
        cv2.circle(frame, (self.x1, self.y1), 6, (0, 0, 255), -1)
        cv2.circle(frame, (self.x2, self.y2), 6, (255, 0, 0), -1)

        mx, my = (self.x1 + self.x2) // 2, (self.y1 + self.y2) // 2
        badge = f"IN: {self.line_zone.in_count} | OUT: {self.line_zone.out_count}"
        cv2.putText(frame, badge, (mx + 10, my - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 0), 3)
        cv2.putText(frame, badge, (mx + 10, my - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        return frame
