import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const html=fs.readFileSync(path.join(root,'examples/explanations/index.html'),'utf8');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));vc.on('error',e=>errors.push(String(e)));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.matchMedia=()=>({matches:true,addEventListener(){},removeEventListener(){}});w.HTMLCanvasElement.prototype.getContext=()=>null;
}});
const w=dom.window,d=w.document;await new Promise(r=>w.addEventListener('load',r));
assert.deepEqual(errors,[]);
assert.equal(d.querySelectorAll('script[src],link[href],img[src]').length,0);
let total=0;
for(const name of ['flow','state','sequence','class']){
 d.querySelector('#example').value=name;await d.querySelector('#example').onchange();await w.demo.ready;
 assert.ok(d.querySelector('#diagram .gx-node,#diagram .gx-seq-msg'),name+' mounts');
 const steps=w.demo.model.steps;assert.equal(steps.length,3);
 for(let i=0;i<3;i++){await w.demo.goStep(i);assert.ok(d.querySelector('.gx-tour h3').textContent, name+' tour');}
 d.querySelector('#route').click();assert.ok(d.querySelector('.gx-ex-caption'), name+' route');
 d.querySelector('#matrix').click();assert.ok(d.querySelector('.gx-ex-cell'),name+' matrix');
 w.demo.closeMatrix();w.demo.stopRoute();
 if(name==='flow' && process.argv.includes('--snapshot')){
   await w.demo.goStep(0);
   const svg=d.querySelector('#diagram .gx-svg:not(.gx-seq)').cloneNode(true),box=w.demo.state.bbox;
   svg.querySelector('.gx-world').removeAttribute('transform');
   svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('viewBox',`${box.x-20} ${box.y-20} ${box.w+40} ${box.h+40}`);svg.setAttribute('width',box.w+40);svg.setAttribute('height',box.h+40);
   // librsvg lacks CSS custom properties: resolve the original engine's light theme for the evidence export.
   const css=fs.readFileSync(path.join(root,'graphx.css'),'utf8');const vars={};
   const light=css.slice(css.indexOf('.gx {'),css.indexOf('@media'));
   for(const [,key,value] of light.matchAll(/(--gx-[\w-]+)\s*:\s*([^;]+);/g))vars[key]=value.trim();
   function resolve(s){for(let i=0;i<5;i++)s=s.replace(/var\((--[\w-]+)(?:,\s*([^()]+))?\)/g,(_,k,f)=>vars[k]||f||'#59636e');return s;}
   let resolved=resolve(css.replace(/@media[^{}]*\{(?:[^{}]*\{[^{}]*\}[^{}]*)*\}/g,'').replace(/:root\[data-theme="dark"\][^{]*\{[^}]*\}/g,''));
   const style=d.createElementNS('http://www.w3.org/2000/svg','style');style.textContent=resolved;svg.prepend(style);
   const wrap=d.createElementNS('http://www.w3.org/2000/svg','g');wrap.setAttribute('class','gx');
   [...svg.children].filter(el=>el!==style).forEach(el=>wrap.appendChild(el));svg.appendChild(wrap);
   fs.writeFileSync('/tmp/graphx-explanation.svg',svg.outerHTML);
 }
 console.log('  ✓ '+name+': original renderer, three tour steps, route and matrix');total++;
}
await d.querySelector('#original').onclick();assert.equal(d.querySelectorAll('.gx-ex,.gx-ex-route,.gx-ex-matrix-toggle').length,0);
assert.deepEqual(errors,[]);console.log('  ✓ original mode removes every optional layer; no runtime errors or external resources');
w.demo.destroy();dom.window.close();console.log(`✅ ${total} Mermaid demo scenarios passed`);
