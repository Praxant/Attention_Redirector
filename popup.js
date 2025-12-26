document.addEventListener('DOMContentLoaded', async () => {
    const nudges = document.getElementById('nudgesEnabled');
    const streaks = document.getElementById('showStreaks');
    const status = document.getElementById('status');

    async function loadSettings() {
        try {
        const { settings = {} } = await chrome.storage.local.get(['settings']);
        return settings;
        } catch (err) {
        console.warn('loadSettings error:', err);
        return {};
        }
    }

    async function saveSettings(next) {
        try {
        await chrome.storage.local.set({ settings: next });
        // fire-and-forget notification to background
        try {
            const maybe = chrome.runtime.sendMessage?.({ type: 'settings_updated', settings: next });
            if (maybe && typeof maybe.then === 'function') maybe.catch(() => {});
        } catch (e) {}
        flash('Saved');
        } catch (err) {
        console.warn('saveSettings error:', err);
        flash('Save failed');
        }
    }

    function flash(msg) {
        status.textContent = msg;
        setTimeout(() => (status.textContent = ''), 1000);
    }

    // Load once and reuse
    const current = await loadSettings();
    nudges.checked = current.nudgesEnabled !== false;
    streaks.checked = current.showStreaks !== false;

    nudges.onchange = () => {
        const next = { ...current, nudgesEnabled: nudges.checked };
        Object.assign(current, next);
        saveSettings(next);
    };

    streaks.onchange = () => {
        const next = { ...current, showStreaks: streaks.checked };
        Object.assign(current, next);
        saveSettings(next);
    };
});
