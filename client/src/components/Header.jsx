import React from 'react';

/**
 * Navigation header with brand, tabs, status, and controls.
 */
export default function Header({ activeTab, onTabChange, mlConnected, wsConnected, darkMode, onToggleDark }) {
    const tabs = [
        { id: 'home', label: 'Home', icon: '🏠' },
        { id: 'gestures', label: 'Gestures', icon: '🤟' },
        { id: 'monitor', label: 'Monitor', icon: '📹' },
        { id: 'settings', label: 'Settings', icon: '⚙️' },
        { id: 'help', label: 'Help', icon: '❓' },
    ];

    const statusClass = wsConnected && mlConnected ? 'connected'
        : wsConnected ? 'warning'
            : 'disconnected';

    const statusText = wsConnected && mlConnected ? 'All Systems Online'
        : wsConnected ? 'ML Service Offline'
            : 'Disconnected';

    return (
        <nav className="navbar">
            <div className="nav-brand">
                <span>✋</span>
                <span>GestureCtrl</span>
                <span className="nav-version">v1.0</span>
            </div>

            <div className="nav-tabs">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                        onClick={() => onTabChange(tab.id)}
                    >
                        <span className="nav-tab-icon">{tab.icon}</span>
                        {tab.label}
                    </button>
                ))}
            </div>

            <div className="nav-right">
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className={`status-dot ${statusClass}`} />
                    {statusText}
                </span>

                <button className="nav-btn" onClick={onToggleDark} title="Toggle Dark Mode">
                    {darkMode ? '☀️' : '🌙'}
                </button>

                <button className="nav-btn" title="Notifications">
                    🔔
                </button>

                <button className="logout-btn">LOG OUT</button>
            </div>
        </nav>
    );
}
