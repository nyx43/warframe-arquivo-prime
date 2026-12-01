package br.com.warframe.api.repository;

import br.com.warframe.api.model.Reliquia;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReliquiaRepository extends JpaRepository<Reliquia, Long> {

    List<Reliquia> findAllByOrderByIdAsc();
}
