"""
GestureDesk — Model Trainer
scikit-learn MLP classifier for gesture recognition.
"""

import os
import json
import numpy as np
import threading
from sklearn.neural_network import MLPClassifier
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report
import joblib


class ModelTrainer:
    """Trains and manages the gesture classification model."""

    def __init__(self):
        self.is_training = False
        self.progress = 0
        self.message = ""
        self.lock = threading.Lock()

    def load_data(self, data_dir):
        """Load all gesture samples from data directory."""
        X, y = [], []

        if not os.path.exists(data_dir):
            return np.array(X), np.array(y)

        for gesture_name in sorted(os.listdir(data_dir)):
            gesture_dir = os.path.join(data_dir, gesture_name)
            if not os.path.isdir(gesture_dir):
                continue

            sample_files = [
                f for f in os.listdir(gesture_dir) if f.endswith(".json")
            ]

            for sample_file in sample_files:
                try:
                    with open(os.path.join(gesture_dir, sample_file)) as f:
                        features = json.load(f)
                    if len(features) == 42:
                        X.append(features)
                        y.append(gesture_name)
                except (json.JSONDecodeError, IOError) as e:
                    print(f"[ModelTrainer] Skipping {sample_file}: {e}")

        return np.array(X), np.array(y)

    def train(self, data_dir, model_path, progress_callback=None):
        """Train the MLP classifier on gesture data.

        Args:
            data_dir: Path to gesture data directory
            model_path: Path to save the trained model
            progress_callback: Optional callback(progress_int, message_str)

        Returns:
            dict with success, accuracy, classes, report, error
        """
        def _update(progress, message):
            self.progress = progress
            self.message = message
            if progress_callback:
                progress_callback(progress, message)

        try:
            _update(5, "Loading gesture data...")
            X, y = self.load_data(data_dir)

            if len(X) == 0:
                return {
                    "success": False,
                    "error": "No gesture data found. Add gestures first.",
                    "accuracy": 0,
                }

            unique_classes = np.unique(y)
            if len(unique_classes) < 2:
                return {
                    "success": False,
                    "error": f"Need at least 2 gestures to train. Found {len(unique_classes)}.",
                    "accuracy": 0,
                }

            _update(15, f"Found {len(X)} samples across {len(unique_classes)} gestures")

            # Encode labels
            le = LabelEncoder()
            y_encoded = le.fit_transform(y)

            _update(25, "Splitting data for training and validation...")

            # Train/validation split
            test_size = min(0.2, max(0.1, 5 / len(X)))
            X_train, X_val, y_train, y_val = train_test_split(
                X, y_encoded, test_size=test_size, random_state=42, stratify=y_encoded
            )

            # Scale features (critical for MLP convergence)
            _update(30, "Scaling features...")
            scaler = StandardScaler()
            X_train = scaler.fit_transform(X_train)
            X_val = scaler.transform(X_val)

            _update(35, "Training neural network...")

            # Train MLP classifier
            model = MLPClassifier(
                hidden_layer_sizes=(128, 64),
                activation="relu",
                solver="adam",
                max_iter=500,
                random_state=42,
                early_stopping=True,
                validation_fraction=0.15,
                n_iter_no_change=15,
                verbose=False,
            )

            # Train with progress simulation
            model.fit(X_train, y_train)

            _update(75, "Evaluating model...")

            # Evaluate
            y_pred = model.predict(X_val)
            accuracy = accuracy_score(y_val, y_pred)
            report = classification_report(
                y_val, y_pred, target_names=le.classes_, output_dict=True
            )

            _update(90, "Saving model...")

            # Save model + label encoder + scaler
            joblib.dump({"model": model, "label_encoder": le, "scaler": scaler}, model_path)

            _update(100, f"Training complete! Accuracy: {accuracy:.1%}")

            return {
                "success": True,
                "accuracy": round(accuracy, 4),
                "classes": le.classes_.tolist(),
                "num_samples": len(X),
                "report": {
                    cls: {
                        "precision": round(report[cls]["precision"], 3),
                        "recall": round(report[cls]["recall"], 3),
                        "f1": round(report[cls]["f1-score"], 3),
                    }
                    for cls in le.classes_
                    if cls in report
                },
            }

        except Exception as e:
            _update(0, f"Training failed: {str(e)}")
            return {"success": False, "error": str(e), "accuracy": 0}

    def train_async(self, data_dir, model_path, engine=None, on_complete=None):
        """Train the model in a background thread.

        Args:
            data_dir: Path to gesture data directory
            model_path: Path to save trained model
            engine: GestureEngine instance to update state
            on_complete: Callback with training result dict
        """
        with self.lock:
            if self.is_training:
                return {"success": False, "message": "Training already in progress"}
            self.is_training = True

        def _run():
            def progress_cb(progress, message):
                if engine:
                    engine.set_training_state(True, progress, message)

            if engine:
                engine.set_training_state(True, 0, "Starting training...")

            result = self.train(data_dir, model_path, progress_cb)

            if result["success"] and engine:
                engine._load_model()

            if engine:
                engine.set_training_state(False, 100 if result["success"] else 0,
                                          result.get("error", "Training complete!"))

            with self.lock:
                self.is_training = False

            if on_complete:
                on_complete(result)

        thread = threading.Thread(target=_run, daemon=True)
        thread.start()

        return {"success": True, "message": "Training started"}
