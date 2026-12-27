fn main() {
    println!("cargo:rerun-if-changed=../src-tauri/icons/icon.ico");
    tauri_winres::WindowsResource::new()
        .set_icon("../src-tauri/icons/icon.ico")
        .set("ProductName", "薄荷音乐")
        .set("FileDescription", "薄荷音乐 · 音频输出")
        .set("CompanyName", "Mint Music")
        .set("InternalName", "MintAudio")
        .set("OriginalFilename", "MintAudio.exe")
        .compile()
        .expect("无法生成音频进程的 Windows 资源");
}
