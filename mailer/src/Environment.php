<?php
declare(strict_types=1);

namespace QueueMail;

final class Environment
{
    private const KEYS = [
        'SMTP_HOST', 'SMTP_PORT', 'SMTP_USERNAME', 'SMTP_PASSWORD',
        'SMTP_ENCRYPTION', 'SMTP_FROM_EMAIL', 'SMTP_FROM_NAME',
        'MAILER_SERVICE_TOKEN', 'PORT',
    ];

    /** Load local settings as literal text; hosting environment values take precedence. */
    public static function load(string $path): void
    {
        if (!is_file($path)) return;
        $lines = @file($path, FILE_IGNORE_NEW_LINES);
        if ($lines === false) throw new \RuntimeException('Cannot read the local mailer configuration.');
        $settings = [];
        foreach ($lines as $number => $line) {
            if ($number === 0) $line = preg_replace('/^\xEF\xBB\xBF/', '', $line);
            $line = trim($line);
            if ($line === '' || str_starts_with($line, '#')) continue;
            if (!preg_match('/^(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/D', $line, $matches)) {
                throw new \RuntimeException('Invalid mailer configuration at line ' . ($number + 1) . '.');
            }
            $name = $matches[1];
            if (!in_array($name, self::KEYS, true)) continue;
            $value = trim($matches[2]);
            if (str_starts_with($value, '"') || str_starts_with($value, "'")) {
                $quote = $value[0];
                $end = strpos($value, $quote, 1);
                $tail = $end === false ? '' : trim(substr($value, $end + 1));
                if ($end === 0 || $end === false || ($tail !== '' && !str_starts_with($tail, '#'))) {
                    throw new \RuntimeException('Invalid mailer configuration at line ' . ($number + 1) . '.');
                }
                $value = substr($value, 1, $end - 1);
            } else {
                $value = rtrim(preg_replace('/\s+#.*$/', '', $value));
            }
            $settings[$name] = $value;
        }
        // Parse the entire file before applying anything. Never interpolate or execute values.
        foreach ($settings as $name => $value) {
            if (getenv($name) === false) putenv($name . '=' . $value);
        }
    }
}
