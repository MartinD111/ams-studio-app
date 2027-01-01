# AMS Studio

**Cross-platform video editor & 3D device mockup studio for Windows, macOS (Apple Silicon & Intel), Linux, and Android.**

Built on the open-source [Concat](https://github.com/jub0t/Concat) video engine under **AGPL-3.0-or-later**. Every feature from Concat AND every feature from AMS 3D Studio is preserved — zero features removed.

## What's Inside

- **Full Native NLE & AI Video Editor (Concat engine):** Multi-track frame-accurate timeline (Rust + `wgpu` GPU compositor), 150+ WGSL effects/filters/transitions, 350+ text styles, offline AI captions & transcript editing (`whisper.cpp`), text-to-speech & voice cloning (`sherpa-onnx`), voice isolation, background removal, CapCut project import, 4K 60fps & alpha export, JSON-RPC API, and built-in MCP server (`--mcp`).
- **Full AMS 3D Device Studio (`3d-studio/`):** All 20 procedural 3D devices, 17 motions, hinge & camera keyframes, floating 3D callout cards, screen tap ripples, lighting presets, synthesized studio SFX, Blender Cycles/EEVEE (ProRes 4444 alpha), Playwright web-app recorder at exact device aspect ratios, 19 AMS Solutions & Tremble portfolio projects, AI Director (Codex / Claude / Antigravity), ChatGPT HTTPS tunnel, and portable `.ams.zip` packages.
- **2-Way 3D ↔ NLE Timeline Bridge:** Click **3D Studio** inside AMS Studio to auto-start the local JSON-RPC automation server and open 3D Studio connected to your timeline. Send rendered MP4 or transparent ProRes 4444 shots straight onto the NLE timeline, or pull NLE clips onto 3D device screens.
- **Unified MCP Server (`3d-studio/mcp-unified.mjs`):** Exposes all 14 `ams_*` tools PLUS all 40+ native Concat NLE editing tools in a single stdio MCP endpoint.
- **Android Native App (`android-native/`):** Kotlin + Jetpack Compose + embedded WebGL2 **AMS 3D Studio** (`Studio3DScreen.kt`) with direct frame export into the Android timeline and optional LAN connection to a PC/Mac AMS 3D Studio server.
- **Slovenian (`sl`) Localization:** Full Slovenian language option (`Slovenščina`) alongside all 27 upstream languages.

## Quick Start

### Windows
- **Native Desktop + 3D Studio:** Run `Zazeni-AMS-Studio-Desktop.cmd` (or build locally after sourcing `.\scripts\win-dev-env.ps1` and running `cargo build --profile quick -p concat` inside `src/`).
- **Standalone 3D Studio:** Run `node 3d-studio/launcher.cjs`.

### macOS (Apple Silicon & Intel)
- Run `scripts/Launch-AMS-Studio-Mac.command` (or download `.dmg` built by `.github/workflows/build-app.yml`).
- `3d-studio/platform.mjs` automatically detects `/Applications/Blender.app`, Metal Cycles rendering, Chrome/Edge, and `~/Library/Application Support/AMS-Studio/Media`.

### Android
```sh
cd 3d-studio && node scripts/build-mobile-bundle.mjs
cd ../android-native && ./gradlew :app:assembleDebug
```
Full native engine + APK builds run automatically via `.github/workflows/mobile.yml`.

### Unified MCP Setup
```json
{
  "mcpServers": {
    "ams-studio": {
      "command": "node",
      "args": ["/path/to/ams-studio-app/3d-studio/mcp-unified.mjs"]
    }
  }
}
```

## License & Attribution

AMS Studio is licensed under **AGPL-3.0-or-later** (see [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
Based on [jub0t/Concat](https://github.com/jub0t/Concat) — copyright Jareer Abdullah and Concat contributors.
