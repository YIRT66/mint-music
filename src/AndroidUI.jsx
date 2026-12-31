import { useEffect, useRef } from "react";
import { Compass, Radio, Orbit, Library, Settings2, Headphones, FolderPlus, Heart, ListMusic, History, ChevronRight, UserRound, Plus, ArrowDownToLine, TvMinimalPlay, MessageCircle, Grid2X2, Star, Play, Shuffle } from "lucide-react";
import {useUI, Art, Toggle} from "./ui";
import {android, phone, isNativeAndroid} from "./androidBridge.mjs";
import {lyricIndexAt} from "./lyrics.mjs";

export function AndroidNav({page,go,stage,close}) {
  const {t}=useUI();
  return <nav aria-label={t("主导航","Navigation")} className="phone-nav">
    {[
      ["home",Compass,"发现","Discover"],["radio",Radio,"漫游","Radio"],
      ["stage",Orbit,"舞台","Stage"],["mine",Library,"我的","Library"],["settings",Settings2,"设置","Settings"]
    ].map(([id,I,zh,en])=><button key={id} aria-current={page===id?"page":undefined}
      onClick={()=>{close(); if(id==="stage")stage("wall");else if(page!==id)go(id);else document.querySelector(".viewport")?.scrollTo({top:0,behavior:"smooth"})}}>
      <I size={22} strokeWidth={page===id?2.4:1.8}/><span>{t(zh,en)}</span></button>)}
  </nav>;
}
export function PhoneLibrary({user,connect,go,likes,files,history,db,tracks,create,pickFolder,guest}) {
  const {t}=useUI();
  const groups=[
    ["liked",Heart,"我喜欢的","Liked",likes.length],["recent",History,"最近播放","Recent",history.length],
    ["local",Headphones,"本地音乐","Local",files.length],["saved",Star,"收藏歌单","Saved"],
    ["library",ArrowDownToLine,"导入歌单","Import"],["bili",TvMinimalPlay,"哔哩哔哩","Bilibili"],
    ["community",MessageCircle,"薄荷社区","Community"],["features",Grid2X2,"更多功能","More"]
  ];
  return <section className="phone-library">
    <button className="phone-me" onClick={connect}>
      {user?.avatar?<img src={user.avatar} alt=""/>:<span><UserRound/></span>}
      <div><strong>{user?.displayName||user?.username||t("游客","Guest")}</strong><small>{guest?t("登录薄荷音乐","Sign in"):t("账号与音源","Accounts")}</small></div><ChevronRight size={18}/></button>
    <div className="phone-shortcuts">{groups.map(([page,I,zh,en,count])=>
      <button key={page} onClick={()=>go(page)}><I size={21}/><span>{t(zh,en)}</span>{count!=null&&<small>{count}</small>}</button>)}</div>
    <h2>{t("我的歌单","Playlists")}<button onClick={create} aria-label={t("新建歌单","New playlist")}><Plus/></button></h2>
    {db.playlists.map(list=><button className="phone-list" key={list.id} onClick={()=>go("playlist",list.id)}>
      <Art track={{cover:list.cover||tracks.find(x=>x.id===list.ids[0])?.cover}}/><span>{list.name}<small>{list.ids.length} {t("首","tracks")}</small></span><ChevronRight size={17}/></button>)}
    {!db.playlists.length&&<button className="phone-add" onClick={create}><ListMusic/>{t("新建歌单","Create playlist")}</button>}
    <button className="phone-add" onClick={pickFolder}><FolderPlus/>{t("从文件夹添加音乐","Import a folder")}</button>
  </section>;
}
export function MobileSystem(){
 const {t}=useUI();
 return <div className="prefs-block phone-system"><Toggle field="phoneMedia" label={t("通知栏与锁屏控制","Media notification and lock screen")}/><Toggle field="keepScreen" label={t("播放页保持亮屏","Keep screen on while playing")}/><Toggle field="phoneSwipe" label={t("左右滑动封面切歌","Swipe cover to skip")}/></div>;
}
export function MobileOverlay(){
 const {t,prefs,update}=useUI();
 return <><button className="toggle-line" role="switch" aria-checked={!!prefs.desktopLyrics} onClick={()=>{
 if(!prefs.desktopLyrics) phone("overlay").catch(()=>{});
 update({desktopLyrics:!prefs.desktopLyrics});
 }}>{t("悬浮歌词","Floating lyrics")}<span className="switch"/></button>
 {prefs.desktopLyrics&&<><button className="secondary" onClick={()=>phone("overlay")}>{t("允许显示在其他应用上层","Allow display over other apps")}</button><Toggle field="lyricsLocked" label={t("锁定位置并允许触摸穿透","Lock and pass touches through")}/></>}</>;
}
export function usePhoneRuntime(values) {
 const data=useRef(values);
 data.current=values;
 useEffect(()=>{
   if(!android)return;
   const style=()=>phone("style",{dark:document.documentElement.dataset.theme==="dark"}).catch(()=>{});
   const observer=new MutationObserver(style);observer.observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});style();
   const control=({detail:{event,value}})=>{
     const {player,like}=data.current;
     if(event==="previous"||event==="next")player.skip(event==="next"?1:-1);
     if(event==="pause") player.audio.pause();
     if(event==="play"&&player.audio.paused)player.toggle();
     if(event==="seek"&&Number.isFinite(player.audio.duration))player.audio.currentTime=value/1000;
     if(event==="like"&&player.current.id)like(player.current);
   };
   window.addEventListener("mint-android-control",control);
   let touch;
   const start=e=>{
      if(!data.current.prefs.phoneSwipe||!e.target.closest(".sleeve,.now-art,.station .art")||e.touches.length!==1)return;
      touch=e.touches[0];
   };
   const end=e=>{
      if(!touch)return;const a=touch;touch=null;
      const dx=e.changedTouches[0].clientX-a.clientX,dy=e.changedTouches[0].clientY-a.clientY;
      if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.6)data.current.player.skip(dx>0?-1:1);
      else if(dy>90&&Math.abs(dx)<50)data.current.closeLyrics();
   };
   document.addEventListener("touchstart",start,{passive:true});
   document.addEventListener("touchend",end,{passive:true});
   window.mintBack=()=>{
     const pop=document.querySelector("dialog[open]");
     if(pop){if(pop.dispatchEvent(new Event("cancel",{cancelable:true})))pop.querySelector("header button,.close")?.click();return true;}
     if(document.activeElement?.matches("input,textarea")){document.activeElement.blur();return true}
     const panel=document.querySelector(".design-pop,.ast-panel,.design-panel,.player-panel,.ast-settings,.stage-settings,.track-popover,.suggestions,[role=listbox]");
     if(panel){document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));document.body.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}));return true;}
     return data.current.back();
   };
   return ()=>{delete window.mintBack;observer.disconnect();window.removeEventListener("mint-android-control",control);document.removeEventListener("touchstart",start);document.removeEventListener("touchend",end);phone("stop").catch(()=>{})};
 },[]);
 const {player,lines,prefs,lyrics}=values;
 useEffect(()=>{
   if(!isNativeAndroid)return;
   phone("screen",{keep:!!(prefs.keepScreen&&lyrics&&player.playing)}).catch(()=>{});
 },[prefs.keepScreen,lyrics,player.playing]);
 useEffect(()=>{
   if(!isNativeAndroid)return;
   const {audio,current}=player;
   if(!current?.id||!prefs.phoneMedia){phone("stop").catch(()=>{});return;}
   let stamp="",art="",sentArt="",last=0,alive=true;
   const send=()=>{
     if(!alive)return;
     const row=lyricIndexAt(lines,audio.currentTime),line=lines[row];
     const text=[line?.text||current.title,prefs.lyricsMode==="single"?"":prefs.lyricsMode==="next"?lines[row+1]?.text:line?.translation].filter(Boolean).join("\n");
     const signature=[row,audio.paused,audio.playbackRate,audio.duration,art.length].join(",");
     if(signature===stamp&&Date.now()-last<5000)return;
     last=Date.now();stamp=signature;
     phone("media",{id:current.id,title:current.title,artist:current.artist,art:sentArt===art?"":art,playing:!audio.paused,position:Math.round(audio.currentTime*1000),duration:Math.round((audio.duration||current.duration||0)*1000),rate:audio.playbackRate,
       overlay:prefs.desktopLyrics,text,align:prefs.lyricsAlign,size:prefs.lyricsSize,color:prefs.lyricsProgress?prefs.lyricsHighlight:prefs.lyricsColor,opacity:prefs.lyricsOpacity/100,backdrop:prefs.lyricsBackdrop,locked:prefs.lyricsLocked}).catch(()=>{sentArt=""});
     sentArt=art;
   };
   if(current.cover){
     const image=new Image();image.crossOrigin="anonymous";image.onload=()=>{if(!alive)return;try{const c=document.createElement("canvas");c.width=c.height=192;c.getContext("2d").drawImage(image,0,0,192,192);art=c.toDataURL("image/jpeg",.8).split(",")[1];send();}catch{}};image.src=current.cover;
   }
   const events=["playing","pause","timeupdate","durationchange","ratechange"];
   const seek=()=>{stamp="";send()};
   events.forEach(k=>audio.addEventListener(k,send));audio.addEventListener("seeked",seek);send();
   return ()=>{alive=false;events.forEach(k=>audio.removeEventListener(k,send));audio.removeEventListener("seeked",seek)};
 },[player.audio,player.current?.id,player.current?.title,player.current?.cover,player.current?.artist,player.current?.duration,lines,prefs.phoneMedia,prefs.desktopLyrics,prefs.lyricsMode,prefs.lyricsAlign,prefs.lyricsSize,prefs.lyricsProgress,prefs.lyricsHighlight,prefs.lyricsColor,prefs.lyricsOpacity,prefs.lyricsBackdrop,prefs.lyricsLocked]);
}

// 手动横屏只在当前播放页生效，离开后交回系统自动旋转。
export function RotateButton(){
  const {t}=useUI();
  return android?<button className="icon rotate-phone" aria-label={t("切换横竖屏","Rotate screen")} onClick={()=>{
    if(isNativeAndroid) phone("rotate",{landscape:innerWidth<innerHeight}).catch(()=>{});
    else screen.orientation?.lock?.(innerWidth<innerHeight?"landscape":"portrait").catch(()=>{});
  }}><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"><rect x="5.5" y="5.5" width="13" height="13" rx="2" transform="rotate(45 12 12) scale(1.13 .74) translate(-1.5 4)"/><path d="M3 9a9 9 0 0 1 8-6m-3 3 3-3-3-2M21 15a9 9 0 0 1-8 6m3-3-3 3 3 2"/></svg></button>:null;
}
