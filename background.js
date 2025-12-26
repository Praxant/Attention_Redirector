
// Per-tab streak state
let tabStreaks = {}; // tabId -> { label, elapsedMs, running, lastStart }
let streakTimer = null;
let streaksVisible = true; // cached setting to control whether streak UI/overlay is shown
let lastActiveTabId = null;

// Initialize cached setting
(async () => {
    const { settings = {} } = await chrome.storage.local.get(['settings']);
    streaksVisible = settings.showStreaks !== false;
})();

// Keep cache updated when settings change
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) {
        const newSettings = changes.settings.newValue || {};
        streaksVisible = newSettings.showStreaks !== false;
    }
});

// Append telemetry events to chrome.storage.local.events
async function logEvent(event) {
    try {
        const { events = [] } = await chrome.storage.local.get(['events']);
        events.push(event);
        await chrome.storage.local.set({ events });
    } catch (err) {
        console.warn('logEvent error:', err);
    }
}


// Send a nudge only when the tab contains a real website
async function sendNudge(tabId) {
    try {
        const tab = await chrome.tabs.get(tabId);

        // Ignore tabs where content scripts never load
        if (!tab || !tab.url || !/^https?:/.test(tab.url)) {
            console.log('Nudge skipped (not a website):', tab?.url || tab);
            return;
        }

        // Check runtime setting before sending the nudge
        const { settings = {} } = await chrome.storage.local.get(['settings']);
        if (settings.nudgesEnabled === false) {
            console.log('Nudges disabled in settings — skipping nudge for', tab.url);
            return;
        }

        // Send nudge message
        try {
            await chrome.tabs.sendMessage(tabId, { action: 'show_blocker' });
            console.log('Nudge sent to:', tab.url);
        } catch (err) {
            console.warn('Content script not ready for tab:', tabId, err);
        }
    } catch (err) {
        console.warn('sendNudge error:', err);
    }
}



// 1️⃣ Trigger nudge when switching to an already-open tab
chrome.tabs.onActivated.addListener((activeInfo) => {
    const timestamp = Date.now();
    logEvent({ type: 'tab_switch', tabId: activeInfo.tabId, timestamp });

    // Pause previous active tab's streak (if any)
    if (lastActiveTabId && tabStreaks[lastActiveTabId]?.running) {
        const st = tabStreaks[lastActiveTabId];
        st.elapsedMs += Date.now() - st.lastStart;
        st.running = false;
        logEvent({ type: 'streak_paused', tabId: lastActiveTabId, label: st.label, elapsedMs: st.elapsedMs, timestamp: Date.now() });
    }

    // Update active tab id
    lastActiveTabId = activeInfo.tabId;

    // Resume streak on the newly active tab if it has an existing streak
    const newSt = tabStreaks[lastActiveTabId];
    if (newSt && !newSt.running) {
        newSt.lastStart = Date.now();
        newSt.running = true;
        logEvent({ type: 'streak_resumed', tabId: lastActiveTabId, label: newSt.label, timestamp: Date.now() });
    }

    // Trigger nudge for the new active tab
    sendNudge(activeInfo.tabId);
});



// 2️⃣ Trigger nudge when a new website finishes loading in a tab
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // Only fire when website finishes loading fully
    if (changeInfo.status === "complete") {
        console.log("Tab finished loading:", tab.url);
        sendNudge(tabId);
    }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "tab_classified") {
        const newLabel = msg.label;
        const timestamp = Date.now();
        const tabId = sender && sender.tab && sender.tab.id;

        // Log every button press (Work/Distraction)
        logEvent({ type: 'tab_classified', label: newLabel, timestamp, url: msg.url, tabId });

        if (!tabId) return;

        const st = tabStreaks[tabId];

        // If no existing streak for this tab, start one
        if (!st) {
            tabStreaks[tabId] = { label: newLabel, elapsedMs: 0, running: true, lastStart: Date.now() };
            logEvent({ type: 'streak_started', label: newLabel, timestamp: Date.now(), tabId, url: msg.url });
            ensureStreakTimer();
            return;
        }

        // If same label, resume if paused, otherwise keep running
        if (st.label === newLabel) {
            if (!st.running) {
                st.running = true;
                st.lastStart = Date.now();
                logEvent({ type: 'streak_resumed', tabId, label: newLabel, timestamp: Date.now() });
            }
            return;
        }

        // Label changed on this tab: end previous streak and start a fresh one
        const prevDuration = st.elapsedMs + (st.running ? (Date.now() - st.lastStart) : 0);
        logEvent({ type: 'streak_ended', previous: st.label, duration: prevDuration, timestamp: Date.now(), tabId });

        tabStreaks[tabId] = { label: newLabel, elapsedMs: 0, running: true, lastStart: Date.now() };
        logEvent({ type: 'streak_started', label: newLabel, timestamp: Date.now(), tabId, url: msg.url });
        ensureStreakTimer();
    }
});


chrome.runtime.onMessage.addListener(async (msg, sender, sendResponse) => {
    if (msg?.action === 'export_events') {
        try {
            const { events = [] } = await chrome.storage.local.get(['events']);
            const json = JSON.stringify(events, null, 2);
            const dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(json);
            if (chrome.downloads?.download) {
                await chrome.downloads.download({ url: dataUrl, filename: 'attention_events.json' });
            } else {
                console.log('Exported events:', json);
            }
        } catch (err) {
            console.warn('export_events error:', err);
        }
    }
});

// Log settings updates coming from popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.type === 'settings_updated') {
        const timestamp = Date.now();
        logEvent({ type: 'settings_updated', settings: msg.settings, timestamp: timestamp, source: 'popup' });
    }
});


function ensureStreakTimer() {
    if (streakTimer) return;

    streakTimer = setInterval(async () => {
        try {
            const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tabs[0]) return;
            const tabId = tabs[0].id;
            const st = tabStreaks[tabId];

            if (!st) {
                try {
                    await chrome.tabs.sendMessage(tabId, { type: 'update_streak', visible: false });
                } catch (e) {}
                return;
            }

            const elapsedMs = st.elapsedMs + (st.running ? (Date.now() - st.lastStart) : 0);
            const seconds = Math.floor(elapsedMs / 1000);

            try {
                await chrome.tabs.sendMessage(tabId, { type: 'update_streak', label: st.label, seconds, visible: streaksVisible });
            } catch (e) {}
        } catch (err) {
            console.warn('ensureStreakTimer error:', err);
        }
    }, 1000);
}

// Clean up timers when the service worker is suspended/shutdown
if (chrome.runtime && chrome.runtime.onSuspend) {
    chrome.runtime.onSuspend.addListener(() => {
        if (streakTimer) {
            clearInterval(streakTimer);
            streakTimer = null;
        }
    });
}




