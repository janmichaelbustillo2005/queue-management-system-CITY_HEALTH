// Cache the exact static URLs requested by the existing document; no application data.
const fs=require('fs'),crypto=require('crypto'),path=require('path');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'output/objective4-20261202/assets');fs.mkdirSync(dir,{recursive:true});
const urls=['https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css','https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css','https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css','https://cdn.tailwindcss.com','https://cdn.jsdelivr.net/npm/chart.js@4.5.1/dist/chart.umd.min.js'];
const entries=[];
async function cache(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('Static asset HTTP '+r.status);
 const bytes=Buffer.from(await r.arrayBuffer()),hash=crypto.createHash('sha256').update(bytes).digest('hex'),file=hash+'.bin';
 fs.writeFileSync(path.join(dir,file),bytes);entries.push({url,finalUrl:r.url,file,sha256:hash,bytes:bytes.length,contentType:r.headers.get('content-type')});
 if(url.includes('.css'))for(const m of bytes.toString().matchAll(/url\((?:['"])?([^)'"\s]+)(?:['"])?\)/g)){if(!m[1].startsWith('data:')){const child=new URL(m[1],url).href;if(!urls.includes(child))urls.push(child)}}
}
(async()=>{for(let i=0;i<urls.length;i++)await cache(urls[i]);fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(entries,null,2));fs.writeFileSync(path.join(root,'SS/10_Testing_Results/objective4-static-assets.json'),JSON.stringify(entries.map(({file,...v})=>v),null,2));console.log('Cached '+entries.length+' exact application static resources.');})().catch(e=>{console.error(e.message);process.exitCode=1});
