import React from 'react';

/**
 * Reusable confirmation dialog.
 */
export default function ConfirmDialog({ title, message, warning, onCancel, onConfirm, danger = true }) {
    return (
        <div className="modal-overlay" onClick={onCancel}>
            <div className="modal-box" onClick={e => e.stopPropagation()} style={{ maxWidth: 400 }}>
                <h3 className="modal-title">{title}</h3>
                <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{message}</p>
                {warning && <p className="confirm-warning">⚠️ {warning}</p>}
                <div className="modal-footer">
                    <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
                    <button
                        className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
                        onClick={onConfirm}
                    >
                        Confirm
                    </button>
                </div>
            </div>
        </div>
    );
}
