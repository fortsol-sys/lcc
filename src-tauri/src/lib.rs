use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};

use portable_pty::{native_pty_system, CommandBuilder, PtySize};
use tauri::{AppHandle, Emitter, State};

struct PtySession {
    writer: Box<dyn Write + Send>,
    master: Box<dyn portable_pty::MasterPty + Send>,
}

type Sessions = Arc<Mutex<HashMap<u32, PtySession>>>;

#[tauri::command]
fn create_pty(
    app: AppHandle,
    sessions: State<Sessions>,
    session_id: u32,
    rows: u16,
    cols: u16,
    env_vars: Option<HashMap<String, String>>,
) -> Result<(), String> {
    // Guard: skip if session already exists
    if sessions.lock().unwrap().contains_key(&session_id) {
        log::warn!("[PTY] create_pty called for existing session {session_id} — ignoring duplicate");
        return Ok(());
    }

    log::info!("[PTY] Creating session {session_id} ({cols}x{rows})");

    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| {
            log::error!("[PTY] openpty failed for session {session_id}: {e}");
            e.to_string()
        })?;

    let mut cmd = CommandBuilder::new("/bin/bash");
    if let Some(vars) = env_vars {
        for (k, v) in &vars {
            log::debug!("[PTY] session {session_id} injecting env var: {k}");
            cmd.env(k, v);
        }
    }

    pair.slave
        .spawn_command(cmd)
        .map_err(|e| {
            log::error!("[PTY] spawn_command failed for session {session_id}: {e}");
            e.to_string()
        })?;

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| e.to_string())?;
    let writer = pair.master.take_writer().map_err(|e| e.to_string())?;

    {
        let mut map = sessions.lock().unwrap();
        map.insert(
            session_id,
            PtySession {
                writer,
                master: pair.master,
            },
        );
    }

    log::info!("[PTY] Session {session_id} ready — starting reader thread");

    let sessions_ref = sessions.inner().clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        loop {
            match reader.read(&mut buf) {
                Ok(0) => {
                    log::info!("[PTY] Session {session_id} reader got EOF");
                    break;
                }
                Err(e) => {
                    log::warn!("[PTY] Session {session_id} reader error: {e}");
                    break;
                }
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).to_string();
                    if let Err(e) = app.emit(&format!("pty-output-{session_id}"), &data) {
                        log::error!("[PTY] Failed to emit output for session {session_id}: {e}");
                    }
                }
            }
        }
        sessions_ref.lock().unwrap().remove(&session_id);
        log::info!("[PTY] Session {session_id} closed — emitting pty-closed event");
        let _ = app.emit(&format!("pty-closed-{session_id}"), ());
    });

    Ok(())
}

#[tauri::command]
fn write_pty(
    sessions: State<Sessions>,
    session_id: u32,
    data: String,
) -> Result<(), String> {
    let mut map = sessions.lock().unwrap();
    if let Some(s) = map.get_mut(&session_id) {
        log::debug!("[PTY] write_pty session {session_id}: {} bytes", data.len());
        s.writer
            .write_all(data.as_bytes())
            .map_err(|e| {
                log::error!("[PTY] write_pty failed for session {session_id}: {e}");
                e.to_string()
            })?;
    } else {
        log::warn!("[PTY] write_pty: session {session_id} not found in map");
    }
    Ok(())
}

#[tauri::command]
fn resize_pty(
    sessions: State<Sessions>,
    session_id: u32,
    rows: u16,
    cols: u16,
) -> Result<(), String> {
    let map = sessions.lock().unwrap();
    if let Some(s) = map.get(&session_id) {
        log::debug!("[PTY] resize_pty session {session_id} → {cols}x{rows}");
        s.master
            .resize(PtySize {
                rows,
                cols,
                pixel_width: 0,
                pixel_height: 0,
            })
            .map_err(|e| {
                log::error!("[PTY] resize_pty failed for session {session_id}: {e}");
                e.to_string()
            })?;
    } else {
        log::warn!("[PTY] resize_pty: session {session_id} not found");
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let sessions: Sessions = Arc::new(Mutex::new(HashMap::new()));

    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Debug)
                .build(),
        )
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_sql::Builder::default().build())
        .manage(sessions)
        .invoke_handler(tauri::generate_handler![create_pty, write_pty, resize_pty])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
