<?php
declare(strict_types=1);

require dirname(__DIR__) . '/src/EmailTemplate.php';

use QueueMail\EmailTemplate;

if (PHP_SAPI !== 'cli' || $argc !== 2) {
    fwrite(STDERR, "Usage: php mailer/test/preview.php <output-directory>\n");
    exit(1);
}
$directory = $argv[1];
if (!is_dir($directory) && !mkdir($directory, 0775, true)) exit(1);
copy(dirname(__DIR__) . '/assets/cho_logo-transparent.png', $directory . '/cho-logo.png');
$code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
foreach (['password-reset-code', 'email-verification', 'password-reset-success', 'recovery-email-updated'] as $template) {
    $content = EmailTemplate::render($template, ['code' => $code]);
    // Local preview only. Actual messages always use the CID-embedded logo.
    $html = str_replace('cid:' . EmailTemplate::LOGO_CID, 'cho-logo.png', $content['html']);
    if (file_put_contents($directory . '/' . $template . '.html', $html) === false) exit(1);
}
echo "Created four local HTML previews. No email was sent; preview codes are not recovery challenges.\n";
