const fs=require('fs'),path=require('path');
const {chromium}=require('./deps/package');
const root=path.resolve(__dirname,'../..');
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
const page=await browser.newPage({viewport:{width:1920,height:1080},timezoneId:'Asia/Manila'});
page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(15000);
const base='http://127.0.0.1:3320';
const accounts=JSON.parse(fs.readFileSync(path.join(root,'output/objective4-20261202/accounts.local.json')));
await page.goto(base+'/login');
await page.getByLabel('Username / ID Number').fill('admin1');
await page.getByLabel('Password',{exact:true}).fill(accounts.admin1);
await page.getByRole('button',{name:'Sign in',exact:true}).click();
await page.waitForURL('**/admin1');
console.log('LOGIN',page.url());
await page.goto(base+'/doctor-analytics');
await page.getByRole('heading',{name:'Analytics',exact:true}).waitFor();
await page.locator('[aria-label=\"Analytics summary\"]').waitFor();
console.log('ANALYTICS',await page.locator('body').innerText());
await page.screenshot({path:path.join(root,'output/objective4-20261202/inspect.png')});
}finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});

