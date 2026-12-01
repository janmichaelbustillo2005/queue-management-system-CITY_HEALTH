<?php
declare(strict_types=1);

namespace QueueMail;

final class EmailTemplate
{
    public const SYSTEM_NAME = 'Smart Queuing System';
    public const ORGANIZATION = 'Cabadbaran City Health Office and Family Planning Center';
    public const LOGO_CID = 'cho-system-logo';

    /** Presentation only: the existing recovery SQL enforces the five-minute lifetime. */
    public static function render(string $template, array $data): array
    {
        [$subject, $title, $paragraphs, $reminder] = match ($template) {
            'password-reset-code' => [
                'Password Reset Verification Code', 'Password Reset Request',
                ['Hello,', 'We received a request to reset your Smart Queuing System account password.',
                    'Please use the verification code below to continue with your password recovery.'],
                'If you did not request a password reset, please ignore this email. Your account password will remain unchanged.',
            ],
            'email-verification' => [
                'Email Verification Code', 'Verify Your Email Address',
                ['Hello,', 'You have requested to register or update the email address associated with your Smart Queuing System account.',
                    'Please use the verification code below to verify your email address.'],
                'If you did not request to register or update your email address, please ignore this email.',
            ],
            'password-reset-success' => [
                'Password Reset Successful', 'Password Reset Successful',
                ['Hello,', 'Your Smart Queuing System account password has been reset successfully.',
                    'All previous sessions have been signed out.'],
                'If you did not reset your password, contact the system administrator immediately.',
            ],
            'recovery-email-updated' => [
                'Recovery Email Updated', 'Recovery Email Updated',
                ['Hello,', 'The recovery email address associated with your Smart Queuing System account has been updated.'],
                'If you did not update your recovery email address, contact the system administrator immediately.',
            ],
            default => throw new \InvalidArgumentException('Unsupported message template.'),
        };
        $hasCode = in_array($template, ['password-reset-code', 'email-verification'], true);
        $code = null;
        if ($hasCode) {
            $code = $data['code'] ?? null;
            if (!is_string($code) || !preg_match('/^[0-9]{6}$/D', $code)) {
                throw new \InvalidArgumentException('Invalid verification code.');
            }
        }
        $expiration = 'This verification code will expire in five minutes and can only be used once.';
        $security = 'Never share your verification code with anyone, including system administrators.';
        $automated = 'This is an automatically generated email. Please do not reply.';
        $copyright = "\u{00A9} " . date('Y') . ' ' . self::SYSTEM_NAME;
        $escape = static fn(string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $paragraph = static fn(string $value): string => '<p style="margin:0 0 16px;font-size:16px;line-height:1.6">' . $escape($value) . '</p>';
        $body = implode('', array_map($paragraph, $paragraphs));
        if ($hasCode) {
            // Keep the six digits together as selectable text, never an image or six separate cells.
            $body .= '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr>'
                . '<td align="center" bgcolor="#eaf4ed" style="padding:22px 8px;border-radius:8px;color:#0b3d2e">'
                . '<p style="margin:0 0 8px;font-size:13px;line-height:1.5">Verification code</p>'
                . '<p style="margin:0;font-family:Consolas,monospace;font-size:32px;line-height:1.4;font-weight:bold;letter-spacing:5px;white-space:nowrap">'
                . $escape($code) . '</p></td></tr></table>' . $paragraph($expiration) . $paragraph($security);
        }
        $body .= $paragraph($reminder);
        $html = '<!doctype html><html lang="en"><head><meta charset="UTF-8">'
            . '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $escape($title) . '</title></head>'
            . '<body style="margin:0;padding:0;background-color:#f6f8f7;color:#1f2937;font-family:Arial,Helvetica,sans-serif">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f6f8f7"><tr><td align="center" style="padding:24px 12px">'
            . '<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:600px">'
            . '<tr><td align="center" bgcolor="#0b3d2e" style="padding:28px 20px;color:#ffffff">'
            . '<img src="cid:' . self::LOGO_CID . '" width="72" height="72" alt="' . $escape(self::ORGANIZATION . ' official logo') . '" style="display:block;margin:0 auto 16px;width:72px;height:72px;border:0">'
            . '<p style="margin:0 0 8px;font-size:24px;line-height:1.3;font-weight:bold">' . $escape(self::SYSTEM_NAME) . '</p>'
            . '<p style="margin:0;font-size:14px;line-height:1.6">' . $escape(self::ORGANIZATION) . '</p></td></tr>'
            . '<tr><td style="padding:28px 24px 12px"><h1 style="margin:0 0 24px;color:#0b3d2e;font-size:22px;line-height:1.4">'
            . $escape($title) . '</h1>' . $body . '</td></tr>'
            . '<tr><td align="center" bgcolor="#eaf4ed" style="padding:24px;color:#5f6b64;font-size:12px;line-height:1.6">'
            . '<p style="margin:0 0 4px;font-weight:bold;color:#0b3d2e">' . $escape(self::SYSTEM_NAME) . '</p>'
            . '<p style="margin:0 0 16px">' . $escape(self::ORGANIZATION) . '</p>'
            . '<p style="margin:0 0 8px">' . $escape($automated) . '</p><p style="margin:0">' . $escape($copyright) . '</p>'
            . '</td></tr></table><!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>';
        $textParts = [self::SYSTEM_NAME, self::ORGANIZATION, $title, ...$paragraphs];
        if ($hasCode) array_push($textParts, 'Verification code: ' . $code, $expiration, $security);
        array_push($textParts, $reminder, self::SYSTEM_NAME, self::ORGANIZATION, $automated, $copyright);
        return ['subject' => $subject . ' | ' . self::SYSTEM_NAME, 'html' => $html, 'text' => implode("\n\n", $textParts)];
    }
}
