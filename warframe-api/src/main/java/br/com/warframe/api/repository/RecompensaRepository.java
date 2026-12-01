package br.com.warframe.api.repository;

import br.com.warframe.api.model.Recompensa;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RecompensaRepository extends JpaRepository<Recompensa, Long> {

    @EntityGraph(attributePaths = {"peca", "reliquia"})
    List<Recompensa> findAllByOrderByChancePercentualDescIdAsc();

    @EntityGraph(attributePaths = {"peca", "reliquia"})
    List<Recompensa> findByPeca_IdOrderByChancePercentualDescIdAsc(Long pecaId);
}
