# Organização do repositório

## Arquivos para o commit

Código, testes, dependências e locks, Dockerfile, configuração da Vercel, Maven Wrapper, documentação e scripts reutilizáveis. `Backup-Perussi.cmd` fica na raiz para uso no Windows; sua implementação está em `scripts/backup/`.

## Arquivos somente locais

- `.tools/backups/`: dumps, fotos, pacotes protegidos e cópias restauradas.
- `.tools/backup-python/`, `.tools/m2/`, `.tools/postgres-test/`: dependências e bancos de desenvolvimento.
- `.tools/migracao/`: histórico da migração, ferramentas e configurações privadas utilizadas pelo backup atual; não mover sem atualizar o utilitário.
- `.tools/arquivo-local/manutencao/`: scripts pontuais de alterações antigas, fora da operação diária.
- Demais arquivos de `.tools/`: fixtures, registros de processos, logs e credenciais locais. Alguns são referenciados pelos scripts, por isso conservam seus caminhos.
- `backend/*.local.properties` e `frontend/.env*`: configurações privadas.
- `backend/uploads/`: imagens antigas preservadas por compatibilidade, sem versionamento novo.
- `docs/historico-local/`: documentos de etapas anteriores, incluindo o README anterior à organização.

`node_modules`, `dist`, `target` e caches são gerados pelas ferramentas e ignorados pelo Git. Não é necessário apagar dependências antes de cada commit.

## Revisão antes do commit

1. Executar `git status --short` e revisar arquivos novos e modificados.
2. Revisar `git diff` e `git diff --cached` (arquivos preparados no índice).
3. Confirmar que nenhum segredo, backup, log ou dado de cliente aparece no diff.
4. Executar as verificações adequadas e `git diff --check`.
5. Selecionar os arquivos explicitamente. O `.gitignore` não remove arquivos já versionados: as fotos antigas foram retiradas do índice preservando as cópias no disco.

Essa remoção não apaga versões anteriores das imagens no histórico do Git. Nenhuma reescrita de histórico foi realizada.
