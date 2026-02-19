import React, { useEffect } from 'react';

/**
 * Monitor Tab — live video feed with detection overlay and stats sidebar.
 */
export default function MonitorTab({
    cameraOn, mlConnected, liveFrame, detected, stats, trainState,
    gestures, onStartCamera, onStopCamera, onRequestStats, addToast
}) {

    useEffect(() => {
        onRequestStats();
        const interval = setInterval(onRequestStats, 5000);
        return () => clearInterval(interval);
    }, [onRequestStats]);

    const handleToggleCamera = async () => {
        if (cameraOn) {
            const result = await onStopCamera();
            if (result.success) addToast('Camera stopped', 'info');
        } else {
            if (!mlConnected) {
                addToast('ML service is not connected', 'warning');
                return;
            }
            const result = await onStartCamera();
            if (result.success) addToast('Camera started', 'success');
            else addToast(result.message || 'Failed to start camera', 'error');
        }
    };

    const accuracy = stats?.modelAccuracy ?? (trainState.accuracy ?? 0);
    const accuracyColor = accuracy >= 80 ? 'green' : accuracy >= 50 ? 'yellow' : 'red';

    return (
        <div>
            <div className="section-header">
                <h2 className="section-title">Live Monitor</h2>
                <button
                    className={`btn ${cameraOn ? 'btn-danger' : 'btn-primary'} btn-sm`}
                    onClick={handleToggleCamera}
                >
                    {cameraOn ? '⏹ Stop Camera' : '▶ Start Camera'}
                </button>
            </div>

            <div className="monitor-layout">
                {/* Video Feed */}
                <div>
                    <div className="video-container">
                        {cameraOn && liveFrame ? (
                            <>
                                <img className="video-feed" src={liveFrame} alt="Live camera feed" />
                                {detected && (
                                    <div className="detection-overlay">
                                        <div>
                                            <div className="detection-gesture">{detected.gesture}</div>
                                            <div className="detection-confidence">
                                                {(detected.confidence * 100).toFixed(1)}% confidence
                                            </div>
                                        </div>
                                        <div className="detection-fired">
                                            {detected.fired ? '⚡' : '🔒'}
                                        </div>
                                    </div>
                                )}
                            </>
                        ) : (
                            <div className="video-placeholder">
                                <div className="video-placeholder-icon">
                                    {!mlConnected ? '🔌' : '📷'}
                                </div>
                                <p>
                                    {!mlConnected
                                        ? 'ML service is offline'
                                        : 'Click "Start Camera" to begin monitoring'}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Stats Sidebar */}
                <div className="stats-grid">
                    <div className="stat-card">
                        <span className="stat-label">Active Gestures</span>
                        <span className="stat-value">
                            {gestures.filter(g => g.active).length}
                        </span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-label">Total Gestures</span>
                        <span className="stat-value">{gestures.length}</span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-label">Model Accuracy</span>
                        <span className={`stat-value ${accuracyColor}`}>
                            {accuracy > 0 ? `${accuracy}%` : 'N/A'}
                        </span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-label">ML Service</span>
                        <span className={`stat-value ${mlConnected ? 'green' : 'red'}`}>
                            {mlConnected ? 'Connected' : 'Offline'}
                        </span>
                    </div>
                    <div className="stat-card">
                        <span className="stat-label">Camera</span>
                        <span className={`stat-value ${cameraOn ? 'green' : 'yellow'}`}>
                            {cameraOn ? 'Active' : 'Inactive'}
                        </span>
                    </div>
                    {detected && (
                        <div className="stat-card">
                            <span className="stat-label">Last Detected</span>
                            <span className="stat-value" style={{ fontSize: 14 }}>
                                {detected.gesture}
                            </span>
                        </div>
                    )}
                    {stats && (
                        <>
                            <div className="stat-card">
                                <span className="stat-label">Total Detections</span>
                                <span className="stat-value">{stats.totalDetections || 0}</span>
                            </div>
                            <div className="stat-card">
                                <span className="stat-label">Actions Fired</span>
                                <span className="stat-value">{stats.totalActionsFired || 0}</span>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
