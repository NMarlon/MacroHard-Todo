<?php
/**
 * MacroHard Todo WebDAV front controller.
 *
 * Implements the WebDAV subset used by the MacroHard Todo sync client:
 * OPTIONS, PROPFIND, GET, HEAD, PUT, MKCOL and DELETE with HTTP Basic auth,
 * strong SHA-256 ETags, If-Match/If-None-Match and a 64 MB PUT cap.
 *
 * File bytes live under the configured data directory (outside the web root
 * when possible); metadata/ETag state lives in MySQL. Credentials and request
 * headers are never logged.
 */

declare(strict_types=1);

const MHT_MAX_UPLOAD = 67108864; // 64 MB
const MHT_ALLOW = 'OPTIONS, PROPFIND, GET, HEAD, PUT, DELETE, MKCOL';
const MHT_REALM = 'MacroHard Todo';

ini_set('display_errors', '0');
ini_set('log_errors', '1');
ini_set('zlib.output_compression', '0');
header_remove('X-Powered-By');

final class MhtHttpError extends Exception
{
    /** @var array<string,string> */
    public $headers;

    /**
     * @param array<string,string> $headers
     */
    public function __construct(int $status, string $message, array $headers = [])
    {
        parent::__construct($message, $status);
        $this->headers = $headers;
    }
}

function mht_log(string $message): void
{
    error_log('[macrohard-dav] ' . $message);
}

/**
 * @param array<string,string> $headers
 */
function mht_respond(int $status, string $body = '', array $headers = []): void
{
    // Some hosts strip ETag from dynamic responses; .htaccess restores it from
    // this helper header. It is removed again before the response is sent.
    if (isset($headers['ETag']) && !isset($headers['X-Mht-Etag'])) {
        $headers['X-Mht-Etag'] = $headers['ETag'];
    }
    http_response_code($status);
    foreach ($headers as $name => $value) {
        header($name . ': ' . $value, true);
    }
    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
    if ($status !== 204 && $status !== 304) {
        header('Content-Length: ' . strlen($body), true);
    }
    if ($method !== 'HEAD' && $status !== 204 && $status !== 304 && $body !== '') {
        echo $body;
    }
}

/**
 * @param array<string,string> $headers
 */
function mht_text(int $status, string $message, array $headers = []): void
{
    $headers['Content-Type'] = 'text/plain; charset=utf-8';
    mht_respond($status, $message . "\n", $headers);
}

function mht_config(): array
{
    $path = __DIR__ . '/config/config.php';
    if (!is_file($path)) {
        throw new MhtHttpError(500, 'Configuration missing');
    }
    $config = require $path;
    if (!is_array($config) || !isset($config['db'], $config['data_dir'])) {
        throw new MhtHttpError(500, 'Configuration invalid');
    }
    return $config;
}

function mht_db(array $config): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    if (!extension_loaded('pdo_mysql')) {
        throw new MhtHttpError(500, 'PDO MySQL unavailable');
    }
    $db = $config['db'];
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $db['host'],
        isset($db['port']) ? (int) $db['port'] : 3306,
        $db['name']
    );
    $pdo = new PDO($dsn, $db['user'], $db['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function mht_data_dir(array $config): string
{
    $dir = rtrim(str_replace('\\', '/', (string) $config['data_dir']), '/');
    if ($dir === '' || !is_dir($dir)) {
        throw new MhtHttpError(500, 'Data directory missing');
    }
    return $dir;
}

function mht_authorization_header(): string
{
    foreach (['HTTP_AUTHORIZATION', 'REDIRECT_HTTP_AUTHORIZATION'] as $key) {
        if (isset($_SERVER[$key]) && is_string($_SERVER[$key]) && $_SERVER[$key] !== '') {
            return $_SERVER[$key];
        }
    }
    if (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        if (is_array($headers)) {
            foreach ($headers as $name => $value) {
                if (strcasecmp((string) $name, 'Authorization') === 0) {
                    return (string) $value;
                }
            }
        }
    }
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $name => $value) {
                if (strcasecmp((string) $name, 'Authorization') === 0) {
                    return (string) $value;
                }
            }
        }
    }
    return '';
}

/**
 * @return array{id:int,username:string}
 */
function mht_authenticate(PDO $db, array $config): array
{
    $header = mht_authorization_header();
    if (strncasecmp($header, 'Basic ', 6) === 0) {
        $decoded = base64_decode(trim(substr($header, 6)), true);
        if (is_string($decoded) && strpos($decoded, ':') !== false) {
            list($user, $password) = explode(':', $decoded, 2);
            $stmt = $db->prepare('SELECT id, username, password_hash FROM mht_users WHERE username = ? AND active = 1 LIMIT 1');
            $stmt->execute([$user]);
            $row = $stmt->fetch();
            if ($row && hash_equals((string) $row['username'], $user) && password_verify($password, (string) $row['password_hash'])) {
                return ['id' => (int) $row['id'], 'username' => (string) $row['username']];
            }
        }
    }
    $realm = isset($config['realm']) ? (string) $config['realm'] : MHT_REALM;
    mht_text(401, 'Authentication required', [
        'WWW-Authenticate' => 'Basic realm="' . $realm . '"',
        'DAV' => '1',
    ]);
    exit;
}

/**
 * @return list<string>
 */
function mht_request_segments(): array
{
    $uri = isset($_SERVER['REQUEST_URI']) ? (string) $_SERVER['REQUEST_URI'] : '/';
    $path = parse_url($uri, PHP_URL_PATH);
    if (!is_string($path) || $path === '') {
        $path = '/';
    }
    $script = isset($_SERVER['SCRIPT_NAME']) ? str_replace('\\', '/', (string) $_SERVER['SCRIPT_NAME']) : '/dav.php';
    $base = rtrim(str_replace('\\', '/', dirname($script)), '/');
    if ($base === '.' || $base === '/') {
        $base = '';
    }
    if ($base !== '' && strpos($path, $base) === 0) {
        $path = substr($path, strlen($base));
    }
    $decoded = rawurldecode($path);
    if (strpos($decoded, "\0") !== false || strpos($decoded, '\\') !== false) {
        throw new MhtHttpError(403, 'Forbidden');
    }
    $segments = [];
    foreach (explode('/', $decoded) as $segment) {
        if ($segment === '' || $segment === '.') {
            continue;
        }
        if ($segment === '..') {
            throw new MhtHttpError(403, 'Forbidden');
        }
        if (strpos($segment, ':') !== false) {
            throw new MhtHttpError(400, 'Bad request');
        }
        $segments[] = $segment;
    }
    return $segments;
}

/**
 * @param list<string> $segments
 */
function mht_target(string $dataDir, array $segments): string
{
    $target = $dataDir;
    foreach ($segments as $segment) {
        $target .= '/' . $segment;
    }
    $base = realpath($dataDir);
    if ($base === false) {
        throw new MhtHttpError(500, 'Data directory missing');
    }
    $probe = $target;
    while (!file_exists($probe) && dirname($probe) !== $probe) {
        $probe = dirname($probe);
    }
    $real = realpath($probe);
    $baseNorm = rtrim(str_replace('\\', '/', $base), '/');
    $realNorm = $real === false ? '' : rtrim(str_replace('\\', '/', $real), '/');
    if ($realNorm === '' || ($realNorm !== $baseNorm && strpos($realNorm . '/', $baseNorm . '/') !== 0)) {
        throw new MhtHttpError(403, 'Forbidden');
    }
    return $target;
}

function mht_rel_path(array $segments): string
{
    return implode('/', $segments);
}

function mht_href_base(): string
{
    $script = isset($_SERVER['SCRIPT_NAME']) ? str_replace('\\', '/', (string) $_SERVER['SCRIPT_NAME']) : '/dav.php';
    $base = rtrim(dirname($script), '/');
    if ($base === '.' || $base === '/') {
        $base = '';
    }
    return $base;
}

/**
 * @param list<string> $segments
 */
function mht_href(array $segments, bool $isDir): string
{
    $encoded = [];
    foreach ($segments as $segment) {
        $encoded[] = rawurlencode($segment);
    }
    $path = mht_href_base() . '/' . implode('/', $encoded);
    $path = rtrim($path, '/') . '/';
    if (!$isDir) {
        $path = rtrim($path, '/');
    }
    return $path;
}

function mht_etag(string $hashHex): string
{
    return '"' . $hashHex . '"';
}

function mht_etag_tokens(?string $header): array
{
    if ($header === null) {
        return [];
    }
    $tokens = [];
    foreach (explode(',', $header) as $token) {
        $token = trim($token);
        if ($token === '') {
            continue;
        }
        if (strncasecmp($token, 'W/', 2) === 0) {
            $token = trim(substr($token, 2));
        }
        $tokens[] = $token;
    }
    return $tokens;
}

function mht_etag_matches(?string $header, ?string $etag): bool
{
    if ($header === null || $etag === null) {
        return false;
    }
    $current = mht_etag_tokens($etag);
    $wanted = mht_etag_tokens($header);
    foreach ($wanted as $token) {
        if ($token === '*') {
            return true;
        }
        if (in_array($token, $current, true)) {
            return true;
        }
    }
    return false;
}

function mht_if_match_ok(?string $header, bool $exists, ?string $etag): bool
{
    if ($header === null) {
        return true;
    }
    $value = trim($header);
    if ($value === '') {
        return true;
    }
    foreach (explode(',', $value) as $raw) {
        $token = trim($raw);
        if ($token === '*') {
            if ($exists) {
                return true;
            }
            continue;
        }
        if (strncasecmp($token, 'W/', 2) === 0) {
            continue; // weak tags never satisfy If-Match
        }
        if ($exists && $etag !== null && $token === $etag) {
            return true;
        }
    }
    return false;
}

function mht_discard_body(): void
{
    $length = isset($_SERVER['CONTENT_LENGTH']) ? (int) $_SERVER['CONTENT_LENGTH'] : 0;
    if ($length <= 0) {
        return;
    }
    $limit = min($length, 1048576);
    $in = fopen('php://input', 'rb');
    if ($in === false) {
        return;
    }
    $read = 0;
    while ($read < $limit && !feof($in)) {
        $chunk = fread($in, min(65536, $limit - $read));
        if ($chunk === false || $chunk === '') {
            break;
        }
        $read += strlen($chunk);
    }
    fclose($in);
}

function mht_hash_file(string $path): string
{
    $ctx = hash_init('sha256');
    $handle = fopen($path, 'rb');
    if ($handle === false) {
        throw new MhtHttpError(500, 'Cannot read file');
    }
    while (!feof($handle)) {
        $chunk = fread($handle, 1048576);
        if ($chunk === false) {
            fclose($handle);
            throw new MhtHttpError(500, 'Cannot read file');
        }
        if ($chunk !== '') {
            hash_update($ctx, $chunk);
        }
    }
    fclose($handle);
    return hash_final($ctx);
}

/**
 * @return array{etag:string,size:int}
 */
function mht_file_meta(PDO $db, int $userId, string $rel, string $path): array
{
    $size = (int) filesize($path);
    $stmt = $db->prepare('SELECT etag, size_bytes FROM mht_files WHERE user_id = ? AND rel_path = ? LIMIT 1');
    $stmt->execute([$userId, $rel]);
    $row = $stmt->fetch();
    if ($row && (int) $row['size_bytes'] === $size && (string) $row['etag'] !== '') {
        return ['etag' => (string) $row['etag'], 'size' => $size];
    }
    $hash = mht_hash_file($path);
    try {
        $up = $db->prepare(
            'INSERT INTO mht_files (user_id, rel_path, is_dir, size_bytes, etag, content_type, updated_at) '
            . 'VALUES (?, ?, 0, ?, ?, ?, NOW()) '
            . 'ON DUPLICATE KEY UPDATE size_bytes = ?, etag = ?, updated_at = NOW()'
        );
        $up->execute([$userId, $rel, $size, $hash, mht_content_type($rel), $size, $hash]);
    } catch (Throwable $exc) {
        mht_log('metadata heal failed: ' . get_class($exc));
    }
    return ['etag' => $hash, 'size' => $size];
}

function mht_content_type(string $rel): string
{
    $lower = strtolower($rel);
    if (substr($lower, -5) === '.json') {
        return 'application/json; charset=utf-8';
    }
    if (substr($lower, -4) === '.txt') {
        return 'text/plain; charset=utf-8';
    }
    return 'application/octet-stream';
}

function mht_dir_etag(string $path): string
{
    $ctx = hash_init('sha256');
    $names = @scandir($path);
    if (!is_array($names)) {
        $names = [];
    }
    sort($names, SORT_STRING);
    foreach ($names as $name) {
        if ($name === '.' || $name === '..') {
            continue;
        }
        $child = $path . '/' . $name;
        $stat = @stat($child);
        if ($stat === false) {
            continue;
        }
        $kind = is_dir($child) ? 'd' : 'f';
        hash_update($ctx, $name . "\0" . $kind . "\0" . $stat['size'] . "\0" . $stat['mtime'] . "\n");
    }
    return hash_final($ctx);
}

/**
 * Serialize writes for one user with a row lock in mht_state.
 *
 * @return mixed
 */
function mht_with_lock(PDO $db, callable $work)
{
    $db->exec("INSERT IGNORE INTO mht_state (k, v, updated_at) VALUES ('lock', '1', NOW())");
    $db->beginTransaction();
    try {
        $stmt = $db->query("SELECT v FROM mht_state WHERE k = 'lock' FOR UPDATE");
        $stmt->fetch();
        $result = $work();
        $db->commit();
        return $result;
    } catch (Throwable $exc) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        throw $exc;
    }
}

function mht_handle_options(): void
{
    mht_discard_body();
    mht_respond(204, '', ['Allow' => MHT_ALLOW, 'DAV' => '1', 'MS-Author-Via' => 'DAV']);
}

function mht_handle_propfind(PDO $db, int $userId, string $dataDir): void
{
    $segments = mht_request_segments();
    $target = mht_target($dataDir, $segments);
    mht_discard_body();
    if (!file_exists($target)) {
        throw new MhtHttpError(404, 'Not found');
    }
    $depth = isset($_SERVER['HTTP_DEPTH']) ? strtolower(trim((string) $_SERVER['HTTP_DEPTH'])) : '1';
    $entries = [[$segments, $target]];
    if ($depth !== '0' && is_dir($target)) {
        $names = @scandir($target);
        if (!is_array($names)) {
            $names = [];
        }
        sort($names, SORT_STRING);
        foreach ($names as $name) {
            if ($name === '.' || $name === '..') {
                continue;
            }
            $childSegments = $segments;
            $childSegments[] = $name;
            $entries[] = [$childSegments, $target . '/' . $name];
        }
    }
    $parts = ['<?xml version="1.0" encoding="utf-8"?>', '<D:multistatus xmlns:D="DAV:">'];
    foreach ($entries as $entry) {
        list($entrySegments, $path) = $entry;
        $isDir = is_dir($path);
        if ($isDir) {
            $size = 0;
            $hash = mht_dir_etag($path);
            $resourcetype = '<D:collection/>';
            $contentType = '';
        } else {
            $meta = mht_file_meta($db, $userId, mht_rel_path($entrySegments), $path);
            $size = $meta['size'];
            $hash = $meta['etag'];
            $resourcetype = '';
            $contentType = '<D:getcontenttype>' . mht_xml(mht_content_type(mht_rel_path($entrySegments))) . '</D:getcontenttype>';
        }
        $parts[] = '<D:response>'
            . '<D:href>' . mht_xml(mht_href($entrySegments, $isDir)) . '</D:href>'
            . '<D:propstat><D:prop>'
            . '<D:resourcetype>' . $resourcetype . '</D:resourcetype>'
            . '<D:getcontentlength>' . $size . '</D:getcontentlength>'
            . '<D:getetag>' . mht_xml(mht_etag($hash)) . '</D:getetag>'
            . $contentType
            . '</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat>'
            . '</D:response>';
    }
    $parts[] = '</D:multistatus>';
    mht_respond(207, implode('', $parts), [
        'Content-Type' => 'application/xml; charset=utf-8',
        'DAV' => '1',
    ]);
}

function mht_xml(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_XML1, 'UTF-8');
}

function mht_handle_get(PDO $db, int $userId, string $dataDir): void
{
    $segments = mht_request_segments();
    $target = mht_target($dataDir, $segments);
    if (!file_exists($target)) {
        throw new MhtHttpError(404, 'Not found');
    }
    if (is_dir($target)) {
        throw new MhtHttpError(405, 'Method not allowed', ['Allow' => MHT_ALLOW]);
    }
    $rel = mht_rel_path($segments);
    $meta = mht_file_meta($db, $userId, $rel, $target);
    $etag = mht_etag($meta['etag']);
    $ifNone = isset($_SERVER['HTTP_IF_NONE_MATCH']) ? (string) $_SERVER['HTTP_IF_NONE_MATCH'] : null;
    if (mht_etag_matches($ifNone, $etag)) {
        mht_respond(304, '', ['ETag' => $etag, 'Cache-Control' => 'no-cache']);
        return;
    }
    $headers = [
        'ETag' => $etag,
        'X-Mht-Etag' => $etag,
        'Cache-Control' => 'no-cache',
        'Content-Type' => mht_content_type($rel),
        'Content-Length' => (string) $meta['size'],
    ];
    http_response_code(200);
    foreach ($headers as $name => $value) {
        header($name . ': ' . $value, true);
    }
    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
    if ($method === 'HEAD') {
        return;
    }
    $handle = fopen($target, 'rb');
    if ($handle === false) {
        throw new MhtHttpError(500, 'Cannot read file');
    }
    while (!feof($handle)) {
        $chunk = fread($handle, 1048576);
        if ($chunk === false) {
            break;
        }
        echo $chunk;
        flush();
    }
    fclose($handle);
}

function mht_handle_put(PDO $db, int $userId, string $dataDir): void
{
    $segments = mht_request_segments();
    $target = mht_target($dataDir, $segments);
    $rel = mht_rel_path($segments);
    if ($rel === '') {
        throw new MhtHttpError(409, 'Target is a directory');
    }
    $declared = isset($_SERVER['CONTENT_LENGTH']) ? (int) $_SERVER['CONTENT_LENGTH'] : -1;
    if ($declared > MHT_MAX_UPLOAD) {
        header('Connection: close');
        throw new MhtHttpError(413, 'Payload too large');
    }
    $ifMatch = isset($_SERVER['HTTP_IF_MATCH']) ? (string) $_SERVER['HTTP_IF_MATCH'] : null;
    $outcome = mht_with_lock($db, function () use ($db, $userId, $target, $rel, $ifMatch) {
        $exists = file_exists($target);
        if ($exists && is_dir($target)) {
            return ['status' => 409, 'message' => 'Target is a directory'];
        }
        $existsFile = $exists && is_file($target);
        $current = null;
        if ($existsFile) {
            $stmt = $db->prepare('SELECT etag FROM mht_files WHERE user_id = ? AND rel_path = ? LIMIT 1');
            $stmt->execute([$userId, $rel]);
            $row = $stmt->fetch();
            $current = $row ? mht_etag((string) $row['etag']) : mht_etag(mht_hash_file($target));
        }
        if (!mht_if_match_ok($ifMatch, $existsFile, $current)) {
            return ['status' => 412, 'message' => 'Precondition Failed'];
        }
        $parent = dirname($target);
        if (!is_dir($parent) && !@mkdir($parent, 0755, true) && !is_dir($parent)) {
            return ['status' => 409, 'message' => 'Conflict in parent path'];
        }
        $in = fopen('php://input', 'rb');
        if ($in === false) {
            return ['status' => 400, 'message' => 'Cannot read request body'];
        }
        $tmp = tempnam($parent, '.mht-');
        if ($tmp === false) {
            fclose($in);
            return ['status' => 500, 'message' => 'Cannot create temporary file'];
        }
        $out = fopen($tmp, 'wb');
        if ($out === false) {
            fclose($in);
            @unlink($tmp);
            return ['status' => 500, 'message' => 'Cannot write temporary file'];
        }
        $ctx = hash_init('sha256');
        $total = 0;
        $tooBig = false;
        while (!feof($in)) {
            $chunk = fread($in, 1048576);
            if ($chunk === false) {
                break;
            }
            if ($chunk === '') {
                continue;
            }
            $total += strlen($chunk);
            if ($total > MHT_MAX_UPLOAD) {
                $tooBig = true;
                break;
            }
            hash_update($ctx, $chunk);
            fwrite($out, $chunk);
        }
        fclose($in);
        fflush($out);
        fclose($out);
        if ($tooBig) {
            @unlink($tmp);
            return ['status' => 413, 'message' => 'Payload too large'];
        }
        if (!@rename($tmp, $target)) {
            @unlink($tmp);
            return ['status' => 409, 'message' => 'Could not write file'];
        }
        $hash = hash_final($ctx);
        $stmt = $db->prepare(
            'INSERT INTO mht_files (user_id, rel_path, is_dir, size_bytes, etag, content_type, updated_at) '
            . 'VALUES (?, ?, 0, ?, ?, ?, NOW()) '
            . 'ON DUPLICATE KEY UPDATE size_bytes = ?, etag = ?, content_type = ?, updated_at = NOW()'
        );
        $type = mht_content_type($rel);
        $stmt->execute([$userId, $rel, $total, $hash, $type, $total, $hash, $type]);
        return ['status' => $existsFile ? 204 : 201, 'etag' => mht_etag($hash)];
    });
    if (isset($outcome['etag'])) {
        mht_respond((int) $outcome['status'], '', ['ETag' => (string) $outcome['etag']]);
        return;
    }
    mht_text((int) $outcome['status'], (string) ($outcome['message'] ?? 'Error'));
}

function mht_handle_mkcol(PDO $db, int $userId, string $dataDir): void
{
    $segments = mht_request_segments();
    $target = mht_target($dataDir, $segments);
    mht_discard_body();
    $outcome = mht_with_lock($db, function () use ($target) {
        if (file_exists($target)) {
            return ['status' => 405, 'message' => 'Method not allowed'];
        }
        $parent = dirname($target);
        if (file_exists($parent) && !is_dir($parent)) {
            return ['status' => 409, 'message' => 'Conflict in path'];
        }
        if (!is_dir($parent) && !@mkdir($parent, 0755, true) && !is_dir($parent)) {
            return ['status' => 409, 'message' => 'Conflict in path'];
        }
        if (!@mkdir($target, 0755) && !is_dir($target)) {
            return ['status' => 409, 'message' => 'Conflict in path'];
        }
        return ['status' => 201];
    });
    mht_respond((int) $outcome['status'], '');
}

function mht_handle_delete(PDO $db, int $userId, string $dataDir): void
{
    $segments = mht_request_segments();
    if ($segments === []) {
        throw new MhtHttpError(403, 'Forbidden');
    }
    $target = mht_target($dataDir, $segments);
    $rel = mht_rel_path($segments);
    mht_discard_body();
    $outcome = mht_with_lock($db, function () use ($db, $userId, $target, $rel) {
        if (!file_exists($target)) {
            return ['status' => 404, 'message' => 'Not found'];
        }
        if (is_dir($target)) {
            $names = @scandir($target);
            $children = is_array($names) ? array_diff($names, ['.', '..']) : [];
            if ($children) {
                return ['status' => 409, 'message' => 'Directory not empty'];
            }
            if (!@rmdir($target)) {
                return ['status' => 409, 'message' => 'Could not delete target'];
            }
        } elseif (!@unlink($target)) {
            return ['status' => 409, 'message' => 'Could not delete target'];
        }
        $stmt = $db->prepare('DELETE FROM mht_files WHERE user_id = ? AND rel_path = ?');
        $stmt->execute([$userId, $rel]);
        return ['status' => 204];
    });
    mht_respond((int) $outcome['status'], '');
}

function mht_main(): void
{
    try {
        $config = mht_config();
        $db = mht_db($config);
        $user = mht_authenticate($db, $config);
        $dataDir = mht_data_dir($config);
        $userId = $user['id'];
        $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
        switch ($method) {
            case 'OPTIONS':
                mht_handle_options();
                break;
            case 'PROPFIND':
                mht_handle_propfind($db, $userId, $dataDir);
                break;
            case 'GET':
            case 'HEAD':
                mht_handle_get($db, $userId, $dataDir);
                break;
            case 'PUT':
                mht_handle_put($db, $userId, $dataDir);
                break;
            case 'MKCOL':
                mht_handle_mkcol($db, $userId, $dataDir);
                break;
            case 'DELETE':
                mht_handle_delete($db, $userId, $dataDir);
                break;
            default:
                mht_discard_body();
                mht_text(405, 'Method not allowed', ['Allow' => MHT_ALLOW]);
                break;
        }
    } catch (MhtHttpError $exc) {
        $status = $exc->getCode() >= 400 && $exc->getCode() <= 599 ? (int) $exc->getCode() : 500;
        mht_log($exc->getMessage() . ' (' . $status . ')');
        mht_text($status, $exc->getMessage(), $exc->headers);
    } catch (Throwable $exc) {
        mht_log('unhandled ' . get_class($exc));
        mht_text(500, 'Internal server error');
    }
}

mht_main();
