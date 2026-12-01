<?php
declare(strict_types=1);

require dirname(__DIR__) . '/src/Mailer.php';

use QueueMail\Mailer;

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) !== '/send') {
    http_response_code(404); echo json_encode(['error' => 'Not found']); exit;
}
$settings = getenv('MAILER_SERVICE_TOKEN');
$provided = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
if (!$settings || !hash_equals('Bearer ' . $settings, $provided)) {
    http_response_code(401); echo json_encode(['error' => 'Unauthorized']); exit;
}
$input = json_decode(file_get_contents('php://input'), true);
if (!is_array($input) || !filter_var($input['recipient'] ?? '', FILTER_VALIDATE_EMAIL)) {
    http_response_code(400); echo json_encode(['error' => 'Invalid request']); exit;
}
try {
    $mailer = new Mailer();
    $mailer->send((string)($input['template'] ?? ''), (string)$input['recipient'], $input);
    http_response_code(202); echo json_encode(['success' => true]);
} catch (Throwable $error) {
    error_log('[mailer] delivery failed');
    http_response_code(503); echo json_encode(['error' => 'Delivery temporarily unavailable']);
}
