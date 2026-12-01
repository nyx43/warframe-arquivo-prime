package br.com.warframe.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.math.BigDecimal;

@Entity
@Table(name = "recompensas", uniqueConstraints = @UniqueConstraint(
        name = "uk_recompensa_peca_reliquia", columnNames = {"peca_id", "reliquia_id"}))
public class Recompensa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "peca_id", nullable = false)
    private PecaPrime peca;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reliquia_id", nullable = false)
    private Reliquia reliquia;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 15)
    private Raridade raridade;

    @Column(name = "chance_percentual", nullable = false, precision = 5, scale = 2)
    private BigDecimal chancePercentual;

    protected Recompensa() {
    }

    public Recompensa(PecaPrime peca, Reliquia reliquia, Raridade raridade, BigDecimal chancePercentual) {
        atualizar(peca, reliquia, raridade, chancePercentual);
    }

    public void atualizar(PecaPrime peca, Reliquia reliquia, Raridade raridade, BigDecimal chancePercentual) {
        this.peca = peca;
        this.reliquia = reliquia;
        this.raridade = raridade;
        this.chancePercentual = chancePercentual;
    }

    public Long getId() {
        return id;
    }

    public PecaPrime getPeca() {
        return peca;
    }

    public Reliquia getReliquia() {
        return reliquia;
    }

    public Raridade getRaridade() {
        return raridade;
    }

    public BigDecimal getChancePercentual() {
        return chancePercentual;
    }
}
