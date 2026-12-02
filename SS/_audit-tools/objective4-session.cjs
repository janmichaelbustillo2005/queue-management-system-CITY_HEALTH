const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {chromium}=require('./deps/package');
const root=path.resolve(__dirname,'../..'),privateDir=path.join(root,'output/objective4-20261202');
const base='http://127.0.0.1:3320',ss=path.join(root,'SS');
async function session(name='doctor') {
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const state=path.join(privateDir,name+'.state.local.json');
 const context=await browser.newContext({viewport:{width:1920,height:1080},timezoneId:'Asia/Manila',...(fs.existsSync(state)?{storageState:state}:{})});
 // Exact vendor bytes cached from the application's own CDN URL. No API/data interception.
 const chartUrl='https://cdn.jsdelivr.net/npm/chart.js@4.5.1/dist/chart.umd.min.js';
 if(fs.existsSync(path.join(privateDir,'chart.umd.min.js')))await context.route(chartUrl,r=>r.fulfill({path:path.join(privateDir,'chart.umd.min.js'),contentType:'application/javascript'}));
 const assets=path.join(privateDir,'assets/manifest.json');
 if(fs.existsSync(assets))for(const asset of JSON.parse(fs.readFileSync(assets)))await context.route(asset.url,r=>r.fulfill({path:path.join(privateDir,'assets',asset.file),contentType:asset.contentType}));
 const page=await context.newPage();page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(20000);
 const requests=[];page.on('response',r=>{if(r.url().startsWith('http://127.0.0.1:4120/api'))requests.push({path:new URL(r.url()).pathname,status:r.status(),at:new Date().toISOString()})});
 async function save(){await context.storageState({path:state});}
 async function login(id,password){await page.goto(base+'/login',{waitUntil:'domcontentloaded'});const current=await page.evaluate(()=>{try{return JSON.parse(localStorage.getItem('city_health_user'))?.id_num}catch{return null}});if(current===id){await page.waitForURL(u=>!u.pathname.endsWith('/login'));await save();return;}await page.getByLabel('Username / ID Number').fill(id);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await page.waitForURL(u=>!u.pathname.endsWith('/login'));await page.getByRole('heading').first().waitFor();await save();}
 async function capture(file,caption,{fullPage=false,mask=[],replaces=null,role=name,status='Verified against real application routes and isolated stored synthetic records.'}={}) {
  await page.evaluate(()=>document.fonts.ready);await page.mouse.move(1910,1070);
  const manifest=path.join(ss,'10_Testing_Results/objective4-captures.json');
  const records=fs.existsSync(manifest)?JSON.parse(fs.readFileSync(manifest)):[];
  if(fs.existsSync(path.join(ss,file))&&records.some(r=>r.file===file)){console.log('PRESERVED current capture '+file);return;}
  if(fs.existsSync(path.join(ss,file)))file=file.replace(/\.png$/,'_Objective4.png');
  const target=path.join(ss,file);if(fs.existsSync(target))throw Error('Refusing to replace existing screenshot '+file);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  await page.screenshot({path:target,fullPage,animations:'disabled',mask,maskColor:'#334155'});
  records.push({file,caption,role,url:page.url(),capturedAt:new Date().toISOString(),environment:'Loopback frontend :3320; real Express routes :4120; disposable PGlite PostgreSQL; test-only SQL adapter, no hosted Supabase access',status,replaces,synthetic:'All staff identities and all 49 patient visits are synthetic; no production records used.',viewport:'1920 x 1080',fullPage,redaction:mask.length?'Capture-time solid masking of confidential field(s); no success state altered.':'None. Password fields use native password masking.',sha256:crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')});
  fs.writeFileSync(manifest,JSON.stringify(records,null,2)+'\n');console.log('CAPTURED '+file);
 }
 async function close(){fs.writeFileSync(path.join(privateDir,name+'-requests.json'),JSON.stringify(requests,null,2));await save();await browser.close();}
 return {browser,context,page,save,login,capture,close,base,privateDir,root};
}
module.exports={session};
