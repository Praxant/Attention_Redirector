chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    // Handle both action-based and type-based messages
    if (request?.action === 'show_blocker') {
        showBlocker();
        return;
    }

    if (request?.type === 'update_streak') {
        // Respect visibility flag from background; when hidden, remove any visible counter.
        if (request.visible === false) {
            document.getElementById('streak-counter')?.remove();
            return;
        }
        showStreak(request.label, request.seconds);
    }
});
//

function showBlocker() {
    document.getElementById('focus-blocker')?.remove();

    const blocker = document.createElement('div');
    blocker.id = 'focus-blocker';
    blocker.innerHTML = `
        <div class="focus-box">
            <div class="focus-title">Stay Focused</div>
            <p>How should we categorize this tab?</p>
            <div class="focus-actions">
                <button id="markWork">Work</button>
                <button id="markDistraction">Distraction</button>
            </div>
        </div>
    `;

    document.body.appendChild(blocker);

    const workBtn = blocker.querySelector('#markWork');
    const distractBtn = blocker.querySelector('#markDistraction');

    if (workBtn) workBtn.addEventListener('click', () => classify('work'));
    if (distractBtn) distractBtn.addEventListener('click', () => classify('distraction'));

    function classify(label) {
        try {
            chrome.runtime.sendMessage({ type: 'tab_classified', label, url: location.href });
        } catch (e) {}
        blocker.remove();
    }
}


function showStreak(label, seconds) {
    document.getElementById('streak-counter')?.remove();

    const counter = document.createElement('div');
    counter.id = 'streak-counter';
    counter.className = `streak ${label}`;
    counter.textContent = `${label.toUpperCase()} STREAK: ${formatTime(seconds)}`;
    document.body.appendChild(counter);
}


function pad(n) { return String(n).padStart(2, '0'); }

function formatTime(s) {
    if (!Number.isFinite(s)) return '0s';
    if (s < 60) return `${s}s`;
    if (s < 3600) {
        const m = Math.floor(s / 60);
        const sec = s % 60;
        return `${pad(m)}:${pad(sec)}`;
    }
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

