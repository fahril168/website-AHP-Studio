<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

$pdo = get_pdo();
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    $formId = trim((string)($_GET['id'] ?? ''));
    $isPublic = ($_GET['public'] ?? '') === '1';

    if ($formId !== '') {
        $stmt = $pdo->prepare(
            'SELECT f.id, f.owner_id, f.title, f.form_json, f.updated_at, u.name AS owner_name
             FROM forms f
             INNER JOIN users u ON u.id = f.owner_id
             WHERE f.id = ?
             LIMIT 1'
        );
        $stmt->execute([$formId]);
        $row = $stmt->fetch();

        if (!$row) {
            json_response(['ok' => false, 'error' => 'Kuesioner tidak ditemukan.'], 404);
        }

        if (!$isPublic) {
            $user = require_auth($pdo);
            if ($user['role'] !== 'admin' && (int)$row['owner_id'] !== (int)$user['id']) {
                json_response(['ok' => false, 'error' => 'Anda tidak memiliki akses ke workspace kuesioner ini.'], 403);
            }
        }

        $form = json_decode($row['form_json'], true);
        json_response([
            'ok' => true,
            'form' => $form,
            'meta' => [
                'id' => $row['id'],
                'owner_id' => (int)$row['owner_id'],
                'owner_name' => $row['owner_name'],
                'updated_at' => $row['updated_at'],
            ],
        ]);
    }

    // List forms for current user (or all for admin)
    $user = require_auth($pdo);
    if ($user['role'] === 'admin') {
        $stmt = $pdo->query(
            'SELECT f.id, f.owner_id, f.title, f.form_json, f.updated_at, u.name AS owner_name
             FROM forms f
             INNER JOIN users u ON u.id = f.owner_id
             ORDER BY f.updated_at DESC'
        );
    } else {
        $stmt = $pdo->prepare(
            'SELECT f.id, f.owner_id, f.title, f.form_json, f.updated_at, u.name AS owner_name
             FROM forms f
             INNER JOIN users u ON u.id = f.owner_id
             WHERE f.owner_id = ?
             ORDER BY f.updated_at DESC'
        );
        $stmt->execute([(int)$user['id']]);
    }

    $items = [];
    foreach ($stmt->fetchAll() as $row) {
        $items[] = [
            'id' => $row['id'],
            'owner_id' => (int)$row['owner_id'],
            'owner_name' => $row['owner_name'],
            'title' => $row['title'],
            'updated_at' => $row['updated_at'],
            'form' => json_decode($row['form_json'], true),
        ];
    }

    json_response(['ok' => true, 'forms' => $items]);
}

if ($method === 'POST') {
    $user = require_auth($pdo);
    $body = get_json_body();
    $form = $body['form'] ?? $body;

    if (!is_array($form) || empty($form['id'])) {
        json_response(['ok' => false, 'error' => 'Payload kuesioner tidak valid (id wajib ada).'], 422);
    }

    $formId = trim((string)$form['id']);
    $title = trim((string)($form['title'] ?? 'Kuesioner Tanpa Judul'));
    $formJson = json_encode($form, JSON_UNESCAPED_UNICODE);

    $existing = $pdo->prepare('SELECT owner_id FROM forms WHERE id = ? LIMIT 1');
    $existing->execute([$formId]);
    $row = $existing->fetch();

    if ($row) {
        if ($user['role'] !== 'admin' && (int)$row['owner_id'] !== (int)$user['id']) {
            json_response(['ok' => false, 'error' => 'Hanya pembuat kuesioner atau admin yang dapat mengubah kuesioner ini.'], 403);
        }
        $update = $pdo->prepare('UPDATE forms SET title = ?, form_json = ? WHERE id = ?');
        $update->execute([$title, $formJson, $formId]);
    } else {
        $insert = $pdo->prepare('INSERT INTO forms (id, owner_id, title, form_json) VALUES (?, ?, ?, ?)');
        $insert->execute([$formId, (int)$user['id'], $title, $formJson]);
    }

    json_response(['ok' => true, 'id' => $formId]);
}

if ($method === 'DELETE') {
    $user = require_auth($pdo);
    $formId = trim((string)($_GET['id'] ?? ''));
    if ($formId === '') {
        json_response(['ok' => false, 'error' => 'Parameter id wajib diisi.'], 422);
    }

    $existing = $pdo->prepare('SELECT owner_id FROM forms WHERE id = ? LIMIT 1');
    $existing->execute([$formId]);
    $row = $existing->fetch();

    if (!$row) {
        json_response(['ok' => false, 'error' => 'Kuesioner tidak ditemukan.'], 404);
    }
    if ($user['role'] !== 'admin' && (int)$row['owner_id'] !== (int)$user['id']) {
        json_response(['ok' => false, 'error' => 'Anda tidak berhak menghapus kuesioner ini.'], 403);
    }

    $pdo->prepare('DELETE FROM forms WHERE id = ?')->execute([$formId]);
    json_response(['ok' => true]);
}

json_response(['ok' => false, 'error' => 'Method tidak didukung.'], 405);
