import hashlib
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import py7zr
from proteger_backup import ask_password, encrypt_backup


class ProtectedBackupTest(unittest.TestCase):
    def setUp(self):
        root = Path(__file__).resolve().parents[2] / '.tools' / 'backup-crypto-tests'
        root.mkdir(parents=True, exist_ok=True)
        self.folder = Path(tempfile.mkdtemp(dir=root))
        (self.folder / 'fotos').mkdir()
        (self.folder / 'loja.dump').write_bytes(b'fictional database fixture')
        (self.folder / 'fotos/000000.bin').write_bytes(b'fictional image fixture')
        digest = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
        self.manifest = {'complete': True,
                         'database': {'sha256': digest(self.folder / 'loja.dump'), 'tables': {'fixture': {'rows': 1}}},
                         'objects': [{'file': 'fotos/000000.bin', 'sha256': digest(self.folder / 'fotos/000000.bin')}]}
        (self.folder / 'manifesto.json').write_text(json.dumps(self.manifest), encoding='utf-8')
        report = {'database_restored': True, 'tables': self.manifest['database']['tables'], 'photos_restored_locally': 1}
        (self.folder / 'verificacao.json').write_text(json.dumps(report), encoding='utf-8')

    def test_round_trip_and_hidden_headers(self):
        secret = 'Only-for-fictional-tests-123!'
        archive_path = encrypt_backup(self.folder, secret)
        for password in [None, 'wrong-password-123']:
            with self.assertRaises(Exception):
                with py7zr.SevenZipFile(archive_path, 'r', password=password) as archive:
                    archive.getnames()
        destination = self.folder / 'recovered'
        with py7zr.SevenZipFile(archive_path, 'r', password=secret) as archive:
            archive.extractall(destination)
        for name in ['loja.dump', 'fotos/000000.bin', 'manifesto.json', 'verificacao.json']:
            self.assertEqual((self.folder / name).read_bytes(), (destination / name).read_bytes())
        with self.assertRaises(FileExistsError):
            encrypt_backup(self.folder, secret)

    def test_changed_backup_is_not_encrypted(self):
        (self.folder / 'loja.dump').write_bytes(b'corrupted')
        with self.assertRaises(ValueError):
            encrypt_backup(self.folder, 'Only-for-fictional-tests-123!')
        self.assertEqual(list(self.folder.glob('*.7z*')), [])

    def test_incomplete_verification_is_rejected(self):
        (self.folder / 'verificacao.json').write_text('{}', encoding='utf-8')
        with self.assertRaises(ValueError):
            encrypt_backup(self.folder, 'Only-for-fictional-tests-123!')

    def test_password_confirmation(self):
        with patch('proteger_backup.getpass.getpass', side_effect=['long-password-123', 'different-password']):
            with self.assertRaises(ValueError):
                ask_password()


if __name__ == '__main__':
    unittest.main()
