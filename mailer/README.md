# Branded recovery emails

The Node recovery service calls the authenticated PHP `/send` endpoint. PHPMailer
uses the configured SMTP account and a shared HTML/plain-text template. The existing
official logo is embedded as an inline PNG; its copy in `assets/` must remain
byte-identical to `frontend/public/cho_logo-transparent.png`.

## Sender configuration

For local development, fill in the ignored `mailer/.env` file using `.env.example`
as the reference. Both the HTTP endpoint and CLI delivery test now load this file
automatically, regardless of the current working directory. Values already set in
the PHP process environment take precedence, including explicitly empty values.
Quoted values are read literally; no shell execution or variable interpolation occurs.
Do not put credentials in `.env.example` or chat.

For hosting, inject the variables through the provider's secure environment settings.
For a Docker mailer, an ignored, securely populated `mailer/.env` can be passed with
`docker run --env-file mailer/.env -p 4187:4187 <mailer-image>`.

The local example uses Gmail host/port defaults; these do not establish an account
or permission to send. Confirm the existing provider and fill `SMTP_USERNAME`,
`SMTP_PASSWORD`, and `SMTP_FROM_EMAIL` with its authorized settings. Adjust the host,
port, and encryption if the existing provider uses different values.

Use `mailer/public` as the web document root. The mailer `.htaccess` also blocks
`.env` files when this repository is served through XAMPP/Apache with overrides
enabled; other web servers must enforce the public document root themselves.
The `.env` file stays excluded from Git and the Docker image.

- `SMTP_FROM_EMAIL`: retain the authenticated account address or a sending alias
  already verified by the configured provider. No new account or alias is created.
- `SMTP_FROM_NAME="Smart Queuing System"`: this is the only accepted display name.
  When absent or empty, the official name is used. A different configured name is
  rejected rather than sending under a personal identity.
- Retain the existing `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`,
  and `SMTP_ENCRYPTION` (`starttls` or `smtps`). Do not commit credentials.
- Keep `MAILER_SERVICE_TOKEN` private and match the backend's value. The backend
  also needs `MAILER_SERVICE_URL` and its existing recovery configuration.

The repository's Render blueprint currently defines only the Node backend, not a
mailer service. This change does not provision hosting, alter a provider, or deploy.
Build the mailer Dockerfile from the repository root so the existing PHPMailer
library and logo are included: `docker build -f mailer/Dockerfile -t queue-mailer .`.

An authorized sender address and provider settings must be confirmed before live
testing. No custom sender domain is available in the inspected configuration, so
SPF, DKIM, and DMARC have not been checked. If a custom domain is selected later,
review its authentication records using that provider's instructions. Inbox or
spam placement is not guaranteed. A recipient's saved contacts may affect the
display name shown by their email client even when the From header is correct.

## Templates and behavior

| Template | Subject |
| --- | --- |
| `password-reset-code` | Password Reset Verification Code \| Smart Queuing System |
| `email-verification` | Email Verification Code \| Smart Queuing System |
| `password-reset-success` | Password Reset Successful \| Smart Queuing System |
| `recovery-email-updated` | Recovery Email Updated \| Smart Queuing System |

Both OTP templates accept only an actual six-digit string, preserving leading zeros.
The five-minute wording matches issuance in
`backend/scripts/20261201-er1-email-recovery.sql`; the mailer does not generate,
store, validate, expire, or consume application OTPs. If the backend lifetime changes,
update the wording and its regression check together.

Notification templates are available, but the inspected backend has no delivery
calls for password-reset-success or recovery-email-updated. Their triggers remain
separate work. No routes, SQL, password policy, sessions, or account interfaces were
changed. The pre-existing Forgot Password challenge-ID response mismatch is also
outside this branding change and still needs separate resolution before an
end-to-end recovery acceptance test can pass.

## Verification

Run with PHP 8.2 or later (on XAMPP, use `C:/xampp/php/php.exe` if PHP is not on PATH):

```powershell
php mailer/test/branding-test.php
php mailer/test/environment-test.php
php mailer/test/preview.php output/mail-branding-preview
```

Offline checks compose the actual PHPMailer MIME without contacting SMTP. They
cover sender headers, subjects, plain text, leading zeros, inline logo bytes,
invalid inputs, and TLS settings. Previews substitute a relative logo URL solely
for local viewing. Delivered messages retain the embedded CID image.

After configuring SMTP securely, send four tests only to an authorized inbox:

```powershell
php mailer/test/send-test.php <authorized-test-inbox>
```

This command sends all four templates. It generates a disposable six-digit display
code, creates no database challenge, and prints no code or credentials. Test codes
cannot be used to reset an account. SMTP submission does not establish receipt.
Check actual received messages in desktop and mobile mail clients, including Gmail
and Outlook where available: sender address/name, exact subjects, logo, organization,
all six code digits, spacing, plain-text part, and provider authentication results.
Use a separately authorized application test account to verify real OTP issuance,
verification, resend, expiration, and reset after existing workflow issues are resolved.

No actual inbox receipt or end-to-end recovery success should be reported until
those checks are performed.
