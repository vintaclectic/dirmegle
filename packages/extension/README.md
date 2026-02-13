# Dirmegle Browser Extension

Browser extension for Chrome and Firefox.

## Development

```bash
# Install dependencies (from repo root)
npm install

# Build extension (watch mode)
npm run dev -w @dirmegle/extension

# Build for production
npm run build -w @dirmegle/extension
```

## Loading in Browser

### Chrome
1. Go to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `packages/extension/dist` folder

### Firefox
1. Go to `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on"
3. Select any file in `packages/extension/dist`

## Packaging

```bash
# Package for Chrome Web Store
npm run package:chrome -w @dirmegle/extension

# Package for Firefox Add-ons
npm run package:firefox -w @dirmegle/extension
```

Output files are in `release/`:
- `chrome-extension.zip`
- `firefox-extension.zip`

## Icons

Add your extension icons to `public/icons/`:
- `icon-16.png` (16x16)
- `icon-32.png` (32x32)
- `icon-48.png` (48x48)
- `icon-128.png` (128x128)

## Features

- Quick access popup to find matches
- Badge showing unread notifications
- Sync auth state with main app
- Native browser notifications
