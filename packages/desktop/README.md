# Dirmegle Desktop

Electron-based desktop application for Dirmegle.

## Development

```bash
# Install dependencies (from repo root)
npm install

# Run in development mode
npm run dev -w @dirmegle/desktop
```

## Building

```bash
# Build for current platform
npm run package -w @dirmegle/desktop

# Build for specific platforms
npm run package:win -w @dirmegle/desktop   # Windows
npm run package:mac -w @dirmegle/desktop   # macOS
npm run package:linux -w @dirmegle/desktop # Linux
```

## Output

Built applications are placed in `release/` directory:
- Windows: `Dirmegle Setup x.x.x.exe` (installer) + `Dirmegle x.x.x.exe` (portable)
- macOS: `Dirmegle-x.x.x.dmg`
- Linux: `Dirmegle-x.x.x.AppImage`

## Assets

Place your app icons in `assets/`:
- `icon.ico` - Windows icon (256x256)
- `icon.icns` - macOS icon
- `icon.png` - Linux icon (512x512)

## Features

- Native notifications
- System tray integration (coming soon)
- Auto-updates (coming soon)
- WebRTC video chat support
