"""
GestureDesk — Flask Application Server
REST API + MJPEG video streaming for the gesture control dashboard.
"""

import os
import json
from flask import Flask, render_template, Response, request, jsonify
from gesture_engine import GestureEngine, EngineState
from model_trainer import ModelTrainer
from action_mapper import ActionMapper
import threading
import time

# ─── App Setup ────────────────────────────────────────────────────────────────

app = Flask(__name__)
app.config["SECRET_KEY"] = os.urandom(24).hex()

# ─── Core Components ─────────────────────────────────────────────────────────

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gesture_data")
MODEL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gesture_model.pkl")
MAPPINGS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "gesture_mappings.json")

engine = GestureEngine(data_dir=DATA_DIR, model_path=MODEL_PATH)
trainer = ModelTrainer()
mapper = ActionMapper(config_path=MAPPINGS_PATH)

# Background action execution
action_thread = None
action_running = False


def _action_loop():
    """Background loop that executes mapped actions based on detected gestures."""
    global action_running
    last_gesture = None
    while action_running:
        status = engine.get_status()
        state = status.get("state")

        # Suspend actions during recording or training
        if state in ("recording", "training"):
            last_gesture = None
            time.sleep(0.2)
            continue

        gesture = status.get("gesture")
        confidence = status.get("confidence", 0)

        if gesture and confidence > 0.65 and gesture != last_gesture:
            result = mapper.execute(gesture)
            if result.get("success"):
                print(f"[Action] Executed: {result.get('executed')} for gesture '{gesture}'")
            last_gesture = gesture
        elif not gesture:
            last_gesture = None

        time.sleep(0.15)


# ─── Page Routes ──────────────────────────────────────────────────────────────

@app.route("/")
def index():
    """Serve the main dashboard."""
    return render_template("index.html")


# ─── Video Stream ─────────────────────────────────────────────────────────────

@app.route("/video_feed")
def video_feed():
    """MJPEG video stream with hand landmarks overlay."""
    if not engine.running:
        return Response("Detection not started", status=503)
    return Response(
        engine.gen_frames(), mimetype="multipart/x-mixed-replace; boundary=frame"
    )


# ─── API: System Status ──────────────────────────────────────────────────────

@app.route("/api/status")
def api_status():
    """Get system status including gesture, confidence, training state."""
    status = engine.get_status()
    status["action_loop"] = action_running
    return jsonify(status)


# ─── API: Control ─────────────────────────────────────────────────────────────

@app.route("/api/control/start", methods=["POST"])
def api_start():
    """Start gesture detection."""
    global action_running, action_thread
    result = engine.start()
    if result["success"] and not action_running:
        action_running = True
        action_thread = threading.Thread(target=_action_loop, daemon=True)
        action_thread.start()
    return jsonify(result)


@app.route("/api/control/stop", methods=["POST"])
def api_stop():
    """Stop gesture detection."""
    global action_running
    action_running = False
    result = engine.stop()
    return jsonify(result)


# ─── API: Gestures CRUD ──────────────────────────────────────────────────────

@app.route("/api/gestures", methods=["GET"])
def api_get_gestures():
    """List all gestures with sample counts and mappings."""
    gestures = engine.get_gestures()
    mappings = mapper.get_mappings()

    for g in gestures:
        mapping = mappings.get(g["name"])
        if mapping:
            g["action"] = mapping.get("action", "none")
            g["action_label"] = mapping.get("label", "No Action")
            g["shortcut"] = mapping.get("shortcut")
        else:
            g["action"] = "none"
            g["action_label"] = "No Action"
            g["shortcut"] = None

    return jsonify({"gestures": gestures})


@app.route("/api/gestures", methods=["POST"])
def api_add_gesture():
    """Start recording gesture samples.
    
    Body: { "name": "gesture_name", "num_samples": 30 }
    """
    data = request.get_json()
    if not data or "name" not in data:
        return jsonify({"success": False, "message": "Name is required"}), 400

    name = data["name"].strip().lower().replace(" ", "_")
    num_samples = data.get("num_samples", 30)

    if not name:
        return jsonify({"success": False, "message": "Invalid gesture name"}), 400

    result = engine.start_recording(name, num_samples)
    return jsonify(result)


@app.route("/api/gestures/<name>", methods=["DELETE"])
def api_delete_gesture(name):
    """Delete a gesture and its samples."""
    result = engine.delete_gesture(name)
    if result["success"]:
        mapper.remove_mapping(name)
    return jsonify(result)


@app.route("/api/gestures/cancel-recording", methods=["POST"])
def api_cancel_recording():
    """Cancel active gesture recording."""
    result = engine.cancel_recording()
    return jsonify(result)


# ─── API: Action Mappings ────────────────────────────────────────────────────

@app.route("/api/gestures/<name>/mapping", methods=["PUT"])
def api_set_mapping(name):
    """Set or update the action mapping for a gesture.
    
    Body: { "action": "action_id", "shortcut": "optional_custom_shortcut" }
    """
    data = request.get_json()
    if not data or "action" not in data:
        return jsonify({"success": False, "message": "Action is required"}), 400

    result = mapper.set_mapping(name, data["action"], data.get("shortcut"))
    return jsonify(result)


@app.route("/api/actions", methods=["GET"])
def api_get_actions():
    """Get available action catalog grouped by category."""
    return jsonify({"actions": mapper.get_available_actions()})


# ─── API: Model Training ─────────────────────────────────────────────────────

@app.route("/api/retrain", methods=["POST"])
def api_retrain():
    """Start background model retraining."""
    if engine.state == EngineState.TRAINING:
        return jsonify({"success": False, "message": "Training already in progress"})

    result = trainer.train_async(DATA_DIR, MODEL_PATH, engine=engine)
    return jsonify(result)


# ─── Main ─────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("\n" + "=" * 60)
    print("  GestureDesk — Hand Gesture Desktop Control")
    print("  Dashboard: http://127.0.0.1:5050")
    print("=" * 60 + "\n")
    app.run(host="0.0.0.0", port=5050, debug=False, threaded=True)
