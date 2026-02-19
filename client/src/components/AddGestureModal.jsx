import React, { useState } from 'react';

const ICONS = ['✋', '👆', '👇', '👈', '👉', '✌️', '🤞', '🤟', '🤘', '👍', '👎', '👊', '✊', '🤜', '🖐️', '🖖', '☝️', '🫰', '🫵', '🫱', '🫲', '🤙', '👋', '🫳'];

const ACTIONS = [
    { value: 'none', label: 'No Action' },
    {
        group: 'Navigation', items: [
            { value: 'alt_tab', label: 'Alt+Tab (Switch Window)' },
            { value: 'next_tab', label: 'Next Tab' },
            { value: 'prev_tab', label: 'Previous Tab' },
            { value: 'go_back', label: 'Go Back' },
            { value: 'go_forward', label: 'Go Forward' },
            { value: 'close_tab', label: 'Close Tab' },
            { value: 'new_tab', label: 'New Tab' },
        ]
    },
    {
        group: 'Media', items: [
            { value: 'play_pause', label: 'Play / Pause' },
            { value: 'media_next', label: 'Next Track' },
            { value: 'media_prev', label: 'Previous Track' },
            { value: 'volume_up', label: 'Volume Up' },
            { value: 'volume_down', label: 'Volume Down' },
            { value: 'mute', label: 'Mute' },
        ]
    },
    {
        group: 'System', items: [
            { value: 'screenshot', label: 'Screenshot' },
            { value: 'lock_screen', label: 'Lock Screen' },
            { value: 'show_desktop', label: 'Show Desktop' },
            { value: 'task_view', label: 'Task View' },
            { value: 'minimize_all', label: 'Minimize All' },
        ]
    },
    {
        group: 'Scroll', items: [
            { value: 'scroll_up', label: 'Scroll Up' },
            { value: 'scroll_down', label: 'Scroll Down' },
        ]
    },
    {
        group: 'Misc', items: [
            { value: 'enter', label: 'Enter' },
            { value: 'escape', label: 'Escape' },
            { value: 'undo', label: 'Undo' },
            { value: 'redo', label: 'Redo' },
            { value: 'copy', label: 'Copy' },
            { value: 'paste', label: 'Paste' },
        ]
    },
];

/**
 * Modal form for adding a new gesture with icon picker and action dropdown.
 */
export default function AddGestureModal({ onClose, onAdd }) {
    const [name, setName] = useState('');
    const [icon, setIcon] = useState('✋');
    const [action, setAction] = useState('none');

    const handleSubmit = () => {
        const trimmed = name.trim();
        if (!trimmed) return;
        onAdd(trimmed, icon, action);
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-box" onClick={e => e.stopPropagation()}>
                <h3 className="modal-title">Add New Gesture</h3>

                {/* Name */}
                <label className="modal-label">Gesture Name</label>
                <input
                    className="input"
                    type="text"
                    placeholder="e.g., thumbs_up"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    maxLength={30}
                    autoFocus
                />

                {/* Icon Picker */}
                <label className="modal-label" style={{ marginTop: 18 }}>Choose Icon</label>
                <div className="icon-grid">
                    {ICONS.map(ic => (
                        <div
                            key={ic}
                            className={`icon-option ${icon === ic ? 'selected' : ''}`}
                            onClick={() => setIcon(ic)}
                        >
                            {ic}
                        </div>
                    ))}
                </div>

                {/* Action Dropdown */}
                <label className="modal-label" style={{ marginTop: 18 }}>Map to Action</label>
                <select className="select" value={action} onChange={e => setAction(e.target.value)}>
                    <option value="none">No Action</option>
                    {ACTIONS.filter(a => a.group).map(group => (
                        <optgroup key={group.group} label={group.group}>
                            {group.items.map(item => (
                                <option key={item.value} value={item.value}>{item.label}</option>
                            ))}
                        </optgroup>
                    ))}
                </select>

                {/* Footer */}
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
                    <button
                        className="btn btn-primary"
                        onClick={handleSubmit}
                        disabled={!name.trim()}
                    >
                        Add Gesture
                    </button>
                </div>
            </div>
        </div>
    );
}

/**
 * Get human-readable label for an action value.
 */
export function getActionLabel(value) {
    if (!value || value === 'none') return 'No Action';
    for (const group of ACTIONS) {
        if (group.items) {
            const found = group.items.find(a => a.value === value);
            if (found) return found.label;
        }
        if (group.value === value) return group.label;
    }
    return value;
}
