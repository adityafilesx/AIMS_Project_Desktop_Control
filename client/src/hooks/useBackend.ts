import { useState, useEffect, useCallback, useRef } from 'react';

export interface Detection {
    gesture: string;
    confidence: number;
    action?: string;
    fired?: boolean;
}

export interface Recording {
    gestureId: string;
    recorded: number;
    total: number;
    manual?: boolean;
}

export interface TrainState {
    active: boolean;
    progress: number;
    message: string;
    accuracy: number | null;
}

export interface Gesture {
    id: string;
    name: string;
    icon: string;
    action: string;
    active: boolean;
    samples: number;
    createdAt?: string;
}

export interface Stats {
    modelAccuracy?: number;
    totalDetections?: number;
    totalActionsFired?: number;
}

export interface ApiResult {
    success: boolean;
    message?: string;
    active?: boolean;
    gestures?: Gesture[];
    [key: string]: any;
}

/**
 * useBackend — Custom hook managing ALL backend communication.
 * Handles WebSocket connection, state management, and API calls.
 */
export default function useBackend() {
    const [gestures, setGestures] = useState<Gesture[]>([]);
    const [cameraOn, setCameraOn] = useState(false);
    const [mlConnected, setMlConnected] = useState(false);
    const [wsConnected, setWsConnected] = useState(false);
    const [liveFrame, setLiveFrame] = useState<string | null>(null);
    const [detected, setDetected] = useState<Detection | null>(null);
    const [recording, setRecording] = useState<Recording | null>(null);
    const [trainState, setTrainState] = useState<TrainState>({ active: false, progress: 0, message: '', accuracy: null });
    const [stats, setStats] = useState<Stats | null>(null);
    const [lastError, setLastError] = useState<string | null>(null);

    const wsRef = useRef<WebSocket | null>(null);
    const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const detectionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    // ─── WebSocket Connection ──────────────────────────────────────────

    const connectWs = useCallback(() => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const host = window.location.hostname;
        const wsUrl = `${protocol}//${host}:3001/ws`;

        try {
            const ws = new WebSocket(wsUrl);

            ws.onopen = () => {
                setWsConnected(true);
                if (reconnectTimer.current) {
                    clearTimeout(reconnectTimer.current);
                    reconnectTimer.current = null;
                }
            };

            ws.onclose = () => {
                setWsConnected(false);
                wsRef.current = null;
                reconnectTimer.current = setTimeout(connectWs, 3000);
            };

            ws.onerror = () => { };

            ws.onmessage = (event: MessageEvent) => {
                try {
                    const msg = JSON.parse(event.data);
                    handleMessage(msg);
                } catch {
                    // Non-JSON message
                }
            };

            wsRef.current = ws;
        } catch {
            reconnectTimer.current = setTimeout(connectWs, 3000);
        }
    }, []);

    const handleMessage = useCallback((msg: any) => {
        switch (msg.type) {
            case 'connected':
                if (msg.gestures) setGestures(Object.values(msg.gestures));
                setMlConnected(msg.mlConnected || false);
                break;

            case 'ml_status':
                setMlConnected(msg.connected || false);
                break;

            case 'gesture_updated':
                if (msg.gestures) setGestures(Object.values(msg.gestures));
                break;

            case 'camera_status':
                setCameraOn(msg.active || false);
                break;

            case 'frame':
                setLiveFrame(msg.frame);
                if (msg.detection && msg.detection.gesture) {
                    setDetected(msg.detection);
                    if (detectionTimer.current) clearTimeout(detectionTimer.current);
                    detectionTimer.current = setTimeout(() => setDetected(null), 1500);
                }
                break;

            case 'recording_started':
                setRecording({ gestureId: msg.gestureId, recorded: 0, total: msg.total, manual: msg.manual || false });
                break;

            case 'recording_progress':
                setRecording(prev => prev ? { ...prev, recorded: msg.recorded } : null);
                break;

            case 'recording_stopped':
                setRecording(null);
                fetchGestures();
                break;

            case 'train_progress':
                setTrainState({ active: true, progress: msg.progress, message: msg.message, accuracy: null });
                break;

            case 'train_complete':
                setTrainState({ active: false, progress: 100, message: 'Complete', accuracy: msg.accuracy });
                break;

            case 'stats':
                setStats(msg);
                break;

            case 'error':
                setLastError(msg.message);
                break;

            default:
                break;
        }
    }, []);

    useEffect(() => {
        connectWs();
        return () => {
            if (wsRef.current) wsRef.current.close();
            if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
            if (detectionTimer.current) clearTimeout(detectionTimer.current);
        };
    }, [connectWs]);

    // ─── API Functions ─────────────────────────────────────────────────

    const fetchGestures = useCallback(async () => {
        try {
            const res = await fetch('/api/gestures');
            const data = await res.json();
            if (data.gestures) setGestures(Object.values(data.gestures));
        } catch {
            // Silently fail
        }
    }, []);

    const addGesture = useCallback(async (name: string, icon: string, action: string): Promise<ApiResult> => {
        try {
            const res = await fetch('/api/gestures', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, icon, action }),
            });
            const data = await res.json();
            if (data.success) await fetchGestures();
            return data;
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, [fetchGestures]);

    const deleteGesture = useCallback(async (id: string): Promise<ApiResult> => {
        try {
            const res = await fetch(`/api/gestures/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) await fetchGestures();
            return data;
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, [fetchGestures]);

    const toggleGesture = useCallback(async (id: string): Promise<ApiResult> => {
        try {
            const res = await fetch(`/api/gestures/${id}/toggle`, { method: 'PATCH' });
            const data = await res.json();
            if (data.success) await fetchGestures();
            return data;
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, [fetchGestures]);

    const startRecording = useCallback(async (id: string, total: number = 500, manual: boolean = false): Promise<ApiResult> => {
        try {
            const res = await fetch(`/api/gestures/${id}/record`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ total, manual }),
            });
            return await res.json();
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, []);

    const captureFrame = useCallback(() => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'capture_frame' }));
        }
    }, []);

    const stopRecording = useCallback(async (): Promise<ApiResult> => {
        try {
            // We need the current gestureId, but just send to stop endpoint
            const res = await fetch('/api/gestures/_/stop-record', { method: 'POST' });
            return await res.json();
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, []);

    const startCamera = useCallback(async (): Promise<ApiResult> => {
        try {
            const res = await fetch('/api/camera/start', { method: 'POST' });
            return await res.json();
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, []);

    const stopCamera = useCallback(async (): Promise<ApiResult> => {
        try {
            const res = await fetch('/api/camera/stop', { method: 'POST' });
            return await res.json();
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, []);

    const trainModel = useCallback(async (): Promise<ApiResult> => {
        try {
            setTrainState({ active: true, progress: 0, message: 'Starting...', accuracy: null });
            const res = await fetch('/api/train', { method: 'POST' });
            return await res.json();
        } catch (e: any) {
            setTrainState(prev => ({ ...prev, active: false }));
            return { success: false, message: e.message };
        }
    }, []);

    const updateSettings = useCallback(async (settings: Record<string, any>): Promise<ApiResult> => {
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(settings),
            });
            return await res.json();
        } catch (e: any) {
            return { success: false, message: e.message };
        }
    }, []);

    const requestStats = useCallback(async () => {
        try {
            await fetch('/api/stats');
        } catch {
            // Stats come via WS
        }
    }, []);

    return {
        gestures, cameraOn, mlConnected, wsConnected, liveFrame, detected,
        recording, trainState, stats, lastError,
        addGesture, deleteGesture, toggleGesture, startRecording, captureFrame, stopRecording,
        startCamera, stopCamera, trainModel, updateSettings, requestStats,
    };
}
