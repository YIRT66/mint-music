const all=s=>Array.from(document.querySelectorAll(s));
const tabs=all(".tabs button"),screens=all(".screen");
function select(i){
 tabs.forEach((tab,k)=>{tab.setAttribute("aria-pressed",String(k===i));screens[k].classList.toggle("current",k===i);screens[k].setAttribute("aria-hidden",String(k!==i))});
}
tabs.forEach((tab,i)=>{tab.addEventListener("click",()=>select(i));tab.addEventListener("keydown",e=>{if(!["ArrowLeft","ArrowRight"].includes(e.key))return;e.preventDefault();const n=(i+(e.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;select(n);tabs[n].focus()})});
if("IntersectionObserver"in window){
 document.body.classList.add("animate");
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("visible");observer.unobserve(entry.target)}}),{rootMargin:"100px 0px"});
 all(".reveal").forEach(el=>observer.observe(el));
}
fetch("/releases/latest.json",{cache:"no-cache"}).then(r=>r.json()).then(d=>{
 if(!/^\d+\.\d+\.\d+$/.test(d.version))return;
 const link=(selector,value)=>{if(!value)return;const url=new URL(value,location.origin);if(url.origin!=="https://music.tyxowo.top"||!url.pathname.startsWith("/releases/"))return;all(selector).forEach(el=>el.href=url.href)};
 all("[data-version]").forEach(el=>el.textContent=d.version);
 link("[data-install]",d.downloadUrl);link("[data-portable]",d.portableUrl);link("[data-android]",d.android?.downloadUrl);
}).catch(()=>{});
