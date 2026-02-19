import React, { useState, useEffect, useRef } from 'react';

let toastId = 0;

/**
 * Toast notification system.
 * Use addToast(message, type) from parent to trigger toasts.
 */
export function useToast() {
    const [toasts, setToasts] = useState([]);

    const addToast = (message, type = 'info', duration = 3000) => {
        const id = ++toastId;
        setToasts(prev => [...prev, { id, message, type, removing: false }]);

        setTimeout(() => {
            setToasts(prev => prev.map(t => t.id === id ? { ...t, removing: true } : t));
            setTimeout(() => {
                setToasts(prev => prev.filter(t => t.id !== id));
            }, 300);
        }, duration);
    };

    const removeToast = (id) => {
        setToasts(prev => prev.map(t => t.id === id ? { ...t, removing: true } : t));
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 300);
    };

    return { toasts, addToast, removeToast };
}

const ICONS = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️',
};

export default function ToastContainer({ toasts, onRemove }) {
    if (!toasts.length) return null;

    return (
        <div className="toast-container">
            {toasts.map(toast => (
                <div key={toast.id} className={`toast ${toast.type} ${toast.removing ? 'removing' : ''}`}>
                    <span className="toast-icon">{ICONS[toast.type] || ICONS.info}</span>
                    <span className="toast-msg">{toast.message}</span>
                    <button className="toast-close" onClick={() => onRemove(toast.id)}>✕</button>
                </div>
            ))}
        </div>
    );
}
