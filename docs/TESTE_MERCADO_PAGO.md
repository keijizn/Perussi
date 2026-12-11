# Validações do Mercado Pago

## Confirmado em ambiente de teste

- Geração de PIX e recuperação do mesmo pagamento por pedido.
- Frete de R$ 15 para Curitiba, validação de CEP e reserva de estoque.
- Cancelamento de pagamento pendente e devolução de estoque.
- Aprovação consultada no provedor, sem confirmação manual do cliente.
- Notificação automática `order.processed` entregue com HTTP 200 em 26/11/2026, pela aplicação vendedora de teste correta. O corpo tinha `live_mode: false`, valor e referência correspondentes ao pedido.
- Pedido pago na loja e transições para enviado e entregue visíveis ao comprador.

## Ajustes relevantes

A URL e a assinatura do webhook precisam pertencer à aplicação que criou a Order. A aplicação da conta principal e a aplicação vendedora de teste são distintas.

O cálculo HMAC usa o ID alfanumérico em minúsculas; o ID original permanece na consulta ao provedor. Correção no commit `feac1e6`. Os testes cobrem assinatura de Orders, vínculo do corpo, segredo incorreto e compatibilidade com IDs numéricos do adaptador legado.

Sucesso no simulador não prova entrega espontânea. O pedido ficar pago também não prova sozinho o webhook: o backend concilia pagamentos periodicamente. Conferir a entrega automática no histórico do recurso no provedor.

## Limites

Não foi realizada compra real. Configuração de produção, compra controlada e estorno ainda precisam ser validados antes de vender. Cartão está implementado somente para teste, conforme a seção abaixo. A disponibilidade do backend influencia o recebimento; acompanhar falhas e novas tentativas no provedor.

IDs, payloads, logs e credenciais ficam no histórico local ignorado pelo Git, não nesta documentação pública.

## Cartão de crédito — validação local em 04/12/2026

O Card Payment Brick do Mercado Pago coleta os dados em campos protegidos. O backend recebe somente token, bandeira, parcelas e identificação do pagador; número do cartão, validade e CVV não passam pela API da loja. O valor e o email usados na cobrança vêm do pedido autenticado no servidor.

- Até 6 parcelas nos testes, com os juros e totais apresentados pelo Mercado Pago. Não há promessa de parcelamento sem juros; a política definitiva depende da proprietária.
- A tela não gera PIX automaticamente. Depois da primeira tentativa, o método fica vinculado ao pedido, inclusive se a conexão cair antes de retornar o identificador da cobrança.
- Uma repetição usa a mesma chave de idempotência. O banco guarda apenas o hash da solicitação tokenizada, nunca o token ou os dados brutos do cartão. Se houver resultado incerto, outro token não pode substituir aquela tentativa.
- Recusa HTTP 402 com uma Order identificável é consultada por GET antes de aplicar o resultado. Recusa confirmada cancela o pedido e devolve o estoque uma única vez. Erros ou resultados incertos mantêm a reserva.
- Aprovação em 6 parcelas e recusa foram verificadas na API de teste usando o cliente Java da aplicação e tokens gerados pelo formulário oficial. Repetições retornaram o mesmo identificador, sem cobrança duplicada.
- Testes automatizados cobrem propriedade do pedido, autenticação, limite de parcelas, reserva expirada, conflito entre métodos, repetição, recusa, cancelamento concorrente com aprovação, estoque e não regressão de pedidos entregues.

### Configuração

No backend, configurar `MERCADOPAGO_ORDERS_PUBLIC_KEY` com a chave pública da mesma aplicação do `MERCADOPAGO_ORDERS_ACCESS_TOKEN` e `MERCADOPAGO_ORDERS_WEBHOOK_SECRET`. Habilitar a opção com `MERCADOPAGO_CARTAO_HABILITADO=true`. O padrão é desabilitado, e nenhuma credencial privada é enviada ao navegador.

Para execução local, as propriedades equivalentes são `mercadopago.orders-public-key` e `mercadopago.cartao-habilitado`, em `backend/mercadopago.local.properties` (ignorado pelo Git). Esta versão verifica a conta remota antes da primeira tentativa e exige a marca `test_user`; não permite habilitar cartão em uma conta real apenas mudando a chave.

### Verificação após publicar em ambiente de teste

1. Publicar backend e frontend, configurar as variáveis da mesma aplicação de teste e manter o webhook de Orders apontando para `/api/webhooks/mercadopago`.
2. Criar um pedido de teste pela loja e selecionar cartão. Usar os dados fictícios da [documentação oficial](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/integration-test/cards), nunca um cartão real.
3. Conferir uma aprovação e uma recusa, status no histórico da loja e estoque. A recusa confirmada exige um novo pedido para uma nova tentativa.
4. Conferir a notificação espontânea desse cartão no painel do provedor e o HTTP 200. Os testes locais não substituem essa validação do webhook publicado.
5. Se a conexão cair, usar “Consultar a mesma tentativa”. Após recarregar a página, o token não é recuperado do armazenamento: acompanhar a confirmação do pedido. Sem identificador remoto nem webhook, o resultado precisa de conciliação manual; não liberar estoque nem tentar outra cobrança às cegas.

Referências da integração: [cartões via Orders](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/cards) e [configuração das parcelas](https://www.mercadopago.com.br/developers/en/docs/checkout-api-orders/additional-settings/websites/behavior-customizations).

### Validação publicada em 10/12/2026 e detalhes do parcelamento

Aprovação, recusa com devolução de estoque e aprovação em três parcelas foram verificadas no site publicado em ambiente de teste. As notificações espontâneas de aprovação e recusa retornaram HTTP 200. O payload do pagamento parcelado confirmou valor do pedido de R$ 25,00, três parcelas e total pago de R$ 27,81.

O backend passa a guardar parcelas e total pago confirmados pela consulta ao provedor, em campos opcionais do pedido. O valor do pedido, frete e faturamento da loja não incorporam os juros do financiamento. Meus Pedidos e a administração mostram esses valores separadamente; quando a divisão não é exata em centavos, o valor por parcela é indicado como aproximado.

Pedidos anteriores podem não ter esses campos. Ao abrir Meus Pedidos, a interface consulta automaticamente os detalhes que faltam para os pedidos pagos com cartão. Essa ação exige autenticação do dono do pedido; não cria pagamento, não altera estoque e preserva o estado de envio/entrega. Cada pedido tem uma tentativa automática por montagem da tela, sem repetição contínua em caso de erro; se falhar, aparece “Tentar novamente”. Dados já salvos são exibidos diretamente. Sem dados confirmados, a interface informa a ausência em vez de inventar valores.

Após publicar esta atualização, conferir a exibição automática do pedido parcelado anterior. As duas novas colunas são opcionais e são acrescentadas pela configuração atual do Hibernate (`ddl-auto=update`); não é necessária uma nova variável de ambiente.
