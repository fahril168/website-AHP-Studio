 <?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

$pdo = get_pdo();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

if ($action === 'ping') {
    json_response(['ok' => true, 'service' => 'ahp-studio-php-api']);
}

if ($action === 'register' && $method === 'POST') {
    $body = get_json_body();
    $name = trim((string)($body['name'] ?? ''));
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');

    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        json_response([
            'ok' => false,
            'error' => 'Nama, email valid, dan password minimal 6 karakter wajib diisi.',
        ], 422);
    }

    $check = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
    $check->execute([$email]);
    if ($check->fetch()) {
        json_response(['ok' => false, 'error' => 'Email sudah terdaftar.'], 409);
    }

    $insert = $pdo->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, "user")');
    $insert->execute([$name, $email, password_hash($password, PASSWORD_DEFAULT)]);
    $userId = (int)$pdo->lastInsertId();

    $token = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))')
        ->execute([$token, $userId]);

    json_response([
        'ok' => true,
        'token' => $token,
        'user' => [
            'id' => $userId,
            'name' => $name,
            'email' => $email,
            'role' => 'user',
        ],
    ], 201);
}

if ($action === 'login' && $method === 'POST') {
    $body = get_json_body();
    $email = strtolower(trim((string)($body['email'] ?? '')));
    $password = (string)($body['password'] ?? '');

    $stmt = $pdo->prepare('SELECT id, name, email, password_hash, role FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        json_response(['ok' => false, 'error' => 'Email atau password salah.'], 401);
    }

    $token = bin2hex(random_bytes(32));
    $pdo->prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))')
        ->execute([$token, (int)$user['id']]);

    json_response([
        'ok' => true,
        'token' => $token,
        'user' => [
            'id' => (int)$user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
        ],
    ]);
}

if ($action === 'me' && $method === 'GET') {
    $user = require_auth($pdo);
    json_response(['ok' => true, 'user' => $user]);
}

if ($action === 'logout' && $method === 'POST') {
    $token = get_bearer_token();
    if ($token) {
        $pdo->prepare('DELETE FROM sessions WHERE token = ?')->execute([$token]);
    }
    json_response(['ok' => true]);
}

json_response(['ok' => false, 'error' => 'Endpoint auth tidak ditemukan.'], 404);
