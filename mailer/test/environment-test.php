<?php
declare(strict_types=1);

require dirname(__DIR__) . '/src/Environment.php';

use QueueMail\Environment;

$checks = 0;
function check(bool $condition, string $message): void
{
    global $checks;
    if (!$condition) throw new RuntimeException($message);
    $checks++;
}
$keys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD', 'SMTP_FROM_NAME', 'SMTP_FROM_EMAIL', 'MAILER_SERVICE_TOKEN', 'UNRELATED_SETTING'];
$original = [];
foreach ($keys as $key) { $original[$key] = getenv($key); putenv($key); }
$path = tempnam(sys_get_temp_dir(), 'queue-mail-env-');
if ($path === false) throw new RuntimeException('Cannot create temporary configuration fixture.');
try {
    $fixture = <<<'ENV'
# local settings
SMTP_HOST = smtp.example.invalid
export SMTP_PORT=587 # transport port
SMTP_USERNAME=sender@example.invalid
SMTP_PASSWORD='literal # ; = ${HOME} $(command)'
SMTP_FROM_NAME="Smart Queuing System" # 'official' branding
SMTP_FROM_EMAIL="sender@example.invalid"
MAILER_SERVICE_TOKEN="literal-token=="
UNRELATED_SETTING=ignored
ENV;
    file_put_contents($path, "\xEF\xBB\xBF" . str_replace("\n", "\r\n", $fixture));
    putenv('SMTP_HOST=hosting.example.invalid');
    putenv('SMTP_FROM_EMAIL=');
    Environment::load($path);
    check(getenv('SMTP_HOST') === 'hosting.example.invalid', 'Hosting environment must take precedence.');
    check(getenv('SMTP_FROM_EMAIL') === '', 'Explicit empty hosting values must not be overridden.');
    check(getenv('SMTP_PORT') === '587', 'Unquoted values and inline comments must parse.');
    check(getenv('SMTP_USERNAME') === 'sender@example.invalid', 'Username must load without alteration.');
    check(getenv('SMTP_PASSWORD') === 'literal # ; = ${HOME} $(command)', 'Secrets must remain literal, without interpolation or execution.');
    check(getenv('SMTP_FROM_NAME') === 'Smart Queuing System', 'Quoted official sender name must load.');
    check(getenv('MAILER_SERVICE_TOKEN') === 'literal-token==', 'Service-token padding must be preserved.');
    check(getenv('UNRELATED_SETTING') === false, 'Unrelated settings must not enter the process environment.');
    Environment::load($path . '.absent');
    check(getenv('SMTP_HOST') === 'hosting.example.invalid', 'Missing local file must leave hosted configuration unchanged.');
    foreach (["SMTP_PASSWORD=\"unterminated", "SMTP_PASSWORD='secret' unexpected-tail", 'not an assignment'] as $invalid) {
        putenv('SMTP_PORT');
        file_put_contents($path, "SMTP_PORT=465\n" . $invalid);
        $rejected = false;
        try { Environment::load($path); } catch (RuntimeException $error) {
            $rejected = true;
            check(!str_contains($error->getMessage(), 'secret'), 'Configuration errors must not disclose values.');
        }
        check($rejected, 'Malformed configuration must be rejected.');
        check(getenv('SMTP_PORT') === false, 'Malformed file must not be partially applied.');
    }
    echo 'PASS: ' . $checks . " environment-loading checks. No email was sent.\n";
} finally {
    unlink($path);
    foreach ($original as $key => $value) putenv($value === false ? $key : $key . '=' . $value);
}
