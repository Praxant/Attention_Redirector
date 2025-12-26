Developer run & debug

- Load the extension locally: open `chrome://extensions`, enable Developer mode, click "Load unpacked" and point to the repository root.
- After edits: click the extension's "Reload" button (or press "Update") to restart the service worker.
- Inspect the service worker (background): on the extension card click "Service worker" → "Inspect" to open DevTools. MV3 workers are ephemeral — use the console's Reload/Update controls.
- Inspect content script logs: open DevTools on any page (including `test/harness.html`) and check the Console for messages, DOM overlays (`#focus-blocker`), and streak counter updates.
- Use the test harness at `test/harness.html` to force overlays, simulate classifications, and export `events` as JSON.
- Toolbar popup: click the extension icon to open the popup UI (toggle nudges). The popup persists the `nudgesEnabled` setting in `chrome.storage.local`.

Quick console snippets

- Force the overlay from the service worker console:
```js
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { action: 'show_blocker' });
});
```

- Simulate classifying the current tab from a page console:
```js
chrome.runtime.sendMessage({ type: 'tab_classified', label: 'work', url: location.href });
```

Troubleshooting

- If overlays never appear, ensure content scripts are injected (check `content.js` logs) and `settings.nudgesEnabled` is true in Options.
- If `chrome.storage.local` writes fail, inspect the service worker console for `storage.set error` logs.
