<?php
/**
 * MacroHard Todo WebDAV one-time installer (browser/HTTP, token protected).
 *
 * Creates the mht_* tables from schema.sql, creates/updates the WebDAV user
 * with password_hash(), creates the data directory and runs an HTTP self-test
 * (PROPFIND 401, MKCOL, PUT, GET, wrong If-Match -> 412, DELETE). It writes
 * config/installed.lock on success and must then be deleted from the server.
 *
 * The WebDAV password is received in the POST body over HTTPS, hashed and
 * never printed or logged.
 */

declare(strict_types=1);

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
ini_set('display_errors', '0');
ob_start(); // keep the ability to set an error status after progress output

$configPath = __DIR__ . '/config/config.php';
if (!is_file($configPath)) {
    http_response_code(500);
    echo "Configuration missing: upload config/config.php first.\n";
    exit;
}
$config = require $configPath;
if (!is_array($config) || !isset($config['db'], $config['data_dir'], $config['install_token'])) {
    http_response_code(500);
    echo "Configuration invalid.\n";
    exit;
}

$token = isset($_POST['token']) ? (string) $_POST['token'] : (isset($_SERVER['HTTP_X_INSTALL_TOKEN']) ? (string) $_SERVER['HTTP_X_INSTALL_TOKEN'] : '');
if ($token === '' || !hash_equals((string) $config['install_token'], $token)) {
    http_response_code(403);
    echo "Forbidden: invalid install token.\n";
    exit;
}

if (is_file(__DIR__ . '/config/installed.lock')) {
    http_response_code(409);
    echo "Already installed (config/installed.lock exists). Delete install.php.\n";
    exit;
}

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
if (!$https) {
    echo "WARNING: this request does not look like HTTPS.\n";
}

$user = isset($_POST['user']) ? trim((string) $_POST['user']) : '';
$password = isset($_POST['password']) ? (string) $_POST['password'] : '';
if (!preg_match('/^[A-Za-z0-9._-]{1,64}$/', $user)) {
    http_response_code(400);
    echo "Invalid user (allowed: letters, digits, dot, underscore, dash).\n";
    exit;
}
if (strlen($password) < 16) {
    http_response_code(400);
    echo "Password must have at least 16 characters.\n";
    exit;
}

function installer_db(array $config): PDO
{
    if (!extension_loaded('pdo_mysql')) {
        throw new RuntimeException('PDO MySQL extension is not available.');
    }
    $db = $config['db'];
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $db['host'],
        isset($db['port']) ? (int) $db['port'] : 3306,
        $db['name']
    );
    return new PDO($dsn, $db['user'], $db['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

/**
 * @return array{status:int,headers:array<string,string>,body:string}
 */
function installer_http(string $method, string $url, string $user, string $password, ?string $body = null, array $headers = []): array
{
    if ($user !== '' || $password !== '') {
        $headers['Authorization'] = 'Basic ' . base64_encode($user . ':' . $password);
    }
    if ($body !== null) {
        $headers['Content-Type'] = 'application/octet-stream';
        $headers['Content-Length'] = (string) strlen($body);
    }
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        $headerLines = [];
        foreach ($headers as $name => $value) {
            $headerLines[] = $name . ': ' . $value;
        }
        $headerLines[] = 'Expect:';
        $options = [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_HTTPHEADER => $headerLines,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
        ];
        if ($body !== null) {
            $options[CURLOPT_POSTFIELDS] = $body;
        }
        curl_setopt_array($ch, $options);
        $raw = curl_exec($ch);
        $status = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $headerSize = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
        $error = curl_error($ch);
        curl_close($ch);
        if ($raw === false) {
            throw new RuntimeException('HTTP request failed: ' . $error);
        }
        $rawHeaders = substr((string) $raw, 0, $headerSize);
        $responseBody = substr((string) $raw, $headerSize);
        $parsed = [];
        foreach (preg_split('/\r?\n/', $rawHeaders) as $line) {
            $pos = strpos($line, ':');
            if ($pos !== false) {
                $parsed[strtolower(trim(substr($line, 0, $pos)))] = trim(substr($line, $pos + 1));
            }
        }
        return ['status' => $status, 'headers' => $parsed, 'body' => $responseBody];
    }
    if (!filter_var(ini_get('allow_url_fopen'), FILTER_VALIDATE_BOOLEAN)) {
        throw new RuntimeException('Neither curl nor allow_url_fopen is available for the self-test.');
    }
    $headerLines = [];
    foreach ($headers as $name => $value) {
        $headerLines[] = $name . ': ' . $value;
    }
    $context = stream_context_create([
        'http' => [
            'method' => $method,
            'header' => implode("\r\n", $headerLines),
            'content' => $body === null ? '' : $body,
            'ignore_errors' => true,
            'timeout' => 30,
            'follow_location' => 0,
        ],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
    ]);
    $responseBody = @file_get_contents($url, false, $context);
    $status = 0;
    $parsed = [];
    if (isset($http_response_header) && is_array($http_response_header)) {
        foreach ($http_response_header as $index => $line) {
            if ($index === 0 && preg_match('#^HTTP/\S+\s+(\d+)#', $line, $match)) {
                $status = (int) $match[1];
                continue;
            }
            $pos = strpos($line, ':');
            if ($pos !== false) {
                $parsed[strtolower(trim(substr($line, 0, $pos)))] = trim(substr($line, $pos + 1));
            }
        }
    }
    if ($responseBody === false && $status === 0) {
        throw new RuntimeException('HTTP request failed (stream wrapper).');
    }
    return ['status' => $status, 'headers' => $parsed, 'body' => (string) $responseBody];
}

function installer_scheme(): string
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
    return $https ? 'https' : 'http';
}

function installer_base_url(): string
{
    $host = isset($_SERVER['HTTP_HOST']) ? (string) $_SERVER['HTTP_HOST'] : 'localhost';
    $script = isset($_SERVER['SCRIPT_NAME']) ? str_replace('\\', '/', (string) $_SERVER['SCRIPT_NAME']) : '/macrohard-dav/install.php';
    $dir = rtrim(dirname($script), '/');
    if ($dir === '.' || $dir === '/') {
        $dir = '';
    }
    return installer_scheme() . '://' . $host . $dir;
}

$failures = 0;
$checks = [];
function installer_check(string $name, bool $ok, string $detail = ''): void
{
    global $failures, $checks;
    if ($ok) {
        $checks[] = 'PASS - ' . $name;
    } else {
        $failures++;
        $checks[] = 'FAIL - ' . $name . ($detail !== '' ? ' (' . $detail . ')' : '');
    }
}

try {
    $pdo = installer_db($config);

    $schema = @file_get_contents(__DIR__ . '/schema.sql');
    if ($schema === false) {
        throw new RuntimeException('schema.sql is missing next to install.php.');
    }
    foreach (preg_split('/;\s*(?:\r?\n|$)/', $schema) as $statement) {
        $statement = trim($statement);
        if ($statement === '' ) {
            continue;
        }
        $pdo->exec($statement);
    }
    echo "Tables ensured (mht_users, mht_files, mht_state).\n";

    $now = date('Y-m-d H:i:s');
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $stmt = $pdo->prepare(
        'INSERT INTO mht_users (username, password_hash, active, created_at, updated_at) '
        . 'VALUES (?, ?, 1, ?, ?) '
        . 'ON DUPLICATE KEY UPDATE password_hash = ?, active = 1, updated_at = ?'
    );
    $stmt->execute([$user, $hash, $now, $now, $hash, $now]);
    $pdo->exec("INSERT IGNORE INTO mht_state (k, v, updated_at) VALUES ('lock', '1', NOW())");
    $stmt = $pdo->prepare("INSERT INTO mht_state (k, v, updated_at) VALUES ('schema_version', '1', NOW()) ON DUPLICATE KEY UPDATE v = '1', updated_at = NOW()");
    $stmt->execute();
    echo "WebDAV user ensured: " . $user . "\n";

    $dataDir = rtrim(str_replace('\\', '/', (string) $config['data_dir']), '/');
    if (!is_dir($dataDir) && !@mkdir($dataDir, 0750, true) && !is_dir($dataDir)) {
        throw new RuntimeException('Cannot create data directory. Check the path in config.php.');
    }
    if (!is_writable($dataDir)) {
        throw new RuntimeException('Data directory is not writable. Check permissions in config.php.');
    }
    echo "Data directory ready and writable.\n";

    $base = installer_base_url();
    $testBase = $base . '/mht-install-test';
    $rel = '/MacroHardTodo/data.json';
    $payload = json_encode(['lists' => [], 'tasks' => [['id' => 'install-test', 'title' => '[TESTE P-16] install self-test']]], JSON_UNESCAPED_UNICODE);
    $payload = $payload === false ? '{}' : $payload;

    $res = installer_http('PROPFIND', $testBase . '/', '', '', null, ['Depth' => '0']);
    installer_check('PROPFIND without credentials returns 401', $res['status'] === 401, 'got ' . $res['status']);
    installer_check('401 includes Basic realm', isset($res['headers']['www-authenticate']) && stripos($res['headers']['www-authenticate'], 'Basic') !== false);

    // Remove leftovers from an earlier failed run before creating the tree.
    foreach (['/MacroHardTodo/data.json', '/MacroHardTodo/', '/'] as $cleanup) {
        installer_http('DELETE', $testBase . $cleanup, $user, $password);
    }
    $res = installer_http('MKCOL', $testBase . '/', $user, $password);
    installer_check('MKCOL test collection returns 201', $res['status'] === 201, 'got ' . $res['status']);
    $res = installer_http('MKCOL', $testBase . '/MacroHardTodo/', $user, $password);
    installer_check('MKCOL MacroHardTodo returns 201', $res['status'] === 201, 'got ' . $res['status']);

    $res = installer_http('PUT', $testBase . $rel, $user, $password, $payload);
    installer_check('PUT data.json returns 201', $res['status'] === 201, 'got ' . $res['status']);
    $putEtag = isset($res['headers']['etag']) ? $res['headers']['etag'] : '';

    $res = installer_http('GET', $testBase . $rel, $user, $password);
    installer_check('GET data.json returns 200', $res['status'] === 200, 'got ' . $res['status']);
    installer_check('GET body matches PUT body', $res['body'] === $payload);
    $getEtag = isset($res['headers']['etag']) ? $res['headers']['etag'] : '';
    $expectedEtag = '"' . hash('sha256', $payload) . '"';
    installer_check('GET exposes strong ETag equal to content sha256', $getEtag === $expectedEtag, $getEtag === '' ? 'no ETag header (proxy?)' : $getEtag);
    if ($putEtag !== '') {
        installer_check('GET ETag matches PUT ETag', $getEtag === $putEtag);
    } else {
        echo "NOTE: PUT response ETag not exposed (reverse proxy); GET ETag is used instead.\n";
    }

    $res = installer_http('GET', $testBase . $rel, $user, $password, null, ['If-None-Match' => $getEtag]);
    installer_check('GET with If-None-Match returns 304', $res['status'] === 304, 'got ' . $res['status']);

    $res = installer_http('PUT', $testBase . $rel, $user, $password, '{}', ['If-Match' => '"' . str_repeat('0', 64) . '"']);
    installer_check('PUT with wrong If-Match returns 412', $res['status'] === 412, 'got ' . $res['status']);
    $res = installer_http('PUT', $testBase . $rel, $user, $password, $payload, ['If-Match' => $getEtag]);
    installer_check('PUT with correct If-Match returns 204', $res['status'] === 204, 'got ' . $res['status']);

    $res = installer_http('DELETE', $testBase . $rel, $user, $password);
    installer_check('DELETE data.json returns 204', $res['status'] === 204, 'got ' . $res['status']);
    $res = installer_http('DELETE', $testBase . '/MacroHardTodo/', $user, $password);
    installer_check('DELETE MacroHardTodo returns 204', $res['status'] === 204, 'got ' . $res['status']);
    $res = installer_http('DELETE', $testBase . '/', $user, $password);
    installer_check('DELETE test collection returns 204', $res['status'] === 204, 'got ' . $res['status']);

    echo "\nSelf-test (" . $base . "):\n";
    foreach ($checks as $line) {
        echo $line . "\n";
    }
    if ($failures > 0) {
        http_response_code(500);
        echo "\nINSTALL INCOMPLETE: " . $failures . " self-test check(s) failed. Fix and retry.\n";
        exit;
    }
    $lock = "installed_at=" . date('c') . "\nuser=" . $user . "\n";
    if (@file_put_contents(__DIR__ . '/config/installed.lock', $lock) === false) {
        echo "\nWARNING: could not write config/installed.lock; delete install.php manually.\n";
    }
    echo "\nINSTALL OK. Now DELETE install.php from the server (and keep config/config.php).\n";
} catch (Throwable $exc) {
    http_response_code(500);
    echo "ERROR: " . $exc->getMessage() . "\n";
    if (isset($testBase)) {
        echo "Cleanup hint: remove leftover " . $testBase . " through the WebDAV endpoint.\n";
    }
}
