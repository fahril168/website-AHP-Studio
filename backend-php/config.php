<?php
declare(strict_types=1);

// CORS headers for Astro dev/preview & local static usage
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

const DB_HOST = '127.0.0.1';
const DB_NAME = 'ahp_studio';
const DB_USER = 'root';
const DB_PASS = '';

function json_response(array $data, int $status = 200): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function get_json_body(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function get_pdo(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;

    try {
        $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4';
        $pdo = new PDO($dsn, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        ensure_seeded_users($pdo);
        return $pdo;
    } catch (PDOException $e) {
        json_response([
            'ok' => false,
            'error' => 'Koneksi MySQL gagal. Pastikan XAMPP MySQL aktif dan database ahp_studio sudah diimpor.',
            'detail' => $e->getMessage(),
        ], 500);
    }
}

function ensure_seeded_users(PDO $pdo): void {
    $count = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    if ($count > 0) return;

    $stmt = $pdo->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
    $stmt->execute(['Admin AHP Studio', 'admin@ahpstudio.local', password_hash('admin123', PASSWORD_DEFAULT), 'admin']);
    $stmt->execute(['Peneliti Demo', 'user@ahpstudio.local', password_hash('user123', PASSWORD_DEFAULT), 'user']);
}

function get_bearer_token(): string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
    if (!$header && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        $header = $headers['Authorization'] ?? $headers['authorization'] ?? '';
    }
    if (preg_match('/Bearer\s+(\S+)/i', $header, $matches)) {
        return $matches[1];
    }
    return '';
}

function get_authenticated_user(PDO $pdo): ?array {
    $token = get_bearer_token();
    if (!$token) return null;

    $stmt = $pdo->prepare(
        'SELECT u.id, u.name, u.email, u.role
         FROM sessions s
         INNER JOIN users u ON u.id = s.user_id
         WHERE s.token = ? AND s.expires_at > NOW()
         LIMIT 1'
    );
    $stmt->execute([$token]);
    $user = $stmt->fetch();
    return $user ?: null;
}

function require_auth(PDO $pdo): array {
    $user = get_authenticated_user($pdo);
    if (!$user) {
        json_response(['ok' => false, 'error' => 'Sesi tidak valid atau sudah berakhir. Silakan login kembali.'], 401);
    }
    return $user;
}
