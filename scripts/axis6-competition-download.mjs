import {mkdir,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
const [date,dir='data/competition-raw']=process.argv.slice(2);
if(!/^\d{8}$/.test(date??'')||!Number.isFinite(Date.parse(date.slice(0,4)+'-'+date.slice(4,6)+'-'+date.slice(6))))throw Error('Specify YYYYMMDD');
await mkdir(dir,{recursive:true});
for(const kind of ['B','K']){
 const name=kind.toLowerCase()+date.slice(2)+'.lzh';
 const url='https://www1.mbrace.or.jp/od2/'+kind+'/'+date.slice(0,6)+'/'+name;
 const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error(url+' HTTP '+response.status);
 const bytes=Buffer.from(await response.arrayBuffer());
 if(bytes.length<24||!/^\-lh[0-9d]\-$/.test(bytes.subarray(2,7).toString('ascii')))throw Error('Invalid LZH header: '+url);
 const path=join(dir,name);
 await writeFile(path+'.tmp',bytes);
 await rename(path+'.tmp',path);
 console.log(JSON.stringify({date,kind,url,bytes:bytes.length,path}));
 if(kind==='B')await new Promise(r=>setTimeout(r,3000));
}
