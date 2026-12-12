const API_BASES = ['http://127.0.0.1:4321', 'http://localhost:4321'];
const wsSelect = document.getElementById('workspace');
const categorySelect = document.getElementById('category');
const tagsInput = document.getElementById('tags');
const borrowInput = document.getElementById('borrow');
const statusEl = document.getElementById('status');
const tabBtn = document.getElementById('capture-tab');
const heroBtn = document.getElementById('capture-hero');

let activeBase = API_BASES[0];
let activeTabTitle = '';

async function apiFetch(path, init) {
  let lastErr = null;
  const order = [activeBase, ...API_BASES.filter((b) => b !== activeBase)];
  for (const base of order) {
    try {
      const resp = await fetch(`${base}${path}`, init);
      activeBase = base;
      return resp;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('RefVault server is not running on port 4321.');
}

function setBusy(busy) {
  tabBtn.disabled = busy;
  heroBtn.disabled = busy;
}

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.title) activeTabTitle = tab.title;

    const resp = await apiFetch('/api/workspaces');
    const data = await resp.json();
    wsSelect.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = 'Auto-sort';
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

tabBtn.addEventListener('click', async () => {
  statusEl.textContent = 'Capturing screenshot...';
  statusEl.style.color = '#b3b0aa';
  setBusy(true);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) throw new Error('No active browser tab found.');
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    const resp = await apiFetch('/api/references/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: dataUrl,
        sourceUrl: tab.url || '',
        title: activeTabTitle || tab.title || 'Captured Screenshot',
        workspaceId: wsSelect.value,
        category: categorySelect.value,
        tags: tagsInput.value,
        whatToBorrow: borrowInput.value,
      }),
    });
    const out = await resp.json();
    if (!resp.ok) throw new Error(out.error || 'Failed');
    statusEl.textContent = `Saved (${out.reference?.category || 'Auto'}) to RefVault.`;
    statusEl.style.color = '#68a377';
  } catch (err) {
    statusEl.textContent = err.message || 'Capture failed (internal browser pages cannot be captured).';
    statusEl.style.color = '#e67c73';
  } finally {
    setBusy(false);
  }
});

heroBtn.addEventListener('click', async () => {
  statusEl.textContent = 'Scanning page images...';
  statusEl.style.color = '#b3b0aa';
  setBusy(true);
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) throw new Error('No active browser tab found.');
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
      throw new Error('No large image found. Use "Capture Visible Screenshot" instead.');
    }
    const isDataUrl = bestImg.startsWith('data:image/');
    const resp = await apiFetch('/api/references/capture', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(isDataUrl ? { imageDataUrl: bestImg } : { imageUrl: bestImg }),
        sourceUrl: tab.url || '',
        title: activeTabTitle || tab.title || 'Saved Design Reference',
        workspaceId: wsSelect.value,
        category: categorySelect.value,
        tags: tagsInput.value,
        whatToBorrow: borrowInput.value,
      }),
    });
    const out = await resp.json();
    if (!resp.ok) throw new Error(out.error || 'Failed');
    statusEl.textContent = `Saved (${out.reference?.category || 'Auto'}) to RefVault.`;
    statusEl.style.color = '#68a377';
  } catch (err) {
    statusEl.textContent = err.message || 'Capture failed.';
    statusEl.style.color = '#e67c73';
  } finally {
    setBusy(false);
  }
});

init();
