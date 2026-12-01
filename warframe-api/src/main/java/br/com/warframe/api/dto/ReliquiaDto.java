package br.com.warframe.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class ReliquiaDto {

    private ReliquiaDto() {
    }

    public record Entrada(
            @NotBlank(message = "Informe o código.")
            @Size(max = 40, message = "Use até 40 caracteres.")
            String codigo
    ) {}

    public record Saida(Long id, String codigo) {}
}
