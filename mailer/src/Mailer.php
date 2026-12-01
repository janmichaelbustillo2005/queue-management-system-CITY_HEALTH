<?php
declare(strict_types=1);

namespace QueueMail;

require_once __DIR__ . '/Environment.php';
Environment::load(dirname(__DIR__) . '/.env');

require_once (getenv('MAILER_PHPMailer_PATH') ?: dirname(__DIR__, 2) . '/PHPMAILER') . '/Exception.php';
require_once (getenv('MAILER_PHPMailer_PATH') ?: dirname(__DIR__, 2) . '/PHPMAILER') . '/PHPMailer.php';
require_once (getenv('MAILER_PHPMailer_PATH') ?: dirname(__DIR__, 2) . '/PHPMAILER') . '/SMTP.php';

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;

require_once __DIR__ . '/EmailTemplate.php';

final class Mailer
{
    public function send(string $template, string $recipient, array $data): void
    {
        $this->createMessage($template, $recipient, $data)->send();
    }

    /** Build the delivery message without opening an SMTP connection. */
    public function createMessage(string $template, string $recipient, array $data): PHPMailer
    {
        $content = EmailTemplate::render($template, $data);
        if (!filter_var($recipient, FILTER_VALIDATE_EMAIL)) {
            throw new \InvalidArgumentException('Invalid recipient.');
        }
        $fromName = trim(getenv('SMTP_FROM_NAME') ?: EmailTemplate::SYSTEM_NAME);
        if ($fromName !== EmailTemplate::SYSTEM_NAME) {
            throw new \RuntimeException('SMTP_FROM_NAME must be Smart Queuing System.');
        }
        $mail = new PHPMailer(true);
        $mail->isSMTP();
        $mail->SMTPDebug = SMTP::DEBUG_OFF;
        $mail->Host = $this->required('SMTP_HOST');
        $mail->Port = (int)$this->required('SMTP_PORT');
        $mail->SMTPAuth = true;
        $mail->Username = $this->required('SMTP_USERNAME');
        $mail->Password = $this->required('SMTP_PASSWORD');
        $encryption = strtolower($this->required('SMTP_ENCRYPTION'));
        $mail->SMTPSecure = match ($encryption) {
            'starttls' => PHPMailer::ENCRYPTION_STARTTLS,
            'smtps' => PHPMailer::ENCRYPTION_SMTPS,
            default => throw new \RuntimeException('Unsupported SMTP encryption.'),
        };
        $mail->CharSet = PHPMailer::CHARSET_UTF8;
        $mail->setFrom($this->required('SMTP_FROM_EMAIL'), $fromName);
        $mail->addAddress($recipient);
        $mail->Subject = $content['subject'];
        $mail->isHTML(true);
        $mail->Body = $content['html'];
        $mail->AltBody = $content['text'];
        $mail->addEmbeddedImage(
            dirname(__DIR__) . '/assets/cho_logo-transparent.png',
            EmailTemplate::LOGO_CID,
            'cho-logo.png',
            PHPMailer::ENCODING_BASE64,
            'image/png'
        );
        return $mail;
    }

    private function required(string $name): string
    {
        $value = getenv($name);
        if (!is_string($value) || trim($value) === '') throw new \RuntimeException('SMTP service is not configured.');
        return trim($value);
    }
}
