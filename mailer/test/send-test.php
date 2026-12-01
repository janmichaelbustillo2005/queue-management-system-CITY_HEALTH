<?php
declare(strict_types=1);

require dirname(__DIR__) . '/src/Mailer.php';

use QueueMail\Mailer;

if (PHP_SAPI !== 'cli' || $argc !== 2 || !filter_var($argv[1], FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Usage: php mailer/test/send-test.php <authorized-test-inbox>\n");
    exit(1);
}
$missing = [];
foreach (['SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'SMTP_ENCRYPTION', 'SMTP_FROM_EMAIL'] as $name) {
    if (trim(getenv($name) ?: '') === '') $missing[] = $name;
}
if ($missing) {
    fwrite(STDERR, 'Configure these environment variables securely before testing: ' . implode(', ', $missing) . "\n");
    exit(1);
}
try {
    $mailer = new Mailer();
    $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $messages = [];
    foreach (['password-reset-code', 'email-verification', 'password-reset-success', 'recovery-email-updated'] as $template) {
        $messages[$template] = $mailer->createMessage($template, $argv[1], ['code' => $code]);
    }
    foreach ($messages as $template => $message) {
        $message->send();
        echo $template . ": submitted to SMTP. Inbox receipt remains unverified.\n";
    }
} catch (Throwable $error) {
    // Do not print provider diagnostics, credentials, recipients, or verification codes.
    fwrite(STDERR, "Test delivery failed. Check the secure SMTP configuration and provider access.\n");
    exit(1);
}
