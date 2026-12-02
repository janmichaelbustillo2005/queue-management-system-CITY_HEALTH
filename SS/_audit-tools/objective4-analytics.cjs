const fs=require('fs');const {session}=require('./objective4-session.cjs');
(async()=>{const s=await session('doctor');const {page,capture,base}=s;try{
 const a=JSON.parse(fs.readFileSync(s.privateDir+'/accounts.local.json'));
 await s.login('admin1',a.admin1);await page.goto(base+'/doctor-analytics');
 await page.getByRole('heading',{name:'Analytics',exact:true}).last().waitFor();
 await page.getByLabel('Date period',{exact:true}).selectOption('month');
 const response=page.waitForResponse(r=>r.url().includes('/doctor/analytics?')&&r.url().includes('period=month'));
 await page.getByRole('button',{name:'Apply',exact:true}).click();
 const data=await(await response).json();fs.writeFileSync(s.root+'/SS/10_Testing_Results/objective4-doctor-report.json',JSON.stringify(data,null,2));
 await page.locator('[aria-label="Analytics summary"][aria-busy="false"]').waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('canvas').length===6&&[...document.querySelectorAll('canvas')].every(c=>window.Chart?.getChart(c)));
 await page.evaluate(()=>{for(const c of document.querySelectorAll('canvas'))window.Chart.getChart(c)?.update('none')});
 const alerts=(await page.getByRole('alert').allTextContents()).filter(v=>v.trim());if(alerts.length)throw Error(alerts.join(' | '));
 console.log('METRICS',JSON.stringify(data.data.metrics));
 await page.evaluate(()=>window.scrollTo(0,0));
 await capture('08_Doctor_Analytics/Doctor_Analytics_Overview.png','Doctor Analytics displaying consultation metrics, six charts, filters, and unserved records from stored synthetic visits.',{fullPage:true});
 await capture('08_Doctor_Analytics/Analytics_Summary_Cards.png','Doctor consultation summary for the selected month using stored synthetic visits.');
 for(const [title,file]of [['Patient Consultation Trend','Consultation_Trend'],['Patient Visit Outcomes','Patient_Visit_Outcomes'],['Consultations by Healthcare Service','Consultations_By_Service'],['Average Waiting and Consultation Time Trend','Waiting_And_Consultation_Time'],['Patient Priority Distribution','Patient_Priority_Distribution'],['Patient Arrival by Hour','Patient_Arrival_By_Hour']]){
  await page.getByRole('article',{name:title,exact:true}).scrollIntoViewIfNeeded();await capture('08_Doctor_Analytics/'+file+'.png',title+' calculated from stored synthetic patient visits.');
 }
 await page.getByRole('heading',{name:'Unserved Patient Records',exact:true}).scrollIntoViewIfNeeded();
 await page.locator('[aria-label="Authorized patient records"][aria-busy="false"]').waitFor();
 console.log('RECORDS',await page.getByRole('region',{name:'Authorized patient records'}).innerText());
 await capture('08_Doctor_Analytics/Doctor_Unserved_Records.png','Doctor-specific unserved records classified from historical synthetic visits.');
 await page.evaluate(()=>window.scrollTo(0,0));await page.getByLabel('Date period',{exact:true}).selectOption('custom');
 await page.getByLabel('From Date',{exact:true}).fill('2026-11-29');await page.getByLabel('To Date',{exact:true}).fill('2026-12-02');
 await capture('08_Doctor_Analytics/Analytics_Filters.png','Available custom date, healthcare service, and priority classification filters.');
 }catch(e){console.log('BODY',await page.locator('body').innerText());await page.screenshot({path:s.privateDir+'/analytics-diagnostic.png'});throw e}finally{await s.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
