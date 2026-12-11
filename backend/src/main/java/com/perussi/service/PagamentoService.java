package com.perussi.service;

import com.perussi.dto.*;
import com.perussi.model.*;
import com.perussi.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class PagamentoService {
    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(PagamentoService.class);
    private final PedidoRepository pedidos;
    private final ProdutoVariacaoRepository variacoes;
    private final PixGateway gateway;
    private final TransactionTemplate tx;

    @org.springframework.beans.factory.annotation.Value("${mercadopago.cartao-habilitado:false}")
    private boolean cartaoHabilitado;
    @org.springframework.beans.factory.annotation.Value("${mercadopago.orders-public-key:}")
    private String ordersPublicKey = "";

    public record ConfiguracaoPagamento(boolean cartaoHabilitado, String publicKey, int maxParcelas,
                                         String metodo, boolean iniciado, String email) {}

    public ConfiguracaoPagamento configuracao(String email, UUID id) {
        return tx.execute(ignored -> {
            Pedido pedido = bloquear(id);
            validarDono(pedido, email);
            boolean enabled = cartaoHabilitado && !ordersPublicKey.isBlank();
            boolean iniciado = Boolean.TRUE.equals(pedido.getPagamentoSolicitado())
                    || pedido.getMercadoPagoPaymentId() != null;
            return new ConfiguracaoPagamento(enabled, enabled ? ordersPublicKey : "", 6,
                    iniciado ? ("CARTAO".equals(pedido.getMetodoPagamento()) ? "CARTAO" : "PIX") : null,
                    iniciado, pedido.getUsuario().getEmail());
        });
    }

    public PagamentoResponseDTO criarCartao(String email, CriarCartaoDTO dto) {
        if (!cartaoHabilitado || ordersPublicKey.isBlank()) {
            throw erro(HttpStatus.SERVICE_UNAVAILABLE, "Pagamento por cartão ainda não está habilitado.");
        }
        String fingerprint = fingerprint(dto);
        tx.executeWithoutResult(ignored -> {
            Pedido pedido = bloquear(dto.pedidoId());
            validarCriacao(pedido, email, "CARTAO");
            if (Boolean.TRUE.equals(pedido.getPagamentoSolicitado())
                    && pedido.getMercadoPagoPaymentId() == null
                    && !fingerprint.equals(pedido.getPagamentoTentativaHash())) {
                throw erro(HttpStatus.CONFLICT, "Já existe uma tentativa em análise. Acompanhe em Meus Pedidos.");
            }
            gateway.prepararCartao();
            pedido.setPagamentoApi("orders");
            pedido.setMetodoPagamento("CARTAO");
            pedido.setPagamentoTentativaHash(fingerprint);
            pedido.setPagamentoSolicitado(true);
        });
        return tx.execute(ignored -> {
            Pedido pedido = bloquear(dto.pedidoId());
            validarCriacao(pedido, email, "CARTAO");
            PixGateway.Pagamento pagamento = pedido.getMercadoPagoPaymentId() == null
                    ? gateway.criarCartao(pedido, dto) : gateway.consultar(pedido.getMercadoPagoPaymentId());
            aplicar(pedido, pagamento);
            return new PagamentoResponseDTO(pagamento.id(), pagamento.status(), null, null);
        });
    }

    private String fingerprint(CriarCartaoDTO dto) {
        try {
            String request = String.join("|", dto.token(), dto.bandeira(), Integer.toString(dto.parcelas()),
                    dto.documentoTipo(), dto.documentoNumero());
            return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                    .digest(request.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    public PagamentoService(PedidoRepository pedidos, ProdutoVariacaoRepository variacoes,
                            PixGateway gateway, PlatformTransactionManager manager) {
        this.pedidos = pedidos;
        this.variacoes = variacoes;
        this.gateway = gateway;
        this.tx = new TransactionTemplate(manager);
    }

    public PagamentoResponseDTO criarPagamento(String email, CriarPagamentoDTO dto) {
        if (!"PIX".equalsIgnoreCase(dto.metodoPagamento()))
            throw erro(HttpStatus.BAD_REQUEST, "Use o formulário seguro para pagar com cartão.");
        // Commit intent BEFORE talking to the provider, so a timeout cannot release stock blindly.
        tx.executeWithoutResult(ignored -> {
            Pedido pedido = bloquear(dto.pedidoId());
            validarCriacao(pedido, email, dto.metodoPagamento());
            gateway.preparar(pedido);
            pedido.setMetodoPagamento("PIX");
            pedido.setPagamentoSolicitado(true);
        });
        return tx.execute(ignored -> {
            Pedido pedido = bloquear(dto.pedidoId());
            validarCriacao(pedido, email, dto.metodoPagamento());
            PixGateway.Pagamento pagamento = pedido.getMercadoPagoPaymentId() == null
                    ? gateway.criar(pedido) : gateway.consultar(pedido.getMercadoPagoPaymentId());
            aplicar(pedido, pagamento);
            return new PagamentoResponseDTO(pagamento.id(), pagamento.status(),
                    pagamento.qrCode(), pagamento.qrCodeBase64());
        });
    }

    private void validarCriacao(Pedido pedido, String email, String metodo) {
        validarDono(pedido, email);
        if (pedido.getStatus() != StatusPedido.PENDENTE) {
            throw erro(HttpStatus.BAD_REQUEST, "Apenas pedidos pendentes podem gerar pagamento");
        }
        if (pedido.getReservaExpiraEm() != null && !pedido.getReservaExpiraEm().isAfter(LocalDateTime.now())) {
            throw erro(HttpStatus.CONFLICT, "O prazo da reserva terminou. Acompanhe o status do pedido.");
        }
        if (!Set.of("PIX", "CARTAO").contains(metodo == null ? "" : metodo.toUpperCase(Locale.ROOT))) {
            throw erro(HttpStatus.BAD_REQUEST, "Método de pagamento inválido");
        }
        if (Boolean.TRUE.equals(pedido.getPagamentoSolicitado()) || pedido.getMercadoPagoPaymentId() != null) {
            String existente = "CARTAO".equals(pedido.getMetodoPagamento()) ? "CARTAO" : "PIX";
            if (!existente.equalsIgnoreCase(metodo)) {
                throw erro(HttpStatus.CONFLICT, "Este pedido já possui um pagamento iniciado por outro método.");
            }
        }
    }

    private void validarDono(Pedido pedido, String email) {
        if (!pedido.getUsuario().getEmail().equals(email))
            throw erro(HttpStatus.FORBIDDEN, "Você não possui acesso a este pedido");
    }

    public Pedido cancelar(UUID id) {
        return tx.execute(ignored -> cancelarBloqueado(bloquear(id)));
    }

    public void expirar(UUID id) {
        tx.executeWithoutResult(ignored -> {
            Pedido pedido = bloquear(id);
            if (pedido.getStatus() == StatusPedido.PENDENTE && pedido.getReservaExpiraEm() != null
                    && !pedido.getReservaExpiraEm().isAfter(LocalDateTime.now())) {
                cancelarBloqueado(pedido);
            }
        });
    }

    private Pedido cancelarBloqueado(Pedido pedido) {
        if (pedido.getStatus() == StatusPedido.CANCELADO) return pedido;
        if (pedido.getStatus() != StatusPedido.PENDENTE) {
            throw erro(HttpStatus.CONFLICT, "Pedido pago exige tratamento de estorno; cancelamento automático não permitido");
        }
        PixGateway.Pagamento pagamento = null;
        if (pedido.getMercadoPagoPaymentId() != null) {
            pagamento = gateway.consultar(pedido.getMercadoPagoPaymentId());
        } else if (Boolean.TRUE.equals(pedido.getPagamentoSolicitado())) {
            pagamento = gateway.recuperar(pedido).orElseThrow(() ->
                    erro(HttpStatus.SERVICE_UNAVAILABLE,
                            "Pagamento com resultado incerto. Reserva mantida até conciliação."));
        }
        if (pagamento != null) {
            validarVinculo(pedido, pagamento);
            if ("approved".equals(pagamento.status())) {
                aplicar(pedido, pagamento);
                return pedido;
            }
            if (!terminalSemCobranca(pagamento.status())) pagamento = gateway.cancelar(pagamento.id());
            aplicar(pedido, pagamento);
            if (pedido.getStatus() == StatusPedido.PAGO || pedido.getStatus() == StatusPedido.CANCELADO) return pedido;
            throw erro(HttpStatus.SERVICE_UNAVAILABLE, "Pagamento ainda ativo. Estoque permanece reservado.");
        }
        liberar(pedido);
        return pedido;
    }

    public void sincronizar(String paymentId) {
        tx.executeWithoutResult(ignored -> {
            // Query the provider while holding the order lock to avoid applying stale status.
            UUID pedidoId = pedidos.findIdByPaymentId(paymentId).orElse(null);
            boolean recuperarVinculo = pedidoId == null;
            if (recuperarVinculo) {
                PixGateway.Pagamento pagamento = gateway.consultar(paymentId);
                try {
                    pedidoId = UUID.fromString(pagamento.referencia());
                } catch (IllegalArgumentException | NullPointerException ignoredReference) {
                    return; // unrelated payment in this merchant account
                }
            }
            Pedido pedido = pedidos.findLockedById(pedidoId).orElse(null);
            if (pedido == null) return;
            if (recuperarVinculo && !Boolean.TRUE.equals(pedido.getPagamentoSolicitado())) {
                throw erro(HttpStatus.CONFLICT, "Pagamento sem solicitação registrada; conciliação manual necessária");
            }
            PixGateway.Pagamento pagamento = gateway.consultar(paymentId);
            aplicar(pedido, pagamento);
        });
    }

    public void reconciliarPendente(UUID id) {
        tx.executeWithoutResult(ignored -> {
            Pedido pedido = pedidos.findLockedById(id).orElse(null);
            if (pedido == null || pedido.getStatus() != StatusPedido.PENDENTE
                    || pedido.getMercadoPagoPaymentId() == null) return;
            aplicar(pedido, gateway.consultar(pedido.getMercadoPagoPaymentId()));
        });
    }

    public void atualizarDetalhesCartao(String email, UUID id) {
        tx.executeWithoutResult(ignored -> {
            Pedido pedido = bloquear(id);
            validarDono(pedido, email);
            if (!"CARTAO".equals(pedido.getMetodoPagamento())
                    || !Set.of(StatusPedido.PAGO, StatusPedido.ENVIADO, StatusPedido.ENTREGUE).contains(pedido.getStatus())
                    || pedido.getMercadoPagoPaymentId() == null) {
                throw erro(HttpStatus.CONFLICT, "Detalhes disponíveis somente para pedidos pagos com cartão");
            }
            if (pedido.getPagamentoParcelas() != null && pedido.getPagamentoTotalPago() != null) return;
            aplicar(pedido, gateway.consultar(pedido.getMercadoPagoPaymentId()));
            if (pedido.getPagamentoParcelas() == null || pedido.getPagamentoTotalPago() == null)
                throw erro(HttpStatus.BAD_GATEWAY, "O Mercado Pago ainda não retornou os detalhes do parcelamento. Tente novamente mais tarde.");
        });
    }

    private void validarVinculo(Pedido pedido, PixGateway.Pagamento pagamento) {
        boolean idConhecido = pagamento.id().equals(pedido.getMercadoPagoPaymentId());
        boolean referenciaCorreta = pedido.getId().toString().equals(pagamento.referencia());
        if ((!idConhecido && !referenciaCorreta)
                || (pedido.getMercadoPagoPaymentId() != null && !idConhecido)
                || (pedido.getMetodoPagamento() != null && !pedido.getMetodoPagamento().equals(pagamento.metodo()))
                || pagamento.total() == null || pedido.getTotal().compareTo(pagamento.total()) != 0) {
            throw erro(HttpStatus.CONFLICT, "Pagamento divergente; conciliação manual necessária");
        }
    }

    private void aplicar(Pedido pedido, PixGateway.Pagamento pagamento) {
        validarVinculo(pedido, pagamento);
        pedido.setMercadoPagoPaymentId(pagamento.id());
        pedido.setMercadoPagoStatus(pagamento.status());
        pedido.setMetodoPagamento(pagamento.metodo());
        if ("CARTAO".equals(pagamento.metodo()) && "approved".equals(pagamento.status())
                && pagamento.parcelas() != null && pagamento.parcelas() > 0
                && pagamento.totalPago() != null && pagamento.totalPago().compareTo(pedido.getTotal()) >= 0) {
            pedido.setPagamentoParcelas(pagamento.parcelas());
            pedido.setPagamentoTotalPago(pagamento.totalPago());
        }
        if (pedido.getStatus() != StatusPedido.PENDENTE) {
            if (pedido.getStatus() == StatusPedido.CANCELADO && "approved".equals(pagamento.status())) {
                log.error("Pagamento aprovado após cancelamento do pedido {}: revisar e estornar manualmente", pedido.getId());
            }
            return;
        }
        if ("approved".equals(pagamento.status())) {
            pedido.setStatus(StatusPedido.PAGO);
        } else if (terminalSemCobranca(pagamento.status())) {
            liberar(pedido);
        }
    }

    private boolean terminalSemCobranca(String status) {
        return Set.of("cancelled", "rejected").contains(status == null ? "" : status);
    }

    private void liberar(Pedido pedido) {
        if (pedido.getStatus() != StatusPedido.PENDENTE) return;
        pedido.getItens().stream().sorted(Comparator.comparing(item -> item.getVariacao().getId()))
                .forEach(item -> {
                    if (variacoes.liberar(item.getVariacao().getId(), item.getQuantidade()) != 1)
                        throw erro(HttpStatus.CONFLICT, "Variação não encontrada para devolver estoque");
                });
        pedido.setStatus(StatusPedido.CANCELADO);
    }

    private Pedido bloquear(UUID id) {
        return pedidos.findLockedById(id).orElseThrow(() -> erro(HttpStatus.NOT_FOUND, "Pedido não encontrado"));
    }

    private ResponseStatusException erro(HttpStatus status, String mensagem) {
        return new ResponseStatusException(status, mensagem);
    }
}
