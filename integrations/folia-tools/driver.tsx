// SPDX-License-Identifier: AGPL-3.0-only
import React from 'react'
import {createRoot} from 'react-dom/client'
import {motionValue} from 'framer-motion'
import 'pixi.js/unsafe-eval'
import {initReactI18next} from 'react-i18next'
import i18n from 'i18next'
import zh from '../folia086/src/i18n/locales/zh-CN'
import en from '../folia086/src/i18n/locales/en'
import VisualizerRenderer from '../folia086/src/components/visualizer/VisualizerRenderer'
import {VISUALIZER_REGISTRY} from '../folia086/src/components/visualizer/registry'
import {getVisualizerTuning} from '../folia086/src/components/visualizer/tuningRegistry'
import {DEFAULT_THEME, DAYLIGHT_THEME} from '../folia086/src/services/baseThemes'
import {loadIcuFolia,applyAutoWordSegmentation} from '../folia086/src/utils/lyrics/icuFolia'
import {applyLineTextChorus} from '../folia086/src/utils/lyrics/chorusResolver'
import {useVisualizerSettingsStore as useSettings} from '../folia086/src/stores/useVisualizerSettingsStore'
import {useVisualizerAssetStore as useAssets} from '../folia086/src/stores/useVisualizerAssetStore'
import {handleToggleCoverColorBg} from '../folia086/src/stores/useThemeSettingsStore'
import {getVisualizerBackgroundRegistryEntry} from '../folia086/src/components/visualizer/backgrounds/registry'
import {useVisualizerBackgroundConfig} from '../folia086/src/components/visualizer/useVisualizerBackgroundConfig'
import {useVisualizerTunings} from '../folia086/src/components/visualizer/useVisualizerTunings'
import {useTuningDrafts} from '../folia086/src/components/visualizer/window/useTuningDrafts'
import {settingsTokens} from '../folia086/src/components/modal/settings/kit/kitTheme'
import {kitMotionTokens} from '../folia086/src/components/modal/settings/kit/motion'
import {getCustomCappellaEmojiPack} from '../folia086/src/services/cappellaEmojiPack'
import {getCustomCappellaAvatar} from '../folia086/src/services/cappellaAvatarPack'
import {getMonetBackgroundImage} from '../folia086/src/services/monetBackgroundImage'
import {getMonetPortraitImage} from '../folia086/src/services/monetPortraitImage'
import {createSafeObjectUrl} from '../folia086/src/utils/blobGuards'
import {SheetLayerContext} from '../folia086/src/components/shared/Sheet'
import kit from '../folia086/src/components/modal/settings/kit/kit.css?inline'
import css from './folia.css?inline'
if(!i18n.isInitialized)i18n.use(initReactI18next).init({lng:'zh-CN',fallbackLng:'zh-CN',resources:{'zh-CN':{translation:zh},en:{translation:en}},interpolation:{escapeValue:false}})
export const modes=VISUALIZER_REGISTRY.map(entry=>entry.mode)
const bands=['bass','lowMid','mid','vocal','treble']
const themes={
  dark:DEFAULT_THEME,light:DAYLIGHT_THEME,
  sun:{...DEFAULT_THEME,backgroundColor:'#170e1c',primaryColor:'#fff7d8',accentColor:'#ff7744',secondaryColor:'#ffc86a'},
  blue:{...DEFAULT_THEME,backgroundColor:'#061736',primaryColor:'#edfcff',accentColor:'#6ee6fa',secondaryColor:'#8bacee'}
}
const sheet=new CSSStyleSheet()
sheet.replaceSync(css+kit+'\n:host{display:block;overflow:hidden;color:#eee;font:16px system-ui,"Microsoft YaHei",sans-serif} .stage{position:absolute;inset:0;isolation:isolate}')
const pictures=[
 ['storedCappellaAvatarPack','cappellaCustomAvatarImages','isLoadingCappellaCustomAvatarPack',getCustomCappellaAvatar],
 ['storedCappellaEmojiPack','cappellaCustomEmojiImages','isLoadingCappellaCustomEmojiPack',getCustomCappellaEmojiPack],
 ['storedMonetPortraitImage','monetPortraitImage','isLoadingMonetPortraitImage',getMonetPortraitImage],
 ['storedMonetBackgroundImage','monetBackgroundImage','isLoadingMonetBackgroundImage',getMonetBackgroundImage]
]
function usePictures(){
 React.useEffect(()=>{
   let live=true
   const releases=pictures.map(([key,field,loading,read])=>{
     const sync=()=>{
       const value=useAssets.getState()[key]
       const images=(Array.isArray(value)?value:[value]).flatMap(img=>{
         const url=img?.blob&&createSafeObjectUrl(img.blob)
         return url?[{id:img.id,name:img.name,url}]:[]
       })
       useAssets.setState({[field]:Array.isArray(value)?images:images[0]??null})
       return ()=>images.forEach(img=>URL.revokeObjectURL(img.url))
     }
     let dispose=sync()
     if(useAssets.getState()[loading])read().then(value=>{
       if(live)useAssets.setState({[key]:value})
     }).catch(console.warn).finally(()=>{if(live)useAssets.setState({[loading]:false})})
     const off=useAssets.subscribe((state,before)=>{if(state[key]!==before[key]){dispose();dispose=sync()}})
     return ()=>{off();dispose()}
   })
   return ()=>{live=false;releases.forEach(f=>f())}
 },[])
}
function Player(input){
 usePictures()
 const config=useVisualizerBackgroundConfig()
 const visualizerTunings=useVisualizerTunings()
 const assets=useAssets()
 const background=React.useMemo(()=>({...config,mode:input.background.mode}),[config,input.background.mode])
 const change=React.useCallback(patch=>{
   const adapter=getVisualizerTuning(input.mode)
   if(adapter)useSettings.getState()[adapter.settingsSetterKey]?.(patch)
 },[input.mode])
 return <VisualizerRenderer {...input} background={background} visualizerTunings={visualizerTunings}
  monetPortraitImage={assets.monetPortraitImage} cappellaCustomAvatarImages={assets.cappellaCustomAvatarImages}
  cappellaCustomEmojiImages={assets.cappellaCustomEmojiImages} onVisualizerTuningChange={change}
  onMonetTuningChange={useSettings.getState().handleSetMonetTuning}/>
}
function NativePanel({mode,kind,tone,reduced}){
 const settings=useSettings(),draft=useTuningDrafts(settings),assets=useAssets()
 const config=useVisualizerBackgroundConfig()
 const theme=themes[tone]??DEFAULT_THEME
 const t=i18n.t.bind(i18n) 
 const style=draft.styleDraft(mode)
 const common={theme,t,isDaylight:false,controlCardBg:'bg-white/5',rangeInputClass:'st-slider',
    onSliderPointerDown:draft.onSliderPointerDown,onSliderCommit:draft.onSliderCommit}
 const entry=kind==='style'?VISUALIZER_REGISTRY.find(e=>e.mode===mode):getVisualizerBackgroundRegistryEntry(mode)
 const actions={...draft.backgroundActions,
   common:{onCoverColorChange:handleToggleCoverColorBg,onOpacityChange:settings.handleSetBackgroundOpacity,
     onDisableGeometricChange:settings.handleToggleDisableVisualizerGeometricBackground,onDisableVignetteChange:settings.handleToggleDisableVisualizerVignette},
   url:{onAdd:settings.handleAddUrlBackgroundItem,onDelete:settings.handleDeleteUrlBackgroundItem,onSelect:settings.handleSetUrlBackgroundSelectedId,onUpdate:settings.handleUpdateUrlBackgroundItem},
   customImage:{onUpload:settings.handleUploadMonetBackgroundImage,onClear:settings.handleClearMonetBackgroundImage,isLoading:assets.isLoadingMonetBackgroundImage}}
 const reset=kind==='style'?style.reset:entry.resetSettings?()=>entry.resetSettings(actions):undefined
 return <div className="st-window" style={{position:'relative',...settingsTokens(false),...kitMotionTokens(reduced),'--text-primary':'#f4f4f5',fontSize:14,color:'#f4f4f5',padding:'0 2px 12px'}}>
   {kind==='style'?entry.renderSettingsPanel?.({...common,settings,tuning:style.tuning,onTuningChange:style.change}):
   entry.renderSettingsPanel?.({...common,config:{...config,...draft.backgroundConfig,mode},actions})}
   {reset&&<button onClick={reset} style={{cursor:'pointer',display:'block',fontSize:13,padding:'14px 4px',color:'#bbcadc'}}>{i18n.language==='en'?'Reset this style':'恢复当前默认值'}</button>}
 </div>
}
export function panel(host,options,fail){
 const shadow=host.shadowRoot??host.attachShadow({mode:'open'})
 shadow.adoptedStyleSheets=[sheet]
 const area=document.createElement('div')
 shadow.replaceChildren(area)
 const root=createRoot(area,{onUncaughtError:fail})
 const portal=document.createElement('mint-folia-portal')
 const target=portal.attachShadow({mode:'open'})
 target.adoptedStyleSheets=[sheet]
 const layer=document.createElement('div')
 target.append(layer)
 document.body.append(portal)
 root.render(<SheetLayerContext.Provider value={layer}><NativePanel {...options}/></SheetLayerContext.Provider>)
 return ()=>{root.unmount();area.remove();portal.remove()}
}
export function mount(host,fail){
  const shadow=host.shadowRoot??host.attachShadow({mode:'open'})
  shadow.adoptedStyleSheets=[sheet]
  const stage=document.createElement('div')
  stage.className='stage'
  shadow.replaceChildren(stage)
  const root=createRoot(stage,{onUncaughtError:fail})
  const currentTime=motionValue(0),audioPower=motionValue(0),audioBands=Object.fromEntries(bands.map(k=>[k,motionValue(0)]))
  audioBands.spectrum=motionValue(new Uint8Array(512))
  let props,source,lines=[],last=-2,paused=true,live=true,theme,background
  const render=()=>{
    if(!live||!props)return
    root.render(<Player mode={props.mode} currentTime={currentTime} duration={props.duration} lines={lines} currentLineIndex={last}
     audioPower={audioPower} audioBands={audioBands} theme={theme} background={background} isDaylight={props.tone==='light'}
     songTitle={props.title} songArtist={props.artist} songAlbum={props.album} coverUrl={props.cover||null} seed={props.seed}
     animateStyleSwitch={!props.reduced} staticMode={props.reduced} lyricsFontScale={props.scale} paused={paused}
     isPlayerChromeHidden={true} hideTranslationSubtitle={false}
     subtitleOverlayLayout={props.translation ? "current+translation|only" : "current|only"}
     onLyricLineSeek={props.seek}/>)
  }
  return {
    update(p){
      const prev=props
      props=p
      if(prev?.lang!==p.lang)i18n.changeLanguage(p.lang)
      if(prev?.tone!==p.tone){
        theme={...(themes[p.tone]??DEFAULT_THEME),lyricsIcons:['Star','Flower','Music','Moon','Sparkles','Orbit','Bird','Waves']}
        stage.style.backgroundColor=theme.backgroundColor
      }
      if(prev?.background!==p.background)background={mode:p.background}
      if(source!==p.lines){
        source=p.lines
        const song=applyLineTextChorus({lines:source})
        lines=applyAutoWordSegmentation(song).lines
        if(source.length)loadIcuFolia().then(ok=>{
          if(!live||source!==p.lines||!ok)return
          const ready=applyAutoWordSegmentation(song).lines
          if(lines!==ready){lines=ready;render()}
        }).catch(fail)
      }
      last=p.index;paused=p.paused;currentTime.set(p.time);render()
    },
    tick(time,index,stopped,levels){
      currentTime.set(time)
      if(levels||stopped!==paused){
        audioPower.set(levels?.power??0)
        bands.forEach(k=>audioBands[k].set(levels?.[k]??0))
        if(levels?.spectrum)audioBands.spectrum.set(levels.spectrum)
      }
      if(last!==index||paused!==stopped){last=index;paused=stopped;render()}
    },
    destroy(){live=false;root.unmount();stage.remove();currentTime.destroy();audioPower.destroy();Object.values(audioBands).forEach(b=>b.destroy())}
  }
}

