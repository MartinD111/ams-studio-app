# AMS Studio

AMS Studio je napreden večplatformski urejevalnik videa in 3D studio za predstavitve naprav (**Windows, macOS, Linux in Android**), zgrajen na odprtokodnem jedru [Concat](https://github.com/jub0t/Concat) pod licenco **AGPL-3.0-or-later**.

## Kaj vključuje

- **Celotno jedro Concat (100 % funkcij ohranjenih):** večstezna časovnica (Rust + wgpu GPU), 150+ učinkov/filtrov/prehodov, 350+ slogov besedila, lokalni AI podnapisi in urejanje prek transkripta (`whisper.cpp`), pretvorba besedila v govor in kloniranje glasu (`sherpa-onnx`), izolacija glasu, izrez ozadja, uvoz CapCut projektov, 4K 60fps in prosojni izvoz, ter JSON-RPC API in MCP strežnik (`--mcp`).
- **Celoten AMS 3D Studio (100 % funkcij ohranjenih):** vseh 20 3D naprav, 17 gibanj, ključi pregiba in kamere, lebdeče 3D kartice, poudarki dotikov, osvetlitve, studijski zvočni učinki, Blender Cycles/EEVEE (ProRes 4444 z alfa kanalom), Playwright snemalnik spletnih aplikacij, 19 portfeljskih projektov AMS Solutions & Tremble, AI Director (Codex / Claude / Antigravity), ChatGPT HTTPS tunel in `.ams.zip` paketi.
- **Dvosmerni most 3D ↔ Časovnica:** pošljite izrisan 3D kader (MP4 ali prosojni ProRes 4444) z enim klikom neposredno na večstezno časovnico AMS Studia ali uvozite posnetke iz NLE projekta na zaslone 3D naprav.
- **Združen MCP strežnik (`3d-studio/mcp-unified.mjs`):** vseh 14 `ams_*` orodij + vseh 40+ orodij za urejanje časovnice iz Concat v enem MCP vmesniku.
- **Mobilni 3D Studio na Androidu:** vgrajen WebGL2 3D studio neposredno v aplikaciji Android (Jetpack Compose) z neposrednim uvozom izvoženih kadrov v časovnico.

## Licenca

Program je licenciran pod pogoji **AGPL-3.0-or-later**. Oglejte si [LICENSE](../LICENSE) in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). Temelji na projektu [jub0t/Concat](https://github.com/jub0t/Concat).
