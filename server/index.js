/**
 * GestureCtrl — Node.js API Server
 * Express REST API + WebSocket bridge between React Dashboard and Python ML Service.
 */

const express = require('express');
const http = require('http');
const { WebSocketServer, WebSocket } = require('ws');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

// ─── Config ──────────────────────────────────────────────────────────────────
const PORT = 3001;
const ML_WS_URL = 'ws://localhost:8765';
const DATA_DIR = path.join(__dirname, '..', 'data');
const GESTURES_FILE = path.join(DATA_DIR, 'gestures.json');
const GESTURES_DATA_DIR = path.join(DATA_DIR, 'gestures');

// Ensure directories exist
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(GESTURES_DATA_DIR, { recursive: true });

// ─── Gesture Persistence ─────────────────────────────────────────────────────

function loadGestures() {
    try {
        if (fs.existsSync(GESTURES_FILE)) {
            const data = fs.readFileSync(GESTURES_FILE, 'utf-8');
            return JSON.parse(data);
        }
    } catch (e) {
        console.error('[Gestures] Error loading gestures.json:', e.message);
    }
    return [];
}

function saveGestures(gestures) {
    try {
        fs.writeFileSync(GESTURES_FILE, JSON.stringify(gestures, null, 2), 'utf-8');
    } catch (e) {
        console.error('[Gestures] Error saving gestures.json:', e.message);
    }
}

let gestures = loadGestures();

// ─── Express App ─────────────────────────────────────────────────────────────

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);

// ─── WebSocket Server (for browser clients) ─────────────────────────────────

const wss = new WebSocketServer({ noServer: true });
const clients = new Set();

wss.on('connection', (ws) => {
    clients.add(ws);
    console.log(`[WS] Browser client connected (${clients.size} total)`);

    // Send initial state
    ws.send(JSON.stringify({
        type: 'connected',
        gestures: gestures,
        mlConnected: mlSocket !== null && mlSocket.readyState === WebSocket.OPEN,
    }));

    ws.on('message', (data) => {
        // Forward messages from browser clients to ML service
        if (mlSocket && mlSocket.readyState === WebSocket.OPEN) {
            try {
                mlSocket.send(data.toString());
            } catch (e) {
                console.error('[WS] Error forwarding to ML:', e.message);
            }
        }
    });

    ws.on('close', () => {
        clients.delete(ws);
        console.log(`[WS] Browser client disconnected (${clients.size} total)`);
    });

    ws.on('error', (err) => {
        console.error('[WS] Client error:', err.message);
        clients.delete(ws);
    });
});

// Handle HTTP upgrade for WebSocket at /ws path
server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, `http://${request.headers.host}`);
    if (url.pathname === '/ws') {
        wss.handleUpgrade(request, socket, head, (ws) => {
            wss.emit('connection', ws, request);
        });
    } else {
        socket.destroy();
    }
});

// Broadcast to all browser clients
function broadcastToClients(message) {
    const msg = typeof message === 'string' ? message : JSON.stringify(message);
    for (const client of clients) {
        if (client.readyState === WebSocket.OPEN) {
            try {
                client.send(msg);
            } catch (e) {
                // Will be cleaned up on close
            }
        }
    }
}

// ─── ML WebSocket Client ────────────────────────────────────────────────────

let mlSocket = null;
let mlReconnectTimer = null;

function connectToML() {
    if (mlSocket && (mlSocket.readyState === WebSocket.CONNECTING || mlSocket.readyState === WebSocket.OPEN)) {
        return;
    }

    try {
        mlSocket = new WebSocket(ML_WS_URL);

        mlSocket.on('open', () => {
            console.log('[ML] Connected to Python ML service');
            broadcastToClients({ type: 'ml_status', connected: true });

            // Sync all gestures to ML service
            for (const gesture of gestures) {
                try {
                    mlSocket.send(JSON.stringify({
                        type: 'add_gesture',
                        id: gesture.id,
                        name: gesture.name,
                        icon: gesture.icon,
                        action: gesture.action,
                    }));
                } catch (e) {
                    // ignore
                }
            }
        });

        mlSocket.on('message', (data) => {
            const raw = data.toString();

            // Try to parse for special handling
            try {
                const msg = JSON.parse(raw);

                // Handle recording progress — update local sample counts
                if (msg.type === 'recording_progress' || msg.type === 'recording_stopped') {
                    const gestureId = msg.gestureId;
                    const gesture = gestures.find(g => g.id === gestureId);
                    if (gesture) {
                        if (msg.type === 'recording_stopped' && typeof msg.recorded === 'number') {
                            // Add the newly recorded samples to existing count
                            gesture.samples = (gesture.samples || 0) + msg.recorded;
                            saveGestures(gestures);
                            // Also broadcast updated gesture list so UI refreshes sample counts
                            broadcastToClients({ type: 'gesture_updated', gestures });
                        }
                    }
                }

                // Handle train_complete — update accuracy
                if (msg.type === 'train_complete') {
                    // Store accuracy for stats
                }
            } catch (e) {
                // Not JSON, forward as-is
            }

            // Forward all ML messages to browser clients
            broadcastToClients(raw);
        });

        mlSocket.on('close', () => {
            console.log('[ML] Disconnected from ML service');
            mlSocket = null;
            broadcastToClients({ type: 'ml_status', connected: false });
            scheduleMLReconnect();
        });

        mlSocket.on('error', (err) => {
            // Suppress connection refused errors (expected when ML isn't running)
            if (err.code !== 'ECONNREFUSED') {
                console.error('[ML] WebSocket error:', err.message);
            }
            mlSocket = null;
            scheduleMLReconnect();
        });

    } catch (e) {
        console.error('[ML] Connection error:', e.message);
        scheduleMLReconnect();
    }
}

function scheduleMLReconnect() {
    if (mlReconnectTimer) return;
    mlReconnectTimer = setTimeout(() => {
        mlReconnectTimer = null;
        connectToML();
    }, 3000);
}

function sendToML(message) {
    if (mlSocket && mlSocket.readyState === WebSocket.OPEN) {
        mlSocket.send(typeof message === 'string' ? message : JSON.stringify(message));
        return true;
    }
    return false;
}

// ─── REST API Routes ─────────────────────────────────────────────────────────

// Get all gestures
app.get('/api/gestures', (req, res) => {
    res.json({ gestures });
});

// Add new gesture
app.post('/api/gestures', (req, res) => {
    const { name, icon, action } = req.body;
    if (!name) {
        return res.status(400).json({ success: false, message: 'Name is required' });
    }

    const gesture = {
        id: uuidv4(),
        name: name.trim().toLowerCase().replace(/\s+/g, '_'),
        icon: icon || '✋',
        action: action || 'none',
        active: true,
        samples: 0,
        createdAt: new Date().toISOString(),
    };

    gestures.push(gesture);
    saveGestures(gestures);

    // Notify ML service
    sendToML({
        type: 'add_gesture',
        id: gesture.id,
        name: gesture.name,
        icon: gesture.icon,
        action: gesture.action,
    });

    // Notify browser clients
    broadcastToClients({ type: 'gesture_updated', gestures });

    res.json({ success: true, gesture });
});

// Delete gesture
app.delete('/api/gestures/:id', (req, res) => {
    const { id } = req.params;
    const idx = gestures.findIndex(g => g.id === id);
    if (idx === -1) {
        return res.status(404).json({ success: false, message: 'Gesture not found' });
    }

    gestures.splice(idx, 1);
    saveGestures(gestures);

    // Delete sample data from disk
    const gestureDir = path.join(GESTURES_DATA_DIR, id);
    if (fs.existsSync(gestureDir)) {
        fs.rmSync(gestureDir, { recursive: true, force: true });
    }

    // Notify ML service
    sendToML({ type: 'delete_gesture', id });

    // Notify browser clients
    broadcastToClients({ type: 'gesture_updated', gestures });

    res.json({ success: true });
});

// Toggle gesture active state
app.patch('/api/gestures/:id/toggle', (req, res) => {
    const { id } = req.params;
    const gesture = gestures.find(g => g.id === id);
    if (!gesture) {
        return res.status(404).json({ success: false, message: 'Gesture not found' });
    }

    gesture.active = !gesture.active;
    saveGestures(gestures);

    sendToML({ type: 'toggle_gesture', id, active: gesture.active });
    broadcastToClients({ type: 'gesture_updated', gestures });

    res.json({ success: true, active: gesture.active });
});

// Start camera
app.post('/api/camera/start', (req, res) => {
    const sent = sendToML({ type: 'camera_start' });
    if (!sent) {
        return res.json({ success: false, message: 'ML service not connected' });
    }
    res.json({ success: true, message: 'Camera start requested' });
});

// Stop camera
app.post('/api/camera/stop', (req, res) => {
    const sent = sendToML({ type: 'camera_stop' });
    if (!sent) {
        return res.json({ success: false, message: 'ML service not connected' });
    }
    res.json({ success: true, message: 'Camera stop requested' });
});

// Train model
app.post('/api/train', (req, res) => {
    const sent = sendToML({ type: 'retrain' });
    if (!sent) {
        return res.json({ success: false, message: 'ML service not connected' });
    }
    res.json({ success: true, message: 'Training requested' });
});

// Record samples for a gesture
app.post('/api/gestures/:id/record', (req, res) => {
    const { id } = req.params;
    const gesture = gestures.find(g => g.id === id);
    if (!gesture) {
        return res.status(404).json({ success: false, message: 'Gesture not found' });
    }

    const total = req.body.total || 500;
    const manual = req.body.manual || false;
    const sent = sendToML({
        type: 'start_recording',
        gestureId: id,
        gestureName: gesture.name,
        total,
        manual,
    });
    if (!sent) {
        return res.json({ success: false, message: 'ML service not connected' });
    }
    res.json({ success: true, message: 'Recording requested' });
});

// Stop recording
app.post('/api/gestures/:id/stop-record', (req, res) => {
    const sent = sendToML({ type: 'stop_recording' });
    if (!sent) {
        return res.json({ success: false, message: 'ML service not connected' });
    }
    res.json({ success: true, message: 'Stop recording requested' });
});

// Update settings
app.post('/api/settings', (req, res) => {
    const sent = sendToML({ type: 'update_settings', settings: req.body });
    if (!sent) {
        return res.json({ success: false, message: 'ML service not connected' });
    }
    res.json({ success: true });
});

// Get stats
app.get('/api/stats', (req, res) => {
    const sent = sendToML({ type: 'get_stats' });
    if (!sent) {
        return res.json({
            success: false,
            message: 'ML service not connected',
            mlConnected: false,
        });
    }
    res.json({ success: true, message: 'Stats requested' });
});

// ─── Start Server ────────────────────────────────────────────────────────────

server.listen(PORT, () => {
    console.log('');
    console.log('='.repeat(50));
    console.log('  GestureCtrl API Server');
    console.log(`  HTTP:      http://localhost:${PORT}`);
    console.log(`  WebSocket: ws://localhost:${PORT}/ws`);
    console.log('='.repeat(50));
    console.log('');

    // Connect to ML service
    connectToML();
});
