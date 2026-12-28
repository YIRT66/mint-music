import {patchFume} from './fume-frame.mjs'
// SPDX-License-Identifier: AGPL-3.0-only
import { build } from 'vite'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFileSync, writeFileSync, cpSync, existsSync, copyFileSync } from 'node:fs'
import tw from '@tailwindcss/postcss'
import {mkdirSync, readdirSync} from 'node:fs'
const root=dirname(fileURLToPath(import.meta.url)), source=resolve(root,'../folia086'), dest=resolve(root,'../folia-live')
const dependencies=Object.keys(JSON.parse(readFileSync(resolve(root,'package.json'))).dependencies)
cpSync(resolve(source,'dev/icuFolia'),resolve(root,'icuFolia'),{recursive:true})
const {icuFoliaDataPlugin}=await import('./icuFolia/icuFoliaDataPlugin.mjs' )
const css=readFileSync(resolve(source,'src/index.css'),'utf8').replace('@import "tailwindcss";','@import "tailwindcss" source(none);\n@source "../folia086/src/components";').replace(/@font-face\s*\{[^}]*https:[^}]*\}/g,'')
writeFileSync(resolve(root,'folia.css'),css)
const alias=['folium-source-kit','lyric-fallback'].map(key=>({find:'@folia/'+key,replacement:resolve(source,'packages',key,'src/index.ts')})).concat([{find:'@',replacement:resolve(source,'src')},{find:'virtual:folia-locale-zh-TW',replacement:resolve(source,'src/i18n/locales/zh-CN.ts')}])
await build({root,worker:{format:'es'},configFile:false,base:'/folia-local/',publicDir:false,logLevel:'error',
 plugins:[icuFoliaDataPlugin(),{
 name:'folia-shadow-portals',enforce:'pre',
 transform(code,id){
  if(id.includes("/visualizer/fume/"))return patchFume(code.replaceAll("\r\n","\n"),id)
  // 弹层在独立样式树显示，避开主窗口的按钮与滚动样式。
  if(id.endsWith('/shared/CustomSelect.tsx')||id.endsWith('/kit/Tooltip.tsx'))
   return code.replace(/^(\s*)document\.body,$/gm,"$1document.querySelector('mint-folia-portal')?.shadowRoot?.firstElementChild ?? document.body,")
  if(id.endsWith('/utils/urlBackground.ts')) return code.replace("parsed.protocol === 'http:' || parsed.protocol === 'https:'","parsed.protocol === 'https:'")
 }
},{name:'local-only',resolveId(id){if(['virtual:folia-web-sources','virtual:folia-lyric-fallback-platforms','virtual:folia-command-pinyin'].includes(id))return '\\0'+id},load(id){if(id.endsWith('virtual:folia-command-pinyin'))return 'export const PINYIN_BY_PHRASE={}' ; if(id.endsWith('virtual:folia-web-sources')||id.endsWith('virtual:folia-lyric-fallback-platforms'))return 'export default []'}}],resolve:{dedupe:dependencies,alias},
 css:{postcss:{plugins:[tw({base:root})]}},
 define:{'process.env.NODE_ENV':'"production"','__APP_VERSION__':'"0.8.6"'},
 build:{target:'es2022',outDir:dest,emptyOutDir:true,reportCompressedSize:false,
 modulePreload:false,rollupOptions:{input:resolve(root,'driver.tsx'),preserveEntrySignatures:'strict',output:{entryFileNames:'engine.mjs',chunkFileNames:'chunks/[name]-[hash].mjs',format:'es',
 manualChunks(id){if(id.includes('lucide-react/dist/esm/icons/'))return 'icons'}}}}})
for(const file of ['LICENSE','README.md'])if(existsSync(resolve(source,file)))copyFileSync(resolve(source,file),resolve(dest,file))
copyFileSync(resolve(root,'NOTICE.txt'),resolve(dest,'NOTICE.txt'))
mkdirSync(resolve(dest,'glyphs'),{recursive:true})
const base=resolve(source,'src/components/visualizer')
for(const name of readdirSync(base)){
  const file=resolve(base,name,'entry.tsx')
  if(!existsSync(file))continue
  const entry=readFileSync(file,'utf8')
  const glyph=entry.match(/glyph:\s*\(\s*<>([\s\S]+?)<\/>/)[1]
  writeFileSync(resolve(dest,'glyphs',name+'.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="black" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+glyph+'</svg>')
}
const licenseDir=resolve(dest,'licenses')
mkdirSync(licenseDir,{recursive:true})
cpSync(resolve(source,'public/licenses/tune'),resolve(licenseDir,'tune'),{recursive:true})
for(const [from,to] of [['metaphor/LICENSE.md','metaphor.md'],['nebbia/nebbiaRaindrop.LICENSE.txt','nebbia.txt'],['backgrounds/nomand/ascii/livingAscii.LICENSE.txt','livingAscii.txt'],['tune/fonts/README.md','pixel-font.md'],['cappella/emo/README.md','cappella-emoji.md'],['cappella/avatar/README.md','cappella-avatar.md']]) copyFileSync(resolve(base,from),resolve(licenseDir,to))
copyFileSync(resolve(source,'dev/icuFolia/jieba/LICENSE'),resolve(licenseDir,'jieba.txt'))
const strokes=resolve(root,'../strokes')
if(existsSync(resolve(strokes,'nebbia-strokes.json'))){
  cpSync(strokes,dest,{recursive:true})
}else{
  const {nebbiaStrokesPlugin}=await import('../folia086/dev/nebbia/nebbiaStrokesPlugin.mjs')
  await nebbiaStrokesPlugin().generateBundle.call({warn:console.warn,emitFile({fileName,source}){const file=resolve(dest,fileName);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,source)}})
}
if(!existsSync(resolve(dest,'nebbia-strokes.json')))throw Error('雾笺笔顺数据未生成。请将发行页附带的渲染器源码包解压到 output/renderer/ 后重试。')
const notices=[]
const modules=resolve(root,'node_modules')
function notice(dir){
 const manifest=resolve(dir,'package.json')
 if(!existsSync(manifest))return
 const pkg=JSON.parse(readFileSync(manifest,'utf8'))
 const license=readdirSync(dir,{withFileTypes:true}).find(e=>e.isFile()&&/^licen[cs]e(?:\.md|\.txt)?$/i.test(e.name))
 notices.push([pkg.name+' '+pkg.version+' · '+(pkg.license??''),license?readFileSync(resolve(dir,license.name),'utf8'):''].join('\n'))
}
for(const dir of readdirSync(modules)){
 if(dir.startsWith('.'))continue
 if(dir.startsWith('@'))for(const child of readdirSync(resolve(modules,dir)))notice(resolve(modules,dir,child))
 else notice(resolve(modules,dir))
}
writeFileSync(resolve(licenseDir,'dependencies.txt'),notices.join('\n\n'))
console.log('Folia renderer OK')



// 单独生成首次配置所需的浮名背景，避免启动时加载所有歌词样式。
await build({root,configFile:false,publicDir:false,logLevel:'error',
 build:{target:'es2022',outDir:dest,emptyOutDir:false,reportCompressedSize:false,
 lib:{entry:resolve(source,'src/components/visualizer/fume/FumeBackground.ts'),formats:['es'],fileName:()=> 'intro.mjs'}}})
