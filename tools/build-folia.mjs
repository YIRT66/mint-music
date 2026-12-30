// SPDX-License-Identifier: AGPL-3.0-only
// 构建上游渲染器时使用独立的依赖目录。主工程只读取生成后的静态文件。
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {resolve,dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
import {cpSync,existsSync,mkdirSync,readFileSync,symlinkSync,writeFileSync} from "node:fs";
const base=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const work=resolve(base,"output","renderer");
const upstream=join(work,"folia086"),tools=join(work,"folia-tools");
const revision="770fe5c925249bd1ae43b91cf067cfd819c777ed";
const paths=["src","shared","packages/folium-source-kit","packages/lyric-fallback","dev/icuFolia","dev/nebbia","public/licenses/tune","LICENSE","README.md"];
function run(cmd,args,cwd=work){
  execFileSync(cmd,args,{cwd,stdio:"inherit",windowsHide:true});
}
mkdirSync(work,{recursive:true});
const archive=resolve(base,"Folia-v0.8.6-renderer-source.tar.gz");
if(!existsSync(join(upstream,"src"))){
  if(existsSync(archive)){
    const digest=createHash("sha256").update(readFileSync(archive)).digest("hex");
    if(digest!=="38fad708f603b084a90fe1e5bd642a49e163b14da9b57aa95ea693ffa6b9fb56")throw Error("Folia 源码包校验失败，请重新下载 v2.3.10 随附的源码包");
    run("tar",["-xzf",archive]);
  }else{
    const repo=join(work,"checkout");
    if(!existsSync(join(repo,".git")))run("git",["clone","--no-checkout","--depth=1","--branch","v0.8.6","--filter=blob:none","https://github.com/chthollyphile/folia-major.git",repo]);
    const actual=execFileSync("git",["rev-parse","HEAD"],{cwd:repo,encoding:"utf8"}).trim();
    if(actual!==revision)throw Error("Folia 源码版本不匹配");
    run("git",["archive","--prefix=folia086/","-o",join(work,"renderer.tar"),revision,...paths],repo);
    run("tar",["-xf","renderer.tar"]);
  }
  writeFileSync(join(work,"source-revision"),revision);
}
if(readFileSync(join(work,"source-revision"),"utf8")!==revision)throw Error("请使用与当前版本对应的源码");
for(const name of ["build.mjs","fume-frame.mjs","driver.tsx","package.json","package-lock.json","NOTICE.txt"])cpSync(resolve(base,"integrations/folia-tools",name),join(tools,name));
if(!process.env.npm_execpath)throw Error("请使用 npm run build:folia");
run(process.execPath,[process.env.npm_execpath,"ci","--legacy-peer-deps","--ignore-scripts","--no-fund","--no-audit"],tools);
const link=join(upstream,"node_modules");
if(!existsSync(link))symlinkSync(join(tools,"node_modules"),link,process.platform==="win32"?"junction":"dir");
run(process.execPath,["build.mjs"],tools);
const dest=resolve(base,"public","folia-local");
cpSync(join(work,"folia-live"),dest,{recursive:true});
console.log("Folia v0.8.6 已生成。重启开发服务器即可使用。");
