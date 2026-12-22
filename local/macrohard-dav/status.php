<?php
/**
 * Read-only health check for the MacroHard Todo WebDAV endpoint.
 * Returns JSON with booleans/versions only: no credentials, no paths, no errors.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$out = [
    'ok' => true,
    'name' => 'MacroHard Todo WebDAV',
    'version' => '1.0',
    'time' => gmdate('c'),
    'php' => PHP_VERSION,
    'pdo_mysql' => extension_loaded('pdo_mysql'),
    'curl' => function_exists('curl_init'),
    'installed' => is_file(__DIR__ . '/config/installed.lock'),
    'db_connected' => false,
    'tables_present' => false,
    'data_dir_writable' => false,
];

$config = @include __DIR__ . '/config/config.php';
if (is_array($config) && isset($config['db'], $config['data_dir'])) {
    $dataDir = (string) $config['data_dir'];
    $out['data_dir_writable'] = is_dir($dataDir) && is_writable($dataDir);
    try {
        $db = $config['db'];
        $pdo = new PDO(
            sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $db['host'], isset($db['port']) ? (int) $db['port'] : 3306, $db['name']),
            $db['user'],
            $db['pass'],
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 5]
        );
        $out['db_connected'] = true;
        $stmt = $pdo->query("SHOW TABLES LIKE 'mht\\_%'");
        $out['tables_present'] = $stmt !== false && count($stmt->fetchAll()) >= 2;
    } catch (Throwable $exc) {
        $out['ok'] = false;
    }
} else {
    $out['ok'] = false;
}

echo json_encode($out, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n";
