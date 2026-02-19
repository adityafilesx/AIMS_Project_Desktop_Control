"""
GestureCtrl — Python ML Service
WebSocket server for hand gesture detection, recording, training, and desktop action execution.
Uses MediaPipe for hand landmarks, scikit-learn KNN for classification, pyautogui for actions.
"""

import asyncio
import base64
import json
import logging
import os
import pickle
import platform
import sys
import threading
import time
from collections import deque
from concurrent.futures import ThreadPoolExecutor

import cv2
import mediapipe as mp
import numpy as np
import pyautogui
from pynput.keyboard import Controller as KeyboardController, Key
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.preprocessing import LabelEncoder

try:
    import websockets
except ImportError:
    print("ERROR: 'websockets' package not found. Install with: pip install websockets>=12.0")
    sys.exit(1)

# ─── Logging ──────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("GestureML")

# ─── Safety ───────────────────────────────────────────────────────────────────
pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.05

# ─── Paths ────────────────────────────────────────────────────────────────────
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(BASE_DIR)
DATA_DIR = os.path.join(PROJECT_DIR, "data", "gestures")
MODEL_DIR = os.path.join(PROJECT_DIR, "models")
MODEL_PATH = os.path.join(MODEL_DIR, "gesture_model.pkl")
META_PATH = os.path.join(MODEL_DIR, "gesture_meta.json")

os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(MODEL_DIR, exist_ok=True)

# ─── Detect OS for key mappings ───────────────────────────────────────────────
IS_MAC = platform.system() == "Darwin"
IS_WINDOWS = platform.system() == "Windows"
MOD_KEY = "command" if IS_MAC else "ctrl"
SUPER_KEY = "command" if IS_MAC else "win"

# ─── Action Map ───────────────────────────────────────────────────────────────
keyboard = KeyboardController()


def _hotkey(*keys):
    """Return a lambda that presses a hotkey combination."""
    def action():
        pyautogui.hotkey(*keys)
    return action


def _build_action_map():
    """Build the action map with platform-aware shortcuts."""
    return {
        # Navigation
        "alt_tab": _hotkey("alt", "tab") if not IS_MAC else _hotkey("command", "tab"),
        "switch_window": _hotkey("alt", "tab") if not IS_MAC else _hotkey("command", "tab"),
        "next_tab": _hotkey(MOD_KEY, "tab"),
        "prev_tab": _hotkey(MOD_KEY, "shift", "tab"),
        "go_back": _hotkey("alt", "left") if not IS_MAC else _hotkey("command", "left"),
        "go_forward": _hotkey("alt", "right") if not IS_MAC else _hotkey("command", "right"),
        "close_tab": _hotkey(MOD_KEY, "w"),
        "new_tab": _hotkey(MOD_KEY, "t"),
        # Media
        "play_pause": lambda: pyautogui.press("playpause"),
        "media_next": lambda: pyautogui.press("nexttrack"),
        "media_prev": lambda: pyautogui.press("prevtrack"),
        "volume_up": lambda: pyautogui.press("volumeup"),
        "volume_down": lambda: pyautogui.press("volumedown"),
        "mute": lambda: pyautogui.press("volumemute"),
        # System
        "screenshot": _hotkey(SUPER_KEY, "shift", "s") if not IS_MAC else _hotkey("command", "shift", "4"),
        "lock_screen": _hotkey(SUPER_KEY, "l") if not IS_MAC else _hotkey("command", "control", "q"),
        "show_desktop": _hotkey(SUPER_KEY, "d") if not IS_MAC else lambda: pyautogui.hotkey("fn", "f11"),
        "task_view": _hotkey(SUPER_KEY, "tab") if not IS_MAC else _hotkey("control", "up"),
        "minimize_all": _hotkey(SUPER_KEY, "m") if not IS_MAC else _hotkey("command", "option", "m"),
        # Scroll
        "scroll_up": lambda: pyautogui.scroll(5),
        "scroll_down": lambda: pyautogui.scroll(-5),
        # Misc
        "enter": lambda: pyautogui.press("enter"),
        "escape": lambda: pyautogui.press("escape"),
        "undo": _hotkey(MOD_KEY, "z"),
        "redo": _hotkey(MOD_KEY, "shift", "z") if IS_MAC else _hotkey("ctrl", "y"),
        "copy": _hotkey(MOD_KEY, "c"),
        "paste": _hotkey(MOD_KEY, "v"),
        "none": lambda: None,
    }


ACTION_MAP = None  # lazy-loaded


def get_action_map():
    global ACTION_MAP
    if ACTION_MAP is None:
        ACTION_MAP = _build_action_map()
    return ACTION_MAP


# ─── Gesture Service ─────────────────────────────────────────────────────────

class GestureService:
    """Core ML service managing camera, detection, recording, and training."""

    def __init__(self):
        # Camera
        self.cap = None
        self.camera_active = False
        self.camera_thread = None
        self.camera_lock = threading.Lock()

        # MediaPipe
        self.mp_hands = mp.solutions.hands
        self.mp_draw = mp.solutions.drawing_utils
        self.hands = None

        # ML Model
        self.model = None
        self.label_encoder = None
        self.model_accuracy = 0.0
        self._load_model()

        # Detection settings
        self.confidence_threshold = 0.55
        self.cooldown_ms = 1200
        self.buffer_size = 6
        self.debounce_buffer = deque(maxlen=self.buffer_size)
        self.last_action_time = 0

        # Recording state
        self.recording = False
        self.recording_manual = False  # Manual capture mode
        self.recording_gesture_id = None
        self.recording_gesture_name = None
        self.recording_samples = []
        self.recording_total = 500
        self.recording_count = 0
        self._pending_capture = False  # Flag for manual frame capture

        # Training state
        self.training = False

        # Gesture registry: {gesture_id: {name, icon, action, active, samples}}
        self.gestures = {}

        # Connected WebSocket clients
        self.clients = set()

        # Frame queue for async sending
        self.frame_queue = asyncio.Queue(maxsize=2)

        # Stats
        self.total_detections = 0
        self.total_actions_fired = 0
        self.start_time = time.time()

        # Thread pool for CPU-bound tasks
        self.executor = ThreadPoolExecutor(max_workers=2)

        log.info("GestureService initialized")

    def _load_model(self):
        """Load trained model if it exists."""
        if os.path.exists(MODEL_PATH) and os.path.exists(META_PATH):
            try:
                with open(MODEL_PATH, "rb") as f:
                    data = pickle.load(f)
                self.model = data["model"]
                self.label_encoder = data["label_encoder"]
                with open(META_PATH, "r") as f:
                    meta = json.load(f)
                self.model_accuracy = meta.get("accuracy", 0)
                log.info(f"Model loaded — accuracy: {self.model_accuracy:.1%}")
            except Exception as e:
                log.error(f"Failed to load model: {e}")
                self.model = None
                self.label_encoder = None
        else:
            log.info("No trained model found")

    # ─── Landmark Extraction ──────────────────────────────────────────────

    def extract_landmarks(self, results):
        """Extract 63D feature vector from MediaPipe hand results.
        Normalized relative to wrist (landmark 0).
        """
        if not results.multi_hand_landmarks:
            return None
        hand = results.multi_hand_landmarks[0]
        wrist = hand.landmark[0]
        landmarks = []
        for lm in hand.landmark:
            landmarks.extend([lm.x - wrist.x, lm.y - wrist.y, lm.z - wrist.z])
        arr = np.array(landmarks, dtype=np.float32)
        # Normalize by max absolute value to make scale-invariant
        max_val = np.max(np.abs(arr))
        if max_val > 0:
            arr = arr / max_val
        return arr

    # ─── Camera Thread ────────────────────────────────────────────────────

    def start_camera(self):
        """Start camera capture in a background thread."""
        if self.camera_active:
            return {"success": True, "message": "Camera already active"}

        try:
            self.cap = cv2.VideoCapture(0)
            if not self.cap.isOpened():
                return {"success": False, "message": "Cannot open camera"}

            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
            self.cap.set(cv2.CAP_PROP_FPS, 30)

            self.hands = self.mp_hands.Hands(
                max_num_hands=1,
                min_detection_confidence=0.7,
                min_tracking_confidence=0.5,
            )

            self.camera_active = True
            self.camera_thread = threading.Thread(target=self._camera_loop, daemon=True)
            self.camera_thread.start()

            log.info("Camera started")
            return {"success": True, "message": "Camera started"}
        except Exception as e:
            log.error(f"Camera start failed: {e}")
            return {"success": False, "message": str(e)}

    def stop_camera(self):
        """Stop camera capture."""
        self.camera_active = False
        if self.recording:
            self.recording = False

        if self.cap is not None:
            time.sleep(0.1)
            self.cap.release()
            self.cap = None

        if self.hands is not None:
            self.hands.close()
            self.hands = None

        self.debounce_buffer.clear()
        log.info("Camera stopped")
        return {"success": True, "message": "Camera stopped"}

    def _camera_loop(self):
        """Main camera processing loop running in a background thread."""
        loop = None
        try:
            loop = asyncio.new_event_loop()
        except Exception:
            pass

        while self.camera_active:
            if self.cap is None or not self.cap.isOpened():
                time.sleep(0.03)
                continue

            ret, frame = self.cap.read()
            if not ret:
                time.sleep(0.03)
                continue

            frame = cv2.flip(frame, 1)  # Mirror for natural interaction
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

            detection = {
                "gesture": None,
                "gestureId": None,
                "confidence": 0,
                "action": None,
                "fired": False,
            }

            try:
                results = self.hands.process(rgb)

                if results and results.multi_hand_landmarks:
                    # Draw landmarks
                    for hand_lms in results.multi_hand_landmarks:
                        self.mp_draw.draw_landmarks(
                            frame, hand_lms, self.mp_hands.HAND_CONNECTIONS
                        )

                    landmarks = self.extract_landmarks(results)

                    if landmarks is not None:
                        # Recording mode
                        if self.recording:
                            # In manual mode, only capture when _pending_capture is set
                            should_capture = (not self.recording_manual) or self._pending_capture
                            if should_capture:
                                self.recording_samples.append(landmarks.copy())
                                self.recording_count = len(self.recording_samples)
                                self._pending_capture = False  # Reset manual capture flag
                                # Put recording progress on frame queue
                                try:
                                    self.frame_queue.put_nowait({
                                        "type": "recording_progress",
                                        "gestureId": self.recording_gesture_id,
                                        "recorded": self.recording_count,
                                        "total": self.recording_total,
                                    })
                                except asyncio.QueueFull:
                                    pass

                                if self.recording_count >= self.recording_total:
                                    self._save_recording_samples()
                                    try:
                                        self.frame_queue.put_nowait({
                                            "type": "recording_stopped",
                                            "gestureId": self.recording_gesture_id,
                                            "recorded": self.recording_count,
                                        })
                                    except asyncio.QueueFull:
                                        pass
                                    self.recording = False
                                    self.recording_manual = False
                                    self.recording_gesture_id = None
                                    log.info(f"Recording complete: {self.recording_count} samples")

                        # Detection mode
                        elif self.model is not None and self.label_encoder is not None:
                            prediction = self.model.predict([landmarks])[0]
                            probas = self.model.predict_proba([landmarks])[0]
                            confidence = float(np.max(probas))
                            gesture_name = self.label_encoder.inverse_transform([prediction])[0]

                            self.total_detections += 1
                            detection["gesture"] = gesture_name
                            detection["confidence"] = round(confidence, 3)

                            # Find gesture ID and action
                            for gid, g in self.gestures.items():
                                if g["name"] == gesture_name and g.get("active", True):
                                    detection["gestureId"] = gid
                                    detection["action"] = g.get("action", "none")
                                    break

                            # Debounce buffer
                            self.debounce_buffer.append(gesture_name)

                            # Check if we should fire action
                            if (
                                confidence >= self.confidence_threshold
                                and detection["gestureId"] is not None
                                and detection["action"]
                                and detection["action"] != "none"
                                and len(self.debounce_buffer) >= self.buffer_size
                            ):
                                # All last N predictions must agree
                                if all(p == gesture_name for p in self.debounce_buffer):
                                    now = time.time() * 1000
                                    if now - self.last_action_time >= self.cooldown_ms:
                                        self._fire_action(detection["action"])
                                        detection["fired"] = True
                                        self.last_action_time = now
                                        self.total_actions_fired += 1
                                        self.debounce_buffer.clear()
                else:
                    self.debounce_buffer.clear()

            except Exception as e:
                log.error(f"Frame processing error: {e}")

            # Encode frame as base64 JPEG
            try:
                _, buffer = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 70])
                b64_frame = base64.b64encode(buffer).decode("utf-8")

                frame_msg = {
                    "type": "frame",
                    "frame": f"data:image/jpeg;base64,{b64_frame}",
                    "detection": detection,
                }
                try:
                    self.frame_queue.put_nowait(frame_msg)
                except asyncio.QueueFull:
                    # Drop frame if queue is full (prevent backpressure)
                    try:
                        self.frame_queue.get_nowait()
                    except asyncio.QueueEmpty:
                        pass
                    try:
                        self.frame_queue.put_nowait(frame_msg)
                    except asyncio.QueueFull:
                        pass
            except Exception:
                pass

            time.sleep(0.033)  # ~30 FPS

    def _fire_action(self, action_name):
        """Execute a desktop action."""
        actions = get_action_map()
        action_fn = actions.get(action_name)
        if action_fn:
            try:
                action_fn()
                log.info(f"Action fired: {action_name}")
            except Exception as e:
                log.error(f"Action '{action_name}' failed: {e}")
        else:
            log.warning(f"Unknown action: {action_name}")

    # ─── Recording ────────────────────────────────────────────────────────

    def start_recording(self, gesture_id, total=500, manual=False):
        """Start recording gesture samples.
        If manual=True, frames are only captured on capture_frame() calls.
        Auto-registers the gesture if not already known.
        """
        if not self.camera_active:
            return {"success": False, "message": "Camera must be active to record"}

        gesture = self.gestures.get(gesture_id)
        if not gesture:
            # Auto-register gesture so recording can proceed even if ML service was restarted
            log.warning(f"Gesture '{gesture_id}' not in registry — auto-registering for recording")
            self.gestures[gesture_id] = {
                "name": gesture_id,
                "icon": "✋",
                "action": "none",
                "active": True,
                "samples": 0,
            }
            os.makedirs(os.path.join(DATA_DIR, gesture_id), exist_ok=True)
            gesture = self.gestures[gesture_id]

        self.recording = True
        self.recording_manual = manual
        self.recording_gesture_id = gesture_id
        self.recording_gesture_name = gesture["name"]
        self.recording_samples = []
        self.recording_count = 0
        self.recording_total = total
        self._pending_capture = False

        mode_str = 'manual' if manual else 'auto'
        log.info(f"Recording started for '{gesture['name']}' ({total} samples, {mode_str} mode)")
        return {"success": True, "message": "Recording started"}

    def capture_frame(self):
        """Capture a single frame in manual recording mode."""
        if not self.recording:
            return {"success": False, "message": "Not recording"}
        if not self.recording_manual:
            return {"success": False, "message": "Not in manual capture mode"}
        self._pending_capture = True
        log.info(f"Manual capture triggered ({self.recording_count + 1}/{self.recording_total})")
        return {"success": True}

    def stop_recording(self):
        """Stop recording and save samples."""
        if not self.recording:
            return {"success": False, "message": "Not recording"}

        if self.recording_samples:
            self._save_recording_samples()

        count = self.recording_count
        gesture_id = self.recording_gesture_id

        self.recording = False
        self.recording_manual = False
        self.recording_gesture_id = None
        self._pending_capture = False
        log.info(f"Recording stopped: {count} samples saved")
        return {"success": True, "recorded": count, "gestureId": gesture_id}

    def _save_recording_samples(self):
        """Save recorded samples as .npy file."""
        if not self.recording_samples or not self.recording_gesture_id:
            return

        gesture_dir = os.path.join(DATA_DIR, self.recording_gesture_id)
        os.makedirs(gesture_dir, exist_ok=True)

        # Count existing files to create unique name
        existing = len([f for f in os.listdir(gesture_dir) if f.endswith(".npy")])
        filename = f"samples_{existing + 1}.npy"
        filepath = os.path.join(gesture_dir, filename)

        arr = np.array(self.recording_samples, dtype=np.float32)
        np.save(filepath, arr)

        # Update gesture sample count
        gesture = self.gestures.get(self.recording_gesture_id)
        if gesture:
            gesture["samples"] = self._count_samples(self.recording_gesture_id)

        log.info(f"Saved {len(self.recording_samples)} samples to {filename}")

    def _count_samples(self, gesture_id):
        """Count total samples for a gesture."""
        gesture_dir = os.path.join(DATA_DIR, gesture_id)
        if not os.path.exists(gesture_dir):
            return 0
        total = 0
        for f in os.listdir(gesture_dir):
            if f.endswith(".npy"):
                try:
                    arr = np.load(os.path.join(gesture_dir, f))
                    total += len(arr)
                except Exception:
                    pass
        return total

    # ─── Training ─────────────────────────────────────────────────────────

    async def train_model(self):
        """Train the gesture classifier."""
        if self.training:
            return {"success": False, "message": "Already training"}

        self.training = True
        log.info("Model training started")

        try:
            await self._broadcast({"type": "train_progress", "progress": 0, "message": "Loading samples..."})

            X, y = [], []
            gesture_names = {}

            for gid, gesture in self.gestures.items():
                gesture_dir = os.path.join(DATA_DIR, gid)
                if not os.path.exists(gesture_dir):
                    continue
                for f in os.listdir(gesture_dir):
                    if f.endswith(".npy"):
                        try:
                            samples = np.load(os.path.join(gesture_dir, f))
                            for sample in samples:
                                X.append(sample)
                                y.append(gesture["name"])
                            gesture_names[gid] = gesture["name"]
                        except Exception as e:
                            log.error(f"Error loading {f}: {e}")

            if len(X) < 10:
                self.training = False
                return {"success": False, "message": "Not enough samples (need at least 10)"}

            unique_classes = set(y)
            if len(unique_classes) < 2:
                self.training = False
                return {"success": False, "message": "Need at least 2 different gestures to train"}

            await self._broadcast({"type": "train_progress", "progress": 30, "message": "Encoding labels..."})

            X = np.array(X, dtype=np.float32)
            le = LabelEncoder()
            y_encoded = le.fit_transform(y)

            await self._broadcast({"type": "train_progress", "progress": 50, "message": "Splitting data..."})

            X_train, X_test, y_train, y_test = train_test_split(
                X, y_encoded, test_size=0.2, random_state=42, stratify=y_encoded
            )

            await self._broadcast({"type": "train_progress", "progress": 70, "message": "Training KNN classifier..."})

            n_neighbors = min(5, len(X_train) - 1)
            if n_neighbors < 1:
                n_neighbors = 1

            model = KNeighborsClassifier(n_neighbors=n_neighbors, weights="distance")

            # Run training in thread pool to avoid blocking event loop
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(self.executor, model.fit, X_train, y_train)

            accuracy = model.score(X_test, y_test)

            await self._broadcast({"type": "train_progress", "progress": 90, "message": "Saving model..."})

            # Save model
            with open(MODEL_PATH, "wb") as f:
                pickle.dump({"model": model, "label_encoder": le}, f)

            # Save metadata
            meta = {
                "accuracy": round(accuracy, 4),
                "n_samples": len(X),
                "n_classes": len(unique_classes),
                "classes": list(unique_classes),
                "gesture_map": gesture_names,
                "trained_at": time.strftime("%Y-%m-%dT%H:%M:%S"),
            }
            with open(META_PATH, "w") as f:
                json.dump(meta, f, indent=2)

            # Update in-memory model
            self.model = model
            self.label_encoder = le
            self.model_accuracy = accuracy

            self.training = False
            log.info(f"Training complete — accuracy: {accuracy:.1%}")

            await self._broadcast({
                "type": "train_complete",
                "accuracy": round(accuracy * 100, 1),
                "n_samples": len(X),
                "n_classes": len(unique_classes),
            })

            return {"success": True, "accuracy": round(accuracy * 100, 1)}

        except Exception as e:
            self.training = False
            log.error(f"Training failed: {e}")
            await self._broadcast({"type": "error", "message": f"Training failed: {str(e)}"})
            return {"success": False, "message": str(e)}

    # ─── Gesture Management ───────────────────────────────────────────────

    def add_gesture(self, gesture_id, name, icon, action):
        """Register a new gesture."""
        self.gestures[gesture_id] = {
            "name": name,
            "icon": icon,
            "action": action,
            "active": True,
            "samples": 0,
        }
        os.makedirs(os.path.join(DATA_DIR, gesture_id), exist_ok=True)
        log.info(f"Gesture added: {name} ({gesture_id})")
        return {"success": True}

    def delete_gesture(self, gesture_id):
        """Remove a gesture and its data."""
        if gesture_id in self.gestures:
            name = self.gestures[gesture_id]["name"]
            del self.gestures[gesture_id]
            # Remove sample files
            gesture_dir = os.path.join(DATA_DIR, gesture_id)
            if os.path.exists(gesture_dir):
                import shutil
                shutil.rmtree(gesture_dir, ignore_errors=True)
            log.info(f"Gesture deleted: {name} ({gesture_id})")
            return {"success": True}
        return {"success": False, "message": "Gesture not found"}

    def toggle_gesture(self, gesture_id, active):
        """Enable/disable a gesture."""
        if gesture_id in self.gestures:
            self.gestures[gesture_id]["active"] = active
            log.info(f"Gesture {'enabled' if active else 'disabled'}: {self.gestures[gesture_id]['name']}")
            return {"success": True}
        return {"success": False, "message": "Gesture not found"}

    def update_settings(self, settings):
        """Update detection settings."""
        if "confidence" in settings:
            self.confidence_threshold = max(0.1, min(0.95, settings["confidence"] / 100))
        if "cooldown" in settings:
            self.cooldown_ms = max(300, min(3000, settings["cooldown"]))
        if "bufferSize" in settings:
            new_size = max(2, min(12, settings["bufferSize"]))
            self.buffer_size = new_size
            self.debounce_buffer = deque(maxlen=new_size)
        log.info(f"Settings updated: confidence={self.confidence_threshold:.0%}, cooldown={self.cooldown_ms}ms, buffer={self.buffer_size}")
        return {"success": True}

    def get_stats(self):
        """Return service statistics."""
        uptime = time.time() - self.start_time
        return {
            "type": "stats",
            "uptime": round(uptime),
            "totalDetections": self.total_detections,
            "totalActionsFired": self.total_actions_fired,
            "modelAccuracy": round(self.model_accuracy * 100, 1),
            "modelLoaded": self.model is not None,
            "cameraActive": self.camera_active,
            "activeGestures": sum(1 for g in self.gestures.values() if g.get("active", True)),
            "totalGestures": len(self.gestures),
            "confidence": round(self.confidence_threshold * 100),
            "cooldown": self.cooldown_ms,
            "bufferSize": self.buffer_size,
        }

    # ─── WebSocket Broadcasting ───────────────────────────────────────────

    async def _broadcast(self, message):
        """Send a message to all connected clients."""
        if not self.clients:
            return
        msg = json.dumps(message) if isinstance(message, dict) else message
        disconnected = set()
        for client in self.clients:
            try:
                await client.send(msg)
            except Exception:
                disconnected.add(client)
        self.clients -= disconnected

    # ─── Frame Sender Task ────────────────────────────────────────────────

    async def frame_sender(self):
        """Async task that sends frames from the queue to all clients."""
        while True:
            try:
                msg = await asyncio.wait_for(self.frame_queue.get(), timeout=1.0)
                await self._broadcast(msg)
            except asyncio.TimeoutError:
                continue
            except Exception as e:
                log.error(f"Frame sender error: {e}")
                await asyncio.sleep(0.1)


# ─── WebSocket Server ────────────────────────────────────────────────────────

service = GestureService()


async def handle_client(websocket):
    """Handle a WebSocket client connection."""
    service.clients.add(websocket)
    log.info(f"Client connected ({len(service.clients)} total)")

    try:
        # Send initial status
        await websocket.send(json.dumps({
            "type": "camera_status",
            "active": service.camera_active,
        }))

        async for raw_msg in websocket:
            try:
                msg = json.loads(raw_msg)
                msg_type = msg.get("type", "")
                response = None

                if msg_type == "add_gesture":
                    response = service.add_gesture(
                        msg["id"], msg["name"], msg.get("icon", "✋"), msg.get("action", "none")
                    )

                elif msg_type == "delete_gesture":
                    response = service.delete_gesture(msg["id"])

                elif msg_type == "toggle_gesture":
                    response = service.toggle_gesture(msg["id"], msg.get("active", True))

                elif msg_type == "camera_start":
                    result = service.start_camera()
                    await service._broadcast({
                        "type": "camera_status",
                        "active": service.camera_active,
                        **result,
                    })

                elif msg_type == "camera_stop":
                    result = service.stop_camera()
                    await service._broadcast({
                        "type": "camera_status",
                        "active": service.camera_active,
                        **result,
                    })

                elif msg_type == "start_recording":
                    # If gesture name is provided, ensure it's registered with that name
                    gid = msg["gestureId"]
                    gname = msg.get("gestureName")
                    if gname and gid in service.gestures:
                        service.gestures[gid]["name"] = gname
                    elif gname and gid not in service.gestures:
                        service.add_gesture(gid, gname, "✋", "none")

                    result = service.start_recording(
                        gid, msg.get("total", 500), msg.get("manual", False)
                    )
                    if result["success"]:
                        await service._broadcast({
                            "type": "recording_started",
                            "gestureId": msg["gestureId"],
                            "total": msg.get("total", 500),
                            "manual": msg.get("manual", False),
                        })
                    else:
                        response = {"type": "error", **result}

                elif msg_type == "capture_frame":
                    result = service.capture_frame()
                    if not result["success"]:
                        response = {"type": "error", **result}

                elif msg_type == "stop_recording":
                    gesture_id = service.recording_gesture_id  # capture before stop clears it
                    result = service.stop_recording()
                    await service._broadcast({
                        "type": "recording_stopped",
                        "gestureId": gesture_id,
                        "recorded": result.get("recorded", 0),
                    })

                elif msg_type == "retrain":
                    asyncio.create_task(service.train_model())

                elif msg_type == "update_settings":
                    response = service.update_settings(msg.get("settings", {}))

                elif msg_type == "get_stats":
                    stats = service.get_stats()
                    await websocket.send(json.dumps(stats))

                else:
                    log.warning(f"Unknown message type: {msg_type}")

                if response:
                    await websocket.send(json.dumps(response))

            except json.JSONDecodeError:
                log.warning("Received invalid JSON")
            except Exception as e:
                log.error(f"Message handling error: {e}")
                try:
                    await websocket.send(json.dumps({
                        "type": "error",
                        "message": str(e),
                    }))
                except Exception:
                    pass

    except websockets.exceptions.ConnectionClosed:
        pass
    finally:
        service.clients.discard(websocket)
        log.info(f"Client disconnected ({len(service.clients)} total)")


async def main():
    """Start the WebSocket server and frame sender."""
    log.info("=" * 50)
    log.info("  GestureCtrl ML Service")
    log.info("  WebSocket: ws://localhost:8765")
    log.info("=" * 50)

    # Start frame sender task
    asyncio.create_task(service.frame_sender())

    async with websockets.serve(
        handle_client,
        "0.0.0.0",
        8765,
        max_size=10 * 1024 * 1024,  # 10MB max message size for frames
        ping_interval=20,
        ping_timeout=10,
    ):
        await asyncio.Future()  # Run forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        log.info("ML Service shutting down...")
        if service.camera_active:
            service.stop_camera()
