use tauri::Emitter;
use serde::Deserialize;

#[derive(Deserialize)]
struct InitFlairePayload {
    base_dir: String,
    prompts: Vec<Prompt>,
}

#[derive(Deserialize)]
struct Prompt {
    name: String,
    content: String,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let args: Vec<String> = std::env::args().collect();
            if args.len() > 1 {
                let path = args[1].clone();
                let handle = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(500));
                    let _ = handle.emit("cli-open", path);
                });
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![init_flaire_folder])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[tauri::command]
fn init_flaire_folder(payload: InitFlairePayload) -> Result<(), String> {
    let base_dir = payload.base_dir.trim_end_matches('/');
    let flaire_dir = format!("{}/.flaire", base_dir);

    std::fs::create_dir_all(&flaire_dir).map_err(|e| format!("Could not create .flaire: {}", e))?;

    for prompt in &payload.prompts {
        let file_path = format!("{}/{}.md", flaire_dir, prompt.name);
        std::fs::write(&file_path, &prompt.content)
            .map_err(|e| format!("Could not write {}: {}", prompt.name, e))?;
    }

    Ok(())
}
