/**
 * GestureDesk — Dashboard Application Logic
 * Handles status polling, gesture CRUD, recording workflow, 
 * action mapping, retraining, and toast notifications.
 */

// ═══════════════════ STATE ═══════════════════
const state = {
    running: false,
    training: false,
    recording: false,
    currentStep: 1,
    gestures: [],
    actions: {},
    deleteTarget: null,
    pollInterval: null,
};

// ═══════════════════ INITIALIZATION ═══════════════════
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    loadGestures();
    loadActions();
    fetchStatus();
});

// ═══════════════════ THEME TOGGLE ═══════════════════
function initTheme() {
    const saved = localStorage.getItem('gesturedesk-theme');
    if (saved) {
        document.documentElement.setAttribute('data-theme', saved);
        updateThemeIcon(saved);
    }
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('gesturedesk-theme', next);
    updateThemeIcon(next);
}

function updateThemeIcon(theme) {
    const icon = document.getElementById('themeIcon');
    if (icon) icon.textContent = theme === 'dark' ? '🌙' : '☀️';
}

// ═══════════════════ STATUS POLLING ═══════════════════
function startPolling() {
    if (state.pollInterval) return;
    state.pollInterval = setInterval(fetchStatus, 500);
}

function stopPolling() {
    if (state.pollInterval) {
        clearInterval(state.pollInterval);
        state.pollInterval = null;
    }
}

async function fetchStatus() {
    try {
        const res = await fetch('/api/status');
        const data = await res.json();
        updateStatusUI(data);
    } catch (e) {
        // Server might not be responding yet
    }
}

function updateStatusUI(data) {
    const dot = document.getElementById('statusDot');
    const text = document.getElementById('statusText');
    const detected = document.getElementById('detectedGesture');
    const confBar = document.getElementById('confidenceBar');
    const confText = document.getElementById('confidenceText');
    const modelDot = document.getElementById('modelDot');
    const modelText = document.getElementById('modelStateText');

    // System status
    dot.className = 'status-dot';
    if (data.state === 'detecting' || data.state === 'ready') {
        dot.classList.add('detecting');
        text.textContent = data.state === 'detecting' ? 'Detecting' : 'Ready';
    } else if (data.state === 'training') {
        dot.classList.add('training');
        text.textContent = 'Training...';
    } else if (data.state === 'recording') {
        dot.classList.add('active');
        text.textContent = 'Recording';
    } else if (data.state === 'error') {
        dot.classList.add('error');
        text.textContent = 'Error';
    } else if (data.running) {
        dot.classList.add('active');
        text.textContent = 'Active';
    } else {
        text.textContent = 'Offline';
    }

    // Detected gesture
    if (data.gesture) {
        detected.textContent = data.gesture.replace(/_/g, ' ');
        detected.classList.add('highlight');
    } else {
        detected.textContent = '—';
        detected.classList.remove('highlight');
    }

    // Confidence
    const conf = Math.round((data.confidence || 0) * 100);
    confBar.style.width = conf + '%';
    confText.textContent = conf + '%';

    // Model state
    modelDot.className = 'model-dot';
    if (data.state === 'training') {
        modelDot.classList.add('training');
        modelText.textContent = 'Training...';
    } else if (data.model_loaded) {
        modelDot.classList.add('loaded');
        modelText.textContent = 'Loaded';
    } else {
        modelText.textContent = 'Not Loaded';
    }

    // Training progress
    if (data.training && data.training.active) {
        state.training = true;
        updateTrainingUI(data.training.progress, data.training.message);
    } else if (state.training) {
        state.training = false;
        finishTraining(data.training?.message || 'Complete');
    }

    // Recording progress  
    if (data.recording && data.recording.active) {
        updateRecordingUI(data.recording.progress, data.recording.target);
    } else if (state.recording && data.state !== 'recording') {
        finishRecording();
    }

    // Update button state
    state.running = data.running;
    updateToggleBtn();
}

// ═══════════════════ TOGGLE DETECTION ═══════════════════
async function toggleDetection() {
    const btn = document.getElementById('toggleDetection');
    btn.disabled = true;

    try {
        const endpoint = state.running ? '/api/control/stop' : '/api/control/start';
        const res = await fetch(endpoint, { method: 'POST' });
        const data = await res.json();

        if (data.success) {
            state.running = !state.running;
            updateToggleBtn();

            if (state.running) {
                startPolling();
                showVideoFeed(true);
                showToast('Detection started', 'success');
            } else {
                stopPolling();
                showVideoFeed(false);
                showToast('Detection stopped', 'info');
            }
        } else {
            showToast(data.message || 'Failed to toggle detection', 'error');
        }
    } catch (e) {
        showToast('Connection error', 'error');
    } finally {
        btn.disabled = false;
    }
}

function updateToggleBtn() {
    const btn = document.getElementById('toggleDetection');
    const icon = document.getElementById('toggleIcon');
    const label = document.getElementById('toggleLabel');

    if (state.running) {
        btn.classList.add('active');
        icon.textContent = '■';
        label.textContent = 'Stop';
    } else {
        btn.classList.remove('active');
        icon.textContent = '▶';
        label.textContent = 'Start';
    }
}

function showVideoFeed(show) {
    const feed = document.getElementById('videoFeed');
    const placeholder = document.getElementById('cameraPlaceholder');

    if (show) {
        feed.src = '/video_feed?' + Date.now();
        feed.classList.add('visible');
        placeholder.classList.add('hidden');
    } else {
        feed.src = '';
        feed.classList.remove('visible');
        placeholder.classList.remove('hidden');
    }
}

// ═══════════════════ GESTURES CRUD ═══════════════════
async function loadGestures() {
    try {
        const res = await fetch('/api/gestures');
        const data = await res.json();
        state.gestures = data.gestures || [];
        renderGestures();
    } catch (e) {
        console.error('Failed to load gestures:', e);
    }
}

function renderGestures() {
    const list = document.getElementById('gestureList');
    const empty = document.getElementById('emptyGestures');

    if (state.gestures.length === 0) {
        list.innerHTML = '';
        list.appendChild(createEmptyState());
        return;
    }

    list.innerHTML = state.gestures.map(g => `
        <div class="gesture-card" id="gesture-${g.name}">
            <div class="gesture-card-icon">✋</div>
            <div class="gesture-card-info">
                <div class="gesture-card-name">${g.name.replace(/_/g, ' ')}</div>
                <div class="gesture-card-action">${g.action_label || 'No Action'}</div>
            </div>
            <span class="gesture-card-samples">${g.samples} samples</span>
            <select class="inline-action-select" 
                    onchange="updateMapping('${g.name}', this.value)"
                    title="Change action">
                ${getActionOptions(g.action)}
            </select>
            <div class="gesture-card-actions">
                <button class="card-action-btn delete" 
                        onclick="openDeleteModal('${g.name}')" 
                        title="Delete gesture">🗑</button>
            </div>
        </div>
    `).join('');
}

function createEmptyState() {
    const div = document.createElement('div');
    div.className = 'empty-state';
    div.id = 'emptyGestures';
    div.innerHTML = `
        <div class="empty-icon">🤚</div>
        <p>No gestures yet</p>
        <p class="empty-hint">Click "Add Gesture" to get started</p>
    `;
    return div;
}

function getActionOptions(selected) {
    let options = '<option value="none"' + (selected === 'none' ? ' selected' : '') + '>No Action</option>';
    for (const [cat, actions] of Object.entries(state.actions)) {
        for (const action of actions) {
            const sel = action.id === selected ? ' selected' : '';
            options += `<option value="${action.id}"${sel}>${action.icon} ${action.label}</option>`;
        }
    }
    return options;
}

async function loadActions() {
    try {
        const res = await fetch('/api/actions');
        const data = await res.json();
        state.actions = data.actions || {};
        populateActionSelect();
    } catch (e) {
        console.error('Failed to load actions:', e);
    }
}

function populateActionSelect() {
    const select = document.getElementById('actionSelect');
    if (!select) return;

    select.innerHTML = '<option value="none">No Action</option>';
    for (const [cat, actions] of Object.entries(state.actions)) {
        const group = document.createElement('optgroup');
        group.label = cat;
        for (const action of actions) {
            const opt = document.createElement('option');
            opt.value = action.id;
            opt.textContent = `${action.icon} ${action.label}`;
            group.appendChild(opt);
        }
        select.appendChild(group);
    }

    select.addEventListener('change', () => {
        const customGroup = document.getElementById('customShortcutGroup');
        customGroup.style.display = select.value === 'custom_shortcut' ? 'block' : 'none';
    });
}

async function updateMapping(gestureName, action) {
    try {
        const body = { action };
        if (action === 'custom_shortcut') {
            const shortcut = prompt('Enter keyboard shortcut (e.g., command+shift+4):');
            if (!shortcut) return;
            body.shortcut = shortcut;
        }

        const res = await fetch(`/api/gestures/${gestureName}/mapping`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const data = await res.json();

        if (data.success) {
            showToast(data.message, 'success');
            loadGestures();
        } else {
            showToast(data.message || 'Failed to update mapping', 'error');
        }
    } catch (e) {
        showToast('Connection error', 'error');
    }
}

// ═══════════════════ ADD GESTURE MODAL ═══════════════════
function openAddModal() {
    if (!state.running) {
        showToast('Start detection first before adding a gesture', 'warning');
        return;
    }
    const modal = document.getElementById('addModal');
    modal.classList.add('visible');
    state.currentStep = 1;
    updateStepUI();
    document.getElementById('gestureName').value = '';
    document.getElementById('gestureName').focus();
}

function closeAddModal() {
    const modal = document.getElementById('addModal');
    modal.classList.remove('visible');
    state.recording = false;

    // Cancel any active recording
    fetch('/api/gestures/cancel-recording', { method: 'POST' }).catch(() => { });
}

function goToStep(step) {
    // Validate
    if (step === 2) {
        const name = document.getElementById('gestureName').value.trim();
        if (!name) {
            showToast('Please enter a gesture name', 'warning');
            document.getElementById('gestureName').focus();
            return;
        }
    }

    state.currentStep = step;
    updateStepUI();

    if (step === 2) {
        const preview = document.getElementById('capturePreview');
        preview.src = '/video_feed?' + Date.now();
        resetCaptureUI();
    }
}

function updateStepUI() {
    // Update step indicators
    document.querySelectorAll('.step').forEach(el => {
        const s = parseInt(el.dataset.step);
        el.classList.remove('active', 'done');
        if (s === state.currentStep) el.classList.add('active');
        else if (s < state.currentStep) el.classList.add('done');
    });

    document.querySelectorAll('.step-line').forEach((el, i) => {
        el.classList.toggle('done', i < state.currentStep - 1);
    });

    // Show/hide steps
    document.querySelectorAll('.modal-step').forEach(el => el.classList.remove('active'));
    const activeStep = document.getElementById(`step${state.currentStep}`);
    if (activeStep) activeStep.classList.add('active');
}

function resetCaptureUI() {
    document.getElementById('captureBar').style.width = '0%';
    document.getElementById('captureProgress').textContent = '0 / 30 samples';
    document.getElementById('captureOverlay').classList.remove('hidden');
    document.getElementById('captureCountdown').textContent = 'Ready';
    document.getElementById('captureBtn').disabled = false;
    document.getElementById('captureBtn').textContent = 'Start Capture';
}

async function startCapture() {
    const name = document.getElementById('gestureName').value.trim().toLowerCase().replace(/\s+/g, '_');
    const btn = document.getElementById('captureBtn');
    btn.disabled = true;
    btn.textContent = 'Capturing...';

    // Countdown
    const overlay = document.getElementById('captureOverlay');
    const countdown = document.getElementById('captureCountdown');

    for (let i = 3; i > 0; i--) {
        countdown.textContent = i;
        await sleep(1000);
    }

    overlay.classList.add('hidden');

    try {
        const res = await fetch('/api/gestures', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, num_samples: 500 }),
        });
        const data = await res.json();

        if (data.success) {
            state.recording = true;
            showToast('Recording started — hold your gesture!', 'info');
        } else {
            showToast(data.message || 'Failed to start recording', 'error');
            resetCaptureUI();
        }
    } catch (e) {
        showToast('Connection error', 'error');
        resetCaptureUI();
    }
}

function updateRecordingUI(progress, target) {
    const bar = document.getElementById('captureBar');
    const text = document.getElementById('captureProgress');
    const pct = Math.round((progress / Math.max(target, 1)) * 100);
    bar.style.width = pct + '%';
    text.textContent = `${progress} / ${target} samples`;
}

function finishRecording() {
    state.recording = false;
    showToast('Gesture captured successfully!', 'success');
    goToStep(3);
    loadGestures();
}

async function saveGesture() {
    const name = document.getElementById('gestureName').value.trim().toLowerCase().replace(/\s+/g, '_');
    const action = document.getElementById('actionSelect').value;
    const shortcut = document.getElementById('customShortcut')?.value || null;

    if (action !== 'none') {
        try {
            await fetch(`/api/gestures/${name}/mapping`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, shortcut }),
            });
        } catch (e) {
            console.error('Failed to save mapping:', e);
        }
    }

    closeAddModal();
    loadGestures();
    showToast(`Gesture "${name}" added! Retrain the model to start using it.`, 'success');
}

// ═══════════════════ DELETE GESTURE ═══════════════════
function openDeleteModal(name) {
    state.deleteTarget = name;
    document.getElementById('deleteGestureName').textContent = name.replace(/_/g, ' ');
    document.getElementById('deleteModal').classList.add('visible');
}

function closeDeleteModal() {
    document.getElementById('deleteModal').classList.remove('visible');
    state.deleteTarget = null;
}

async function confirmDelete() {
    if (!state.deleteTarget) return;

    const btn = document.getElementById('confirmDeleteBtn');
    btn.disabled = true;

    try {
        const res = await fetch(`/api/gestures/${state.deleteTarget}`, { method: 'DELETE' });
        const data = await res.json();

        if (data.success) {
            showToast(`Gesture "${state.deleteTarget}" deleted`, 'success');
            loadGestures();
        } else {
            showToast(data.message || 'Failed to delete', 'error');
        }
    } catch (e) {
        showToast('Connection error', 'error');
    } finally {
        btn.disabled = false;
        closeDeleteModal();
    }
}

// ═══════════════════ RETRAINING ═══════════════════
async function retrainModel() {
    if (state.training) return;

    const btn = document.getElementById('retrainBtn');
    btn.disabled = true;

    try {
        const res = await fetch('/api/retrain', { method: 'POST' });
        const data = await res.json();

        if (data.success) {
            state.training = true;
            showToast('Model training started', 'info');
            updateTrainingUI(0, 'Initializing...');

            if (!state.pollInterval) startPolling();
        } else {
            showToast(data.message || 'Failed to start training', 'error');
            btn.disabled = false;
        }
    } catch (e) {
        showToast('Connection error', 'error');
        btn.disabled = false;
    }
}

function updateTrainingUI(progress, message) {
    const bar = document.getElementById('trainingBar');
    const text = document.getElementById('trainingText');
    const btn = document.getElementById('retrainBtn');

    bar.style.width = progress + '%';
    bar.classList.add('animated');
    text.textContent = message || `Training... ${progress}%`;
    btn.disabled = true;
    document.getElementById('retrainLabel').textContent = 'Training...';
}

function finishTraining(message) {
    const bar = document.getElementById('trainingBar');
    const text = document.getElementById('trainingText');
    const btn = document.getElementById('retrainBtn');

    bar.classList.remove('animated');
    text.textContent = message || 'Complete';
    btn.disabled = false;
    document.getElementById('retrainLabel').textContent = 'Retrain Model';

    if (message && !message.toLowerCase().includes('fail')) {
        bar.style.width = '100%';
        showToast('Model trained successfully!', 'success');
    } else {
        bar.style.width = '0%';
        showToast(message || 'Training failed', 'error');
    }

    loadGestures();
}

// ═══════════════════ TOASTS ═══════════════════
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const icons = { success: '✓', error: '✕', info: 'ℹ', warning: '⚠' };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ'}</span> ${message}`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('leaving');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// ═══════════════════ UTILITIES ═══════════════════
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
