package com.perussi.service;

import com.perussi.dto.*;
import com.perussi.model.*;
import com.perussi.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CartaoServiceTest {
    PedidoRepository pedidos = mock(PedidoRepository.class);
    ProdutoVariacaoRepository variacoes = mock(ProdutoVariacaoRepository.class);
    PixGateway gateway = mock(PixGateway.class);
    PlatformTransactionManager manager = mock(PlatformTransactionManager.class);
    PagamentoService service;
    Pedido pedido;
    CriarCartaoDTO dto;
    UUID variacao = UUID.randomUUID();

    @BeforeEach void setup() {
        when(manager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        service = new PagamentoService(pedidos, variacoes, gateway, manager);
        ReflectionTestUtils.setField(service, "cartaoHabilitado", true);
        ReflectionTestUtils.setField(service, "ordersPublicKey", "TEST-public");
        pedido = Pedido.builder().id(UUID.randomUUID()).status(StatusPedido.PENDENTE)
                .total(new BigDecimal("25.00")).reservaExpiraEm(LocalDateTime.now().plusMinutes(30))
                .usuario(Usuario.builder().email("dono@example.com").build())
                .itens(List.of(PedidoItem.builder().quantidade(1)
                        .variacao(ProdutoVariacao.builder().id(variacao).build()).build())).build();
        dto = new CriarCartaoDTO(pedido.getId(), "test-token-123", "master", 6, "CPF", "12345678909");
        when(pedidos.findLockedById(pedido.getId())).thenReturn(Optional.of(pedido));
        when(pedidos.findIdByPaymentId("ORDTEST123")).thenReturn(Optional.of(pedido.getId()));
        when(variacoes.liberar(variacao, 1)).thenReturn(1);
    }

    PixGateway.Pagamento payment(String status) {
        return new PixGateway.Pagamento("ORDTEST123", status, pedido.getTotal(), pedido.getId().toString(), null, null, "CARTAO");
    }

    @Test void disabledOrForeignOrderNeverCallsProvider() {
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.criarCartao("outro@example.com", dto)).getStatusCode().value());
        assertEquals(403, assertThrows(ResponseStatusException.class,
                () -> service.configuracao("outro@example.com", pedido.getId())).getStatusCode().value());
        ReflectionTestUtils.setField(service, "cartaoHabilitado", false);
        assertThrows(ResponseStatusException.class, () -> service.criarCartao("dono@example.com", dto));
        assertEquals("", service.configuracao("dono@example.com", pedido.getId()).publicKey());
        verifyNoInteractions(gateway, variacoes);
    }

    @Test void historicalDetailsRequireOwnerAndOnlyQueryExistingPayment() {
        pedido.setMetodoPagamento("CARTAO");
        pedido.setMercadoPagoPaymentId("ORDTEST123");
        pedido.setStatus(StatusPedido.ENTREGUE);
        assertThrows(ResponseStatusException.class,
                () -> service.atualizarDetalhesCartao("outro@example.com", pedido.getId()));
        verifyNoInteractions(gateway);
        when(gateway.consultar("ORDTEST123")).thenReturn(new PixGateway.Pagamento(
                "ORDTEST123", "approved", pedido.getTotal(), pedido.getId().toString(),
                null, null, "CARTAO", 3, new BigDecimal("27.81")));
        service.atualizarDetalhesCartao("dono@example.com", pedido.getId());
        assertEquals(3, pedido.getPagamentoParcelas());
        assertEquals(new BigDecimal("27.81"), pedido.getPagamentoTotalPago());
        assertEquals(new BigDecimal("25.00"), pedido.getTotal());
        assertEquals(StatusPedido.ENTREGUE, pedido.getStatus());
        service.atualizarDetalhesCartao("dono@example.com", pedido.getId());
        verify(gateway, times(1)).consultar("ORDTEST123");
        verifyNoMoreInteractions(gateway);
        verifyNoInteractions(variacoes);
    }

    @Test void approvedMetadataSurvivesRepeatedWebhooksWithoutDetails() {
        when(gateway.criarCartao(pedido, dto)).thenReturn(new PixGateway.Pagamento(
                "ORDTEST123", "approved", pedido.getTotal(), pedido.getId().toString(),
                null, null, "CARTAO", 3, new BigDecimal("27.81")));
        service.criarCartao("dono@example.com", dto);
        when(gateway.consultar("ORDTEST123")).thenReturn(payment("approved"));
        service.sincronizar("ORDTEST123");
        assertEquals(3, pedido.getPagamentoParcelas());
        assertEquals(new BigDecimal("27.81"), pedido.getPagamentoTotalPago());
        assertEquals(StatusPedido.PAGO, pedido.getStatus());
    }

    @Test void noNewChargeWhenPixWasStartedEvenWithoutRemoteId() {
        pedido.setPagamentoSolicitado(true);
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.criarCartao("dono@example.com", dto)).getStatusCode().value());
        verifyNoInteractions(gateway, variacoes);
    }

    @Test void uncertainCardCannotBeReplacedByPixOrAnotherToken() {
        when(gateway.criarCartao(pedido, dto)).thenThrow(new IllegalStateException("timeout"));
        assertThrows(IllegalStateException.class, () -> service.criarCartao("dono@example.com", dto));
        assertTrue(pedido.getPagamentoSolicitado());
        assertNotEquals(dto.token(), pedido.getPagamentoTentativaHash());
        assertThrows(ResponseStatusException.class, () -> service.criarPagamento("dono@example.com", new CriarPagamentoDTO(pedido.getId(), "PIX")));
        var other = new CriarCartaoDTO(pedido.getId(), "different-token", "master", 6, "CPF", "12345678909");
        assertThrows(ResponseStatusException.class, () -> service.criarCartao("dono@example.com", other));
        doReturn(payment("pending")).when(gateway).criarCartao(pedido, dto);
        service.criarCartao("dono@example.com", dto);
        assertEquals("ORDTEST123", pedido.getMercadoPagoPaymentId());
        verify(gateway, times(2)).criarCartao(pedido, dto);
        verifyNoInteractions(variacoes);
    }

    @Test void repeatedSubmissionQueriesAndWebhookDoesNotRegressDeliveredOrder() {
        when(gateway.criarCartao(pedido, dto)).thenReturn(payment("pending"));
        when(gateway.consultar("ORDTEST123")).thenReturn(payment("pending"));
        service.criarCartao("dono@example.com", dto);
        service.criarCartao("dono@example.com", dto);
        verify(gateway, times(1)).criarCartao(pedido, dto);
        when(gateway.consultar("ORDTEST123")).thenReturn(payment("approved"));
        service.sincronizar("ORDTEST123");
        assertEquals(StatusPedido.PAGO, pedido.getStatus());
        assertEquals("CARTAO", pedido.getMetodoPagamento());
        pedido.setStatus(StatusPedido.ENTREGUE);
        service.sincronizar("ORDTEST123");
        assertEquals(StatusPedido.ENTREGUE, pedido.getStatus());
        verifyNoInteractions(variacoes);
    }

    @Test void declineReleasesStockOnceAndRequiresNewOrder() {
        when(gateway.criarCartao(pedido, dto)).thenReturn(payment("rejected"));
        service.criarCartao("dono@example.com", dto);
        assertEquals(StatusPedido.CANCELADO, pedido.getStatus());
        assertThrows(ResponseStatusException.class, () -> service.criarCartao("dono@example.com", dto));
        service.cancelar(pedido.getId());
        verify(variacoes, times(1)).liberar(variacao, 1);
    }

    @Test void pendingCardIsNotReleasedWithoutCancellationConfirmation() {
        when(gateway.criarCartao(pedido, dto)).thenReturn(payment("pending"));
        service.criarCartao("dono@example.com", dto);
        when(gateway.consultar("ORDTEST123")).thenReturn(payment("pending"));
        when(gateway.cancelar("ORDTEST123")).thenReturn(payment("approved"));
        service.cancelar(pedido.getId());
        assertEquals(StatusPedido.PAGO, pedido.getStatus());
        verifyNoInteractions(variacoes);
    }

    @Test void mismatchedMethodOrAmountIsNeverApplied() {
        when(gateway.criarCartao(pedido, dto)).thenReturn(new PixGateway.Pagamento("ORDTEST123", "approved", pedido.getTotal(), pedido.getId().toString(), null, null));
        assertThrows(ResponseStatusException.class, () -> service.criarCartao("dono@example.com", dto));
        assertEquals(StatusPedido.PENDENTE, pedido.getStatus());
        verifyNoInteractions(variacoes);
    }

    @Test void expiredOrderNeverCreatesCardPayment() {
        pedido.setReservaExpiraEm(LocalDateTime.now().minusSeconds(1));
        assertEquals(409, assertThrows(ResponseStatusException.class,
                () -> service.criarCartao("dono@example.com", dto)).getStatusCode().value());
        verifyNoInteractions(gateway);
    }
}
