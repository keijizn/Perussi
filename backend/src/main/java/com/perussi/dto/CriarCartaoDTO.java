package com.perussi.dto;

import jakarta.validation.constraints.*;
import java.util.UUID;

/** Only the provider token reaches our server, never PAN, expiry or CVV. */
public record CriarCartaoDTO(
        @NotNull UUID pedidoId,
        @NotBlank @Pattern(regexp = "[a-zA-Z0-9_-]{8,256}") String token,
        @NotBlank @Pattern(regexp = "[a-zA-Z0-9_]{1,40}") String bandeira,
        @Min(1) @Max(6) int parcelas,
        @NotBlank @Pattern(regexp = "CPF|CNPJ") String documentoTipo,
        @NotBlank @Pattern(regexp = "[0-9]{11}|[0-9]{14}") String documentoNumero
) {
    @Override public String toString() { return "CriarCartaoDTO[pedidoId=" + pedidoId + "]"; }
}
