package br.com.warframe.api.dto;

import br.com.warframe.api.model.Raridade;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

public final class RecompensaDto {

    private RecompensaDto() {
    }

    public record Entrada(
            @NotNull(message = "Informe o ID da peça.")
            @Positive(message = "Use um ID positivo.")
            Long pecaId,
            @NotNull(message = "Informe o ID da relíquia.")
            @Positive(message = "Use um ID positivo.")
            Long reliquiaId,
            @NotNull(message = "Informe a raridade.")
            Raridade raridade,
            @NotNull(message = "Informe a chance percentual.")
            @DecimalMin(value = "0", inclusive = false, message = "A chance deve ser maior que 0.")
            @DecimalMax(value = "100", message = "A chance deve ser de até 100.")
            @Digits(integer = 3, fraction = 2, message = "Use até duas casas decimais.")
            BigDecimal chancePercentual
    ) {}

    public record Saida(Long id, Long pecaId, String pecaNome, Long reliquiaId, String reliquiaCodigo,
            Raridade raridade, BigDecimal chancePercentual) {}
}
