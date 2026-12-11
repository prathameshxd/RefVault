const API_BASE = 'http://localhost:4321';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'save-image-to-refvault',
    title: 'Save image to RefVault',
    contexts: ['image'],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'save-image-to-refvault' || !info.srcUrl) return;
  try {
    const resp = await fetch(`${API_BASE}/api/references/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: info.srcUrl,
        sourceUrl: info.pageUrl || tab?.url || '',
        title: tab?.title || 'Saved Design Reference',
      }),
    });
    if (!resp.ok) {
      console.error('RefVault capture failed:', await resp.text());
    }
  } catch (err) {
    console.error('RefVault server unreachable:', err);
  }
});
