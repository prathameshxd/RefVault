const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('refvaultDesktop', {
  isDesktop: true,
  platform: process.platform,
});
