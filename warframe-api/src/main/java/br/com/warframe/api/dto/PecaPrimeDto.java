package br.com.warframe.api.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

public final class PecaPrimeDto {

    private PecaPrimeDto() {
    }

    public record Entrada(
            @NotBlank(message = "Informe o nome.")
            @Size(max = 120, message = "Use até 120 caracteres.")
            String nome,
            @NotNull(message = "Informe o ID do Warframe Prime.")
            @Positive(message = "Use um ID positivo.")
            Long warframeId
    ) {}

    public record Saida(Long id, String nome, Long warframeId, String warframeNome) {}
}
