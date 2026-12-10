"""Backup privado do schema public e do bucket de produtos; apenas leitura na nuvem."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile
from datetime import datetime, timezone
from urllib.parse import quote, urlsplit, unquote
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
BIN = ROOT / '.tools/migracao/postgres18/pgsql/bin'
PRIVATE = ROOT / '.tools/backups'


def properties(path):
    return dict(line.split('=', 1) for line in path.read_text(encoding='utf-8-sig').splitlines()
                if '=' in line and not line.lstrip().startswith('#'))


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')


def run(tool, args, env, folder):
    if tool == 'pg_ctl':
        # On Windows the server can inherit pipe handles after pg_ctl exits.
        # Files let the launcher finish without waiting for the server to stop.
        output = folder / 'pg_ctl.log'
        with output.open('wb') as stream:
            result = subprocess.run([str(BIN / 'pg_ctl.exe'), *args], env=env,
                                    stdout=stream, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
        if result.returncode:
            raise RuntimeError(f'pg_ctl falhou; consulte {output}')
        return output.read_text(encoding='utf-8', errors='replace')
    result = subprocess.run([str(BIN / (tool + '.exe')), *args], env=env, capture_output=True)
    if result.returncode:
        (folder / (tool + '-erro.log')).write_bytes(result.stderr)
        raise RuntimeError(f'{tool} falhou; consulte o log privado em {folder}')
    return result.stdout.decode('utf-8')


def query(sql, env, folder):
    return run('psql', ['-X', '-w', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', sql], env, folder).strip()


def ident(value):
    return '"' + value.replace('"', '""') + '"'


def table_sql(table):
    return "SELECT COALESCE(json_agg(row_to_json(t) ORDER BY row_to_json(t)::text), '[]'::json) FROM public." + ident(table) + ' t;'


def fingerprint(rows):
    encoded = json.dumps(rows, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()
    return {'rows': len(rows), 'sha256': hashlib.sha256(encoded).hexdigest()}


def backup():
    folder = PRIVATE / datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    folder.mkdir(parents=True, exist_ok=False)
    cfg = properties(ROOT / '.tools/migracao/supabase.local.properties')
    env = {**os.environ, 'PGSSLMODE': 'require', 'PGCONNECT_TIMEOUT': '20', 'PGCLIENTENCODING': 'UTF8'}
    for suffix in ['HOST', 'PORT', 'DATABASE', 'USER', 'PASSWORD']:
        env['PG' + suffix] = cfg['SUPABASE_' + suffix]
    storage = properties(ROOT / 'backend/storage.local.properties')
    base = storage['storage.supabase.url'].rstrip('/')
    bucket = storage['storage.supabase.bucket']
    if urlsplit(base).scheme != 'https':
        raise RuntimeError('Storage deve usar HTTPS')
    headers = {'apikey': storage['storage.supabase.secret-key']}

    def api(path, body=None):
        data = None if body is None else json.dumps(body).encode()
        request = Request(base + '/storage/v1/' + path, data=data,
                          headers={**headers, 'Content-Type': 'application/json'})
        with urlopen(request, timeout=60) as response:
            return response.read()

    def listing(prefix=''):
        found = []
        offset = 0
        while True:
            page = json.loads(api('object/list/' + quote(bucket, safe=''),
                                  {'prefix': prefix, 'limit': 100, 'offset': offset,
                                   'sortBy': {'column': 'name', 'order': 'asc'}}))
            for item in page:
                name = prefix + item['name']
                if item.get('id') is None:
                    found.extend(listing(name + '/'))
                else:
                    found.append({'name': name, 'id': item['id'], 'updated_at': item.get('updated_at'),
                                  'metadata': item.get('metadata')})
            if len(page) < 100:
                return sorted(found, key=lambda item: item['name'])
            offset += len(page)

    bucket_config = json.loads(api('bucket/' + quote(bucket, safe='')))
    objects = listing()
    # Keep a read-only snapshot open so the dump and row fingerprints match exactly.
    with (folder / 'snapshot-erro.log').open('wb') as errors:
        session = subprocess.Popen([str(BIN / 'psql.exe'), '-X', '-w', '-qAt', '-v', 'ON_ERROR_STOP=1'],
                                   env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                   stderr=errors, text=True, encoding='utf-8')
        def snapshot_query(sql):
            session.stdin.write(sql + '\n')
            session.stdin.flush()
            answer = session.stdout.readline().strip()
            if not answer:
                raise RuntimeError('Falha no snapshot; veja snapshot-erro.log')
            return answer
        try:
            snapshot = snapshot_query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET timezone='UTC'; SELECT pg_export_snapshot();")
            tables = json.loads(snapshot_query("SELECT json_agg(tablename ORDER BY tablename) FROM pg_tables WHERE schemaname='public';"))
            stats = {}
            image_urls = []
            for table in tables:
                rows = json.loads(snapshot_query(table_sql(table)))
                stats[table] = fingerprint(rows)
                if table == 'produtos':
                    image_urls = [row['imagem_url'] for row in rows if row.get('imagem_url')]
            run('pg_dump', ['-w', '--format=custom', '--schema=public', '--no-owner', '--no-acl',
                            '--snapshot=' + snapshot, '--file=' + str(folder / 'loja.dump')], env, folder)
        finally:
            if session.poll() is None:
                session.stdin.write('ROLLBACK;\n\\q\n')
                session.stdin.flush()
            session.communicate(timeout=30)
            if session.returncode:
                raise RuntimeError('Falha na sessao do snapshot')
    files = []
    for index, item in enumerate(objects):
        # Numeric local names avoid path traversal and Windows filename ambiguities.
        relative = f'fotos/{index:06d}.bin'
        target = folder / relative
        target.parent.mkdir(exist_ok=True)
        target.write_bytes(api('object/' + quote(bucket, safe='') + '/' + quote(item['name'], safe='/')))
        files.append({**item, 'file': relative, 'bytes': target.stat().st_size, 'sha256': digest(target)})
    if objects != listing():
        raise RuntimeError('Storage mudou durante a copia; repita o backup. Este conjunto nao foi concluido.')
    public_prefix = base + '/storage/v1/object/public/' + bucket + '/'
    known = {item['name'] for item in objects}
    missing = [url for url in image_urls if url.startswith(public_prefix) and unquote(url[len(public_prefix):]) not in known]
    if missing:
        raise RuntimeError('Ha fotos referenciadas pelo banco ausentes no bucket; backup incompleto')
    manifest = {'created_utc': datetime.now(timezone.utc).isoformat(), 'scope': 'public schema + product bucket',
                'database': {'file': 'loja.dump', 'sha256': digest(folder / 'loja.dump'), 'tables': stats},
                'bucket': bucket_config, 'objects': files,
                'external_image_urls': [url for url in image_urls if not url.startswith(public_prefix)],
                'complete': True}
    save(folder / 'manifesto.json', manifest)
    print('Backup concluido: ' + str(folder))
    print(f'{len(stats)} tabelas; {len(files)} fotos; {len(manifest["external_image_urls"])} URLs externas nao copiadas.')
    return folder


def verify(folder):
    folder = folder.resolve()
    if not folder.is_relative_to(PRIVATE.resolve()):
        raise RuntimeError('Selecione um backup dentro de .tools/backups')
    manifest = json.loads((folder / 'manifesto.json').read_text(encoding='utf-8'))
    if not manifest.get('complete') or digest(folder / 'loja.dump') != manifest['database']['sha256']:
        raise RuntimeError('Backup incompleto ou dump alterado')
    trial = folder / ('restauracao-' + datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ'))
    trial.mkdir(exist_ok=False)
    env = {key: value for key, value in os.environ.items() if not key.startswith('PG')}
    env.update(PGHOST='127.0.0.1', PGPORT='55439', PGUSER='postgres', PGDATABASE='postgres',
               PGSSLMODE='disable', PGCLIENTENCODING='UTF8', PGCONNECT_TIMEOUT='10')
    # Fresh cluster, bound only to loopback; never target the hosted database.
    cluster = trial / 'pgdata'
    run('initdb', ['-D', str(cluster), '-U', 'postgres', '--auth=trust', '--encoding=UTF8', '--locale=C'], env, trial)
    started = False
    try:
        run('pg_ctl', ['-D', str(cluster), '-l', str(trial / 'postgres.log'), '-o', '-h 127.0.0.1 -p 55439', '-w', 'start'], env, trial)
        started = True
        run('createdb', ['-w', 'perussi_restore'], env, trial)
        env['PGDATABASE'] = 'perussi_restore'
        # The new empty database already has public; the archive recreates it.
        query('DROP SCHEMA public;', env, trial)
        run('pg_restore', ['-w', '--exit-on-error', '--single-transaction', '--no-owner', '--no-acl',
                           '-d', 'perussi_restore', str(folder / 'loja.dump')], env, trial)
        restored = {}
        for table in manifest['database']['tables']:
            rows = json.loads(query("SET timezone='UTC'; " + table_sql(table), env, trial))
            restored[table] = fingerprint(rows)
        if restored != manifest['database']['tables']:
            raise RuntimeError('Conteudo restaurado difere do snapshot')
        for item in manifest['objects']:
            source = (folder / item['file']).resolve()
            if not source.is_relative_to(folder) or digest(source) != item['sha256']:
                raise RuntimeError('Arquivo de foto alterado ou invalido')
            destination = trial / 'fotos' / source.name
            destination.parent.mkdir(exist_ok=True)
            shutil.copyfile(source, destination)
            if digest(destination) != item['sha256']:
                raise RuntimeError('Foto restaurada difere do original')
        report = {'verified_utc': datetime.now(timezone.utc).isoformat(), 'database_restored': True,
                  'tables': restored, 'photos_restored_locally': len(manifest['objects']),
                  'storage_upload_tested': False, 'production_changed': False}
        save(folder / 'verificacao.json', report)
        with zipfile.ZipFile(folder / 'backup-verificado.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
            for name in ['loja.dump', 'manifesto.json', 'verificacao.json', *[item['file'] for item in manifest['objects']]]:
                archive.write(folder / name, name)
        print(f'Restauracao validada: {len(restored)} tabelas e {len(manifest["objects"])} fotos identicas.')
    finally:
        if started:
            run('pg_ctl', ['-D', str(cluster), '-m', 'fast', '-w', 'stop'], env, trial)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify', type=Path, help='Testa localmente um backup existente')
    parser.add_argument('--protect-existing', type=Path, help='Protege um backup ja verificado sem consultar a nuvem')
    args = parser.parse_args()
    try:
        if args.verify and args.protect_existing:
            raise ValueError('Use apenas uma opcao por vez.')
        if args.verify:
            verify(args.verify)
        else:
            from proteger_backup import ask_password, encrypt_backup
            password = ask_password()
            try:
                if args.protect_existing:
                    folder = args.protect_existing.resolve()
                    if not folder.is_relative_to(PRIVATE.resolve()):
                        raise ValueError('Selecione um backup dentro de .tools/backups')
                else:
                    folder = backup()
                    verify(folder)
                protected = encrypt_backup(folder, password)
                print('PRONTO PARA O DRIVE: ' + str(protected))
                print('Envie somente o arquivo .7z. Guarde a senha separadamente.')
                print('As copias locais originais continuam sem criptografia e nao foram apagadas.')
            finally:
                del password
    except Exception as error:
        # Never print request headers, credentials, or database rows.
        print(f'Falha: {type(error).__name__}: {error}', file=sys.stderr)
        sys.exit(1)
