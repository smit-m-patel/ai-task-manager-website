// AI Task Manager - Shared Application Utilities

// Initialize theme immediately on script load
(function() {
    const savedTheme = localStorage.getItem('theme') || 'system';
    const html = document.documentElement;
    if (savedTheme === 'dark' || (savedTheme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
        html.classList.add('dark');
        html.classList.remove('light');
    } else {
        html.classList.add('light');
        html.classList.remove('dark');
    }
})();

function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.classList.contains('dark');
    if (isDark) {
        html.classList.remove('dark');
        html.classList.add('light');
        localStorage.setItem('theme', 'light');
    } else {
        html.classList.remove('light');
        html.classList.add('dark');
        localStorage.setItem('theme', 'dark');
    }
    // Dispatch event for components to listen if needed
    window.dispatchEvent(new Event('themechanged'));
}

// API Helper
async function apiCall(endpoint, method = 'GET', body = null) {
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
        }
    };

    if (body) {
        options.body = JSON.stringify(body);
    }

    try {
        const response = await fetch(endpoint, options);
        const data = await response.json();
        return data;
    } catch (error) {
        console.error('API call failed:', error);
        return { success: false, error: error.message };
    }
}

// Format timestamp
function formatTime(timestamp) {
    return new Date(timestamp).toLocaleString();
}

// Get status color
function getStatusColor(status) {
    const colors = {
        'completed': 'bg-status-success/20 text-status-success',
        'running': 'bg-status-warning/20 text-status-warning',
        'failed': 'bg-status-error/20 text-status-error',
        'queued': 'bg-status-pending/20 text-status-pending'
    };
    return colors[status] || 'bg-outline/20 text-outline';
}

// Get status icon
function getStatusIcon(status) {
    const icons = {
        'completed': 'check_circle',
        'running': 'play_circle',
        'failed': 'error',
        'queued': 'schedule'
    };
    return icons[status] || 'circle';
}

// Show notification
function showNotification(message, type = 'info') {
    const notification = document.createElement('div');
    notification.className = `fixed top-4 right-4 px-4 py-3 rounded-lg shadow-lg z-50 ${
        type === 'success' ? 'bg-status-success/20 text-status-success border border-status-success' :
        type === 'error' ? 'bg-status-error/20 text-status-error border border-status-error' :
        type === 'warning' ? 'bg-status-warning/20 text-status-warning border border-status-warning' :
        'bg-primary/20 text-primary border border-primary'
    }`;
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => notification.remove(), 3000);
}

// Check if user is authenticated
async function checkAuth() {
    const response = await fetch('/api/auth/status');
    const data = await response.json();
    if (!data.isAuthenticated) {
        window.location.href = '/login';
    }
}

// Global error handler
window.addEventListener('error', (event) => {
    console.error('Global error:', event.error);
    showNotification('An error occurred', 'error');
});

// Prevent access to non-public pages without auth
if (!window.location.pathname.includes('/login') && !window.location.pathname === '/') {
    // Optionally check auth - commented to allow demo
    // checkAuth();
}

// Global fetch interceptor to append JWT token automatically
const originalFetch = window.fetch;
window.fetch = function (url, options) {
    options = options || {};
    options.headers = options.headers || {};
    
    const token = localStorage.getItem('jwt_token');
    if (token && typeof url === 'string' && url.includes('/api/')) {
        if (options.headers instanceof Headers) {
            options.headers.set('Authorization', `Bearer ${token}`);
        } else if (Array.isArray(options.headers)) {
            options.headers.push(['Authorization', `Bearer ${token}`]);
        } else {
            options.headers['Authorization'] = `Bearer ${token}`;
        }
    }
    return originalFetch.call(this, url, options);
};

