# Copilot instructions — Attention Redirector
 # Copilot instructions — Attention Redirector

 Short summary
 - Small Chrome extension (Manifest V3) that nudges users when they switch tabs. Core runtime pieces are the service worker (`background.js`) and the content script (`content.js`) with styling in `content.css`.

 Big picture
 - `background.js` (service worker): observes tab events (`chrome.tabs.onActivated`, `chrome.tabs.onUpdated`), appends telemetry to a single `events` array in `chrome.storage.local`, and signals content pages with `chrome.tabs.sendMessage`.
 - `content.js` (content script): shows a blocking overlay on demand and renders a floating streak counter. It reports classifications back to the service worker via `chrome.runtime.sendMessage`.
 - Data/flow summary: user switches tab → service worker logs `tab_switch` and calls `sendNudge(tabId)` → content shows overlay (if active) → user clicks Work/Distraction → content sends `{ type: "tab_classified", label, url }` → service worker logs streak events and starts `beginStreakTimer` sending `{ type: "update_streak", label, seconds }` every second.

 Exact message shapes (used throughout the code)
 ```json
 // background -> content (show overlay)
 { "action": "show_blocker" }

 // background -> content (streak updates)
 { "type": "update_streak", "label": "work"|"distraction", "seconds": 123 }

 // content -> background (classification)
 { "type": "tab_classified", "label": "work"|"distraction", "url": "https://..." }
 ```

 Persistent storage
 - All telemetry is stored under the single `events` key in `chrome.storage.local` as an array. Code pattern:
 ```js
 chrome.storage.local.get(["events"], (data) => {
   const events = data.events || [];
   events.push(newEvent);
   chrome.storage.local.set({ events });
 });
 ```

 Developer workflows and debugging
 - No build step. To run locally: open `chrome://extensions`, enable Developer mode, click "Load unpacked" and select the repo root.
 - After edits: click Reload on the extension card or press "Update" to restart the service worker.
 - Inspecting background/service worker: click "Service worker" → "Inspect" on the extension card to open DevTools (note: MV3 service workers are ephemeral; use the console's "Update"/reload controls).
 - Inspecting content script: open DevTools on any tab that matches `<all_urls>` and look for console logs and the DOM overlay (`#focus-blocker`).

 Quick test snippets (run in respective consoles)
 - From content (page) console to simulate classifying the tab:
 ```js
 chrome.runtime.sendMessage({ type: 'tab_classified', label: 'work', url: location.href });
 ```
 - From service worker console to force the overlay on the active tab:
 ```js
 chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
   if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { action: 'show_blocker' });
 });
 ```

 Project-specific conventions & gotchas
 - Message shapes are fixed across both sides — change both `background.js` and `content.js` when adding a new message type.
 - UI element ids expected by the content script: `focus-blocker`, `markWork`, `markDistraction`, `streak-counter`. If you rename any id, update both creation code and event handlers.
 - `content.js` currently attaches click handlers by calling `document.getElementById("markWork")` etc. outside the DOM-creation flow — this will be null unless the overlay exists. Best practice here: attach handlers immediately after appending the overlay, or use event delegation.
 - Manifest details: `permissions` include `tabs`, `storage`, `notifications`, `scripting`; `host_permissions` is `"<all_urls>"` and `background.service_worker` points to `background.js`.

 Files to check when changing behavior
 - Background logic & timers: [background.js](background.js)
 - UI and message handling: [content.js](content.js)
 - Visual tweaks: [content.css](content.css)
 - Extension metadata: [manifest.json](manifest.json)
 - Docs/notes: [README.md](README.md)

 If anything is unclear or you'd like runnable test harnesses (unit tests, a simple simulation page, or CI), tell me which and I will add examples.
