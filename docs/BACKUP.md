# Backup da loja

O script `scripts/backup/backup-loja.py` copia o schema `public` do PostgreSQL e os arquivos do bucket de produtos. Um dump do banco sozinho não contém os bytes das fotos.

## Executar neste computador

Neste computador, dê dois cliques em `Backup-Perussi.cmd`. Digite e repita uma senha de pelo menos 12 caracteres (ela não aparece na tela). Prefira uma frase longa e exclusiva ou uma senha gerada pelo seu gerenciador. Guarde a senha separadamente: ela não é salva pelo script e não pode ser recuperada por ele.

Requer Python 3.11+, as dependências de `scripts/backup/requirements-backup.txt` e PostgreSQL 18 em `.tools/migracao/postgres18/pgsql/bin`. O ambiente Python isolado já foi instalado em `.tools/backup-python`. As configurações privadas existentes ficam em `.tools/migracao/supabase.local.properties` e `backend/storage.local.properties`. Não incluir esses arquivos no GitHub.

```powershell
.\.tools\backup-python\Scripts\python.exe scripts/backup/backup-loja.py
```

O comando cria uma pasta com data UTC em `.tools/backups`, faz o backup, testa sua restauração e gera um `.7z` protegido com AES-256 e cabeçalho criptografado. A senha fica somente na memória do processo, sem ser passada em argumentos ou variáveis de ambiente. O pacote é reaberto e sua integridade conferida antes de ser anunciado como pronto para o Drive. Não altera o banco nem o Storage da loja. Para repetir somente a verificação, sem gerar outro pacote protegido:

```powershell
.\.tools\backup-python\Scripts\python.exe scripts/backup/backup-loja.py --verify .tools/backups/PASTA_DO_BACKUP
```

O teste inicia um PostgreSQL separado, somente em `127.0.0.1:55439`, restaura numa base nova e encerra o servidor ao concluir. A porta precisa estar livre. Não iniciar o backend contra essa base. Os diretórios locais de teste são preservados para inspeção.

## Conteúdo e validação

- `loja.dump`: tabelas, dados, índices e restrições do schema `public`, sem credenciais nem permissões de proprietário.
- `fotos/`: cópias binárias das imagens. O manifesto associa cada arquivo ao nome original no bucket e ao tipo de conteúdo.
- `manifesto.json`: configuração do bucket, quantidades e hashes SHA-256. Só é escrito quando a cópia foi concluída. URLs externas são informadas separadamente e não são baixadas.
- `verificacao.json`: resultado da restauração local e comparação de todas as linhas e imagens.
- `backup-verificado.zip`: pacote transportável criado após a verificação; não inclui o cluster temporário nem arquivos de configuração secretos.
- `perussi-backup-DATA.7z`: pacote criptografado pronto para enviar ao Drive. Inclui diretamente dump, imagens, manifesto e relatório; não exige descompactar um ZIP interno.

Para proteger uma cópia existente já verificada, sem baixar tudo novamente:

```powershell
.\Backup-Perussi.cmd --protect-existing .tools/backups/PASTA_DO_BACKUP
```

O programa não sobrescreve arquivos protegidos existentes. Se houver falha, não envie arquivos `.partial`. Para recuperar, abra o `.7z` com um programa compatível, como 7-Zip, e digite a senha.

O dump e as comparações usam o mesmo snapshot PostgreSQL, evitando divergências por alterações simultâneas no banco. O script confere se a listagem do Storage mudou durante a cópia e se as imagens de produtos no snapshot estão presentes. Banco e Storage não possuem uma transação única: para uma migração definitiva, interromper cadastros e alterações durante a cópia final.

## Proteção e frequência

Os arquivos incluem dados pessoais, endereços e hashes de senhas. São privados e ignorados pelo Git. **Somente o pacote `.7z` é criptografado**: o dump, o ZIP, as fotos e os bancos de teste locais continuam sem proteção por senha. Eles são preservados, não apagados automaticamente. Envie apenas o `.7z` para uma pasta privada do Google Drive, sem compartilhamento por link. Mantenha verificação em duas etapas na conta e proteção do disco deste computador. Não anexar backups a commits ou conversas.

Executar antes de mudanças importantes e, quando houver vendas, definir uma rotina diária com o computador ligado ou um serviço apropriado. Sugestão de retenção: 7 cópias diárias e 4 semanais, sem excluir a última cópia comprovadamente restaurável. Nenhum agendamento ou envio externo é instalado automaticamente por este script. Repetir a restauração periodicamente.

## Recuperação em caso de problema

1. Descompactar uma cópia verificada e conferir os hashes do manifesto.
2. Restaurar primeiro em um PostgreSQL isolado com `pg_restore --single-transaction --exit-on-error --no-owner --no-acl`. Nunca apontar uma restauração de teste para a loja.
3. Recriar as configurações do bucket e enviar cada imagem pelo Storage API, usando o nome original e o MIME do manifesto. Os arquivos `.bin` são imagens originais, sem conversão. O script testa a cópia local das fotos, **não** o upload a outro projeto Supabase.
4. Se mudar o projeto, atualizar as URLs públicas dos produtos e as variáveis da Render. Credenciais, roles, extensões externas, schemas gerenciados do Supabase e configurações de Render/Mercado Pago/EmailJS não fazem parte deste backup da aplicação.
5. Validar catálogo, contas e pedidos no destino; só depois planejar a troca da loja com backup final e interrupção das escritas. Uma cópia antiga pode conter pagamentos pendentes já aprovados: conciliar com o Mercado Pago antes de reabrir vendas.

Referência: https://supabase.com/docs/guides/platform/backups
