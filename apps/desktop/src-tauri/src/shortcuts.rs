use crate::{log_startup_issue, show_main, storage};
use std::{fs, io::ErrorKind, sync::Mutex};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

// Device-local preferences. Never reserve Ctrl+Alt (AltGr) combinations.
#[derive(Clone, Default, serde::Deserialize, serde::Serialize)]
pub struct Bindings {
    quick: String,
    widget: String,
}

#[derive(serde::Serialize)]
pub struct ShortcutStatus {
    #[serde(flatten)]
    bindings: Bindings,
    unavailable: bool,
}

fn active(app: &AppHandle, key: &str) -> bool {
    parse(key).is_ok_and(|shortcut| app.global_shortcut().is_registered(shortcut))
}

fn status(app: &AppHandle, bindings: &Bindings) -> ShortcutStatus {
    ShortcutStatus {
        bindings: bindings.clone(),
        unavailable: [&bindings.quick, &bindings.widget]
            .iter()
            .any(|key| !key.is_empty() && !active(app, key)),
    }
}

fn parse(key: &str) -> Result<Shortcut, String> {
    let suffix = key.strip_prefix("Ctrl+Shift+F").unwrap_or_default();
    if !(1..=12).any(|n| suffix == n.to_string()) {
        return Err("Invalid shortcut".into());
    }
    key.parse::<Shortcut>().map_err(|e| e.to_string())
}

fn register(app: &AppHandle, key: &str, quick: bool) -> Result<(), String> {
    if key.is_empty() {
        return Ok(());
    }
    app.global_shortcut()
        .on_shortcut(parse(key)?, move |app, _, event| {
            if event.state != ShortcutState::Pressed {
                return;
            }
            if quick {
                show_main(app);
                let _ = app.emit("global-quick-add", ());
            } else {
                let _ = app.emit_to("main", "toggle-desktop-widget", ());
            }
        })
        .map_err(|e| e.to_string())
}

fn load(app: &AppHandle) -> Result<Bindings, String> {
    match fs::read(storage::data_dir(app)?.join("shortcuts.json")) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|e| e.to_string()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(Bindings::default()),
        Err(e) => Err(e.to_string()),
    }
}

pub fn init(app: &AppHandle) {
    let mut bindings = load(app).unwrap_or_else(|err| {
        log_startup_issue(Some(app), &format!("Failed to load shortcuts: {err}"));
        Bindings::default()
    });
    for (key, quick) in [(&mut bindings.quick, true), (&mut bindings.widget, false)] {
        if !key.is_empty() && parse(key).is_err() {
            key.clear();
        }
        if let Err(err) = register(app, key, quick) {
            log_startup_issue(Some(app), &format!("Failed to register shortcut: {err}"));
        }
    }
    app.manage(Mutex::new(bindings));
}

#[tauri::command]
pub fn get_shortcuts(
    app: AppHandle,
    state: State<'_, Mutex<Bindings>>,
) -> Result<ShortcutStatus, String> {
    let current = state.lock().map_err(|e| e.to_string())?;
    Ok(status(&app, &current))
}

#[tauri::command]
pub fn set_shortcut(
    app: AppHandle,
    state: State<'_, Mutex<Bindings>>,
    quick: bool,
    key: String,
) -> Result<ShortcutStatus, String> {
    let mut current = state.lock().map_err(|e| e.to_string())?;
    let mut next = current.clone();
    let slot = if quick {
        &mut next.quick
    } else {
        &mut next.widget
    };
    let old = std::mem::replace(slot, key.clone());
    if key == old {
        return Ok(status(&app, &next));
    }
    if !key.is_empty() && next.quick == next.widget {
        return Err("Duplicate shortcut".into());
    }
    let path = storage::data_dir(&app)?.join("shortcuts.json");
    let json = serde_json::to_string(&next).map_err(|e| e.to_string())?;
    change_binding(
        if active(&app, &old) { &old } else { "" },
        &key,
        |value| register(&app, value, quick),
        |value| {
            app.global_shortcut()
                .unregister(parse(value)?)
                .map_err(|e| e.to_string())
        },
        || storage::write_atomic(&path, &json),
    )?;
    *current = next;
    Ok(status(&app, &current))
}

fn change_binding(
    old: &str,
    new: &str,
    bind: impl Fn(&str) -> Result<(), String>,
    release: impl Fn(&str) -> Result<(), String>,
    save: impl FnOnce() -> Result<(), String>,
) -> Result<(), String> {
    // Reserve first so a conflict leaves the current binding intact.
    if !new.is_empty() {
        bind(new)?;
    }
    let result: Result<(), String> = (|| {
        if !old.is_empty() {
            release(old)?;
        }
        if let Err(err) = save() {
            if !old.is_empty() {
                bind(old).map_err(|e| format!("{err}, restore failed: {e}"))?;
            }
            return Err(err);
        }
        Ok(())
    })();
    if let Err(err) = result {
        if !new.is_empty() {
            release(new).map_err(|e| format!("{err}, release failed: {e}"))?;
        }
        return Err(err);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn conflict_does_not_release_or_save() {
        let result = change_binding(
            "old",
            "busy",
            |_| Err("occupied".into()),
            |_| panic!("released the existing shortcut"),
            || panic!("saved an unavailable shortcut"),
        );
        assert_eq!(result, Err("occupied".into()));
    }

    #[test]
    fn save_failure_restores_old_binding_and_disable_releases_it() {
        let keys = std::cell::RefCell::new(vec!["old".to_owned()]);
        let bind = |key: &str| {
            keys.borrow_mut().push(key.to_owned());
            Ok(())
        };
        let release = |key: &str| {
            keys.borrow_mut().retain(|k| k != key);
            Ok(())
        };
        assert!(change_binding("old", "new", bind, release, || Err("disk".into())).is_err());
        assert_eq!(*keys.borrow(), ["old"]);
        change_binding("old", "", bind, release, || Ok(())).unwrap();
        assert!(keys.borrow().is_empty());
    }

    #[test]
    fn shortcuts_are_opt_in_and_exclude_altgr() {
        let defaults = Bindings::default();
        assert!(defaults.quick.is_empty() && defaults.widget.is_empty());
        for key in ["Ctrl+Alt+W", "Ctrl+Alt+T", "Ctrl+Shift+F13", "W"] {
            assert!(parse(key).is_err());
        }
        for n in 1..=12 {
            assert!(parse(&format!("Ctrl+Shift+F{n}")).is_ok());
        }
    }
}
