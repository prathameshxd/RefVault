# RefVault — Local-First Design Reference Vault & Claude MCP Workspace

RefVault keeps your Behance, Dribbble, Pinterest, and desktop UI screenshots organized in a permanent local vault—completely independent of your Windows Screenshots folder—and feeds Claude **token-smart structured UI specs** via MCP or Markdown briefs.

## Features
- **Permanent Local Vault (`vault/`)**: Originals are copied into `vault/originals/`, thumbnails into `vault/thumbs/`, and AI-optimized compressed WebP previews into `vault/ai/`. Clean your Windows Screenshots folder anytime without losing saved references.
- **Zero-Credit Local Color DNA & Metadata**: Automatically extracts top 6 perceptual hex swatches, light/dark surface mode, and viewport classification (`mobile`, `desktop`, `component`).
- **To sort**: Finds your Windows Screenshots folder so you can review new screenshots and save the keepers into a project.
- **Library and Projects**: Browse everything as a masonry grid, filter by category, source, theme or colour, and give each project its own references and brief.
- **Light and Dark**: Switch theme in Settings. Works down to phone width.
- **Claude MCP Server (`server/mcp.ts`)**: Exposes `list_workspaces`, `get_workspace_brief`, `search_references`, `get_reference_visual`, and `save_design_analysis` so Claude reads lightweight text specs first and caches its own UI breakdown to save image credits.
- **Chrome / Brave / Edge Capture Extension (`extension/`)**: Right-click any image or click the toolbar popup on Behance, Dribbble, or Pinterest to capture into RefVault with source URL auto-attached.

## Quick Start
```powershell
npm install
npm run build
```

### Desktop App (Standalone Window & Taskbar Icon)
```powershell
npm run desktop
```
Or double-click `start-refvault-app.bat` to open RefVault in its own desktop window with a system tray icon (separate from browser tabs).

### Browser / Web Mode (Any OS)
```powershell
npm start
```
Then open `http://localhost:4321` (or double-click `start-refvault.bat`). You can also install it as a standalone PWA directly from Chrome/Edge.

For live development with hot reload:
```powershell
npm run dev
```

## Connecting Claude / Cursor / Any AI via MCP
Open **Connect AI** in the top bar of RefVault, pick your AI and click **Copy setup**, or use:
```json
{
  "mcpServers": {
    "refvault": {
      "command": "npx.cmd",
      "args": ["tsx", "C:\\path\\to\\refvault\\server\\mcp.ts"],
      "cwd": "C:\\path\\to\\refvault"
    }
  }
}
```
Copyright © 2026 RefVault. All rights reserved.

This repository is publicly available for viewing and evaluation purposes only.

No permission is granted to copy, modify, distribute, sublicense, or use this software commercially without prior written permission from the copyright holder.
