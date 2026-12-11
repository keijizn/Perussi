package com.perussi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.perussi.model.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import java.net.http.*;
import java.math.BigDecimal;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MercadoPagoOrdersClientTest {
    @Test void installmentsKeepMerchantAmountSeparateFromChargedAmount() throws Exception {
        var order = json.readTree("""
            {"id":"ORDTEST123", "external_reference":"ref", "total_amount":"25.00",
             "total_paid_amount":"27.81", "status":"processed", "status_detail":"accredited",
             "transactions":{"payments":[{"amount":"25.00", "paid_amount":"27.81",
             "status":"processed", "status_detail":"accredited",
             "payment_method":{"id":"master","type":"credit_card","installments":3}}]}}
            """);
        var result = MercadoPagoOrdersClient.converter(order);
        assertEquals(new BigDecimal("25.00"), result.total());
        assertEquals(new BigDecimal("27.81"), result.totalPago());
        assertEquals(3, result.parcelas());
        var payment = (com.fasterxml.jackson.databind.node.ObjectNode) order.path("transactions").path("payments").get(0);
        payment.put("paid_amount", "28.00");
        assertNull(MercadoPagoOrdersClient.converter(order).totalPago());
        assertEquals("approved", MercadoPagoOrdersClient.converter(order).status());
        payment.remove("paid_amount");
        assertNull(MercadoPagoOrdersClient.converter(order).parcelas());
    }

    @Test void declinedCreationWith402IsQueriedBeforeReturningRejection() throws Exception {
        HttpClient http = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> declined = mock(HttpResponse.class);
        @SuppressWarnings("unchecked") HttpResponse<String> confirmed = mock(HttpResponse.class);
        when(declined.statusCode()).thenReturn(402);
        when(declined.body()).thenReturn("{\"errors\":[{\"code\":\"failed\"}],\"data\":{\"id\":\"ORD01TEST\"}}");
        when(confirmed.statusCode()).thenReturn(200);
        when(confirmed.body()).thenReturn(response("failed", "failed").replace("\"id\":\"pix\"", "\"id\":\"master\",\"type\":\"credit_card\""));
        when(http.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()))
                .thenReturn(declined, confirmed);
        var client = new MercadoPagoOrdersClient("test-only", json, http);
        var pedido = Pedido.builder().id(UUID.randomUUID()).total(new BigDecimal("50.00"))
                .usuario(Usuario.builder().email("owner@example.com").build()).build();
        var dto = new com.perussi.dto.CriarCartaoDTO(pedido.getId(), "test-token-123", "master", 6, "CPF", "12345678909");
        assertEquals("rejected", client.criarCartao(pedido, dto).status());
        var requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http, times(2)).send(requests.capture(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
        assertEquals("GET", requests.getAllValues().get(1).method());
        assertEquals("/v1/orders/ORD01TEST", requests.getAllValues().get(1).uri().getPath());
    }

    @Test void declinedCreationWithoutReliableOrderIdStaysUncertain() throws Exception {
        HttpClient http = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> declined = mock(HttpResponse.class);
        when(declined.statusCode()).thenReturn(402);
        when(declined.body()).thenReturn("{\"errors\":[{\"code\":\"failed\"}]}");
        when(http.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(declined);
        var pedido = Pedido.builder().id(UUID.randomUUID()).total(new BigDecimal("50.00"))
                .usuario(Usuario.builder().email("owner@example.com").build()).build();
        var client = new MercadoPagoOrdersClient("test-only", json, http);
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> client.criarCartao(pedido, new com.perussi.dto.CriarCartaoDTO(pedido.getId(), "test-token-123", "master", 1, "CPF", "12345678909")));
        verify(http, times(1)).send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
    }
    @Test void creditCardIsRecognizedButOtherMethodsAreRejected() throws Exception {
        String card = response("processed", "accredited").replace("\"id\":\"pix\"", "\"id\":\"master\",\"type\":\"credit_card\"");
        assertEquals("CARTAO", MercadoPagoOrdersClient.converter(json.readTree(card)).metodo());
        assertEquals("approved", MercadoPagoOrdersClient.converter(json.readTree(card)).status());
        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> MercadoPagoOrdersClient.converter(json.readTree(card.replace("credit_card", "debit_card"))));
    }

    @Test void productionAccountCannotPassTestGuard() throws Exception {
        HttpClient http = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> remote = mock(HttpResponse.class);
        when(remote.statusCode()).thenReturn(200);
        when(remote.body()).thenReturn("{\"tags\":[\"normal\"]}", "{\"tags\":[\"test_user\"]}");
        when(http.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(remote);
        var client = new MercadoPagoOrdersClient("test-only", json, http);
        assertThrows(org.springframework.web.server.ResponseStatusException.class, client::validarContaTeste);
        assertDoesNotThrow(client::validarContaTeste);
    }

    @Test void cardUsesServerTotalAndStableKeyWithoutSendingRawCardData() throws Exception {
        HttpClient http = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> remote = mock(HttpResponse.class);
        when(remote.statusCode()).thenReturn(201);
        when(remote.body()).thenReturn(response("processed", "accredited").replace("\"id\":\"pix\"", "\"id\":\"master\",\"type\":\"credit_card\""));
        when(http.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(remote);
        var client = new MercadoPagoOrdersClient("test-only", json, http);
        var pedido = Pedido.builder().id(UUID.randomUUID()).total(new BigDecimal("50.00"))
                .usuario(Usuario.builder().email("owner@example.com").build()).build();
        var dto = new com.perussi.dto.CriarCartaoDTO(pedido.getId(), "test-token-123", "master", 6, "CPF", "12345678909");
        client.criarCartao(pedido, dto);
        client.criarCartao(pedido, dto);
        var requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http, times(2)).send(requests.capture(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
        for (var request : requests.getAllValues()) {
            assertEquals(pedido.getId().toString(), request.headers().firstValue("X-Idempotency-Key").orElseThrow());
            var content = new java.io.ByteArrayOutputStream();
            request.bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<java.nio.ByteBuffer>() {
                public void onSubscribe(java.util.concurrent.Flow.Subscription s) { s.request(Long.MAX_VALUE); }
                public void onNext(java.nio.ByteBuffer b) { while (b.hasRemaining()) content.write(b.get()); }
                public void onError(Throwable t) { fail(t); }
                public void onComplete() {}
            });
            var body = json.readTree(content.toByteArray());
            assertEquals("50.00", body.path("total_amount").asText());
            assertEquals("owner@example.com", body.path("payer").path("email").asText());
            var method = body.path("transactions").path("payments").get(0).path("payment_method");
            assertEquals(6, method.path("installments").asInt());
            assertEquals("test-token-123", method.path("token").asText());
            assertFalse(content.toString().contains("card_number"));
            assertFalse(content.toString().contains("security_code"));
        }
        assertFalse(dto.toString().contains(dto.token()));
        assertFalse(dto.toString().contains(dto.documentoNumero()));
    }
    private final ObjectMapper json = new ObjectMapper();
    private String response(String status, String detail) {
        return """
          {"id":"ORD01TEST", "total_amount":"50.00", "external_reference":"ref",
           "status":"%s", "status_detail":"%s", "transactions":{"payments":[{
           "amount":"50.00", "status":"%s", "status_detail":"%s",
           "payment_method":{"id":"pix", "qr_code":"copy-code", "qr_code_base64":""}}]}}
          """.formatted(status, detail, status, detail);
    }

    @Test void onlyAccreditedPaymentsBecomeApproved() throws Exception {
        assertEquals("approved", MercadoPagoOrdersClient.converter(json.readTree(response("processed", "accredited"))).status());
        for (String detail : new String[]{"waiting_transfer", "partially_refunded", "unknown"})
            assertEquals("pending", MercadoPagoOrdersClient.converter(json.readTree(response("processed", detail))).status());
        assertEquals("cancelled", MercadoPagoOrdersClient.converter(json.readTree(response("canceled", "canceled"))).status());
        assertEquals("cancelled", MercadoPagoOrdersClient.converter(json.readTree(response("expired", "expired"))).status());
        assertEquals("rejected", MercadoPagoOrdersClient.converter(json.readTree(response("failed", "failed"))).status());
    }

    @Test void rejectsAmountMismatchAndMultipleTransactions() throws Exception {
        var node = json.readTree(response("processed", "accredited"));
        ((com.fasterxml.jackson.databind.node.ObjectNode)node).put("total_amount", "51.00");
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> MercadoPagoOrdersClient.converter(node));
        var multiple = json.readTree(response("processed", "accredited"));
        ((com.fasterxml.jackson.databind.node.ArrayNode)multiple.path("transactions").path("payments")).add(multiple.path("transactions").path("payments").get(0).deepCopy());
        assertThrows(org.springframework.web.server.ResponseStatusException.class, () -> MercadoPagoOrdersClient.converter(multiple));
    }

    @Test void retryUsesSameIdempotencyKeyAndReturnsCopyCodeWithoutImage() throws Exception {
        HttpClient http = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> remote = mock(HttpResponse.class);
        when(remote.statusCode()).thenReturn(201);
        when(remote.body()).thenReturn(response("action_required", "waiting_transfer"));
        when(http.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(remote);
        var client = new MercadoPagoOrdersClient("test-only", json, http);
        var pedido = Pedido.builder().id(UUID.randomUUID()).total(new BigDecimal("50.00"))
                .usuario(Usuario.builder().email("test_user_br@testuser.com").nome("APRO").build()).build();
        assertEquals("copy-code", client.criar(pedido).qrCode());
        client.criar(pedido);
        var requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(http, times(2)).send(requests.capture(), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
        for (var request : requests.getAllValues()) {
            assertEquals(pedido.getId().toString(), request.headers().firstValue("X-Idempotency-Key").orElseThrow());
            assertEquals("https://api.mercadopago.com/v1/orders", request.uri().toString());
        }
    }

    @Test void cancelledRequestFailureStillQueriesCurrentStatus() throws Exception {
        HttpClient http = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> remote = mock(HttpResponse.class);
        when(remote.statusCode()).thenReturn(200);
        when(remote.body()).thenReturn(response("processed", "accredited"));
        when(http.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()))
                .thenThrow(new java.io.IOException("timeout")).thenReturn(remote);
        assertEquals("approved", new MercadoPagoOrdersClient("test-only", json, http).cancelar("ORD01TEST").status());
    }

    @Test void migrationKeepsUncertainLegacyIntentsOnLegacyApi() {
        var router = new MercadoPagoPixGateway("", mock(MercadoPagoOrdersClient.class), "orders");
        var old = Pedido.builder().pagamentoSolicitado(true).build();
        router.preparar(old);
        assertEquals("payments", old.getPagamentoApi());
        var fresh = Pedido.builder().id(UUID.randomUUID()).build();
        router.preparar(fresh);
        assertEquals("orders", fresh.getPagamentoApi());
        assertTrue(router.recuperar(fresh).isEmpty());
    }
}
