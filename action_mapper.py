"""
GestureDesk — Action Mapper
Maps gestures to desktop actions using PyAutoGUI.
"""

import json
import os
import subprocess
import pyautogui
import platform
import time
import threading


# Safety settings
pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0.1


class ActionMapper:
    """Maps recognized gestures to desktop automation actions."""

    # Available action catalog
    ACTIONS = {
        "switch_tab": {
            "label": "Switch Tab",
            "description": "Switch to next browser tab",
            "icon": "⇥",
            "category": "Navigation",
        },
        "switch_tab_back": {
            "label": "Switch Tab Back",
            "description": "Switch to previous browser tab",
            "icon": "⇤",
            "category": "Navigation",
        },
        "switch_window": {
            "label": "Switch Window",
            "description": "Switch to next window",
            "icon": "⊞",
            "category": "Navigation",
        },
        "navigate_back": {
            "label": "Navigate Back",
            "description": "Go back in browser",
            "icon": "←",
            "category": "Navigation",
        },
        "navigate_forward": {
            "label": "Navigate Forward",
            "description": "Go forward in browser",
            "icon": "→",
            "category": "Navigation",
        },
        "play_pause": {
            "label": "Play / Pause",
            "description": "Toggle media playback",
            "icon": "⏯",
            "category": "Media",
        },
        "volume_up": {
            "label": "Volume Up",
            "description": "Increase system volume",
            "icon": "🔊",
            "category": "Media",
        },
        "volume_down": {
            "label": "Volume Down",
            "description": "Decrease system volume",
            "icon": "🔉",
            "category": "Media",
        },
        "mute": {
            "label": "Mute",
            "description": "Toggle mute",
            "icon": "🔇",
            "category": "Media",
        },
        "screenshot": {
            "label": "Screenshot",
            "description": "Take a screenshot",
            "icon": "📸",
            "category": "System",
        },
        "scroll_up": {
            "label": "Scroll Up",
            "description": "Scroll page up",
            "icon": "↑",
            "category": "Navigation",
        },
        "scroll_down": {
            "label": "Scroll Down",
            "description": "Scroll page down",
            "icon": "↓",
            "category": "Navigation",
        },
        "custom_shortcut": {
            "label": "Custom Shortcut",
            "description": "Execute a custom keyboard shortcut",
            "icon": "⌨",
            "category": "Custom",
        },
        "none": {
            "label": "No Action",
            "description": "Gesture recognized but no action taken",
            "icon": "⊘",
            "category": "Other",
        },
    }

    def __init__(self, config_path="gesture_mappings.json"):
        self.config_path = config_path
        self.mappings = {}
        self.lock = threading.Lock()
        self.is_mac = platform.system() == "Darwin"
        self.last_execution = {}
        self.cooldown = 0.8  # seconds between same action

        self._load_mappings()

    def _load_mappings(self):
        """Load mappings from config file."""
        try:
            if os.path.exists(self.config_path):
                with open(self.config_path) as f:
                    self.mappings = json.load(f)
        except (json.JSONDecodeError, IOError) as e:
            print(f"[ActionMapper] Could not load mappings: {e}")
            self.mappings = {}

    def _save_mappings(self):
        """Save mappings to config file."""
        try:
            with open(self.config_path, "w") as f:
                json.dump(self.mappings, f, indent=2)
        except IOError as e:
            print(f"[ActionMapper] Could not save mappings: {e}")

    def get_mappings(self):
        """Get all gesture-action mappings."""
        return dict(self.mappings)

    def get_mapping(self, gesture_name):
        """Get mapping for a specific gesture."""
        return self.mappings.get(gesture_name)

    def set_mapping(self, gesture_name, action, shortcut=None):
        """Set or update a gesture-action mapping."""
        with self.lock:
            if action not in self.ACTIONS:
                return {"success": False, "message": f"Unknown action: {action}"}

            self.mappings[gesture_name] = {
                "action": action,
                "shortcut": shortcut,
                "label": self.ACTIONS[action]["label"],
            }
            self._save_mappings()
            return {
                "success": True,
                "message": f"Mapped '{gesture_name}' → {self.ACTIONS[action]['label']}",
            }

    def remove_mapping(self, gesture_name):
        """Remove a gesture mapping."""
        with self.lock:
            if gesture_name in self.mappings:
                del self.mappings[gesture_name]
                self._save_mappings()
                return {"success": True, "message": f"Removed mapping for '{gesture_name}'"}
            return {"success": False, "message": f"No mapping found for '{gesture_name}'"}

    def get_available_actions(self):
        """Return the full action catalog for UI display."""
        categories = {}
        for action_id, info in self.ACTIONS.items():
            cat = info["category"]
            if cat not in categories:
                categories[cat] = []
            categories[cat].append({
                "id": action_id,
                "label": info["label"],
                "description": info["description"],
                "icon": info["icon"],
            })
        return categories

    def execute(self, gesture_name):
        """Execute the mapped action for a gesture.

        Returns dict with success status and what was executed.
        """
        mapping = self.mappings.get(gesture_name)
        if not mapping:
            return {"success": False, "message": f"No mapping for '{gesture_name}'"}

        action = mapping["action"]

        # Cooldown check
        now = time.time()
        if gesture_name in self.last_execution:
            if now - self.last_execution[gesture_name] < self.cooldown:
                return {"success": False, "message": "Cooldown active"}

        self.last_execution[gesture_name] = now

        try:
            return self._execute_action(action, mapping.get("shortcut"))
        except Exception as e:
            return {"success": False, "message": f"Execution error: {str(e)}"}

    def _execute_action(self, action, shortcut=None):
        """Execute a specific desktop action."""
        mod_key = "command" if self.is_mac else "ctrl"

        # macOS: use AppleScript for volume/media (PyAutoGUI can't simulate hardware keys)
        if self.is_mac:
            mac_actions = {
                "volume_up": "set volume output volume ((output volume of (get volume settings)) + 10)",
                "volume_down": "set volume output volume ((output volume of (get volume settings)) - 10)",
                "mute": "set volume with output muted",
                "play_pause": 'tell application "System Events" to key code 49',  # space
            }
            if action in mac_actions:
                try:
                    subprocess.run(
                        ["osascript", "-e", mac_actions[action]],
                        timeout=2, capture_output=True,
                    )
                    return {"success": True, "executed": self.ACTIONS[action]["label"]}
                except Exception as e:
                    return {"success": False, "message": f"AppleScript error: {e}"}

        action_map = {
            "switch_tab": lambda: pyautogui.hotkey(mod_key, "tab"),
            "switch_tab_back": lambda: pyautogui.hotkey(mod_key, "shift", "tab"),
            "switch_window": lambda: pyautogui.hotkey("command", "tab") if self.is_mac else pyautogui.hotkey("alt", "tab"),
            "navigate_back": lambda: pyautogui.hotkey(mod_key, "[") if self.is_mac else pyautogui.hotkey("alt", "left"),
            "navigate_forward": lambda: pyautogui.hotkey(mod_key, "]") if self.is_mac else pyautogui.hotkey("alt", "right"),
            "play_pause": lambda: pyautogui.press("playpause"),
            "volume_up": lambda: pyautogui.press("volumeup"),
            "volume_down": lambda: pyautogui.press("volumedown"),
            "mute": lambda: pyautogui.press("volumemute"),
            "screenshot": lambda: pyautogui.hotkey("command", "shift", "3") if self.is_mac else pyautogui.hotkey("win", "shift", "s"),
            "scroll_up": lambda: pyautogui.scroll(5),
            "scroll_down": lambda: pyautogui.scroll(-5),
            "none": lambda: None,
        }

        if action == "custom_shortcut" and shortcut:
            keys = [k.strip().lower() for k in shortcut.split("+")]
            pyautogui.hotkey(*keys)
            return {"success": True, "executed": f"Custom: {shortcut}"}

        if action in action_map:
            action_map[action]()
            return {"success": True, "executed": self.ACTIONS[action]["label"]}

        return {"success": False, "message": f"Unknown action: {action}"}
