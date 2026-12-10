"""Criptografia de backups locais: senha somente em memoria, nunca na linha de comando."""
import getpass
import hashlib
import json
from pathlib import Path
import warnings

import py7zr


def ask_password():
    # Never fall back to echoing the password when no secure terminal is available.
    with warnings.catch_warnings():
        warnings.simplefilter('error', getpass.GetPassWarning)
        password = getpass.getpass('Crie a senha do backup (minimo 12 caracteres): ')
        if len(password) < 12:
            raise ValueError('Use uma senha ou frase com pelo menos 12 caracteres.')
        if password != getpass.getpass('Repita a senha: '):
            raise ValueError('As senhas nao coincidem. Nenhum arquivo protegido foi criado.')
    return password


def sha256(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def encrypt_backup(folder, password):
    folder = Path(folder).resolve()
    if len(password) < 12:
        raise ValueError('Senha muito curta.')
    manifest = json.loads((folder / 'manifesto.json').read_text(encoding='utf-8'))
    report = json.loads((folder / 'verificacao.json').read_text(encoding='utf-8'))
    if (not manifest.get('complete') or not report.get('database_restored')
            or report.get('tables') != manifest['database']['tables']
            or report.get('photos_restored_locally') != len(manifest['objects'])):
        raise ValueError('Este backup ainda nao passou pela verificacao completa.')
    entries = [('loja.dump', manifest['database']['sha256'])]
    entries.extend((item['file'], item['sha256']) for item in manifest['objects'])
    for name, expected in entries:
        source = (folder / name).resolve()
        if not source.is_relative_to(folder) or sha256(source) != expected:
            raise ValueError('Backup alterado ou caminho de arquivo invalido.')
    names = [name for name, _ in entries] + ['manifesto.json', 'verificacao.json']
    if len(set(names)) != len(names):
        raise ValueError('Manifesto contem nomes repetidos.')
    target = folder / ('perussi-backup-' + folder.name + '.7z')
    partial = target.with_suffix('.7z.partial')
    if target.exists() or partial.exists():
        raise FileExistsError('Ja existe um pacote ou tentativa parcial nesta pasta; preserve-o e gere um novo backup.')
    try:
        with py7zr.SevenZipFile(partial, 'x', password=password, header_encryption=True,
                               filters=[{'id': py7zr.FILTER_LZMA2}, {'id': py7zr.FILTER_CRYPTO_AES256_SHA256}]) as archive:
            for name in names:
                archive.write(folder / name, arcname=name)
        with py7zr.SevenZipFile(partial, 'r', password=password) as archive:
            if set(archive.getnames()) != set(names) or archive.testzip() is not None:
                raise ValueError('Falha na verificacao do pacote criptografado.')
        partial.rename(target)
    except Exception:
        # Remove only the partial file created by this invocation; preserve all sources.
        partial.unlink(missing_ok=True)
        raise
    return target
