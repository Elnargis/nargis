import { defineConfig, transformWithEsbuild } from 'vite';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { splitLegacy } from './scripts/legacy-role-split.mjs';
import react from '@vitejs/plugin-react';
import { copyFileSync, cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const runtimeSourceFiles = [
  'backend.js','app.js','n02.js','n03.js','n04.js','n05.js','n06.js','n07.js','demo.js','n09.js',
  'n12.js','n13.js','n14.js','n15.js','n16.js','n18.js','reference-ui.js','notices-v52.js','video-ui05.js','n29-roles.js',
 ];
// Only the combined runtime is shipped; classic source modules remain available for development and tests.
const staticShellFiles = [
  'startup.js','boot-mode.js','sw.js','icon.svg','manifest.webmanifest','business.webmanifest','control.webmanifest','_headers'
];

// A dedicated staging build must never target the already published backend.
const sharedBackend='https://bgvexegmjzzwjnovikqx.supabase.co';
function phoneStagingConfig() {
  if(process.env.NARGIS_PHONE_STAGING!=='1')return null;
  const url=process.env.NARGIS_PHONE_STAGING_URL||'',key=process.env.NARGIS_PHONE_STAGING_KEY||'';
  if(!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)||url===sharedBackend)throw Error('Dedicated Supabase staging URL required; shared backend forbidden');
  if(!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(key))throw Error('A public publishable key is required; secret keys are forbidden');
  return {url,key};
}
function legacyReader(staging) {
  return file=>{
    let content=readFileSync(path.join(root,file==='n29-roles.js'?'scripts/n29-roles.js':file),'utf8');
    if(staging&&file==='backend.js'){
      const marker=/const url='https:\/\/[^']+',key='[^']+'/;
      if(!marker.test(content))throw Error('Backend configuration marker missing');
      content=content.replace(marker,()=> "const url='"+staging.url+"',key='"+staging.key+"'");
    }
    if(staging&&file==='_headers'){
      if(!content.includes(sharedBackend))throw Error('CSP backend marker missing');
      content=content.replaceAll(sharedBackend,staging.url);
      const imageDirective="img-src 'self' data: blob:;";
      if(!content.includes(imageDirective))throw Error('CSP image directive missing');
      content=content.replace(imageDirective,`img-src 'self' data: blob: ${staging.url}/storage/v1/object/public/nargis-notice-images-v2/;`);
    }
    return content;
  };
}
function legacyRuntime(readLegacy) {
  return runtimeSourceFiles.map(readLegacy).join('\n;\n');
}
function legacyShell() {
  let outputDirectory = path.join(root, 'dist'), building=false;
  const entryChunks=new Set();
  return {
    name: 'nargis-safe-static-shell',
    configResolved(config) { outputDirectory = config.build.outDir; building=config.command==='build'; if(building&&!phoneStagingConfig())throw Error('Build requires explicit isolated staging configuration (NARGIS_PHONE_STAGING=1)'); },
    configureServer(server) {
      const staging=phoneStagingConfig();
      if(!staging)throw Error('Development requires explicit isolated staging configuration (NARGIS_PHONE_STAGING=1)');
      const readLegacy=legacyReader(staging);
      server.middlewares.use((req,res,next)=>{
        if(req.url?.split('?')[0]!=='/legacy-runtime.js')return next();
        if(req.method!=='GET'&&req.method!=='HEAD'){res.statusCode=405;res.end();return;}
        const runtime="'use strict';\nwindow.nargisDevRuntime=true;\n"+legacyRuntime(readLegacy);
        res.setHeader('Content-Type','application/javascript; charset=utf-8');
        res.setHeader('Cache-Control','no-store');
        res.end(req.method==='HEAD'?undefined:runtime);
      });
    },
    generateBundle(_options,bundle) {
      entryChunks.clear();
      const visit=name=>{if(entryChunks.has(name))return;const chunk=bundle[name];if(!chunk||chunk.type!=='chunk')throw Error('Missing static dependency '+name);entryChunks.add(name);for(const dep of chunk.imports)visit(dep);};
      for(const [name,chunk] of Object.entries(bundle))if(chunk.type==='chunk'&&chunk.isEntry)visit(name);
      if(!entryChunks.size)throw Error('Missing entry chunks');
    },
    async closeBundle() {
      if(!building)return;
      const out = outputDirectory, staging=phoneStagingConfig();
      const readLegacy=legacyReader(staging);
      for (const file of staticShellFiles) {
        if(file==='_headers')writeFileSync(path.join(out,file),readLegacy(file));
        else copyFileSync(path.join(root,file),path.join(out,file));
      }
      const originalRuntime=legacyRuntime(readLegacy);
      const roleParts=splitLegacy(originalRuntime);
      const runtime=roleParts.common;
      // Preserve the classic script's top-level names and execution order.
      const compact = (await transformWithEsbuild(runtime,'legacy-runtime.js',{target:'esnext',charset:'utf8',minifyWhitespace:true,minifyIdentifiers:false,minifySyntax:false,legalComments:'inline',sourcemap:false})).code;
      if(!compact || Buffer.byteLength(compact)>=Buffer.byteLength(runtime))throw Error('Runtime compression did not reduce size');
      const runtimeVersion=createHash('sha256').update(compact).digest('hex').slice(0,16);
      const runtimeURL='./legacy-runtime.js?v='+runtimeVersion;
      console.log('PERF V5 runtime raw='+Buffer.byteLength(runtime)+' compact='+Buffer.byteLength(compact)+' gzip_before='+gzipSync(runtime).length+' gzip_after='+gzipSync(compact).length+' br_before='+brotliCompressSync(runtime).length+' br_after='+brotliCompressSync(compact).length+' version='+runtimeVersion);
      writeFileSync(path.join(out,'legacy-runtime.js'),compact);
      const roleURLs={};
      for(const role of ['resident','business','control']){
        const file='legacy-'+role+'.js';
        const code=(await transformWithEsbuild(roleParts[role],file,{target:'esnext',charset:'utf8',minifyWhitespace:true,minifyIdentifiers:false,minifySyntax:false,legalComments:'inline',sourcemap:false})).code;
        if(!code)throw Error('Missing role code '+role);
        writeFileSync(path.join(out,file),code);
        roleURLs[role]='./'+file+'?v='+createHash('sha256').update(code).digest('hex').slice(0,16);
        console.log('PERF V7 '+role+' role_js_bytes='+Buffer.byteLength(code)+' gzip='+gzipSync(code).length);
      }
      console.log('PERF V7 common_js_bytes='+Buffer.byteLength(compact)+' gzip='+gzipSync(compact).length+' retired_raw_bytes='+roleParts.retiredBytes+' original_raw_bytes='+Buffer.byteLength(originalRuntime));
      for (const dir of ['assets/brand','assets/visual-lock','assets/hd']) cpSync(path.join(root, dir), path.join(out, dir), { recursive: true });
      for (const file of readdirSync(path.join(root, 'assets')).filter(x => /^editorial-(hero|merchant)-(640|960)\.webp$/.test(x)))
        copyFileSync(path.join(root, 'assets', file), path.join(out, 'assets', file));
      // Vite rewrites manifest links into build/; their relative start_url, id and icons
      // must resolve from the site root instead. Use the canonical copied manifests.
      for (const [entry, manifest] of [['index.html','manifest.webmanifest'],['business.html','business.webmanifest'],['control.html','control.webmanifest']]) {
        const file = path.join(out, entry);
        const html = readFileSync(file, 'utf8');
        const link = /<link\b[^>]*\brel="manifest"[^>]*>/g;
        if ((html.match(link) || []).length !== 1) throw new Error('Invalid manifest link: ' + entry);
        const preload='href="./legacy-runtime.js"';
        if(!html.includes(preload))throw Error('Runtime preload missing: '+entry);
        const role=entry==='business.html'?'business':entry==='control.html'?'control':'resident';
        const extra=roleURLs[role]?'<link rel="preload" as="script" data-legacy-role="'+role+'" href="'+roleURLs[role]+'">':'';
        writeFileSync(file, html.replace(link, '<link rel="manifest" href="./' + manifest + '">').replace(preload,'href="'+runtimeURL+'"').replace('</head>',extra+'</head>'));
      }
      const buildDir = path.join(out, 'build');
      const buildFiles = existsSync(buildDir) ? readdirSync(buildDir).filter(x => /\.(js|css|webmanifest|svg)$/.test(x)).sort() : [];
      const lazyFiles=buildFiles.filter(x=>x.endsWith('.js')&&!entryChunks.has('build/'+x));
      const initialFiles=buildFiles.filter(x=>!lazyFiles.includes(x));
      const entryPages=[['resident','index.html'],['business','business.html'],['control','control.html']];
      const roleInitialFiles={};
      for(const [role,page] of entryPages){
        const html=readFileSync(path.join(out,page),'utf8');
        const initialNames=[...html.matchAll(/(?:src|href)="\.\/build\/([^"]+\.(?:js|css))"/g)].map(match=>match[1]);
        roleInitialFiles[role]=[...new Set(initialNames)].map(name=>'./build/'+name);
        const initial=[...new Set(initialNames)].map(name=>({name,bytes:statSync(path.join(buildDir,name)).size}));
        const js=initial.filter(x=>x.name.endsWith('.js')),css=initial.filter(x=>x.name.endsWith('.css'));
        const sum=items=>items.reduce((total,item)=>total+item.bytes,0);
        const gzip=items=>items.reduce((total,item)=>total+gzipSync(readFileSync(path.join(buildDir,item.name))).length,0);
        const deferred=buildFiles.filter(name=>!initialNames.includes(name)).map(name=>({name,bytes:statSync(path.join(buildDir,name)).size}));
        const deferredJS=deferred.filter(x=>x.name.endsWith('.js')),deferredCSS=deferred.filter(x=>x.name.endsWith('.css'));
        const top=[...initial].sort((a,b)=>b.bytes-a.bytes).slice(0,5).map(x=>x.name+':'+x.bytes).join(',');
        console.log('PERF V8 role='+role+' initial_js_bytes='+sum(js)+' initial_js_gzip='+gzip(js)+' initial_css_bytes='+sum(css)+' initial_css_gzip='+gzip(css)+' initial_total_bytes='+(sum(js)+sum(css))+' deferred_js_bytes='+sum(deferredJS)+' deferred_css_bytes='+sum(deferredCSS)+' deferred_css='+deferredCSS.map(x=>x.name+':'+x.bytes).join(',')+' deferred_total_bytes='+sum(deferred)+' largest_initial='+top);
      }
      if(!lazyFiles.length)throw Error('No lazy route chunks produced');
      console.log('PERF V6 initial_js_bytes='+initialFiles.filter(x=>x.endsWith('.js')).reduce((sum,x)=>sum+statSync(path.join(buildDir,x)).size,0)+' deferred_js_bytes='+lazyFiles.reduce((sum,x)=>sum+statSync(path.join(buildDir,x)).size,0)+' chunks='+lazyFiles.join(','));
      const shellFiles = readdirSync(out, { recursive: true }).map(String).filter(file => file !== 'sw.js' && statSync(path.join(out, file)).isFile()).sort();
      const digest = createHash('sha256');
      for (const file of shellFiles) digest.update(file).update('\0').update(readFileSync(path.join(out, file)));
      const version = digest.digest('hex').slice(0, 10);
      let sw = readFileSync(path.join(out, 'sw.js'), 'utf8');
      sw = sw.replace(/const CACHE='[^']+';/, `const CACHE='nargis-shell-react-v2-${version}';`);
      if(!sw.includes('const ROLE_INITIAL={};'))throw Error('Missing role initial asset marker');
      sw=sw.replace('const ROLE_INITIAL={};','const ROLE_INITIAL='+JSON.stringify(roleInitialFiles)+';');
      if(!sw.includes("'./legacy-runtime.js'"))throw Error('Runtime cache marker missing');
      sw=sw.replace("'./legacy-runtime.js'","'"+runtimeURL+"'");
      if(!sw.includes('const LAZY_CHUNKS=[];'))throw Error('Missing lazy cache marker');
      sw=sw.replace('const LAZY_CHUNKS=[];','const LAZY_CHUNKS='+JSON.stringify(lazyFiles.map(x=>'./build/'+x))+';');
      if(!sw.includes('const ROLE_RUNTIME={};'))throw Error('Missing role cache marker');
      sw=sw.replace('const ROLE_RUNTIME={};','const ROLE_RUNTIME='+JSON.stringify(roleURLs)+';');
      writeFileSync(path.join(out, 'sw.js'), sw);
    }
  };
}

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react(), legacyShell()],
  build: {
    outDir: process.env.NARGIS_DIST_DIR || 'dist',
    emptyOutDir: true,
    assetsDir: 'build',
    rollupOptions: { input: { resident: path.join(root, 'index.html'), business: path.join(root, 'business.html'), control: path.join(root, 'control.html') } }
  },
  server: { historyApiFallback: true }
});
