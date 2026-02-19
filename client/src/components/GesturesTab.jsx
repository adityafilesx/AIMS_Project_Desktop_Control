import React, { useState } from 'react';
import AddGestureModal, { getActionLabel } from './AddGestureModal';
import ConfirmDialog from './ConfirmDialog';

/**
 * Gestures Tab — gesture CRUD, recording, training.
 */
export default function GesturesTab({
    gestures, recording, trainState, cameraOn, mlConnected, liveFrame,
    onAddGesture, onDeleteGesture, onToggleGesture, onStartRecording, onCaptureFrame, onStopRecording, onTrainModel,
    addToast
}) {
    const [showAddModal, setShowAddModal] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const handleAdd = async (name, icon, action) => {
        const result = await onAddGesture(name, icon, action);
        if (result.success) {
            addToast(`Gesture "${name}" added`, 'success');
            setShowAddModal(false);
        } else {
            addToast(result.message || 'Failed to add gesture', 'error');
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        const result = await onDeleteGesture(deleteTarget.id);
        if (result.success) {
            addToast(`Gesture "${deleteTarget.name}" deleted`, 'success');
        } else {
            addToast(result.message || 'Failed to delete', 'error');
        }
        setDeleteTarget(null);
    };

    const handleToggle = async (id) => {
        const result = await onToggleGesture(id);
        if (result.success) {
            const g = gestures.find(g => g.id === id);
            addToast(`${g?.name || 'Gesture'} ${result.active ? 'enabled' : 'disabled'}`, 'info');
        }
    };

    const handleRecord = async (id) => {
        if (!cameraOn) {
            addToast('Start the camera first to record samples', 'warning');
            return;
        }
        const result = await onStartRecording(id);
        if (result.success) {
            addToast('Recording started — hold your gesture steady', 'info');
        } else {
            addToast(result.message || 'Failed to start recording', 'error');
        }
    };

    const handleCapture = () => {
        if (onCaptureFrame) {
            onCaptureFrame();
        }
    };

    const handleStopRecording = async () => {
        if (onStopRecording) {
            const result = await onStopRecording();
            if (result.success) {
                addToast(`Recording saved — ${recording?.recorded || 0} samples captured`, 'success');
            } else {
                addToast(result.message || 'Failed to stop recording', 'error');
            }
        }
    };

    const handleTrain = async () => {
        const result = await onTrainModel();
        if (result.success) {
            addToast('Model training started', 'info');
        } else {
            addToast(result.message || 'Failed to start training', 'error');
        }
    };

    return (
        <div>
            {/* Header */}
            <div className="section-header">
                <div>
                    <h2 className="section-title">
                        Gestures <span className="section-count">({gestures.length})</span>
                    </h2>
                </div>
                <div className="section-actions">
                    <button className="btn btn-secondary btn-sm" onClick={handleTrain} disabled={trainState.active}>
                        🧠 {trainState.active ? 'Training...' : 'Retrain Model'}
                    </button>
                    <button className="btn btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
                        + Add Gesture
                    </button>
                </div>
            </div>

            {/* Training progress */}
            {trainState.active && (
                <div className="training-banner">
                    <h4>🧠 Training in Progress — {trainState.message}</h4>
                    <div className="progress-track" style={{ marginTop: 8 }}>
                        <div className="progress-fill" style={{ width: `${trainState.progress}%` }} />
                    </div>
                    <p className="progress-text">{trainState.progress}%</p>
                </div>
            )}

            {/* Training complete */}
            {trainState.accuracy !== null && !trainState.active && (
                <div className="training-complete-banner">
                    <span>✅</span>
                    <span>Training Complete — Accuracy: </span>
                    <span className="accuracy">{trainState.accuracy}%</span>
                </div>
            )}

            {/* Recording indicator with Capture button */}
            {recording && (
                <div className="recording-indicator" style={{ marginBottom: 16 }}>
                    <div className="recording-header">
                        <span className="recording-dot" />
                        {recording.manual ? 'Manual Capture Mode' : 'Recording Samples'} — {recording.recorded}/{recording.total}
                    </div>
                    {liveFrame && (
                        <div className="video-container" style={{ marginBottom: 12, maxHeight: 240 }}>
                            <img className="video-feed" src={liveFrame} alt="Recording feed" />
                        </div>
                    )}
                    <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${(recording.recorded / recording.total) * 100}%` }} />
                    </div>
                    <p className="progress-text">{recording.recorded} / {recording.total} samples</p>

                    {/* Capture & Stop buttons */}
                    <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
                        {recording.manual && (
                            <button
                                className="btn btn-primary"
                                onClick={handleCapture}
                                style={{
                                    flex: 1,
                                    fontSize: 15,
                                    padding: '12px 20px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    gap: 8,
                                }}
                            >
                                📸 Capture Frame
                            </button>
                        )}
                        <button
                            className="btn btn-danger"
                            onClick={handleStopRecording}
                            style={{
                                flex: 1,
                                padding: '12px 20px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8,
                            }}
                        >
                            ⏹ Stop & Save
                        </button>
                    </div>
                    {recording.manual && (
                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 8, textAlign: 'center' }}>
                            Hold your gesture steady and click "Capture Frame" to record each sample
                        </p>
                    )}
                    {!recording.manual && (
                        <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 8, textAlign: 'center' }}>
                            Frames are being captured automatically. Click "Stop & Save" when done.
                        </p>
                    )}
                </div>
            )}

            {/* Gesture cards */}
            {gestures.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-icon">🤚</div>
                    <h3>No gestures yet</h3>
                    <p>Click "Add Gesture" to define your first custom gesture</p>
                </div>
            ) : (
                <div className="gestures-grid">
                    {gestures.map(gesture => (
                        <div key={gesture.id} className="gesture-card">
                            <div className="gesture-card-top">
                                <span className="gesture-icon">{gesture.icon || '✋'}</span>
                                <div className="gesture-status">
                                    <span className={`gesture-badge ${gesture.active ? 'active' : 'inactive'}`}>
                                        {gesture.active ? 'Active' : 'Inactive'}
                                    </span>
                                    <label className="toggle">
                                        <input
                                            type="checkbox"
                                            checked={gesture.active}
                                            onChange={() => handleToggle(gesture.id)}
                                        />
                                        <span className="toggle-slider" />
                                    </label>
                                </div>
                            </div>
                            <div className="gesture-name">{gesture.name}</div>
                            <div className="gesture-action">→ {getActionLabel(gesture.action)}</div>
                            <div className="gesture-samples">{gesture.samples || 0} samples</div>
                            <div className="gesture-card-actions">
                                <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleRecord(gesture.id)}
                                    disabled={recording !== null}
                                >
                                    📹 Record
                                </button>
                                <button
                                    className="btn btn-danger btn-sm"
                                    onClick={() => setDeleteTarget(gesture)}
                                >
                                    🗑 Delete
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modals */}
            {showAddModal && (
                <AddGestureModal
                    onClose={() => setShowAddModal(false)}
                    onAdd={handleAdd}
                />
            )}

            {deleteTarget && (
                <ConfirmDialog
                    title="Delete Gesture"
                    message={`Are you sure you want to delete "${deleteTarget.name}"?`}
                    warning="This will remove all captured samples. This action cannot be undone."
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={handleDelete}
                />
            )}
        </div>
    );
}
