// SPDX-License-Identifier: AGPL-3.0-or-later
// SPDX-FileCopyrightText: 2026 AMS d.o.o. and Concat contributors

//! Launcher for the bundled AMS 3D Device Studio (`3d-studio/server.mjs`).
//!
//! Spawns the local Node.js server on loopback (`127.0.0.1:4276`) when it is
//! not already accepting connections, keeps the child handle managed for clean
//! shutdown, and opens the 3D Studio UI in the default browser with `?nle=1`
//! so the two-way JSON-RPC timeline bridge connects back to this window.

use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const STUDIO_PORT: u16 = 4276;

static CHILD: OnceLock<Mutex<Option<Child>>> = OnceLock::new();

fn child_slot() -> &'static Mutex<Option<Child>> {
    CHILD.get_or_init(|| Mutex::new(None))
}

fn port_listening() -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], STUDIO_PORT));
    TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_ok()
}

fn find_server_script() -> Option<PathBuf> {
    if let Some(dir) = std::env::var_os("AMS_3D_STUDIO_DIR") {
        let candidate = PathBuf::from(dir).join("server.mjs");
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    if let Ok(exe) = std::env::current_exe()
        && let Some(dir) = exe.parent()
    {
        let candidates = [
            dir.join("3d-studio").join("server.mjs"),
            dir.join("..")
                .join("Resources")
                .join("3d-studio")
                .join("server.mjs"),
            dir.join("..").join("3d-studio").join("server.mjs"),
        ];
        for candidate in candidates {
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..")
        .join("..")
        .join("3d-studio")
        .join("server.mjs");
    if dev.is_file() {
        return Some(dev);
    }
    None
}

fn find_node() -> String {
    if let Some(node) = std::env::var_os("AMS_NODE") {
        return node.to_string_lossy().into_owned();
    }
    #[cfg(target_os = "macos")]
    {
        for candidate in ["/opt/homebrew/bin/node", "/usr/local/bin/node"] {
            if std::path::Path::new(candidate).is_file() {
                return candidate.to_owned();
            }
        }
    }
    "node".to_owned()
}

/// Ensures the local AMS 3D Studio server is running and opens its interface
/// in the system browser.
pub fn launch() -> Result<String, String> {
    let url = format!("http://127.0.0.1:{STUDIO_PORT}/?nle=1");
    if !port_listening() {
        let script = find_server_script()
            .ok_or_else(|| "3d-studio/server.mjs was not found beside AMS Studio".to_owned())?;
        let cwd = script
            .parent()
            .ok_or_else(|| "Invalid 3D Studio directory".to_owned())?;
        let node = find_node();
        let mut cmd = Command::new(&node);
        cmd.arg(&script)
            .current_dir(cwd)
            .env("AMS_PORT", STUDIO_PORT.to_string())
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        let child = cmd
            .spawn()
            .map_err(|error| format!("Could not start Node.js ({node}) for 3D Studio: {error}"))?;
        if let Ok(mut slot) = child_slot().lock()
            && let Some(mut old) = slot.replace(child)
        {
            let _ = old.kill();
            let _ = old.wait();
        }
        let deadline = Instant::now() + Duration::from_secs(6);
        while Instant::now() < deadline {
            if port_listening() {
                break;
            }
            std::thread::sleep(Duration::from_millis(120));
        }
        if !port_listening() {
            return Err("AMS 3D Studio did not start on port 4276 in time".to_owned());
        }
    }
    opener::open(&url).map_err(|error| format!("Could not open browser for {url}: {error}"))?;
    Ok(url)
}
