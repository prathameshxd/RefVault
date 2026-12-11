const API_BASE = 'http://localhost:4321';
const wsSelect = document.getElementById('workspace');
const titleInput = document.getElementById('title');
const tagsInput = document.getElementById('tags');
const borrowInput = document.getElementById('borrow');
const statusEl = document.getElementById('status');

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.title) titleInput.value = tab.title;

    const resp = await fetch(`${API_BASE}/api/workspaces`);
    const data = await resp.json();
    wsSelect.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = 'Auto-sort (Landing / SaaS / Case Study / Other)';
    wsSelect.appendChild(autoOpt);
    for (const ws of data.workspaces || []) {
      const opt = document.createElement('option');
      opt.value = ws.id;
      opt.textContent = ws.name;
      wsSelect.appendChild(opt);
    }
  } catch {
    statusEl.textContent = 'Start RefVault locally on port 4321 first.';
    statusEl.style.color = '#e67c73';
  }
}

document.getElementById('capture-tab').addEventListener('click', async () => {
  statusEl.textContent = 'Capturing screenshot...';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const resp = await fetch(`${API_BASE}/api/references/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: dataUrl,
        sourceUrl: tab.url || '',
        title: titleInput.value || tab.title,
        workspaceId: wsSelect.value,
        tags: tagsInput.value,
        whatToBorrow: borrowInput.value,
      }),
    });
    const out = await resp.json();
    if (!resp.ok) throw new Error(out.error || 'Failed');
    statusEl.textContent = 'Saved screenshot to RefVault!';
    statusEl.style.color = '#68a377';
  } catch (err) {
    statusEl.textContent = err.message || 'Capture failed.';
    statusEl.style.color = '#e67c73';
  }
});

document.getElementById('capture-hero').addEventListener('click', async () => {
  statusEl.textContent = 'Scanning page images...';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [{ result: bestImg }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const imgs = Array.from(document.querySelectorAll('img'))
          .filter((i) => i.naturalWidth >= 260 && i.naturalHeight >= 180)
          .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
        return imgs[0] ? imgs[0].currentSrc || imgs[0].src : null;
      },
    });
    if (!bestImg) {
      throw new Error('No large image found. Try "Capture Visible Screenshot" instead.');
    }
    const resp = await fetch(`${API_BASE}/api/references/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: bestImg,
        sourceUrl: tab.url || '',
        title: titleInput.value || tab.title,
        workspaceId: wsSelect.value,
        tags: tagsInput.value,
        whatToBorrow: borrowInput.value,
      }),
    });
    const out = await resp.json();
    if (!resp.ok) throw new Error(out.error || 'Failed');
    statusEl.textContent = 'Saved image to RefVault!';
    statusEl.style.color = '#68a377';
  } catch (err) {
    statusEl.textContent = err.message || 'Capture failed.';
    statusEl.style.color = '#e67c73';
  }
});

init();
