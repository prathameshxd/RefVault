const API_BASES = ['http://127.0.0.1:4321', 'http://localhost:4321'];

function flashBadge(text, color) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: '' });
  }, 2600);
}

async function postCapture(payload) {
  let lastErr = null;
  for (const base of API_BASES) {
    try {
      const resp = await fetch(`${base}/api/references/capture`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(text || `HTTP ${resp.status}`);
      }
      return await resp.json();
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('RefVault server unreachable');
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'save-image-to-refvault',
      title: 'Save image to RefVault',
      contexts: ['image'],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'save-image-to-refvault' || !info.srcUrl) return;
  try {
    const isDataUrl = info.srcUrl.startsWith('data:image/');
    await postCapture({
      ...(isDataUrl ? { imageDataUrl: info.srcUrl } : { imageUrl: info.srcUrl }),
      sourceUrl: info.pageUrl || tab?.url || '',
      title: tab?.title || 'Saved Design Reference',
      workspaceId: 'auto',
      category: 'auto',
    });
    flashBadge('OK', '#4d9462');
  } catch (err) {
    console.error('RefVault capture failed:', err);
    flashBadge('ERR', '#d9534f');
  }
});
