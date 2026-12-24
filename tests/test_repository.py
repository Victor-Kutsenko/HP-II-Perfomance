import unittest
from scripts.check_repository import private_path, secret


class RepositoryTests(unittest.TestCase):
    def test_private_files_and_pasted_secrets(self):
        for name in ['config/.env.prod', 'web/service_account.json', 'key.pem', '.env', 'secrets/info']:
            self.assertTrue(private_path(name))
        self.assertFalse(private_path('.env.example'))
        self.assertTrue(secret(b'ghp_' + b'a' * 36))
        self.assertTrue(secret(b'-----BEGIN ' + b'OPENSSH PRIVATE KEY-----'))
        self.assertFalse(secret(b'actions/checkout@' + b'a' * 40))
