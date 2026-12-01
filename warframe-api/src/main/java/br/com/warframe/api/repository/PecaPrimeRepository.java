package br.com.warframe.api.repository;

import br.com.warframe.api.model.PecaPrime;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PecaPrimeRepository extends JpaRepository<PecaPrime, Long> {

    @EntityGraph(attributePaths = "warframe")
    List<PecaPrime> findAllByOrderByIdAsc();

    @EntityGraph(attributePaths = "warframe")
    List<PecaPrime> findByWarframe_IdOrderByIdAsc(Long warframeId);
}
