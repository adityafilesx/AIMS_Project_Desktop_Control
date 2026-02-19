import React, { useState, useCallback, useEffect } from 'react';
import useBackend from './hooks/useBackend';
import type { Detection, TrainState, Stats, Gesture } from './hooks/useBackend';
import LandingPage from './LandingPage';
// @ts-ignore — legacy JSX components
import Header from './components/Header';
// @ts-ignore
import GesturesTab from './components/GesturesTab';
// @ts-ignore
import MonitorTab from './components/MonitorTab';
// @ts-ignore
import SettingsTab from './components/SettingsTab';
// @ts-ignore
import ToastContainer, { useToast } from './components/Toast';
// @ts-ignore
import { getActionLabel } from './components/AddGestureModal';

/**
 * GestureCtrl — Main App Shell (TypeScript)
 */
export default function App() {
    const [showLanding, setShowLanding] = useState(true);
    const [activeTab, setActiveTab] = useState('home');
    const [darkMode, setDarkMode] = useState(true);

    const {
        gestures, cameraOn, mlConnected, wsConnected, liveFrame, detected,
        recording, trainState, stats, lastError,
        addGesture, deleteGesture, toggleGesture, startRecording, captureFrame, stopRecording,
        startCamera, stopCamera, trainModel, updateSettings, requestStats,
    } = useBackend();

    const { toasts, addToast, removeToast } = useToast();

    // Dark mode — applied via .app.dark class on the dashboard container
    // No body class needed; landing page has its own dark styling

    // Show error toasts
    useEffect(() => {
        if (lastError) {
            addToast(lastError, 'error');
        }
    }, [lastError]);

    // Training complete toast
    useEffect(() => {
        if (trainState.accuracy !== null && !trainState.active) {
            addToast(`Training complete — Accuracy: ${trainState.accuracy}%`, 'success');
        }
    }, [trainState.accuracy, trainState.active]);

    const handleGetStarted = useCallback(() => setShowLanding(false), []);
    const handleToggleDark = useCallback(() => setDarkMode(p => !p), []);

    if (showLanding) {
        return (
            <>
                <LandingPage onGetStarted={handleGetStarted} />
                <ToastContainer toasts={toasts} onRemove={removeToast} />
            </>
        );
    }

    return (
        <div className={`app ${darkMode ? 'dark' : ''}`}>
            <Header
                activeTab={activeTab}
                onTabChange={setActiveTab}
                mlConnected={mlConnected}
                wsConnected={wsConnected}
                darkMode={darkMode}
                onToggleDark={handleToggleDark}
            />

            <div className="app-content">
                {activeTab === 'home' && (
                    <HomeDashboard
                        gestures={gestures}
                        cameraOn={cameraOn}
                        mlConnected={mlConnected}
                        detected={detected}
                        trainState={trainState}
                        stats={stats}
                        onStartCamera={startCamera}
                        onStopCamera={stopCamera}
                        onTrainModel={trainModel}
                        onTabChange={setActiveTab}
                        addToast={addToast}
                    />
                )}

                {activeTab === 'gestures' && (
                    <GesturesTab
                        gestures={gestures}
                        recording={recording}
                        trainState={trainState}
                        cameraOn={cameraOn}
                        mlConnected={mlConnected}
                        liveFrame={liveFrame}
                        onAddGesture={addGesture}
                        onDeleteGesture={deleteGesture}
                        onToggleGesture={toggleGesture}
                        onStartRecording={startRecording}
                        onCaptureFrame={captureFrame}
                        onStopRecording={stopRecording}
                        onTrainModel={trainModel}
                        addToast={addToast}
                    />
                )}

                {activeTab === 'monitor' && (
                    <MonitorTab
                        cameraOn={cameraOn}
                        mlConnected={mlConnected}
                        liveFrame={liveFrame}
                        detected={detected}
                        stats={stats}
                        trainState={trainState}
                        gestures={gestures}
                        onStartCamera={startCamera}
                        onStopCamera={stopCamera}
                        onRequestStats={requestStats}
                        addToast={addToast}
                    />
                )}

                {activeTab === 'settings' && (
                    <SettingsTab
                        onUpdateSettings={updateSettings}
                        addToast={addToast}
                    />
                )}

                {activeTab === 'help' && (
                    <div className="card help-card">
                        <div className="help-icon">📚</div>
                        <h2>Documentation</h2>
                        <p>
                            GestureCtrl lets you define custom hand gestures and map them to
                            desktop actions. Record training samples, train the ML model,
                            and start controlling your computer with gestures.
                        </p>
                        <button className="btn btn-primary" onClick={() => setActiveTab('gestures')}>
                            Get Started with Gestures
                        </button>
                    </div>
                )}
            </div>

            <ToastContainer toasts={toasts} onRemove={removeToast} />
        </div>
    );
}


/**
 * Home Dashboard — two-column layout with cards.
 */
interface HomeDashboardProps {
    gestures: Gesture[];
    cameraOn: boolean;
    mlConnected: boolean;
    detected: Detection | null;
    trainState: TrainState;
    stats: Stats | null;
    onStartCamera: () => Promise<any>;
    onStopCamera: () => Promise<any>;
    onTrainModel: () => Promise<any>;
    onTabChange: (tab: string) => void;
    addToast: (msg: string, type: string) => void;
}

function HomeDashboard({ gestures, cameraOn, mlConnected, detected, trainState, stats, onStartCamera, onStopCamera, onTrainModel, onTabChange, addToast }: HomeDashboardProps) {
    const accuracy = stats?.modelAccuracy ?? trainState.accuracy ?? 0;

    const handleCameraToggle = async () => {
        if (cameraOn) {
            const r = await onStopCamera();
            if (r.success) addToast('Camera stopped', 'info');
        } else {
            if (!mlConnected) {
                addToast('ML service is offline', 'warning');
                return;
            }
            const r = await onStartCamera();
            if (r.success) addToast('Camera started', 'success');
        }
    };

    const handleTrain = async () => {
        const r = await onTrainModel();
        if (r.success) addToast('Training started', 'info');
        else addToast(r.message || 'Failed', 'error');
    };

    return (
        <div className="dashboard-grid">
            {/* Main Feed */}
            <div className="main-feed">
                <div className="card">
                    <div className="card-header">
                        <span className="card-title">Model Accuracy</span>
                        <span className="card-badge">{trainState.active ? 'Training...' : 'Ready'}</span>
                    </div>
                    <div className="card-value">{accuracy > 0 ? `${accuracy}%` : 'N/A'}</div>
                    <div className="card-label">
                        {accuracy > 0 ? 'Current model accuracy' : 'Train a model to see accuracy'}
                    </div>
                    <div style={{ marginTop: 8 }}>
                        <span className="card-link" onClick={handleTrain}>Retrain Now</span>
                    </div>
                </div>

                <div className="card">
                    <div className="card-header">
                        <span className="card-title">Last Detected</span>
                    </div>
                    {detected ? (
                        <>
                            <div className="card-value small">{detected.gesture}</div>
                            <div className="card-label">
                                {(detected.confidence * 100).toFixed(1)}% confidence
                                {detected.action && detected.action !== 'none' && ` • ${getActionLabel(detected.action)}`}
                                {detected.fired && ' ⚡'}
                            </div>
                            <div style={{ marginTop: 8 }}>
                                <span className="card-link" onClick={() => onTabChange('monitor')}>View in Monitor</span>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="card-value small" style={{ color: 'var(--text-tertiary)' }}>—</div>
                            <div className="card-label">No recent detection</div>
                        </>
                    )}
                </div>

                <div className="card">
                    <div className="card-header">
                        <span className="card-title">Setup Progress</span>
                    </div>
                    <div className="card-value">{Math.min(gestures.length, 6)}/6</div>
                    <div className="card-label">gestures defined</div>
                    <div className="progress-track" style={{ marginTop: 10 }}>
                        <div className="progress-fill" style={{ width: `${(Math.min(gestures.length, 6) / 6) * 100}%` }} />
                    </div>
                </div>

                <div className="card">
                    <div className="card-header">
                        <span className="card-title">Camera</span>
                        <span className="card-badge" style={{
                            background: cameraOn ? 'rgba(16,185,129,0.1)' : 'rgba(107,114,128,0.1)',
                            color: cameraOn ? '#10b981' : '#6b7280'
                        }}>
                            {cameraOn ? 'Active' : 'Inactive'}
                        </span>
                    </div>
                    <button className={`btn btn-sm ${cameraOn ? 'btn-danger' : 'btn-primary'}`} onClick={handleCameraToggle}>
                        {cameraOn ? '⏹ Stop Camera' : '▶ Start Camera'}
                    </button>
                </div>
            </div>

            {/* Sidebar */}
            <div className="sidebar">
                <div className="card">
                    <div className="card-header">
                        <span className="card-title">Quick Actions</span>
                    </div>
                    <div className="quick-actions">
                        <button className="quick-action" onClick={handleCameraToggle}>
                            <span>📷</span>Camera
                        </button>
                        <button className="quick-action" onClick={handleTrain}>
                            <span>🧠</span>Retrain
                        </button>
                        <button className="quick-action" onClick={() => onTabChange('gestures')}>
                            <span>➕</span>Add
                        </button>
                        <button className="quick-action" onClick={() => onTabChange('gestures')}>
                            <span>🗑</span>Delete
                        </button>
                        <button className="quick-action" onClick={() => onTabChange('monitor')}>
                            <span>📹</span>Monitor
                        </button>
                        <button className="quick-action" onClick={() => onTabChange('settings')}>
                            <span>⚙️</span>Settings
                        </button>
                    </div>
                </div>

                <div className="card">
                    <div className="card-header">
                        <span className="card-title">Recent Detections</span>
                    </div>
                    {detected ? (
                        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{detected.gesture}</div>
                            <div>{(detected.confidence * 100).toFixed(1)}% confidence</div>
                        </div>
                    ) : (
                        <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>
                            No detections yet
                        </div>
                    )}
                </div>

                <div className="card">
                    <div className="card-header">
                        <span className="card-title">Connected Devices</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                        <span className={`status-dot ${mlConnected ? 'connected' : 'disconnected'}`} />
                        <span style={{ color: 'var(--text-secondary)' }}>
                            Built-in Camera — {mlConnected ? 'Ready' : 'ML Offline'}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}
