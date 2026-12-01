package br.com.warframe.api.repository;

import br.com.warframe.api.model.WarframePrime;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WarframePrimeRepository extends JpaRepository<WarframePrime, Long> {

    List<WarframePrime> findAllByOrderByIdAsc();
}
