package com.perussi.controller;

import com.perussi.dto.CriarPagamentoDTO;
import com.perussi.dto.PagamentoResponseDTO;
import com.perussi.service.PagamentoService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/pagamentos")
public class PagamentoController {

    private final PagamentoService pagamentoService;

    public PagamentoController(PagamentoService pagamentoService) {
        this.pagamentoService = pagamentoService;
    }

    @PostMapping("/criar")
    public PagamentoResponseDTO criarPagamento(
            Authentication authentication,
            @Valid @RequestBody CriarPagamentoDTO dto
    ) {
        if (!"PIX".equalsIgnoreCase(dto.metodoPagamento())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST, "Use o formulário seguro para pagar com cartão.");
        }
        return pagamentoService.criarPagamento(authentication.getName(), dto);
    }

    @GetMapping("/{pedidoId}/configuracao")
    public PagamentoService.ConfiguracaoPagamento configuracao(Authentication authentication,
            @PathVariable java.util.UUID pedidoId) {
        return pagamentoService.configuracao(authentication.getName(), pedidoId);
    }

    @PostMapping("/cartao")
    public PagamentoResponseDTO cartao(Authentication authentication,
            @Valid @RequestBody com.perussi.dto.CriarCartaoDTO dto) {
        return pagamentoService.criarCartao(authentication.getName(), dto);
    }

    @PostMapping("/{pedidoId}/atualizar-detalhes")
    public void atualizarDetalhes(Authentication authentication, @PathVariable java.util.UUID pedidoId) {
        pagamentoService.atualizarDetalhesCartao(authentication.getName(), pedidoId);
    }
}
