const path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'../..');
process.env.NEXT_PUBLIC_API_BASE_URL='http://127.0.0.1:4118/api';
process.env.NEXT_PUBLIC_PYTTSX3_TTS_URL='http://127.0.0.1:9';
const next=require(path.join(root,'frontend/node_modules/next'));
const config=require(path.join(root,'frontend/next.config.js'));
const app=next({dev:true,webpack:true,dir:path.join(root,'output/continuation-20261202/frontend'),conf:{...config,distDir:'../next',outputFileTracingRoot:root}});
app.prepare().then(()=>http.createServer(app.getRequestHandler()).listen(3319,'127.0.0.1',()=>console.log('Current-source frontend: http://127.0.0.1:3319; isolated API only.')));
