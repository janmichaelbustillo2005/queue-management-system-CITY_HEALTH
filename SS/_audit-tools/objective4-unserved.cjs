const fs=require('fs');const {session}=require('./objective4-session.cjs');
(async()=>{const s=await session('superadmin');const {page,capture,base}=s;try{
 const a=JSON.parse(fs.readFileSync(s.privateDir+'/accounts.local.json'));await s.login('superadmin',a.superadmin);
 await page.goto(base+'/records?category=patients',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Unserved Patients',exact:true}).click();await page.getByLabel('Registration date',{exact:true}).fill('2026-12-01');
 const response=page.waitForResponse(r=>r.url().includes('/records/patients/unserved?')&&r.url().includes('date=2026-12-01'));
 await page.getByRole('button',{name:'Apply filters',exact:true}).click();const data=await(await response).json();
 fs.writeFileSync(s.root+'/SS/10_Testing_Results/objective4-unserved-report.json',JSON.stringify(data,null,2));
 await page.getByRole('cell',{name:'SYNTHETIC D1 Day1 Visit5',exact:true}).waitFor();
 const alerts=(await page.getByRole('alert').allTextContents()).filter(v=>v.trim());if(alerts.length)throw Error(alerts.join(' | '));
 console.log('UNSERVED',JSON.stringify({totals:data.totals,rows:data.rows.length,classifications:[...new Set(data.rows.map(r=>r.classification_label))]}));
 await capture('09_Superadmin_Unserved_Patients/Unserved_View.png','Superadmin Unserved view showing retained outcomes for synthetic visits registered on 1 December 2026.',{fullPage:true});
 await capture('09_Superadmin_Unserved_Patients/Unserved_Summary_Cards.png','Daily summary of registered, completed, unserved, incomplete, and undetermined synthetic visits.');
 await page.getByRole('table',{name:'Unserved Patients',exact:true}).scrollIntoViewIfNeeded();
 await capture('09_Superadmin_Unserved_Patients/Unserved_Records_Table.png','Synthetic historical unserved records classified as Not Called and Not Confirmed under the existing rules.');
 await page.getByRole('region',{name:'Unserved patient filters'}).scrollIntoViewIfNeeded().catch(()=>page.evaluate(()=>window.scrollTo(0,0)));
 await capture('09_Superadmin_Unserved_Patients/Unserved_Filters.png','Registration date, outcome, service, assigned doctor, current status, and search filters.');
 }catch(e){console.log('BODY',await page.locator('body').innerText());throw e}finally{await s.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
