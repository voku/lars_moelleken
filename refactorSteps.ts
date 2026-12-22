/**
 * One function, modernized across four PHP generations.
 *
 * `errors` is the unedited output of PHPStan 2.4.1 at level max for exactly this
 * code (with a `final class User { public string $name; }` next to it). If you
 * change a snippet, run PHPStan on it again and update the list.
 */
export interface PhpStanError {
  line: number;
  message: string;
}

export interface CodeLine {
  /** Stable across steps, so a line that survives a refactoring moves instead of being replaced. */
  key: string;
  code: string;
}

export interface RefactorStep {
  php: string;
  year: number;
  file: string;
  lines: CodeLine[];
  errors: PhpStanError[];
}

const line = (key: string, code = ''): CodeLine => ({ key, code });

const NO_RETURN_TYPE = 'Function get_user() has no return type specified.';
const NO_PARAMETER_TYPE = 'Function get_user() has parameter $id with no type specified.';

export const REFACTOR_STEPS: RefactorStep[] = [
  {
    php: '5.2',
    year: 2006,
    file: 'functions.inc.php',
    lines: [
      line('open', '<?php'),
      line('gap-open'),
      line('function', 'function get_user($id) {'),
      line('global', '    global $db;'),
      line('gap-global'),
      line('query', '    $res = mysql_query('),
      line('sql', '        "SELECT * FROM users WHERE id = $id",'),
      line('link', '        $db'),
      line('query-end', '    ) or die(mysql_error());'),
      line('gap-return'),
      line('return', '    return mysql_fetch_assoc($res);'),
      line('function-end', '}'),
    ],
    errors: [
      { line: 3, message: NO_RETURN_TYPE },
      { line: 3, message: NO_PARAMETER_TYPE },
      { line: 6, message: 'Function mysql_query not found.' },
      { line: 7, message: 'Part $id (mixed) of encapsed string cannot be cast to string.' },
      { line: 9, message: 'Function mysql_error not found.' },
      { line: 11, message: 'Function mysql_fetch_assoc not found.' },
    ],
  },
  {
    php: '5.4',
    year: 2012,
    file: 'functions.inc.php',
    lines: [
      line('open', '<?php'),
      line('gap-open'),
      line('function', 'function get_user(PDO $db, $id) {'),
      line('query', '    $stmt = $db->prepare('),
      line('sql', "        'SELECT * FROM users WHERE id = ?'"),
      line('query-end', '    );'),
      line('execute', '    $stmt->execute([$id]);'),
      line('gap-return'),
      line('return', '    return $stmt->fetch(PDO::FETCH_ASSOC);'),
      line('function-end', '}'),
    ],
    errors: [
      { line: 3, message: NO_RETURN_TYPE },
      { line: 3, message: NO_PARAMETER_TYPE },
    ],
  },
  {
    php: '7.1',
    year: 2016,
    file: 'functions.php',
    lines: [
      line('open', '<?php'),
      line('gap-open'),
      line('strict', 'declare(strict_types=1);'),
      line('gap-strict'),
      line('function', 'function get_user(PDO $db, int $id): ?array'),
      line('function-start', '{'),
      line('query', '    $stmt = $db->prepare('),
      line('sql', "        'SELECT * FROM users WHERE id = ?'"),
      line('query-end', '    );'),
      line('execute', '    $stmt->execute([$id]);'),
      line('gap-return'),
      line('return', '    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;'),
      line('function-end', '}'),
    ],
    errors: [
      {
        line: 5,
        message: 'Function get_user() return type has no value type specified in iterable type array.',
      },
    ],
  },
  {
    php: '8.2',
    year: 2022,
    file: 'UserRepository.php',
    lines: [
      line('open', '<?php'),
      line('gap-open'),
      line('strict', 'declare(strict_types=1);'),
      line('gap-strict'),
      line('class', 'final readonly class UserRepository'),
      line('class-start', '{'),
      line('constructor', '    public function __construct('),
      line('promoted', '        private PDO $db,'),
      line('constructor-end', '    ) {}'),
      line('gap-method'),
      line('function', '    public function find(int $id): ?User'),
      line('function-start', '    {'),
      line('query', '        $stmt = $this->db->prepare('),
      line('sql', "            'SELECT name FROM users WHERE id = ?',"),
      line('query-end', '        );'),
      line('execute', '        $stmt->execute([$id]);'),
      line('gap-return'),
      line('return', '        return $stmt->fetchObject(User::class) ?: null;'),
      line('function-end', '    }'),
      line('class-end', '}'),
    ],
    errors: [],
  },
];
