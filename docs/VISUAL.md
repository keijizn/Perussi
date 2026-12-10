# Visual Perussi

Reformulação local baseada nas referências e na logo fornecidas pela proprietária via usuário. Não implica publicação nem ativação de novos meios de pagamento.

## Identidade e imagens

- `frontend/public/images/perussi-logo.png`: logo oficial enviada pelo usuário, preservada sem redesenho. O enquadramento e a versão clara são feitos por CSS.
- `frontend/public/images/editorial-ivory.png`: imagem editorial provisória gerada com IA, autorizada pelo usuário. Direção: modelo adulta em vestido marfim, parede clara, luz natural e espaço à esquerda para o título.
- `frontend/public/images/editorial-chocolate.png`: imagem editorial provisória gerada com IA, autorizada pelo usuário. Direção: modelo adulta em blusa marrom drapeada, retrato centralizado, luz natural e fundo neutro.
- As fotos e informações dos produtos vêm da API existente; os banners não substituem fotos de produtos.
- As imagens provisórias devem ser trocadas pelas fotos finais aprovadas pela marca. Os componentes de banner estão em `frontend/src/components/Storefront.tsx` e nas páginas Home e Products.

## Comportamentos preservados

Cadastro, login, confirmação e recuperação de e-mail/senha, perfil, favoritos, carrinho, checkout com validação de CEP, PIX, acompanhamento de pedidos e administração de produtos/estoque/pedidos.

Tema claro para novas visitas; a preferência salva por quem já usa o site continua sendo respeitada. A alternância fica no cabeçalho, também no celular.

Frete de R$ 15 para Curitiba. Não há anúncios de frete grátis, cupom, boleto ou newsletter. Cartão permanece indisponível, identificado como “em breve”; parcelamento requer a integração de pagamento correspondente. Conteúdo institucional definitivo continua pendente da proprietária.

O catálogo permite busca, categoria, tamanho, cor e ordenação. Tamanho e cor devem corresponder à mesma variação. A troca da variação na página do produto reinicia a quantidade para evitar exceder o novo estoque.

## Verificação local

- Compilação TypeScript/Vite e os 7 testes existentes de sessão.
- Navegador Edge automatizado, com respostas de API fictícias e sem operações na loja publicada.
- Telas de catálogo, conta, checkout, pagamento, pedidos e administração verificadas em 320, 390, 768 e 1440 px. Home, catálogo e checkout conferidos adicionalmente em 1024 px.
- Tema escuro e persistência da preferência; menu mobile e busca; limite de quantidade e troca de variação; adição ao carrinho e notificação; favoritos; checkout com CEP válido; login; mudança de status administrativo; erro de catálogo e nova tentativa.
- Nenhum erro de execução nem transbordamento horizontal detectado nas verificações registradas.
- Capturas e scripts de inspeção ficam em `.tools/redesign-qa/`, `.tools/redesign-qa.cjs` e `.tools/redesign-final.cjs`, ignorados pelo Git. Os dados mostrados nessas capturas são de teste.

Antes de publicar, revisar o visual com a proprietária e repetir a compra de teste na versão publicada. A verificação visual local não equivale a um novo teste real do Mercado Pago.

## Prévia funcional local

A pedido do usuário, o servidor de prévia `.tools/visual-preview.cjs` passou a encaminhar todos os métodos da API para o backend da Render. O bloqueio de alterações usado na primeira revisão visual foi removido. O endereço local é `http://127.0.0.1:5177` enquanto esse processo estiver em execução.

Essa prévia usa as contas e os dados reais da loja. A autenticação JWT, as permissões administrativas e as regras de estoque, entrega e pedidos continuam sob responsabilidade do backend existente. O proxy local não concede acesso às rotas protegidas sem login.

Conferência da conexão: página e catálogo retornaram 200; carrinho e pedidos administrativos sem autenticação retornaram 401; tentativa de login com credenciais fictícias retornou 400, conforme o contrato do AuthController. Não foram criados pedidos nem alterados produtos nessa conferência. O teste com login válido deve ser feito pelo usuário com sua própria conta.
