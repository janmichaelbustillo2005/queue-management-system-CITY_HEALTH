const fs = require('fs'), p = require('path');
const ss = p.resolve(__dirname, '..'), out = p.join(ss, '10_Testing_Results');
const captures = JSON.parse(fs.readFileSync(p.join(__dirname, 'captures.json')));
const skips = JSON.parse(fs.readFileSync(p.join(out, 'skipped-units.json')));
const blockedNames = JSON.parse(fs.readFileSync(p.join(__dirname, 'phase22-unexecuted-tests.json')));
const declarations = JSON.parse(fs.readFileSync(p.join(out, 'unexecuted-static-inventory.json')));
const clean = v => String(v).replace(/\|/g, '/').replace(/[\r\n]+/g, ' ');
const date = t => new Intl.DateTimeFormat('en-GB', {timeZone:'Asia/Manila', dateStyle:'long', timeStyle:'medium',hour12:false}).format(new Date(t)) + ' PHT (UTC+08:00)';
const expected = {
 '01_E5_Waiting_Time':['01_Frontdesk_Waiting_Time','02_Doctor_Waiting_Time','03_Waiting_Time_Bonus_1','04_Waiting_Time_Bonus_2'],
 '02_E5_Priority_Visibility':['01_Frontdesk_Priority_Label','02_Doctor_Priority_Label','03_Patient_Management_Priority','04_Superadmin_Priority_Label','05_Public_Display_Priority','06_Printed_Ticket_Priority','07_Digital_Pass_Priority'],
 '03_Password_Management':['01_Frontdesk_Change_Password','02_Doctor_Change_Password','03_Superadmin_Change_Password','04_Password_Validation','05_Password_Change_Success'],
 '04_Superadmin_Password_Reset':['01_Staff_Management_Reset_Action','02_Reset_Confirmation','03_Reset_Success','04_Mandatory_Password_Change','05_Password_Reset_Audit_Log'],
 '05_Forgot_Password':['01_Login_Forgot_Password','02_Recovery_Email_Form','03_OTP_Verification','04_Reset_Password_Form','05_Password_Reset_Success'],
 '06_Profile_Email':['01_Frontdesk_Email_Profile','02_Doctor_Email_Profile','03_Superadmin_Email_Profile','04_Email_Verification_Status'],
 '07_OTP_Email':['01_Official_System_OTP_Email'],
 '08_Doctor_Analytics':['01_Analytics_Overview','02_Summary_Cards','03_Analytics_Graphs','04_Analytics_Filters','05_Unserved_Patient_Records'],
 '09_Superadmin_Unserved_Patients':['01_Unserved_View','02_Unserved_Summary','03_Unserved_Records_Table','04_Unserved_Filters']
};
const missing = Object.entries(expected).flatMap(([dir,names])=>names.map(n=>dir+'/'+n+'.png')).filter(f=>!captures.some(c=>c.file===f));
function reason(f) {
 if(f.includes('Bonus_2')) return 'The existing fixture fixes waiting visits at 15 minutes (+1). No +2 visit exists. The user declined additional synthetic data. +2 logic passed automated checks, but no screenshot was fabricated.';
 if(f.startsWith('03_')) return 'No successful real password write was performed. PM1 objects/columns are missing from configured Supabase; the existing browser fixture does not implement credential writes. Service-double tests are separate evidence.';
 if(f.startsWith('04_')) return f.includes('Audit_Log') ? 'PM1 audit table is unavailable through Supabase and no reset-audit viewer was found. No reset was submitted.' : 'No reset was submitted and the approved existing fixture has no mandatory-password account/state. PM1 schema is missing. No success screen was forced.';
 if(f.startsWith('05_')) return 'The fixture has no real recovery RPC/mail workflow. The request endpoint also omits the challenge ID needed by the next step, and the frontend has no resend control. No OTP or later success state was invented.';
 if(f.startsWith('07_')) return 'No authorized test inbox was supplied; backend recovery settings and shared mailer token are absent. No message was sent/received. Offline MIME tests do not prove receipt.';
 if(f.startsWith('08_')) return 'The page opens, but the existing fixture cannot supply its real report payload and displays Doctor Analytics data is unavailable. The existing persisted demo backend/database is not running. No statistics or graphs were fabricated.';
 return 'The Unserved controls open, but the fixture returns an unexpected report response and the page shows Results unavailable. No running persisted isolated outcome fixture was available. No patient records were changed.';
}
const captions = {
 '01_E5_Waiting_Time/01_Frontdesk_Waiting_Time.png':'Front Desk Patient Management Showing the Current Waiting Time Adjustment Label.',
 '01_E5_Waiting_Time/02_Doctor_Waiting_Time.png':'Doctor Queue Showing the Current Waiting Time Adjustment Label.',
 '01_E5_Waiting_Time/03_Waiting_Time_Bonus_1.png':'Doctor Queue Showing the Waiting Time Bonus of One Priority Point.',
 '02_E5_Priority_Visibility/01_Frontdesk_Priority_Label.png':'Front Desk Priority and Regular Patient Indicators in the Existing Queue Table.',
 '02_E5_Priority_Visibility/02_Doctor_Priority_Label.png':'Doctor Queue Showing Priority Classifications and Original Numerical Scores.',
 '02_E5_Priority_Visibility/03_Patient_Management_Priority.png':'Patient Management Showing Priority Badges and the Observed Column Layout.',
 '02_E5_Priority_Visibility/04_Superadmin_Priority_Label.png':'Superadmin Queue Management Showing Priority Indicators and Numerical Scores.',
 '02_E5_Priority_Visibility/05_Public_Display_Priority.png':'Public Live Queue Display Showing a General Priority Indicator in the Assigned Doctor Panel.',
 '02_E5_Priority_Visibility/06_Printed_Ticket_Priority.png':'Thermal Queue Ticket Print Preview Showing the Priority Indicator.',
 '02_E5_Priority_Visibility/07_Digital_Pass_Priority.png':'Digital Queue Pass Showing the Red Priority Indicator.',
 '03_Password_Management/01_Frontdesk_Change_Password.png':'Change Password Form for the Front Desk Account.',
 '03_Password_Management/02_Doctor_Change_Password.png':'Change Password Form for the Doctor Account.',
 '03_Password_Management/03_Superadmin_Change_Password.png':'Change Password Form for the Superadmin Account.',
 '03_Password_Management/04_Password_Validation.png':'Change Password Form Showing Required Field Validation.',
 '04_Superadmin_Password_Reset/01_Staff_Management_Reset_Action.png':'Staff Management Showing Administrative Password Reset Actions.',
 '04_Superadmin_Password_Reset/02_Reset_Confirmation.png':'Administrative Password Reset Confirmation Requiring the Superadmin Password.',
 '05_Forgot_Password/01_Login_Forgot_Password.png':'Login Interface Providing Access to Password Recovery.',
 '05_Forgot_Password/02_Recovery_Email_Form.png':'Password Recovery Interface Requesting the Registered Email Address.',
 '06_Profile_Email/01_Frontdesk_Email_Profile.png':'Front Desk Profile Showing the Editable Recovery Email Field.',
 '06_Profile_Email/02_Doctor_Email_Profile.png':'Doctor Profile Showing the Editable Recovery Email Field.',
 '06_Profile_Email/03_Superadmin_Email_Profile.png':'Superadmin Profile Showing the Editable Recovery Email Field.',
 '06_Profile_Email/04_Email_Verification_Status.png':'Profile Interface Showing the Initial Recovery Email Registration Status.'
};
let inventory = `# Screenshot inventory — revision 18 audit

Audit date: 2 December 2026, Asia/Manila. **${captures.length} of 40 requested screenshots captured; ${missing.length} unavailable.**

## Evidence conditions

All selected figures are actual localhost captures of the current working-tree frontend. The pre-existing priority-visibility fixture supplies eight synthetic visits and five synthetic staff identities. Its API and authentication are mocked. Components/context/lib/pages/public/styles in the frontend snapshot are byte-identical to the source. Only harness paths, port and build settings differ. No application implementation or database records were changed. The fixture clock is fixed at startup; its timestamps are demonstration times, not historical pilot observations.

Most captures use a 1920 × 1080 viewport. Native tooltip and print captures use the actual desktop/window size recorded below. Their JPEG capture pixels were encoded as PNG without cropping, resizing, redaction or retouching. No real passwords, OTPs, access tokens or patient information were captured. No received email was fabricated.

Verification below concerns visible UI state only. Profile “No Email Registered” is an initial presentation under a mocked response, not verified persisted status. Validation images show required fields, not successful credential changes. Current Waiting Time wording differs from the request; the Front Desk layout defect is preserved. Front Desk queue and Patient Management filenames refer to the existing same route, not separate invented interfaces. Captions deliberately have no final manuscript figure numbers.

## Captured files and captions

`;
for(const c of [...captures].sort((a,b)=>a.file.localeCompare(b.file))) {
 const group=c.file.slice(0,2), section=['01','02'].includes(group)?'Chapter 4; E5 continuation; Supporting Documents':'Chapter 4; Supporting Documents';
 inventory+=`### ${c.file}

- Feature: ${captions[c.file]}
- Account role: ${c.role}.
- Actual URL: \`${c.url}\`.
- Capture time recorded: ${date(c.capturedAt)}.
- Requirement demonstrated / what it proves: ${c.proves}
- Manuscript sections: ${section}.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: ${c.masking}.
- Verification status: ${c.status}.
- Viewport / capture: ${c.viewport}.
- Suggested caption: **${captions[c.file]}**

`;
}
inventory+='## Requested images not captured\n\n| Expected filename | Exact reason |\n|---|---|\n'+missing.map(f=>'| `'+f+'` | '+reason(f)+' |').join('\n')+'\n\n## Diagnostic captures excluded from figures\n\n`10_Testing_Results/render-diagnostics/` preserves initial incomplete-style captures, a style-loaded inspection and an overview capture that did not demonstrate the queue. They are diagnostic evidence, excluded from the 22 selected figure count. Native time records include tool/save latency; normal page captures record the screenshot operation time. No screenshot was overwritten.\n';
fs.writeFileSync(p.join(ss,'SCREENSHOT_INVENTORY.md'),inventory);
let ex=`# Test exceptions and unexecuted checks

Audit date: 2 December 2026 (PHT). Source/test/dependency states below existed before this audit. Original details are in backend-detailed-tap.txt.

## Failed runner units

| File | Test/unit | Sanitized error | Affected functionality | Pre-existing | Corrective action |
|---|---|---|---|---|---|
| backend/test/phase22-install-verification.test.js | Module/file load at SQL read, line 19 | ENOENT: backend/scripts/20261010-phase2-consultation-lifecycle.sql | Phase 2.1/2.2 fingerprints and migration installation/rollback | Yes; absent in HEAD and at initial inspection | Restore intended reviewed SQL and dependencies; rerun without changing expectations |
| backend/test/simulation-experiments.test.js | the experiments rank with the production WPS-A function, which matches the PostgreSQL call functions | ENOENT: backend/scripts/20261029-wps-a-call-aging.sql | SQL versus JavaScript WPS-A equivalence | Yes; absent in HEAD and at initial inspection | Restore intended service/shared WPS-A scripts and rerun |

## Every emitted skip

There are **53 skipped suite containers plus one skipped individual test**. Child tests of skipped callbacks were not enumerated. These containers are not additional executed cases within the 846-test denominator. A skipped unit has no assertion error because its assertions did not execute.

| File | Test/suite name | Unit | Reason / error | Affected functionality | Pre-existing | Recommended action |
|---|---|---|---|---|---|---|
`;
for(const s of skips) ex+='| '+clean(s.file)+' | '+clean(s.name)+' | '+s.type+' | '+clean(s.reason)+'; no assertions executed | '+clean(p.basename(s.file).replace(/\.test\.js$/,''))+' | Yes: runtime/config unavailable before audit | '+(s.reason.includes('PGlite')?'Provide an approved isolated PGlite package and required reviewed SQL.':'Provide the guarded disposable loopback PostgreSQL 17+ cluster, module and required reviewed SQL.')+' Rerun this file; never point it at production. |\n';
ex+='\n## Six tests prevented by module-load failure\n\nThese bodies never ran because the Phase 2.2 module read missing SQL before registration. They are not six additional runner failures.\n\n| File | Test | Reason | Pre-existing | Action |\n|---|---|---|---|---|\n'+blockedNames.map(n=>'| backend/test/phase22-install-verification.test.js | '+clean(n)+' | ENOENT before registration | Yes | Restore reviewed SQL and isolated runtime, then rerun |').join('\n');
ex+='\n\n## Static declarations in files containing skipped suites\n\nThis source inventory is **not a runtime count**. It contains '+declarations.length+' distinct extracted declarations. Template expressions remain expressions; loops/nested groups prevent claiming a precise runtime child count. A skipped suite in the same file is listed as context; the emitted skip table above governs measured counts.\n\n| File | Declared name/template | Skipped suite in file | Not-run reason | Pre-existing | Action |\n|---|---|---|---|---|---|\n'+declarations.map(t=>'| '+clean(t.file)+' | '+clean(t.name)+' | '+clean(t.blockedBy)+' | '+clean(t.reason)+' | Yes | Restore isolated runtime and reviewed SQL; rerun without production access |').join('\n');
ex+='\n\n## Required acceptance cases without dedicated executable coverage\n\n| Requested check | File | Reason/error | Affected functionality | Pre-existing | Action |\n|---|---|---|---|---|---|\n'+['OTP generation/hashed storage','OTP incorrect-code verification','OTP five-minute expiry and attempt limit','OTP resend cooldown/send limit','OTP and reset-grant reuse prevention','Verified-email association/duplicate prevention/persistence after relogin','Authenticated mailer HTTP integration and SMTP submission/receipt','Recovery password reset and rejection of all previous sessions','PM1 real database password writes and audit insertion'].map(n=>'| '+n+' | No dedicated ER1/real-database PM1 acceptance file found | Not executed: required schema/runtime/inbox unavailable | Account recovery/password acceptance | Yes | Approve suitable implementation/testing work; provide an isolated fixture and authorized inbox as applicable |').join('\n')+'\n';
fs.writeFileSync(p.join(out,'TEST_EXCEPTIONS.md'),ex);
fs.writeFileSync(p.join(out,'audit-totals.json'),JSON.stringify({date:'2026-12-02',timezone:'Asia/Manila',majorRequirements:13,verifiedLocal:3,implementedIncomplete:2,partial:3,blocked:5,notImplementedMajor:0,notTestedMajor:0,requestedScreenshots:40,capturedScreenshots:captures.length,unavailableScreenshots:missing.length,frontend:{tests:597,passed:597,failed:0,skipped:0},backend:{tests:846,passed:843,failed:2,skippedTests:1,skippedSuiteContainers:53,knownLoadBlockedTests:6,unregisteredChildrenOfSkippedSuites:'not enumerated'},mailerOfflineAssertions:144,pythonVoiceTests:27},null,2));
console.log({captures:captures.length,missing:missing.length,skippedSuites:skips.filter(s=>s.type==='suite').length});
