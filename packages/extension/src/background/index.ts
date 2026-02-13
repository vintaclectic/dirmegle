// Background Service Worker for Dirmegle Extension

const API_URL = 'http://localhost:4500/api';
const CHECK_INTERVAL = 60000; // 1 minute

// Initialize extension
chrome.runtime.onInstalled.addListener(() => {
  console.log('Dirmegle extension installed');

  // Set up alarm for periodic checks
  chrome.alarms.create('checkNotifications', {
    periodInMinutes: 1,
  });
});

// Handle alarms
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'checkNotifications') {
    await checkForNotifications();
  }
});

// Check for new notifications
async function checkForNotifications() {
  try {
    const { token } = await chrome.storage.local.get('token');
    if (!token) return;

    const response = await fetch(`${API_URL}/notifications/unread`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (response.ok) {
      const data = await response.json();
      const unreadCount = data.count || 0;

      // Update badge
      if (unreadCount > 0) {
        chrome.action.setBadgeText({ text: String(unreadCount) });
        chrome.action.setBadgeBackgroundColor({ color: '#6366f1' });
      } else {
        chrome.action.setBadgeText({ text: '' });
      }
    }
  } catch (error) {
    console.error('Failed to check notifications:', error);
  }
}

// Handle messages from popup
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'CHECK_NOTIFICATIONS') {
    checkForNotifications().then(() => sendResponse({ success: true }));
    return true; // Keep channel open for async response
  }

  if (message.type === 'SHOW_NOTIFICATION') {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icons/icon-128.png',
      title: message.title,
      message: message.body,
    });
    sendResponse({ success: true });
  }
});

// Listen for storage changes (auth state)
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'local' && changes.token) {
    if (changes.token.newValue) {
      // User logged in - start checking notifications
      checkForNotifications();
    } else {
      // User logged out - clear badge
      chrome.action.setBadgeText({ text: '' });
    }
  }
});
