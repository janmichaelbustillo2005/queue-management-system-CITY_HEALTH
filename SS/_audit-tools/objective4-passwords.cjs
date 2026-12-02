const fs=require('fs'),crypto=require('crypto');const {session}=require('./objective4-session.cjs');
const strong=()=> 'Synthetic-'+crypto.randomBytes(18).toString('base64url');
(async()=>{
 const evidence={environment:'Isolated PGlite only; synthetic accounts only',at:new Date().toISOString()};
 const doctor=await session('doctor');
 try{
  const {page,base,capture}=doctor;const accountFile=doctor.privateDir+'/accounts.local.json';const accounts=JSON.parse(fs.readFileSync(accountFile));
  await doctor.login('admin1',accounts.admin1);await page.goto(base+'/change-password',{waitUntil:'domcontentloaded'});
  const next=strong();await page.getByLabel('Current Password',{exact:true}).fill(accounts.admin1);await page.getByLabel('New Password',{exact:true}).fill(next);await page.getByLabel('Confirm New Password',{exact:true}).fill(next);
  if(await page.locator('input[type=password]').count()!==3||await page.getByText('This field is required.',{exact:true}).count())throw Error('Change form not clean and masked');
  await capture('03_Password_Management/Change_Password_Completed_Form.png','Completed Change Password form with all passwords masked and validation satisfied.',{role:'Doctor 1 (synthetic admin1)',replaces:'03_Password_Management/02_Doctor_Change_Password.png; 03_Password_Management/04_Password_Validation.png'});
  const response=page.waitForResponse(r=>r.url().endsWith('/auth/password/change'));
  await page.getByRole('button',{name:'Save Password',exact:true}).click();const result=await(await response).json();if(!result.success)throw Error('Actual password change failed');
  accounts.admin1=next;fs.writeFileSync(accountFile,JSON.stringify(accounts));
  await page.getByRole('status').filter({hasText:'Password changed successfully.'}).waitFor();
  await capture('03_Password_Management/Successful_Password_Change.png','Actual successful password change notification after updating the synthetic doctor account.',{role:'Doctor 1 (synthetic admin1)'});
  evidence.change={success:result.success,requiresPasswordChange:result.user.must_change_password===true};
 }finally{await doctor.close()}
 const admin=await session('superadmin');
 try{
  const {page,base,capture}=admin;const accountFile=admin.privateDir+'/accounts.local.json';const accounts=JSON.parse(fs.readFileSync(accountFile));
  await admin.login('superadmin',accounts.superadmin);await page.goto(base+'/?section=staff',{waitUntil:'domcontentloaded'});
  const row=page.getByRole('row').filter({has:page.getByRole('cell',{name:'admin2',exact:true})});await row.getByRole('button',{name:/Reset Password/i}).click();
  await page.getByRole('heading',{name:'Reset Staff Password',exact:true}).waitFor();await page.getByLabel('Confirm your Super Admin password',{exact:true}).fill(accounts.superadmin);
  if(await page.getByText('This field is required.',{exact:true}).count())throw Error('Reset form has validation errors');
  await capture('04_Superadmin_Password_Reset/Reset_Staff_Password_Completed_Form.png','Completed Superadmin password confirmation for the synthetic Doctor 2 account.',{role:'Superadmin (synthetic)',replaces:'04_Superadmin_Password_Reset/02_Reset_Confirmation.png'});
  const response=page.waitForResponse(r=>r.url().endsWith('/users/admin2/reset-password'));
  await page.getByRole('button',{name:'Confirm Reset',exact:true}).click();const result=await(await response).json();if(!result.success||!result.temporary_password)throw Error('Actual staff reset failed');
  const temporary=result.temporary_password;fs.writeFileSync(admin.privateDir+'/temporary.local.json',JSON.stringify({admin2:temporary}));
  await page.getByRole('heading',{name:'Temporary Password Created',exact:true}).waitFor();
  await capture('04_Superadmin_Password_Reset/Successful_Staff_Password_Reset.png','Actual administrative reset success for synthetic Doctor 2; generated temporary password redacted.',{role:'Superadmin (synthetic)',mask:[page.locator('#temporary-password')]});
  evidence.adminReset={success:result.success,temporaryPasswordReturned:true,target:'synthetic admin2'};
  await page.getByRole('button',{name:'Close',exact:true}).last().click();
  await page.getByRole('button',{name:/^Account:/}).click();await page.getByRole('button',{name:'Sign Out',exact:true}).click();await page.waitForURL('**/login');
  await admin.login('admin2',temporary);await page.waitForURL('**/change-password');await page.getByRole('heading',{name:'Set a New Password',exact:true}).waitFor();
  await capture('04_Superadmin_Password_Reset/Forced_Password_Change_At_Sign_In.png','Mandatory password change automatically displayed after signing in with the reset temporary password.',{role:'Doctor 2 (synthetic admin2)',status:'Actual temporary-password sign-in redirected to mandatory form; initial required-field validation is existing application behavior.'});
  const next=strong();await page.getByLabel('New Password',{exact:true}).fill(next);await page.getByLabel('Confirm New Password',{exact:true}).fill(next);
  if(await page.locator('input[type=password]').count()!==2||await page.getByText('This field is required.',{exact:true}).count())throw Error('Forced form not complete and masked');
  await capture('04_Superadmin_Password_Reset/Forced_Password_Change_Completed_Form.png','Completed mandatory password change form with matching masked passwords.',{role:'Doctor 2 (synthetic admin2)'});
  const completion=page.waitForResponse(r=>r.url().endsWith('/auth/password/complete'));await page.getByRole('button',{name:'Save Password',exact:true}).click();const completed=await(await completion).json();if(!completed.success||completed.user.must_change_password)throw Error('Forced completion failed');
  accounts.admin2=next;fs.writeFileSync(accountFile,JSON.stringify(accounts));
  await page.waitForURL('**/admin2');await page.getByRole('heading',{name:'Doctor 2 Queue',exact:true}).first().waitFor();
  await page.getByText('My Queue Management',{exact:true}).waitFor();
  await capture('04_Superadmin_Password_Reset/Dashboard_After_Forced_Password_Change.png','Doctor 2 dashboard reached after the actual mandatory password change; the application provides no separate success notification.',{role:'Doctor 2 (synthetic admin2)'});
  evidence.forced={success:completed.success,mustChangePassword:completed.user.must_change_password,dashboard:page.url(),successNotificationAvailable:false};
 }finally{await admin.close();fs.writeFileSync(admin.root+'/SS/10_Testing_Results/objective4-password-verification.json',JSON.stringify(evidence,null,2));}
})().catch(e=>{console.error(e.message);process.exitCode=1});
