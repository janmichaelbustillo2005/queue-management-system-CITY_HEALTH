# Follow-on screenshot status — 3 December 2026 (Asia/Manila)

## Additional verification attempt — 3 December 2026

No new screenshots were captured. The supplied hosted URL returned HTTP 200 but redirected to Vercel Login/SSO, and the local browser automation host was unavailable. Existing priority before/fixed images remain the only current captures; responsive priority, password management, staff reset, forced change, recovery/received OTP, populated analytics, and populated Unserved evidence remain outstanding. The controlled inbox address was supplied, but no message was sent or received.


## Git and capture status - 3 December 2026

Approved implementation/evidence commit 05906ca6305d97e985ea5aaad7720cbe310aeafe is pushed to origin/main; a fresh fetch verified the remote hash. No new screenshots were captured in this follow-on. The existing Priority_Status_Column_Before.png and Priority_Status_Column_Fixed.png remain the latest captures. The requested password/recovery, populated analytics/Unserved, received-email, and responsive screenshots remain outstanding because no authorized live accounts/inbox or populated isolated browser environment was available. Actual hosting deployment remains unverified.

No new screenshots were captured during the isolated database follow-on. The two Priority before/fixed images listed below remain the latest captures and show only the local mocked synthetic fixture. PGlite Doctor Analytics SQL tests passed, but no persistent demo service/browser was available to capture the populated interface. No responsive Priority, successful password/recovery, OTP email, analytics, or Unserved interface capture was produced. Do not present SQL test output as a screenshot or as proof of live UI behavior.

The repository identifies Render for the backend and Vercel for the frontend but contains no exact hosted URLs. The configured local frontend API URL and mailer URL are loopback; neither indicates a hosted endpoint. No hosted application screenshot was captured.

---

# Screenshot inventory — revision 18 audit

## Fresh additions — 3 December 2026 (Asia/Manila)

| File | Evidence | Environment / limitation | Suggested manuscript caption |
|---|---|---|---|
| `02_E5_Priority_Visibility/Priority_Status_Column_Before.png` | Actual rendered Front Desk Patient Management page before the current width correction; shows the narrow Priority header crowding. | Existing isolated synthetic fixture, eight in-memory synthetic queue rows; old frontend source snapshot; no database or real patient data. Browser capture is 1071×810. | Front Desk Patient Management showing the earlier crowded Priority column. |
| `02_E5_Priority_Visibility/Priority_Status_Column_Fixed.png` | Actual rendered current-source page after the width correction; Priority label/badge and Status remain in distinct cells. | Same isolated synthetic fixture; mocked API/auth; current source; browser capture is 1536×816. | Front Desk Patient Management after separating Priority and Status columns. |

No responsive capture was saved. The computer-use session detected manual input and showed the IDE as the active window, so further browser interaction stopped. These captures establish a local visual comparison only; they do not establish hosted or database-backed behavior. No password, OTP, token, SMTP credential, or real patient data appears.

The count and statements below describe the earlier 2 December inventory and are retained as historical notes, not as the current fresh-capture total.

Approved follow-up source changes were made 2 December 2026. Existing captures were preserved; no new captures were taken because the authenticated application backend and isolated local demo database were unavailable. The existing screenshots do not demonstrate the follow-up behavior. See [IMPLEMENTATION_AUDIT.md](IMPLEMENTATION_AUDIT.md) and [test-summary.md](10_Testing_Results/test-summary.md) for verified source and suite results.

The approved Front Desk Priority width change has no new screenshot: the localhost frontend's configured API is unavailable and the existing browser fixture mocks application data. Password recovery still lacks verified database/email delivery. Existing captures are retained without relabeling them as evidence of these changes. No new screenshot was captured during this run.

Audit date: 2 December 2026, Asia/Manila. **22 of 40 requested screenshots captured; 18 unavailable.**

## Evidence conditions

All selected figures are actual localhost captures of the current working-tree frontend. The pre-existing priority-visibility fixture supplies eight synthetic visits and five synthetic staff identities. Its API and authentication are mocked. Components/context/lib/pages/public/styles in the frontend snapshot are byte-identical to the source. Only harness paths, port and build settings differ. No application implementation or database records were changed. The fixture clock is fixed at startup; its timestamps are demonstration times, not historical pilot observations.

Most captures use a 1920 × 1080 viewport. Native tooltip and print captures use the actual desktop/window size recorded below. Their JPEG capture pixels were encoded as PNG without cropping, resizing, redaction or retouching. No real passwords, OTPs, access tokens or patient information were captured. No received email was fabricated.

Verification below concerns visible UI state only. Profile “No Email Registered” is an initial presentation under a mocked response, not verified persisted status. Validation images show required fields, not successful credential changes. Current Waiting Time wording differs from the request; the Front Desk layout defect is preserved. Front Desk queue and Patient Management filenames refer to the existing same route, not separate invented interfaces. Captions deliberately have no final manuscript figure numbers.

## Captured files and captions

### 01_E5_Waiting_Time/01_Frontdesk_Waiting_Time.png

- Feature: Front Desk Patient Management Showing the Current Waiting Time Adjustment Label.
- Account role: Front Desk.
- Actual URL: `http://127.0.0.1:3318/patient-management`.
- Capture time recorded: 2 December 2026 at 15:38:03 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Actual Waiting Time Adjustment Active header; differs from required Waiting Time on.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Front Desk Patient Management Showing the Current Waiting Time Adjustment Label.**

### 01_E5_Waiting_Time/02_Doctor_Waiting_Time.png

- Feature: Doctor Queue Showing the Current Waiting Time Adjustment Label.
- Account role: Doctor 1.
- Actual URL: `http://127.0.0.1:3318/admin1`.
- Capture time recorded: 2 December 2026 at 15:38:08 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Actual shared Waiting Time Adjustment Active header on Doctor 1 queue.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Doctor Queue Showing the Current Waiting Time Adjustment Label.**

### 01_E5_Waiting_Time/03_Waiting_Time_Bonus_1.png

- Feature: Doctor Queue Showing the Waiting Time Bonus of One Priority Point.
- Account role: Doctor 1.
- Actual URL: `http://127.0.0.1:3318/admin1`.
- Capture time recorded: 2 December 2026 at 15:45:00 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Actual native Waiting Time Bonus +1 tooltip, with 7 + 1 = 8, visible over the existing doctor queue.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; native JPEG capture encoded as PNG without resizing or retouching.
- Verification status: Native tooltip verified; existing mocked API fixture; no database claim.
- Viewport / capture: Native desktop capture 1530 x 864; distinct from 1920 x 1080 page captures.
- Suggested caption: **Doctor Queue Showing the Waiting Time Bonus of One Priority Point.**

### 02_E5_Priority_Visibility/01_Frontdesk_Priority_Label.png

- Feature: Front Desk Priority and Regular Patient Indicators in the Existing Queue Table.
- Account role: Front Desk.
- Actual URL: `http://127.0.0.1:3318/patient-management`.
- Capture time recorded: 2 December 2026 at 15:40:00 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Front Desk uses Patient Management; classified/regular rows and score presentation at actual viewport.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Front Desk Priority and Regular Patient Indicators in the Existing Queue Table.**

### 02_E5_Priority_Visibility/02_Doctor_Priority_Label.png

- Feature: Doctor Queue Showing Priority Classifications and Original Numerical Scores.
- Account role: Doctor 1.
- Actual URL: `http://127.0.0.1:3318/admin1`.
- Capture time recorded: 2 December 2026 at 15:38:08 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Classified and regular patients with original numeric scores; shared doctor component.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Doctor Queue Showing Priority Classifications and Original Numerical Scores.**

### 02_E5_Priority_Visibility/03_Patient_Management_Priority.png

- Feature: Patient Management Showing Priority Badges and the Observed Column Layout.
- Account role: Front Desk.
- Actual URL: `http://127.0.0.1:3318/patient-management`.
- Capture time recorded: 2 December 2026 at 15:38:03 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Priority and regular rows; bold original numeric scores in separate Priority column.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Patient Management Showing Priority Badges and the Observed Column Layout.**

### 02_E5_Priority_Visibility/04_Superadmin_Priority_Label.png

- Feature: Superadmin Queue Management Showing Priority Indicators and Numerical Scores.
- Account role: Superadmin.
- Actual URL: `http://127.0.0.1:3318/?section=queue`.
- Capture time recorded: 2 December 2026 at 15:39:28 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Actual Queue Management section, bold PRIORITY/SCORE badges and original scores.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Superadmin Queue Management Showing Priority Indicators and Numerical Scores.**

### 02_E5_Priority_Visibility/05_Public_Display_Priority.png

- Feature: Public Live Queue Display Showing a General Priority Indicator in the Assigned Doctor Panel.
- Account role: Public.
- Actual URL: `http://127.0.0.1:3318/queue-display`.
- Capture time recorded: 2 December 2026 at 15:38:17 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Doctor 1 PRIORITY and Doctor 2 regular ticket, no names/classifications/scores displayed.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Public Live Queue Display Showing a General Priority Indicator in the Assigned Doctor Panel.**

### 02_E5_Priority_Visibility/06_Printed_Ticket_Priority.png

- Feature: Thermal Queue Ticket Print Preview Showing the Priority Indicator.
- Account role: Front Desk.
- Actual URL: `about:blank (application-generated Queue Ticket GP-201 popup from http://127.0.0.1:3318/patient-management)`.
- Capture time recorded: 2 December 2026 at 15:46:20 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Actual Chrome thermal-ticket print preview with PRIORITY beneath GP-201; existing monochrome printer preview displays it in grayscale. No physical print submitted.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; native JPEG encoded as PNG without retouching or resizing.
- Verification status: Native print preview verified; no physical print claim.
- Viewport / capture: Native print window capture 1523 x 810.
- Suggested caption: **Thermal Queue Ticket Print Preview Showing the Priority Indicator.**

### 02_E5_Priority_Visibility/07_Digital_Pass_Priority.png

- Feature: Digital Queue Pass Showing the Red Priority Indicator.
- Account role: Front Desk.
- Actual URL: `http://127.0.0.1:3318/patient-management`.
- Capture time recorded: 2 December 2026 at 15:38:05 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Digital pass fetched through original fixture ticket route, red PRIORITY indicator.
- Manuscript sections: Chapter 4; E5 continuation; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Digital Queue Pass Showing the Red Priority Indicator.**

### 03_Password_Management/01_Frontdesk_Change_Password.png

- Feature: Change Password Form for the Front Desk Account.
- Account role: Front Desk.
- Actual URL: `http://127.0.0.1:3318/change-password`.
- Capture time recorded: 2 December 2026 at 15:38:12 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Real blank Change Password form for existing synthetic Front Desk identity.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Change Password Form for the Front Desk Account.**

### 03_Password_Management/02_Doctor_Change_Password.png

- Feature: Change Password Form for the Doctor Account.
- Account role: Doctor 1.
- Actual URL: `http://127.0.0.1:3318/change-password`.
- Capture time recorded: 2 December 2026 at 15:38:09 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Real blank Change Password form; required-field messages. No password change performed.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Change Password Form for the Doctor Account.**

### 03_Password_Management/03_Superadmin_Change_Password.png

- Feature: Change Password Form for the Superadmin Account.
- Account role: Superadmin.
- Actual URL: `http://127.0.0.1:3318/change-password`.
- Capture time recorded: 2 December 2026 at 15:38:15 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Real blank Change Password form for synthetic Superadmin identity.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Change Password Form for the Superadmin Account.**

### 03_Password_Management/04_Password_Validation.png

- Feature: Change Password Form Showing Required Field Validation.
- Account role: Doctor 1.
- Actual URL: `http://127.0.0.1:3318/change-password`.
- Capture time recorded: 2 December 2026 at 15:38:09 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Required field messages and disabled Save Password for blank input.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Change Password Form Showing Required Field Validation.**

### 04_Superadmin_Password_Reset/01_Staff_Management_Reset_Action.png

- Feature: Staff Management Showing Administrative Password Reset Actions.
- Account role: Superadmin.
- Actual URL: `http://127.0.0.1:3318/?section=staff`.
- Capture time recorded: 2 December 2026 at 15:39:28 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Existing synthetic staff account rows with Reset Password actions.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Staff Management Showing Administrative Password Reset Actions.**

### 04_Superadmin_Password_Reset/02_Reset_Confirmation.png

- Feature: Administrative Password Reset Confirmation Requiring the Superadmin Password.
- Account role: Superadmin.
- Actual URL: `http://127.0.0.1:3318/?section=staff`.
- Capture time recorded: 2 December 2026 at 15:39:29 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Real reset confirmation dialog with blank Super Admin password confirmation; reset not submitted.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Administrative Password Reset Confirmation Requiring the Superadmin Password.**

### 05_Forgot_Password/01_Login_Forgot_Password.png

- Feature: Login Interface Providing Access to Password Recovery.
- Account role: Unauthenticated.
- Actual URL: `http://127.0.0.1:3318/login`.
- Capture time recorded: 2 December 2026 at 15:38:20 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Real login page with Forgot Password link.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Login Interface Providing Access to Password Recovery.**

### 05_Forgot_Password/02_Recovery_Email_Form.png

- Feature: Password Recovery Interface Requesting the Registered Email Address.
- Account role: Unauthenticated.
- Actual URL: `http://127.0.0.1:3318/forgot-password`.
- Capture time recorded: 2 December 2026 at 15:38:21 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Real recovery email entry form only; no OTP request submitted.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic accounts/patients, fields empty.
- Verification status: UI verified against existing mocked API fixture; no end-to-end authentication claim.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Password Recovery Interface Requesting the Registered Email Address.**

### 06_Profile_Email/01_Frontdesk_Email_Profile.png

- Feature: Front Desk Profile Showing the Editable Recovery Email Field.
- Account role: Front Desk.
- Actual URL: `http://127.0.0.1:3318/patient-management`.
- Capture time recorded: 2 December 2026 at 15:39:57 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Editable profile email field and initial No Email Registered status; mocked API does not verify persistence.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Front Desk Profile Showing the Editable Recovery Email Field.**

### 06_Profile_Email/02_Doctor_Email_Profile.png

- Feature: Doctor Profile Showing the Editable Recovery Email Field.
- Account role: Doctor 1.
- Actual URL: `http://127.0.0.1:3318/admin1`.
- Capture time recorded: 2 December 2026 at 15:39:59 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Editable profile email field and initial No Email Registered status; mocked API does not verify persistence.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Doctor Profile Showing the Editable Recovery Email Field.**

### 06_Profile_Email/03_Superadmin_Email_Profile.png

- Feature: Superadmin Profile Showing the Editable Recovery Email Field.
- Account role: Superadmin.
- Actual URL: `http://127.0.0.1:3318/`.
- Capture time recorded: 2 December 2026 at 15:39:56 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Editable profile email field and initial No Email Registered status; mocked API does not verify persistence.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Superadmin Profile Showing the Editable Recovery Email Field.**

### 06_Profile_Email/04_Email_Verification_Status.png

- Feature: Profile Interface Showing the Initial Recovery Email Registration Status.
- Account role: Doctor 1.
- Actual URL: `http://127.0.0.1:3318/admin1`.
- Capture time recorded: 2 December 2026 at 15:39:59 PHT (UTC+08:00).
- Requirement demonstrated / what it proves: Initial No Email Registered presentation only, no verification performed.
- Manuscript sections: Chapter 4; Supporting Documents.
- Synthetic data: yes, existing demonstration fixture only.
- Masking / format handling: None; synthetic identities, no passwords or codes entered.
- Verification status: UI evidence from existing mocked API fixture only.
- Viewport / capture: 1920 x 1080.
- Suggested caption: **Profile Interface Showing the Initial Recovery Email Registration Status.**

## Requested images not captured

| Expected filename | Exact reason |
|---|---|
| `01_E5_Waiting_Time/04_Waiting_Time_Bonus_2.png` | The existing fixture fixes waiting visits at 15 minutes (+1). No +2 visit exists. The user declined additional synthetic data. +2 logic passed automated checks, but no screenshot was fabricated. |
| `03_Password_Management/05_Password_Change_Success.png` | No successful real password write was performed. PM1 objects/columns are missing from configured Supabase; the existing browser fixture does not implement credential writes. Service-double tests are separate evidence. |
| `04_Superadmin_Password_Reset/03_Reset_Success.png` | No reset was submitted and the approved existing fixture has no mandatory-password account/state. PM1 schema is missing. No success screen was forced. |
| `04_Superadmin_Password_Reset/04_Mandatory_Password_Change.png` | No reset was submitted and the approved existing fixture has no mandatory-password account/state. PM1 schema is missing. No success screen was forced. |
| `04_Superadmin_Password_Reset/05_Password_Reset_Audit_Log.png` | PM1 audit table is unavailable through Supabase and no reset-audit viewer was found. No reset was submitted. |
| `05_Forgot_Password/03_OTP_Verification.png` | The fixture has no real recovery RPC/mail workflow. The request endpoint also omits the challenge ID needed by the next step, and the frontend has no resend control. No OTP or later success state was invented. |
| `05_Forgot_Password/04_Reset_Password_Form.png` | The fixture has no real recovery RPC/mail workflow. The request endpoint also omits the challenge ID needed by the next step, and the frontend has no resend control. No OTP or later success state was invented. |
| `05_Forgot_Password/05_Password_Reset_Success.png` | The fixture has no real recovery RPC/mail workflow. The request endpoint also omits the challenge ID needed by the next step, and the frontend has no resend control. No OTP or later success state was invented. |
| `07_OTP_Email/01_Official_System_OTP_Email.png` | No authorized test inbox was supplied; backend recovery settings and shared mailer token are absent. No message was sent/received. Offline MIME tests do not prove receipt. |
| `08_Doctor_Analytics/01_Analytics_Overview.png` | The page opens, but the existing fixture cannot supply its real report payload and displays Doctor Analytics data is unavailable. The existing persisted demo backend/database is not running. No statistics or graphs were fabricated. |
| `08_Doctor_Analytics/02_Summary_Cards.png` | The page opens, but the existing fixture cannot supply its real report payload and displays Doctor Analytics data is unavailable. The existing persisted demo backend/database is not running. No statistics or graphs were fabricated. |
| `08_Doctor_Analytics/03_Analytics_Graphs.png` | The page opens, but the existing fixture cannot supply its real report payload and displays Doctor Analytics data is unavailable. The existing persisted demo backend/database is not running. No statistics or graphs were fabricated. |
| `08_Doctor_Analytics/04_Analytics_Filters.png` | The page opens, but the existing fixture cannot supply its real report payload and displays Doctor Analytics data is unavailable. The existing persisted demo backend/database is not running. No statistics or graphs were fabricated. |
| `08_Doctor_Analytics/05_Unserved_Patient_Records.png` | The page opens, but the existing fixture cannot supply its real report payload and displays Doctor Analytics data is unavailable. The existing persisted demo backend/database is not running. No statistics or graphs were fabricated. |
| `09_Superadmin_Unserved_Patients/01_Unserved_View.png` | The Unserved controls open, but the fixture returns an unexpected report response and the page shows Results unavailable. No running persisted isolated outcome fixture was available. No patient records were changed. |
| `09_Superadmin_Unserved_Patients/02_Unserved_Summary.png` | The Unserved controls open, but the fixture returns an unexpected report response and the page shows Results unavailable. No running persisted isolated outcome fixture was available. No patient records were changed. |
| `09_Superadmin_Unserved_Patients/03_Unserved_Records_Table.png` | The Unserved controls open, but the fixture returns an unexpected report response and the page shows Results unavailable. No running persisted isolated outcome fixture was available. No patient records were changed. |
| `09_Superadmin_Unserved_Patients/04_Unserved_Filters.png` | The Unserved controls open, but the fixture returns an unexpected report response and the page shows Results unavailable. No running persisted isolated outcome fixture was available. No patient records were changed. |

## Diagnostic captures excluded from figures

`10_Testing_Results/render-diagnostics/` preserves initial incomplete-style captures, a style-loaded inspection and an overview capture that did not demonstrate the queue. They are diagnostic evidence, excluded from the 22 selected figure count. Native time records include tool/save latency; normal page captures record the screenshot operation time. No screenshot was overwritten.
