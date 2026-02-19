"""
GestureDesk — Gesture Engine
Real-time hand gesture detection using MediaPipe Tasks API + scikit-learn MLP.
"""

import cv2
import mediapipe as mp
from mediapipe.tasks.python.vision import (
    HandLandmarker,
    HandLandmarkerOptions,
    RunningMode,
)
from mediapipe.tasks.python import BaseOptions
import numpy as np
import json
import os
import time
import threading
from enum import Enum


class EngineState(Enum):
    IDLE = "idle"
    DETECTING = "detecting"
    RECORDING = "recording"
    TRAINING = "training"
    READY = "ready"
    ERROR = "error"


# Hand landmark connections for drawing
HAND_CONNECTIONS = [
    (0, 1), (1, 2), (2, 3), (3, 4),       # Thumb
    (0, 5), (5, 6), (6, 7), (7, 8),       # Index
    (0, 9), (9, 10), (10, 11), (11, 12),   # Middle
    (0, 13), (13, 14), (14, 15), (15, 16), # Ring
    (0, 17), (17, 18), (18, 19), (19, 20), # Pinky
    (5, 9), (9, 13), (13, 17),             # Palm
]


class GestureEngine:
    """Core gesture detection engine with MediaPipe hand tracking."""

    LANDMARK_COUNT = 21
    FEATURE_DIM = 42  # 21 landmarks × 2 (x, y)

    def __init__(self, data_dir="gesture_data", model_path="gesture_model.pkl"):
        self.data_dir = data_dir
        self.model_path = model_path
        self.state = EngineState.IDLE
        self.model = None
        self.label_encoder = None
        self.scaler = None
        self.lock = threading.Lock()

        # Detection state
        self.current_gesture = None
        self.current_confidence = 0.0
        self.last_action_time = 0
        self.cooldown = 0.5  # seconds

        # Recording state
        self.recording_name = None
        self.recording_samples = []
        self.recording_target = 0
        self.recording_progress = 0

        # Training state
        self.training_progress = 0
        self.training_message = ""

        # MediaPipe model path
        script_dir = os.path.dirname(os.path.abspath(__file__))
        self.hand_model_path = os.path.join(script_dir, "hand_landmarker.task")

        # Hand landmarker (initialized on start)
        self.landmarker = None

        # Video capture
        self.cap = None
        self.running = False

        # Ensure data directory exists
        os.makedirs(self.data_dir, exist_ok=True)

        # Try to load existing model
        self._load_model()

    def _load_model(self):
        """Load trained model if it exists."""
        try:
            if os.path.exists(self.model_path):
                import joblib
                data = joblib.load(self.model_path)
                self.model = data["model"]
                self.label_encoder = data["label_encoder"]
                self.scaler = data.get("scaler")  # StandardScaler for feature normalization
                self.state = EngineState.READY
                return True
        except Exception as e:
            print(f"[GestureEngine] Could not load model: {e}")
        return False

    def extract_features(self, landmarks):
        """Extract 42D feature vector from hand landmarks.

        Wrist-centered, span-normalized.
        landmarks: list of mediapipe NormalizedLandmark objects
        """
        coords = []
        for lm in landmarks:
            coords.append([lm.x, lm.y])

        coords = np.array(coords)

        # Center on wrist (landmark 0)
        wrist = coords[0]
        centered = coords - wrist

        # Normalize by max distance from wrist
        distances = np.linalg.norm(centered, axis=1)
        max_dist = np.max(distances)
        if max_dist > 0:
            centered = centered / max_dist

        return centered.flatten().tolist()

    def _draw_landmarks(self, frame, landmarks, w, h):
        """Draw hand landmarks and connections on frame."""
        # Draw connections
        for start_idx, end_idx in HAND_CONNECTIONS:
            x1 = int(landmarks[start_idx].x * w)
            y1 = int(landmarks[start_idx].y * h)
            x2 = int(landmarks[end_idx].x * w)
            y2 = int(landmarks[end_idx].y * h)
            cv2.line(frame, (x1, y1), (x2, y2), (0, 229, 255), 2, cv2.LINE_AA)

        # Draw landmark points
        for lm in landmarks:
            x = int(lm.x * w)
            y = int(lm.y * h)
            cv2.circle(frame, (x, y), 4, (255, 255, 255), -1, cv2.LINE_AA)
            cv2.circle(frame, (x, y), 6, (0, 229, 255), 1, cv2.LINE_AA)

    def start(self):
        """Start the gesture detection system."""
        with self.lock:
            if self.running:
                return {"success": True, "message": "Already running"}

            try:
                # Check for hand landmarker model
                if not os.path.exists(self.hand_model_path):
                    self.state = EngineState.ERROR
                    return {
                        "success": False,
                        "message": "Hand landmarker model not found. Download hand_landmarker.task.",
                    }

                self.cap = cv2.VideoCapture(0)
                if not self.cap.isOpened():
                    self.state = EngineState.ERROR
                    return {"success": False, "message": "Cannot open camera"}

                self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
                self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
                self.cap.set(cv2.CAP_PROP_FPS, 30)

                # Create HandLandmarker with Tasks API
                options = HandLandmarkerOptions(
                    base_options=BaseOptions(model_asset_path=self.hand_model_path),
                    running_mode=RunningMode.IMAGE,
                    num_hands=1,
                    min_hand_detection_confidence=0.6,
                    min_hand_presence_confidence=0.5,
                    min_tracking_confidence=0.5,
                )
                self.landmarker = HandLandmarker.create_from_options(options)

                self.running = True
                if self.model is not None:
                    self.state = EngineState.DETECTING
                else:
                    self.state = EngineState.IDLE

                return {"success": True, "message": "Detection started"}
            except Exception as e:
                self.state = EngineState.ERROR
                return {"success": False, "message": str(e)}

    def stop(self):
        """Stop the gesture detection system."""
        with self.lock:
            self.running = False
            if self.landmarker:
                self.landmarker.close()
                self.landmarker = None
            if self.cap:
                self.cap.release()
                self.cap = None
            self.state = EngineState.IDLE
            self.current_gesture = None
            self.current_confidence = 0.0
        return {"success": True, "message": "Detection stopped"}

    def process_frame(self, frame):
        """Process a single frame. Returns (annotated_frame, gesture, confidence)."""
        if frame is None or self.landmarker is None:
            return frame, None, 0.0

        h, w = frame.shape[:2]

        # Convert to MediaPipe Image
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

        # Detect hand landmarks
        result = self.landmarker.detect(mp_image)

        gesture = None
        confidence = 0.0
        hand_detected = False

        if result.hand_landmarks:
            for hand_landmarks in result.hand_landmarks:
                hand_detected = True

                # Draw landmarks manually
                self._draw_landmarks(frame, hand_landmarks, w, h)

                # Extract features
                features = self.extract_features(hand_landmarks)

                # Recording mode
                if self.state == EngineState.RECORDING:
                    self.recording_samples.append(features)
                    self.recording_progress = len(self.recording_samples)
                    if len(self.recording_samples) >= self.recording_target:
                        self._save_recording()

                # Classification mode
                elif self.model is not None and self.state in (
                    EngineState.DETECTING,
                    EngineState.READY,
                ):
                    try:
                        features_arr = np.array(features).reshape(1, -1)
                        if self.scaler is not None:
                            features_arr = self.scaler.transform(features_arr)
                        with np.errstate(divide='ignore', over='ignore', invalid='ignore'):
                            proba = self.model.predict_proba(features_arr)[0]
                        # Safety: skip if model produced NaN/Inf
                        if np.any(np.isnan(proba)) or np.any(np.isinf(proba)):
                            continue
                        max_idx = np.argmax(proba)
                        confidence = float(proba[max_idx])
                        if confidence > 0.6:
                            gesture = self.label_encoder.inverse_transform([max_idx])[0]
                    except Exception as e:
                        print(f"[GestureEngine] Classification error: {e}")

        # Update state
        self.current_gesture = gesture
        self.current_confidence = confidence if hand_detected else 0.0

        # Draw overlay
        self._draw_overlay(frame, gesture, confidence, hand_detected)

        return frame, gesture, confidence

    def _draw_overlay(self, frame, gesture, confidence, hand_detected):
        """Draw status overlay on frame."""
        h, w = frame.shape[:2]

        # Semi-transparent background for text
        overlay = frame.copy()
        cv2.rectangle(overlay, (0, 0), (w, 50), (10, 14, 26), -1)
        cv2.addWeighted(overlay, 0.7, frame, 0.3, 0, frame)

        # State text
        state_text = self.state.value.upper()
        state_color = {
            EngineState.IDLE: (128, 128, 128),
            EngineState.DETECTING: (255, 229, 0),
            EngineState.RECORDING: (0, 0, 255),
            EngineState.TRAINING: (0, 183, 255),
            EngineState.READY: (0, 200, 83),
            EngineState.ERROR: (82, 82, 255),
        }.get(self.state, (255, 255, 255))

        cv2.putText(frame, state_text, (10, 35), cv2.FONT_HERSHEY_SIMPLEX, 0.7, state_color, 2)

        if self.state == EngineState.RECORDING:
            progress_text = f"Recording: {self.recording_progress}/{self.recording_target}"
            cv2.putText(frame, progress_text, (200, 35), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)

            # Progress bar
            bar_w = int((self.recording_progress / max(self.recording_target, 1)) * (w - 20))
            cv2.rectangle(frame, (10, h - 30), (10 + bar_w, h - 10), (0, 0, 255), -1)
            cv2.rectangle(frame, (10, h - 30), (w - 10, h - 10), (80, 80, 80), 2)

        elif gesture:
            gesture_text = f"{gesture} ({confidence:.0%})"
            cv2.putText(frame, gesture_text, (200, 35), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 229, 0), 2)

            # Confidence bar
            bar_w = int(confidence * (w - 20))
            bar_color = (
                (0, 200, 83) if confidence > 0.8
                else (0, 183, 255) if confidence > 0.6
                else (0, 100, 255)
            )
            cv2.rectangle(frame, (10, h - 30), (10 + bar_w, h - 10), bar_color, -1)
            cv2.rectangle(frame, (10, h - 30), (w - 10, h - 10), (80, 80, 80), 2)

        elif not hand_detected:
            cv2.putText(frame, "No hand detected", (200, 35), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (128, 128, 128), 1)

    def start_recording(self, name, num_samples=30):
        """Start recording gesture samples."""
        with self.lock:
            if self.state == EngineState.RECORDING:
                return {"success": False, "message": "Already recording"}
            if not self.running:
                return {"success": False, "message": "Engine not running. Start detection first."}

            self.recording_name = name
            self.recording_samples = []
            self.recording_target = num_samples
            self.recording_progress = 0
            self.state = EngineState.RECORDING

            return {
                "success": True,
                "message": f"Recording '{name}' — show gesture for {num_samples} frames",
            }

    def _save_recording(self):
        """Save recorded samples to disk (appends to existing samples)."""
        try:
            gesture_dir = os.path.join(self.data_dir, self.recording_name)
            os.makedirs(gesture_dir, exist_ok=True)

            # Find the next sample index (append, don't overwrite)
            existing = [f for f in os.listdir(gesture_dir) if f.endswith(".json")]
            start_idx = len(existing)

            for i, sample in enumerate(self.recording_samples):
                path = os.path.join(gesture_dir, f"sample_{start_idx + i}.json")
                with open(path, "w") as f:
                    json.dump(sample, f)

            total = start_idx + len(self.recording_samples)
            print(f"[GestureEngine] Saved {len(self.recording_samples)} samples for '{self.recording_name}' (total: {total})")

            self.state = EngineState.READY if self.model else EngineState.IDLE
            self.recording_name = None
            self.recording_samples = []
            self.recording_progress = 0
        except Exception as e:
            print(f"[GestureEngine] Save recording error: {e}")
            self.state = EngineState.ERROR

    def cancel_recording(self):
        """Cancel an active recording."""
        with self.lock:
            if self.state == EngineState.RECORDING:
                self.state = EngineState.READY if self.model else EngineState.IDLE
                self.recording_name = None
                self.recording_samples = []
                self.recording_progress = 0
                return {"success": True, "message": "Recording cancelled"}
            return {"success": False, "message": "Not recording"}

    def delete_gesture(self, name):
        """Delete a gesture and its samples."""
        import shutil

        gesture_dir = os.path.join(self.data_dir, name)
        if os.path.exists(gesture_dir):
            shutil.rmtree(gesture_dir)
            return {"success": True, "message": f"Gesture '{name}' deleted"}
        return {"success": False, "message": f"Gesture '{name}' not found"}

    def get_gestures(self):
        """List all saved gestures with sample counts."""
        gestures = []
        if os.path.exists(self.data_dir):
            for name in sorted(os.listdir(self.data_dir)):
                gesture_dir = os.path.join(self.data_dir, name)
                if os.path.isdir(gesture_dir):
                    samples = len(
                        [f for f in os.listdir(gesture_dir) if f.endswith(".json")]
                    )
                    gestures.append({"name": name, "samples": samples})
        return gestures

    def get_status(self):
        """Get current engine status."""
        return {
            "state": self.state.value,
            "running": self.running,
            "gesture": self.current_gesture,
            "confidence": round(self.current_confidence, 3),
            "model_loaded": self.model is not None,
            "recording": {
                "active": self.state == EngineState.RECORDING,
                "name": self.recording_name,
                "progress": self.recording_progress,
                "target": self.recording_target,
            },
            "training": {
                "active": self.state == EngineState.TRAINING,
                "progress": self.training_progress,
                "message": self.training_message,
            },
        }

    def set_training_state(self, active, progress=0, message=""):
        """Update training state (called by trainer)."""
        with self.lock:
            if active:
                self.state = EngineState.TRAINING
            else:
                self.state = EngineState.READY if self.model else EngineState.IDLE
            self.training_progress = progress
            self.training_message = message

    def gen_frames(self):
        """Generator yielding MJPEG frames."""
        while self.running and self.cap and self.cap.isOpened():
            ret, frame = self.cap.read()
            if not ret:
                continue

            frame = cv2.flip(frame, 1)  # Mirror for natural interaction
            frame, gesture, confidence = self.process_frame(frame)

            _, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
            yield (
                b"--frame\r\n"
                b"Content-Type: image/jpeg\r\n\r\n" + buffer.tobytes() + b"\r\n"
            )

            time.sleep(0.033)  # ~30fps cap
