// Secrets stay in ignored .env files. Does not enable recovery on the remote database.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const dotenv=require(path.join(root,'backend/node_modules/dotenv'));
const backendFile=path.join(root,'backend/.env'),mailerFile=path.join(root,'mailer/.env');
const b=dotenv.parse(fs.readFileSync(backendFile)),m=dotenv.parse(fs.readFileSync(mailerFile));
const token=b.MAILER_SERVICE_TOKEN||m.MAILER_SERVICE_TOKEN||crypto.randomBytes(32).toString('hex');
if(b.MAILER_SERVICE_TOKEN&&m.MAILER_SERVICE_TOKEN&&b.MAILER_SERVICE_TOKEN!==m.MAILER_SERVICE_TOKEN) throw Error('Existing tokens conflict; refusing to overwrite.');
function missing(file,parsed,values) {
 let text=fs.readFileSync(file,'utf8');
 for(const [key,value]of Object.entries(values)) if(!parsed[key]) {
   text=text.replace(new RegExp('^'+key+'=.*(?:\\r?\\n|$)','gm'),'');
   text+='\n'+key+'='+value+'\n';
 }
 fs.writeFileSync(file,text);
}
missing(backendFile,b,{RECOVERY_ENABLED:'false',RECOVERY_OTP_HMAC_KEY:crypto.randomBytes(32).toString('hex'),MAILER_SERVICE_URL:'http://127.0.0.1:4187',MAILER_SERVICE_TOKEN:token});
missing(mailerFile,m,{MAILER_SERVICE_TOKEN:token});
const bb=dotenv.parse(fs.readFileSync(backendFile)),mm=dotenv.parse(fs.readFileSync(mailerFile));
console.log(JSON.stringify({backendRecoveryEnabled:bb.RECOVERY_ENABLED,otpHmacFormat:/^[a-f0-9]{64}$/i.test(bb.RECOVERY_OTP_HMAC_KEY),mailerUrlIsLoopback:bb.MAILER_SERVICE_URL==='http://127.0.0.1:4187',tokensMatch:bb.MAILER_SERVICE_TOKEN===mm.MAILER_SERVICE_TOKEN,smtpFieldsPresent:['SMTP_HOST','SMTP_PORT','SMTP_USERNAME','SMTP_PASSWORD','SMTP_ENCRYPTION','SMTP_FROM_EMAIL'].every(k=>!!mm[k]),officialSender:mm.SMTP_FROM_NAME==='Smart Queuing System'}));
