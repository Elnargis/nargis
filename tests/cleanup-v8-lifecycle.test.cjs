'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('legacy photo observer releases detached unviewed nodes',()=>{
 const code=fs.readFileSync('n09.js','utf8');const from=code.indexOf('const observedPhotos='),to=code.indexOf('async function photoForm09(',from);
 const live=new Set(),observing=new Set(),node={dataset:{photoKind:'post',photoId:'test'},isConnected:true};
 const main={hidden:false,contains:n=>live.has(n),querySelectorAll:()=>[...live]};
 class IntersectionObserver{constructor(cb){this.cb=cb}observe(n){observing.add(n)}unobserve(n){observing.delete(n)}}
 class MutationObserver{constructor(){}observe(){}}
 const ctx=vm.createContext({main,IntersectionObserver,MutationObserver,Set,WeakSet,api:{rest(){throw Error('detached photo should not request')}}});
 vm.runInContext(code.slice(from,to)+'\nglobalThis.inspect=()=>({pending:pendingPhotoTargets.size,queue:photoQueue.length});globalThis.refresh=observePhotos;',ctx);
 live.add(node);ctx.refresh();assert.equal(observing.size,1);assert.equal(ctx.inspect().pending,1);
 live.delete(node);node.isConnected=false;ctx.refresh();assert.equal(observing.size,0);assert.equal(ctx.inspect().pending,0);assert.equal(ctx.inspect().queue,0);
});
test('React handoff invalidates stale legacy views and releases hidden children',()=>{
 const code=fs.readFileSync('scripts/n29-roles.js','utf8');
 const marker=code.match(/if\(window\.nargisReactOwnsRoute\?\.\(\)\)\{[^\n]+\}/)[0];
 const main={hidden:false,childNodes:[{}],replaceChildren(){this.childNodes=[]}};
 const ctx=vm.createContext({main,window:{nargisReactOwnsRoute:()=>true},viewVersion:7});
 vm.runInContext('(function(){'+marker+'})()',ctx);
 assert.equal(ctx.viewVersion,8);assert.equal(main.hidden,true);assert.equal(main.childNodes.length,0);
});
test('retired renderer definitions and dispatch removed from the source',()=>{
 const legacy=fs.readFileSync('reference-ui.js','utf8');
 for(const name of ["videoHome","videoDirectory","videoOfferData","videoOfferPhoto","videoOfferPrices","videoOffers","videoReturnScroll","videoMoveNotice","videoEditorial","videoCardDecor","videoEmpty","videoFilterOpen","videoChipList","videoMaintenance","videoIntro"])assert.doesNotMatch(legacy,new RegExp('\\b'+name+'\\b'));
 const main=fs.readFileSync('src/resident-routes.jsx','utf8')+fs.readFileSync('src/main.jsx','utf8');assert.match(main,/routeHash==='#maintenance-ui'&&<LazyRoute key=\{routeHash\}><ResidentMaintenance ready=\{legacyReady\}\/><\/LazyRoute>/);assert.match(main,/hash==='#maintenance-ui'/);
});
