<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

$pdo = get_pdo();
$method = $_SERVER['REQUEST_METHOD'];
$formId = trim((string)($_GET['form_id'] ?? ''));

if ($formId === '') {
    json_response(['ok' => false, 'error' => 'Parameter form_id wajib diisi.'], 422);
}

if ($method === 'GET') {
    $user = require_auth($pdo);
    $formStmt = $pdo->prepare('SELECT owner_id FROM forms WHERE id = ? LIMIT 1');
    $formStmt->execute([$formId]);
    $formRow = $formStmt->fetch();

    if (!$formRow) {
        json_response(['ok' => false, 'error' => 'Kuesioner tidak ditemukan.'], 404);
    }
    if ($user['role'] !== 'admin' && (int)$formRow['owner_id'] !== (int)$user['id']) {
        json_response(['ok' => false, 'error' => 'Anda tidak berhak melihat jawaban kuesioner ini.'], 403);
    }

    $stmt = $pdo->prepare('SELECT id, respondent_name, response_json, created_at FROM responses WHERE form_id = ? ORDER BY id DESC');
    $stmt->execute([$formId]);

    $rows = [];
    foreach ($stmt->fetchAll() as $r) {
        $rows[] = [
            'id' => (int)$r['id'],
            'respondent_name' => $r['respondent_name'],
            'created_at' => $r['created_at'],
            'data' => json_decode($r['response_json'], true),
        ];
    }

    json_response(['ok' => true, 'responses' => $rows]);
}

if ($method === 'POST') {
    // Public endpoint: respondents can submit answers without logging in
    $formStmt = $pdo->prepare('SELECT id FROM forms WHERE id = ? LIMIT 1');
    $formStmt->execute([$formId]);
    if (!$formStmt->fetch()) {
        json_response(['ok' => false, 'error' => 'Kuesioner tidak ditemukan.'], 404);
    }

    $body = get_json_body();
    $payload = $body['response'] ?? $body;
    $respondentName = trim((string)($payload['respondentName'] ?? $payload['nama'] ?? 'Responden'));

    $insert = $pdo->prepare('INSERT INTO responses (form_id, respondent_name, response_json) VALUES (?, ?, ?)');
    $insert->execute([$formId, $respondentName, json_encode($payload, JSON_UNESCAPED_UNICODE)]);

    json_response(['ok' => true, 'id' => (int)$pdo->lastInsertId()], 201);
}

json_response(['ok' => false, 'error' => 'Method tidak didukung.'], 405);
