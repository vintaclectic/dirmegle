import { useState, useEffect } from 'react';
import { useAuthStore } from './stores/authStore';

const API_URL = 'http://localhost:4500/api';
const APP_URL = 'http://localhost:5173';

export function Popup() {
  const { user, token, isAuthenticated, logout } = useAuthStore();
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Fetch online user count
    fetchOnlineCount();
    const interval = setInterval(fetchOnlineCount, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchOnlineCount = async () => {
    try {
      const res = await fetch(`${API_URL}/stats/online`);
      if (res.ok) {
        const data = await res.json();
        setOnlineCount(data.count || 0);
      }
    } catch {
      // Ignore errors
    }
  };

  const openApp = (path: string = '/') => {
    chrome.tabs.create({ url: `${APP_URL}${path}` });
  };

  const handleFindMatch = () => {
    if (isAuthenticated) {
      openApp('/lobby');
    } else {
      openApp('/auth');
    }
  };

  return (
    <div className="w-full h-full bg-dark-950 text-white flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-dark-800">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center font-bold text-sm">
              D
            </div>
            <span className="font-semibold text-lg">Dirmegle</span>
          </div>
          {onlineCount !== null && (
            <div className="flex items-center gap-1.5 text-sm text-dark-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {onlineCount} online
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-4 flex flex-col gap-4">
        {isAuthenticated && user ? (
          <>
            {/* User Info */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-dark-900">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-lg font-bold">
                {user.username.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <div className="font-medium">{user.username}</div>
                <div className="text-sm text-dark-400 capitalize">{user.tier} Tier</div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => openApp('/lobby')}
                className="p-3 rounded-xl bg-dark-900 hover:bg-dark-800 transition-colors text-center"
              >
                <div className="text-2xl mb-1">🎯</div>
                <div className="text-sm">Lobby</div>
              </button>
              <button
                onClick={() => openApp('/profile')}
                className="p-3 rounded-xl bg-dark-900 hover:bg-dark-800 transition-colors text-center"
              >
                <div className="text-2xl mb-1">👤</div>
                <div className="text-sm">Profile</div>
              </button>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
            <div className="text-5xl">👋</div>
            <div>
              <h2 className="text-lg font-semibold mb-1">Welcome to Dirmegle</h2>
              <p className="text-sm text-dark-400">Sign in to start matching</p>
            </div>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-dark-800 space-y-2">
        <button
          onClick={handleFindMatch}
          disabled={loading}
          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-primary-500 to-accent-500 hover:from-primary-600 hover:to-accent-600 font-semibold transition-all"
        >
          {isAuthenticated ? '🚀 Find a Match' : '🔑 Sign In'}
        </button>

        {isAuthenticated && (
          <button
            onClick={() => {
              logout();
            }}
            className="w-full py-2 px-4 rounded-xl bg-dark-900 hover:bg-dark-800 text-dark-400 hover:text-white text-sm transition-colors"
          >
            Sign Out
          </button>
        )}
      </div>
    </div>
  );
}
