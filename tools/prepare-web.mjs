import fs from "node:fs";
import path from "node:path";
 const base = "output/player-web";
const dest = path.join(base,"website/assets/player");
for (const dir of ["platforms", "art", "stage-art"]) {
  const src = path.join("public", dir);
  fs.mkdirSync(path.join(dest,dir),{recursive:true});
  for (const f of fs.readdirSync(src)) {
    if (/\.(?:png|jpe?g|webp|ico|svg)$/.test(f)) fs.copyFileSync(path.join(src,f),path.join(dest,dir,f));
  }
}
fs.copyFileSync("public/mint.png",path.join(dest,"mint.png"));
const html=fs.readFileSync(path.join(dest,"index.html"),"utf8").replace("<title>薄荷音乐</title>", "<title>薄荷音乐 · 网页播放器</title>");
fs.writeFileSync(path.join(dest,"index.html"),html);
const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const sources=["public/stage-art/credits.md","src-tauri/OpenSource.txt"].map(f=>fs.existsSync(f)?escape(fs.readFileSync(f,"utf8")):"").join("\n");
fs.writeFileSync(path.join(dest,"credits.html"),'<!doctype html><meta charset="utf-8"><title>音乐播放器 · 开源与素材说明</title><pre style="white-space:pre-wrap;max-width:76ch;margin:40px auto">'+sources+"</pre>");
fs.copyFileSync("website/index.html",base+"/website/index.html");
for (const file of ["mint-site.css","mint.png","player-view.jpg"]) fs.copyFileSync("website/assets/"+file,base+"/website/assets/"+file);
console.log("已准备网页版和官网");
