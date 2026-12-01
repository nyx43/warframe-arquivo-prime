package br.com.warframe.api.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(name = "pecas_prime", uniqueConstraints = @UniqueConstraint(
        name = "uk_peca_warframe_nome", columnNames = {"warframe_id", "nome"}))
public class PecaPrime {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 120)
    private String nome;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warframe_id", nullable = false)
    private WarframePrime warframe;

    protected PecaPrime() {
    }

    public PecaPrime(String nome, WarframePrime warframe) {
        atualizar(nome, warframe);
    }

    public void atualizar(String nome, WarframePrime warframe) {
        this.nome = nome;
        this.warframe = warframe;
    }

    public Long getId() {
        return id;
    }

    public String getNome() {
        return nome;
    }

    public WarframePrime getWarframe() {
        return warframe;
    }
}
