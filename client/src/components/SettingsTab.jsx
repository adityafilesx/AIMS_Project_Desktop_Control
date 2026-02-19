import React, { useState } from 'react';
import ConfirmDialog from './ConfirmDialog';

/**
 * Settings Tab — detection settings, feature toggles, notifications, danger zone.
 */
export default function SettingsTab({ onUpdateSettings, addToast }) {
    const [confidence, setConfidence] = useState(55);
    const [cooldown, setCooldown] = useState(1200);
    const [bufferSize, setBufferSize] = useState(6);

    const [autoRetrain, setAutoRetrain] = useState(false);
    const [detectionOverlay, setDetectionOverlay] = useState(true);
    const [suppressRepeats, setSuppressRepeats] = useState(true);

    const [gestureAlerts, setGestureAlerts] = useState(true);
    const [trainAlerts, setTrainAlerts] = useState(true);
    const [errorAlerts, setErrorAlerts] = useState(true);

    const [showClearConfirm, setShowClearConfirm] = useState(false);

    const handleSliderChange = (key, value) => {
        const settings = {};
        if (key === 'confidence') {
            setConfidence(value);
            settings.confidence = value;
        } else if (key === 'cooldown') {
            setCooldown(value);
            settings.cooldown = value;
        } else if (key === 'bufferSize') {
            setBufferSize(value);
            settings.bufferSize = value;
        }
        onUpdateSettings(settings);
    };

    const handleReset = () => {
        setConfidence(55);
        setCooldown(1200);
        setBufferSize(6);
        setAutoRetrain(false);
        setDetectionOverlay(true);
        setSuppressRepeats(true);
        onUpdateSettings({ confidence: 55, cooldown: 1200, bufferSize: 6 });
        addToast('Settings reset to defaults', 'success');
    };

    const handleClearData = () => {
        setShowClearConfirm(false);
        addToast('Gesture data cleared', 'warning');
    };

    return (
        <div>
            <div className="section-header">
                <h2 className="section-title">Settings</h2>
            </div>

            <div className="settings-grid">
                {/* Detection Settings */}
                <div className="settings-card">
                    <h3>🎯 Detection Settings</h3>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Confidence Threshold</div>
                            <div className="setting-desc">Minimum confidence to accept a gesture</div>
                        </div>
                        <span className="setting-value">{confidence}%</span>
                    </div>
                    <input
                        type="range" className="slider" min="10" max="95" value={confidence}
                        onChange={e => handleSliderChange('confidence', parseInt(e.target.value))}
                        style={{ width: '100%', marginBottom: 16 }}
                    />

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Action Cooldown</div>
                            <div className="setting-desc">Min time between action triggers</div>
                        </div>
                        <span className="setting-value">{cooldown}ms</span>
                    </div>
                    <input
                        type="range" className="slider" min="300" max="3000" step="100" value={cooldown}
                        onChange={e => handleSliderChange('cooldown', parseInt(e.target.value))}
                        style={{ width: '100%', marginBottom: 16 }}
                    />

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Debounce Buffer</div>
                            <div className="setting-desc">Consecutive frames required to agree</div>
                        </div>
                        <span className="setting-value">{bufferSize}</span>
                    </div>
                    <input
                        type="range" className="slider" min="2" max="12" value={bufferSize}
                        onChange={e => handleSliderChange('bufferSize', parseInt(e.target.value))}
                        style={{ width: '100%' }}
                    />
                </div>

                {/* Feature Toggles */}
                <div className="settings-card">
                    <h3>🔧 Feature Toggles</h3>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Auto-Retrain</div>
                            <div className="setting-desc">Automatically retrain after new recordings</div>
                        </div>
                        <label className="toggle">
                            <input type="checkbox" checked={autoRetrain} onChange={() => setAutoRetrain(!autoRetrain)} />
                            <span className="toggle-slider" />
                        </label>
                    </div>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Detection Overlay</div>
                            <div className="setting-desc">Show overlay on video feed</div>
                        </div>
                        <label className="toggle">
                            <input type="checkbox" checked={detectionOverlay} onChange={() => setDetectionOverlay(!detectionOverlay)} />
                            <span className="toggle-slider" />
                        </label>
                    </div>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Suppress Repeated Gestures</div>
                            <div className="setting-desc">Prevent re-firing the same gesture</div>
                        </div>
                        <label className="toggle">
                            <input type="checkbox" checked={suppressRepeats} onChange={() => setSuppressRepeats(!suppressRepeats)} />
                            <span className="toggle-slider" />
                        </label>
                    </div>
                </div>

                {/* Notifications */}
                <div className="settings-card">
                    <h3>🔔 Notification Preferences</h3>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Gesture Detection Alerts</div>
                        </div>
                        <label className="toggle">
                            <input type="checkbox" checked={gestureAlerts} onChange={() => setGestureAlerts(!gestureAlerts)} />
                            <span className="toggle-slider" />
                        </label>
                    </div>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Training Complete Alerts</div>
                        </div>
                        <label className="toggle">
                            <input type="checkbox" checked={trainAlerts} onChange={() => setTrainAlerts(!trainAlerts)} />
                            <span className="toggle-slider" />
                        </label>
                    </div>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Error Notifications</div>
                        </div>
                        <label className="toggle">
                            <input type="checkbox" checked={errorAlerts} onChange={() => setErrorAlerts(!errorAlerts)} />
                            <span className="toggle-slider" />
                        </label>
                    </div>
                </div>

                {/* Danger Zone */}
                <div className="settings-card danger">
                    <h3>⚠️ Danger Zone</h3>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Reset All Settings</div>
                            <div className="setting-desc">Restore defaults for all settings</div>
                        </div>
                        <button className="btn btn-secondary btn-sm" onClick={handleReset}>Reset</button>
                    </div>

                    <div className="setting-row">
                        <div className="setting-info">
                            <div className="setting-label">Clear All Gesture Data</div>
                            <div className="setting-desc">Delete all gesture samples and trained models</div>
                        </div>
                        <button className="btn btn-danger btn-sm" onClick={() => setShowClearConfirm(true)}>
                            Clear Data
                        </button>
                    </div>
                </div>
            </div>

            {showClearConfirm && (
                <ConfirmDialog
                    title="Clear All Data"
                    message="This will delete all gesture samples and trained models."
                    warning="This action is irreversible!"
                    onCancel={() => setShowClearConfirm(false)}
                    onConfirm={handleClearData}
                />
            )}
        </div>
    );
}
