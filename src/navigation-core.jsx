let lastHash='',lastY=0,restore=0,installed=false;
const defaultHash=()=>({business:'#mine',control:'#admin-center'})[document.body?.dataset.appRole]||'#home';
const positions=new Map();
export const origins=new Map();
export function rememberRouteOrigin(route,origin){if(typeof route==='string'&&route.startsWith('#')&&typeof origin==='string'&&origin.startsWith('#'))rememberRoute(origins,route,origin);}
function rememberRoute(map,key,value){map.delete(key);map.set(key,value);while(map.size>80)map.delete(map.keys().next().value);}
export function installNavigation(){if(installed)return;installed=true;lastHash=location.hash||defaultHash();if('scrollRestoration'in history)history.scrollRestoration='manual';window.addEventListener('scroll',()=>{lastY=window.scrollY},{passive:true});window.addEventListener('hashchange',()=>{const next=location.hash||defaultHash();rememberRoute(positions,lastHash,lastY);const back=origins.get(lastHash)===next;if(!back){if(next==='#home'||next==='#mine'||next==='#admin-center')origins.delete(next);else rememberRoute(origins,next,lastHash);}lastHash=next;const token=++restore,top=back?(positions.get(next)||0):0;let attempts=0;const go=()=>{if(token!==restore)return;window.scrollTo({top,behavior:'instant'});if(top&&window.scrollY<top-5&&++attempts<25)setTimeout(go,80)};requestAnimationFrame(()=>requestAnimationFrame(go));});}
