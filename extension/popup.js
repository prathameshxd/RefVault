const API_BASES = ['http://127.0.0.1:4321', 'http://localhost:4321'];
const $ = (id) => document.getElementById(id);

const views = { ready: $('view-ready'), saved: $('view-saved'), offline: $('view-offline') };
const wsSelect = $('workspace');
const categorySelect = $('category');
const tagsInput = $('tags');
const borrowInput = $('borrow');
const statusEl = $('status');
const tabBtn = $('capture-tab');
const heroBtn = $('capture-hero');

let activeBase = API_BASES[0];
let activeTab = null;

function show(name) {
  for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
  const conn = $('conn');
  conn.classList.toggle('on', name !== 'offline');
  $('conn-label').textContent = name === 'offline' ? 'Not connected' : 'Connected';
}

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('err', isError);
}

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
  throw lastErr || new Error('RefVault is not running on port 4321.');
}

function setBusy(busy, label) {
  tabBtn.disabled = busy;
  heroBtn.disabled = busy;
  setStatus(busy ? label : '');
}

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;
    if (tab?.title) $('page-title').textContent = tab.title;
    try {
      if (tab?.url) $('page-host').textContent = new URL(tab.url).hostname.replace(/^www\./, '');
    } catch {
      /* not a normal web page */
    }

    const resp = await apiFetch('/api/workspaces');
    const data = await resp.json();
    wsSelect.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = 'Sort automatically';
    wsSelect.appendChild(autoOpt);
    for (const ws of data.workspaces || []) {
      const opt = document.createElement('option');
      opt.value = ws.id;
      opt.textContent = ws.name;
      wsSelect.appendChild(opt);
    }
    show('ready');
  } catch {
    show('offline');
  }
}

async function save(payload) {
  const resp = await apiFetch('/api/references/capture', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      sourceUrl: activeTab?.url || '',
      title: activeTab?.title || 'Saved reference',
      workspaceId: wsSelect.value,
      category: categorySelect.value,
      tags: tagsInput.value,
      whatToBorrow: borrowInput.value,
    }),
  });
  const out = await resp.json();
  if (!resp.ok) throw new Error(out.error || 'Could not save this reference.');
  const where = wsSelect.value === 'auto' ? 'your library' : wsSelect.options[wsSelect.selectedIndex].text;
  $('saved-note').textContent = `Saved to ${where}${out.reference?.category ? ` as ${out.reference.category}` : ''}.`;
  show('saved');
}

tabBtn.addEventListener('click', async () => {
  setBusy(true, 'Taking a screenshot…');
  try {
    if (!activeTab?.id) throw new Error('No browser tab found.');
    const dataUrl = await chrome.tabs.captureVisibleTab(activeTab.windowId, { format: 'png' });
    await save({ imageDataUrl: dataUrl });
    setBusy(false);
  } catch (err) {
    setBusy(false);
    setStatus(err.message || "This page can't be captured.", true);
  }
});

heroBtn.addEventListener('click', async () => {
  setBusy(true, 'Finding the main image…');
  try {
    if (!activeTab?.id) throw new Error('No browser tab found.');
    const [{ result: bestImg }] = await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      func: () => {
        const imgs = Array.from(document.querySelectorAll('img'))
          .filter((i) => i.naturalWidth >= 260 && i.naturalHeight >= 180)
          .sort((a, b) => b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight);
        return imgs[0] ? imgs[0].currentSrc || imgs[0].src : null;
      },
    });
    if (!bestImg) throw new Error('No large image here. Try Screenshot instead.');
    await save(bestImg.startsWith('data:image/') ? { imageDataUrl: bestImg } : { imageUrl: bestImg });
    setBusy(false);
  } catch (err) {
    setBusy(false);
    setStatus(err.message || "Couldn't save the image.", true);
  }
});

$('save-another').addEventListener('click', () => show('ready'));
$('open-app').addEventListener('click', () => chrome.tabs.create({ url: activeBase }));
$('retry').addEventListener('click', () => {
  $('conn-label').textContent = 'Connecting…';
  init();
});

init();
