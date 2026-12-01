<?php
declare(strict_types=1);

require dirname(__DIR__) . '/src/Mailer.php';

use QueueMail\EmailTemplate;
use QueueMail\Mailer;
use PHPMailer\PHPMailer\PHPMailer;

$checks = 0;
function check(bool $condition, string $message): void
{
    global $checks;
    if (!$condition) throw new RuntimeException($message);
    $checks++;
}
function rejects(callable $operation, string $message): void
{
    try { $operation(); } catch (InvalidArgumentException | RuntimeException $error) {
        check(true, $message);
        return;
    }
    check(false, $message);
}

// Isolated offline values: preSend() composes MIME and never connects to SMTP.
foreach ([
    'SMTP_HOST' => 'smtp.example.invalid', 'SMTP_PORT' => '587',
    'SMTP_USERNAME' => 'authorized@example.invalid', 'SMTP_PASSWORD' => 'offline-test-secret',
    'SMTP_ENCRYPTION' => 'starttls', 'SMTP_FROM_EMAIL' => 'authorized@example.invalid',
    'SMTP_FROM_NAME' => EmailTemplate::SYSTEM_NAME,
] as $name => $value) putenv($name . '=' . $value);

$templates = [
    'password-reset-code' => 'Password Reset Verification Code | Smart Queuing System',
    'email-verification' => 'Email Verification Code | Smart Queuing System',
    'password-reset-success' => 'Password Reset Successful | Smart Queuing System',
    'recovery-email-updated' => 'Recovery Email Updated | Smart Queuing System',
];
$mailer = new Mailer();
$logo = file_get_contents(dirname(__DIR__) . '/assets/cho_logo-transparent.png');
check($logo === file_get_contents(dirname(__DIR__, 2) . '/frontend/public/cho_logo-transparent.png'), 'Official logo must remain byte-identical.');
foreach ($templates as $template => $subject) {
    $mail = $mailer->createMessage($template, 'recipient@example.invalid', ['code' => '000123']);
    check($mail->Subject === $subject, 'Purpose-specific subject must match.');
    check($mail->FromName === 'Smart Queuing System', 'Official sender name required.');
    check($mail->From === 'authorized@example.invalid', 'Configured sender address must be retained.');
    check($mail->SMTPAuth && $mail->SMTPSecure === PHPMailer::ENCRYPTION_STARTTLS, 'Authenticated TLS must remain enabled.');
    check($mail->SMTPDebug === 0 && $mail->SMTPOptions === [], 'No debug output or certificate-verification overrides.');
    check($mail->CharSet === 'utf-8', 'UTF-8 must be enabled.');
    check(str_contains($mail->Body, EmailTemplate::ORGANIZATION), 'HTML organization missing.');
    check(str_contains($mail->AltBody, EmailTemplate::ORGANIZATION), 'Plain-text organization missing.');
    check(str_contains($mail->Body, '#0b3d2e'), 'Existing dark green branding required.');
    check(str_contains($mail->Body, 'cid:' . EmailTemplate::LOGO_CID), 'HTML must reference inline logo.');
    check(str_contains($mail->AltBody, "\u{00A9} " . date('Y') . ' Smart Queuing System'), 'Dynamic copyright year required.');
    check(str_contains($mail->Body, 'This is an automatically generated email. Please do not reply.'), 'Automated footer required.');
    check(!preg_match('/<script|file:|C:\\\\|\/srv\/mailer/i', $mail->Body), 'Email must not contain scripts or local paths.');
    check(!preg_match('/<[^>]+>/', $mail->AltBody), 'Plain text must not contain HTML.');
    if (in_array($template, ['password-reset-code', 'email-verification'], true)) {
        check(str_contains($mail->Body, '>000123</p>'), 'HTML code must preserve all six digits together.');
        check(str_contains($mail->AltBody, "Verification code: 000123\n\n"), 'Plain-text code must preserve leading zeros.');
        check(str_contains($mail->AltBody, 'expire in five minutes and can only be used once.'), 'Lifetime and single use must be stated.');
        check(str_contains($mail->Body, 'including system administrators.'), 'OTP security reminder required.');
    } else {
        check(!str_contains($mail->Body, '000123') && !str_contains($mail->AltBody, '000123'), 'Notifications must not include a code.');
        check(!str_contains($mail->Body, 'password will remain unchanged'), 'Success notifications must not use password-reset-request wording.');
    }
    if ($template === 'email-verification') {
        check(!preg_match('/password|reset/i', $mail->Body . $mail->AltBody), 'Email verification must not use password-reset wording.');
    }
    check($mail->preSend(), 'MIME composition must succeed.');
    $mime = $mail->getSentMIMEMessage();
    check(str_contains($mime, 'From: Smart Queuing System <authorized@example.invalid>'), 'Wire header must carry official sender identity.');
    check(str_contains($mime, 'Subject: ' . $subject), 'Wire subject must match.');
    check(str_contains($mime, 'multipart/alternative') && str_contains($mime, 'text/plain; charset=utf-8') && str_contains($mime, 'text/html; charset=utf-8'), 'MIME must contain HTML and plain text.');
    check(str_contains($mime, 'Content-ID: <' . EmailTemplate::LOGO_CID . '>') && str_contains($mime, 'Content-Disposition: inline;'), 'Logo must be embedded inline.');
    check((bool)preg_match('/Content-Transfer-Encoding: base64\r?\nContent-ID: <cho-system-logo>\r?\nContent-Disposition: inline;[^\r\n]*\r?\n\r?\n([A-Za-z0-9+\/=\r\n]+)\r?\n--/', $mime, $imagePart), 'Embedded logo MIME part must be readable.');
    check(base64_decode($imagePart[1], true) === $logo, 'Delivered logo bytes must match official asset.');
    check(!str_contains($mime, 'offline-test-secret'), 'Credentials must never appear in MIME.');
}
foreach ([null, 123456, '', '12345', '1234567', "123456\n", '<svg/>', '１２３４５６'] as $invalidCode) {
    rejects(fn() => EmailTemplate::render('password-reset-code', ['code' => $invalidCode]), 'Invalid or injectable OTP must be rejected.');
    rejects(fn() => EmailTemplate::render('email-verification', ['code' => $invalidCode]), 'Invalid verification OTP must be rejected.');
}
rejects(fn() => EmailTemplate::render('<script>alert(1)</script>', []), 'Unknown template must be rejected.');
rejects(fn() => $mailer->createMessage('password-reset-code', "recipient@example.invalid\r\nBcc: other@example.invalid", ['code' => '123456']), 'Header injection in recipient must be rejected.');
putenv('SMTP_FROM_NAME');
check($mailer->createMessage('email-verification', 'recipient@example.invalid', ['code' => '000000'])->FromName === EmailTemplate::SYSTEM_NAME, 'Missing sender name must use official default.');
putenv('SMTP_FROM_NAME=Personal Account Owner');
rejects(fn() => $mailer->createMessage('password-reset-success', 'recipient@example.invalid', []), 'Personal sender configuration must be rejected.');
putenv('SMTP_FROM_NAME=' . EmailTemplate::SYSTEM_NAME);
putenv('SMTP_ENCRYPTION=smtps');
check($mailer->createMessage('password-reset-success', 'recipient@example.invalid', [])->SMTPSecure === PHPMailer::ENCRYPTION_SMTPS, 'Existing SMTPS configuration must remain supported.');
putenv('SMTP_ENCRYPTION=none');
rejects(fn() => $mailer->createMessage('password-reset-success', 'recipient@example.invalid', []), 'Unencrypted SMTP must remain rejected.');
putenv('SMTP_ENCRYPTION=starttls');
putenv('SMTP_FROM_EMAIL');
rejects(fn() => $mailer->createMessage('password-reset-success', 'recipient@example.invalid', []), 'Missing sender address must not be invented.');

$sql = file_get_contents(dirname(__DIR__, 2) . '/backend/scripts/20261201-er1-email-recovery.sql');
check((bool)preg_match('/SET otp_hash=p_otp_hash,expires_at=now\(\)\+interval \'5 minutes\'/', $sql), 'Email expiration must match backend issuance lifetime.');
echo 'PASS: ' . $checks . " offline branding and MIME checks. No email was sent.\n";
