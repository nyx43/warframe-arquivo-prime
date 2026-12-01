package br.com.warframe.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class WarframePrimeDto {

    private WarframePrimeDto() {
    }

    public record Entrada(
            @NotBlank(message = "Informe o nome.")
            @Size(max = 100, message = "Use até 100 caracteres.")
            String nome
    ) {}

    public record Saida(Long id, String nome) {}
}
