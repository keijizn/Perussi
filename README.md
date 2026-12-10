# Perussi

Loja com React, TypeScript e Vite no frontend; Spring Boot e PostgreSQL no backend. As fotos ficam no Supabase Storage e o PIX usa Mercado Pago Orders.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `frontend/` | Aplicação web, testes de sessão e configuração da Vercel |
| `backend/` | API, testes Java, Maven Wrapper e Dockerfile da Render |
| `docs/` | Configuração, operação e resultados dos testes |
| `scripts/backup/` | Backup, criptografia, dependências e testes |
| `scripts/stop-sandbox.ps1` | Encerramento do ambiente local registrado |
| `Backup-Perussi.cmd` | Atalho Windows para gerar backups protegidos |
| `.tools/` | Ferramentas, bancos, backups e credenciais locais; ignorado pelo Git |

As páginas estão agrupadas em `catalog`, `account`, `orders` e `admin`. A API separa controladores, serviços, repositórios, modelos, DTOs e segurança.

## Desenvolvimento

Requisitos: Node.js 22, npm, JDK 17 ou 21 e PostgreSQL. O projeto compila para Java 17. O Maven Wrapper baixa o Maven no primeiro uso.

Frontend:

```powershell
cd frontend
npm ci
npm run dev
```

Abra `http://localhost:5173`. A API padrão é `http://localhost:8080/api`; configure `VITE_API_URL` em `frontend/.env.local` para mudar. Variáveis `VITE_*` são públicas: nunca colocar senhas ou chaves privadas nelas.

Backend, em outro terminal:

```powershell
cd backend
$env:DB_PASSWORD = 'senha-do-postgresql-local'
$env:MERCADOPAGO_ACCESS_TOKEN = 'credencial-de-teste'
# Gerar uma chave aleatória local sem imprimi-la.
$jwtBytes = New-Object byte[] 48
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($jwtBytes)
$rng.Dispose()
$env:JWT_SECRET = [Convert]::ToBase64String($jwtBytes)
.\mvnw.cmd spring-boot:run
```

O banco padrão é `perussi` em `localhost:5433`. Configure `SPRING_DATASOURCE_URL` e `SPRING_DATASOURCE_USERNAME` para outro banco. Em ambiente persistente, preserve a chave JWT num gerenciador de segredos: alterá-la encerra as sessões existentes. Os arquivos `*.local.properties` são privados; o backend não carrega `.env` automaticamente. O perfil `sandbox` usa um banco local separado e não deve apontar para a loja.

## Verificações

```powershell
# Em frontend/
npm test
npm run build

# Em backend/
.\mvnw.cmd test

# Na raiz, com o ambiente de backup instalado
.\.tools\backup-python\Scripts\python.exe -B scripts/backup/test_proteger_backup.py
```

Os testes Java usam mocks e H2 para cenários locais; não equivalem a uma compra real. O Dockerfile compila o backend sem executar os testes: validá-los antes de publicar.

## Operação

- Frontend na Vercel; backend na Render; PostgreSQL e fotos no Supabase.
- Credenciais ficam nas configurações privadas do backend, nunca no frontend ou no Git.
- Novos pedidos atendem Curitiba/PR, com CEP validado e frete fixo de R$ 15. ViaCEP tem alternativa BrasilAPI em falhas técnicas.
- A reserva de estoque dura 30 minutos por padrão (`RESERVA_MINUTOS`). Cancelamento e expiração consultam o provedor antes de liberar estoque. Erros ou resultados incertos exigem nova consulta, não liberação por suposição.
- PIX é reutilizado por pedido. A confirmação exige valor e referência correspondentes no Mercado Pago.
- Orders usa `MERCADOPAGO_CREATION_API=orders`, `MERCADOPAGO_ORDERS_ACCESS_TOKEN` e `MERCADOPAGO_ORDERS_WEBHOOK_SECRET`. A URL `/api/webhooks/mercadopago` e o evento Order devem ser configurados na mesma aplicação que criou o pagamento. `MERCADOPAGO_NOTIFICATION_URL` é usado pelo adaptador legado de Payments.
- O painel permite pendente → cancelado, pago → enviado e enviado → entregue. O cliente não marca pagamentos como aprovados manualmente.
- O backend concilia pagamentos pendentes com ID remoto periodicamente, enquanto estiver ativo, sem depender da tela do cliente. Pedidos sem ID remoto exigem recuperação pelo fluxo existente ou revisão manual.
- Uploads novos usam Supabase. `backend/uploads/` e o mapeamento HTTP são mantidos para imagens antigas locais; os arquivos não entram em novos commits.

## Documentação

- [Confirmação de e-mail](docs/CONFIRMACAO_EMAIL.md)
- [Recuperação de senha](docs/RECUPERACAO_SENHA.md)
- [Fotos dos produtos](docs/FOTOS_PRODUTOS.md)
- [Backup e recuperação](docs/BACKUP.md)
- [Validações do Mercado Pago](docs/TESTE_MERCADO_PAGO.md)
- [Organização e revisão do commit](docs/ORGANIZACAO.md)
- [Template de e-mail compartilhado](docs/emailjs-conta.html)

## Situação atual

Em novembro de 2026 foram validados cadastro e confirmação de e-mail, recuperação de senha, upload público de fotos, limite de estoque e o fluxo de PIX de teste até entregue. Em 26/11, o webhook automático de Orders recebeu HTTP 200 após a correção da assinatura. O backup do banco e das fotos foi restaurado localmente, e uma cópia criptografada foi enviada manualmente ao Drive.

O novo visual mantém os temas claro e escuro e foi conferido em celular, tablet e computador. Cartão está integrado somente para teste, com até 6 parcelas: aprovação, recusa e repetição sem duplicação foram verificadas no Mercado Pago. A configuração e os passos para validar o webhook publicado estão em [Validações do Mercado Pago](docs/TESTE_MERCADO_PAGO.md).

Ainda faltam catálogo real e conteúdo da criadora, validação do cartão após publicar, configuração e teste controlado de pagamentos reais/estorno e decisões de hospedagem. A página Sobre e o plano pago foram adiados. Testes de sandbox não significam que pagamentos reais estejam prontos.
