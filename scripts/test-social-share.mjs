import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const src=fs.readFileSync('worker.js','utf8');
const extract=name=>{const a=src.indexOf('function '+name+'('),b=src.indexOf('\n}',a)+2;assert.ok(a>=0&&b>a);return src.slice(a,b)};
const node=()=>({children:[],style:{},append(...x){this.children.push(...x)},setAttribute(){},focus(){},select(){}});
const copied=[],shared=[];
const ctx={document:{createElement:node},window:{localStorage:{}},localStorage:{getItem:()=>null},navigator:{clipboard:{writeText:async x=>copied.push(x)},share:async x=>shared.push(x)},axisCopyOrderText:a=>a?.map(t=>t.join('-')).join('\n'),axisCopyRaceText:(r,n,a)=>a?.map(t=>t.join('-')).join('\n')};
const api=vm.runInNewContext(['axisSocialImageKind','axisSocialImageFile','axisSocialStorageAvailable','axisSocialImageRegister','axisCopyControls'].map(extract).join('\n')+'\n({axisCopyControls,axisSocialImageKind,axisSocialImageFile,axisSocialImageRegister})',ctx);
const buttons=n=>[n,...n.children.flatMap(buttons)].filter(x=>x.type==='button');
const base={status:'settled',actual:[1,2,3],payout:11111,venue:1,race:2};
const render=r=>{const root=node();api.axisCopyControls(root,[['本命4点',[[1,2,3]]],['穴',[[2,1,3]]]],r,['桐生']);return buttons(root)};
const hit=r=>render(r).filter(b=>b.textContent.includes('的中報告'));
assert.equal(hit(base).length,1);
await hit(base)[0].onclick();
assert.equal(shared.at(-1).text,'桐生 2R\n的中🎯 1-2-3\n払い戻し金 11111');
for(const r of [{...base,status:'excluded'},{...base,status:'pending'},{...base,exclusionReason:'返還'},{...base,payout:0},{...base,actual:[3,2,1]}])assert.equal(hit(r).length,0);
assert.equal(api.axisSocialImageKind('本命4点','LINE'),'4');
assert.equal(api.axisSocialImageKind('本命6点','LINE'),'6');
ctx.navigator.share=async()=>{throw Object.assign(new Error('cancel'),{name:'AbortError'})};
await hit(base)[0].onclick();assert.equal(copied.length,0);
console.log('SNS hit, exclusions, missing image and cancellation passed');

 // Exercise all ten actual registration inputs with browser-shaped mocks.
const stored=new Map(), revoked=[], canvases=[];
const jpeg='data:image/jpeg;base64,/9j/2Q==';
ctx.localStorage={getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)};
ctx.atob=globalThis.atob;
ctx.File=class {constructor(parts,name,options){this.bytes=Array.from(parts[0]);this.name=name;this.type=options.type}};
ctx.URL={createObjectURL:f=>'blob:'+f.name,revokeObjectURL:u=>revoked.push(u)};
ctx.Image=class {width=1254;height=1254;async decode(){}};
ctx.document.createElement=tag=>{
 const el=node();
 if(tag==='canvas'){
  canvases.push(el);
  el.getContext=()=>({fillRect(){},drawImage(){}});
  el.toDataURL=(type,q)=>{assert.equal(type,'image/jpeg');assert.equal(q,0.85);return jpeg};
 }
 return el;
};
const registration=node();
api.axisSocialImageRegister(registration);
const entries=registration.children[0].children.slice(1,11);
const kinds=['honmei','ana','are','hit','morning','analysis','4','6','instagram','threads'];
assert.equal(entries.length,10);
for(let i=0;i<entries.length;i++){
 const [status,input]=entries[i].children;
 assert.ok(status.textContent.endsWith('未登録'));
 input.files=[{name:kinds[i]+'.png',size:2100000}];
 await input.onchange();
 assert.ok(status.textContent.endsWith('登録済み'));
 assert.equal(stored.get('axis_social_image_'+kinds[i]),jpeg);
 assert.equal(canvases[i].width,720);assert.equal(canvases[i].height,720);
 const file=api.axisSocialImageFile(kinds[i]);
 assert.equal(file.name,'boat-score-'+kinds[i]+'.jpg');
 assert.equal(file.type,'image/jpeg');
 assert.deepEqual(file.bytes,[255,216,255,217]);
}
assert.equal(revoked.length,10);
const next=node();api.axisSocialImageRegister(next);
assert.ok(next.children[0].children.slice(1,11).every(x=>x.children[0].textContent.endsWith('登録済み')));
const [firstStatus,firstInput]=entries[0].children;
firstInput.files=[{name:'oversize.png',size:15000001}];await firstInput.onchange();
assert.ok(firstStatus.textContent.endsWith('登録失敗'));assert.equal(stored.get('axis_social_image_honmei'),jpeg);
ctx.navigator.share=async x=>shared.push(x);
ctx.navigator.canShare=({files})=>files.length===1;
const button=label=>render(base).find(b=>b.textContent===label);
await button('本命4点 LINE投稿用').onclick();
assert.equal(shared.at(-1).files[0].name,'boat-score-4.jpg');
await hit(base)[0].onclick();assert.equal(shared.at(-1).files[0].name,'boat-score-hit.jpg');
for(const platform of ['Instagram','Threads']){
 const previous=copied.length;
 await button('本命4点 '+platform+'無料予想').onclick();
 assert.equal(shared.at(-1).files[0].name,'boat-score-'+platform.toLowerCase()+'.jpg');
 assert.equal(copied.length,previous+1);
 assert.equal(copied.at(-1),shared.at(-1).text);
 assert.ok(copied.at(-1).includes('1-2-3'));
}
stored.delete('axis_social_image_instagram');await button('本命4点 Instagram無料予想').onclick();
assert.equal(shared.at(-1).files[0].name,'boat-score-4.jpg');
stored.delete('axis_social_image_4');assert.equal(api.axisSocialImageFile('4').type,'image/jpeg');
ctx.navigator.canShare=()=>false;
const count=shared.length;
await button('本命4点 Threads無料予想').onclick();
assert.equal(shared.length,count);assert.ok(copied.at(-1).includes('1-2-3'));
console.log('SNS 10 registration slots, resizing, existing-image protection, registered attachments, platform captions, and fallback passed');

 // The distributed ten-file pack must map to all ten slots in one selection.
stored.clear();
const bulkHost=node();api.axisSocialImageRegister(bulkHost);
const bulkDetails=bulkHost.children[0],bulkEntries=bulkDetails.children.slice(1,11);
const [bulkLabel,bulkInput,bulkReport]=bulkDetails.children[11].children;
assert.equal(bulkInput.multiple,true);
const pack=['line_honmei.png','line_ana.png','line_are.png','line_hit.png','line_morning.png','line_analysis.png','line_4.png','line_6.png','instagram.png','threads.png'];
bulkInput.files=pack.map(name=>({name,size:2000000}));
await bulkInput.onchange();
assert.equal(stored.size,10);
assert.ok(kinds.every(k=>stored.get('axis_social_image_'+k)===jpeg));
assert.ok(bulkEntries.every(x=>x.children[0].textContent.endsWith('登録済み')));
assert.ok(bulkReport.textContent.includes('登録 10件'));
assert.equal(bulkInput.disabled,false);
const custom='data:image/jpeg;base64,YQ==';stored.set('axis_social_image_honmei',custom);stored.delete('axis_social_image_6');stored.delete('axis_social_image_4');
bulkInput.files=[{name:'line_honmei.png',size:100},{name:'LINE_6.PNG',size:100},{name:'line_6.png',size:100},{name:'line_4.png',size:15000001},{name:'not-an-image.zip',size:100}];
await bulkInput.onchange();
assert.equal(stored.get('axis_social_image_honmei'),custom);
assert.equal(stored.get('axis_social_image_6'),jpeg);
assert.equal(stored.has('axis_social_image_4'),false);
assert.equal(bulkReport.textContent,'登録 1件／登録済・重複 2件／対象外 1件／失敗 1件（既存画像は個別登録で変更）');
assert.equal(bulkInput.disabled,false);
console.log('SNS batch registration: exact ten filenames, preserves previous choices, handles duplicates and errors');

 // Validate the actual two browser script export blocks, not only server-side function extraction.
const copyExport='${axisCopyControls.toString()}';
const exportsAt=[...src.matchAll(/\$\{axisCopyControls\.toString\(\)\}/g)].map(m=>m.index);
assert.equal(exportsAt.length,2);
const browserHelpers=['axisSocialImageKind','axisSocialImageFile','axisSocialStorageAvailable','axisSocialImageRegister'];
for(const name of browserHelpers){
 const token='${'+name+'.toString()}';
 assert.equal(src.split(token).length,2,name+' must be exported exactly once');
 const at=src.indexOf(token);
 assert.ok(at>exportsAt[0]&&at<exportsAt[1],name+' is admin-only');
}
assert.equal(src.split('id="axisAdminSocialImages"').length,2);
assert.ok(src.indexOf('id="axisAdminSocialImages"')>exportsAt[0]);
const hookAt=src.indexOf('try{const imageHost=document.getElementById("axisAdminSocialImages")');
assert.ok(hookAt>exportsAt[0]&&hookAt<exportsAt[1]);
assert.ok(!extract('axisCopyMorningGroups').includes('axisSocialImageRegister(host)'));
const adminBlock=src.slice(src.indexOf('${axisSocialImageKind.toString()}'),exportsAt[1]+copyExport.length);
const adminScript=adminBlock.replace(/\$\{(\w+)\.toString\(\)\}/g,(_,name)=>extract(name));
const adminHost=node(),adminCtx={...ctx,document:{...ctx.document,getElementById:id=>id==='axisAdminSocialImages'?adminHost:null}};
vm.runInNewContext(adminScript,adminCtx);
assert.equal(adminHost.children.length,1);
assert.equal(adminHost.children[0].children[0].textContent,'SNS投稿画像登録（端末保存）');
const actualCard=node();
vm.runInNewContext('axisCopyControls',adminCtx)(actualCard,[['本命4点',[[1,2,3]]]],base,['桐生']);
assert.ok(buttons(actualCard).some(b=>b.textContent==='本命4点 LINE投稿用'));
assert.ok(buttons(actualCard).some(b=>b.textContent==='本命4点 Instagram無料予想'));
assert.ok(buttons(actualCard).some(b=>b.textContent==='本命4点 Threads無料予想'));
// Same shared copy helper in member script deliberately does not export SNS functions.
const memberCtx={document:{createElement:node},axisCopyOrderText:ctx.axisCopyOrderText,axisCopyRaceText:ctx.axisCopyRaceText};
const memberCard=node();vm.runInNewContext(extract('axisCopyControls')+'\naxisCopyControls',memberCtx)(memberCard,[['本命4点',[[1,2,3]]]],base,['桐生']);
assert.equal(buttons(memberCard).length,1);
console.log('Actual admin export block, registration mount, 4-point SNS controls, member isolation passed');

 // Prediction captions are intentionally method-free; labels remain on controls and image mapping.
ctx.navigator.share=async x=>shared.push(x);ctx.navigator.canShare=()=>true;
for(const kind of ['honmei','ana','are','4','6','instagram','threads','morning'])stored.set('axis_social_image_'+kind,jpeg);
for(const label of ['本命4点（60.8%以上）','本命6点（43%以上）','本命 朝10点','穴','荒れ専用','一撃 朝10点','高配当・隣接統合12点']){
 const root=node();api.axisCopyControls(root,[[label,[[1,2,3]]]],base,['桐生']);
 const find=suffix=>buttons(root).find(b=>b.textContent===label+suffix);
 await find(' LINE投稿用').onclick();
 assert.equal(shared.at(-1).text,'🔥広夢の競艇予想部屋🔥\n\n1-2-3');
 for(const platform of ['Instagram','Threads']){
  await find(' '+platform+'無料予想').onclick();
  const msg=shared.at(-1).text;
  assert.ok(msg.startsWith('🔥🔥🔥 無料競艇予想 🔥🔥🔥\n1-2-3\n'));
  assert.ok(!msg.includes(label),label);assert.ok(!msg.includes('60.8%以上'));assert.ok(!msg.includes('43%以上'));
  assert.equal(copied.at(-1),msg);
 }
}
console.log('Method-free prediction captions preserve controls, race text, clipboard and attachments');
