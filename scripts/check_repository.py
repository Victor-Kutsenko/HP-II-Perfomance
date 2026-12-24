"""Reject likely credentials in files considered for Git. Never print their contents."""
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SECRET = re.compile(
    rb'-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|'
    rb'\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{80,}|'
    rb'AKIA[A-Z0-9]{16}|AIza[\w-]{35})\b'
)


def private_path(name):
    path = Path(name.lower())
    return ('secrets' in path.parts or path.suffix in {'.pem', '.key', '.p12', '.pfx'}
            or path.name == '.env' or (path.name.startswith('.env.') and path.name != '.env.example')
            or bool(re.search(r'(?:credentials|service[-_]account).*\.json$', path.name)))


def secret(content):
    return bool(SECRET.search(content))


if __name__ == '__main__':
    files = subprocess.check_output(
        ['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], cwd=ROOT)
    flagged = []
    for name in files.decode('utf-8').split('\0'):
        path = ROOT / name
        if not name or path.is_symlink() or not path.is_file():
            continue
        if private_path(name) or secret(path.read_bytes()):
            flagged.append(name)
    if flagged:
        raise SystemExit('Проверьте файлы на наличие ключей доступа — ' + ', '.join(flagged))
