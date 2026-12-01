package br.com.warframe.api.service;

import br.com.warframe.api.dto.WarframePrimeDto.Entrada;
import br.com.warframe.api.dto.WarframePrimeDto.Saida;
import br.com.warframe.api.exception.RecursoNaoEncontradoException;
import br.com.warframe.api.model.WarframePrime;
import br.com.warframe.api.repository.WarframePrimeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class WarframePrimeService {

    private final WarframePrimeRepository repository;

    public WarframePrimeService(WarframePrimeRepository repository) {
        this.repository = repository;
    }

    public List<Saida> listar() {
        return repository.findAllByOrderByIdAsc().stream().map(this::montarSaida).toList();
    }

    public Saida buscar(Long id) {
        return montarSaida(buscarEntidade(id));
    }

    @Transactional
    public Saida criar(Entrada dados) {
        WarframePrime entidade = new WarframePrime(dados.nome().strip());
        return montarSaida(repository.save(entidade));
    }

    @Transactional
    public Saida atualizar(Long id, Entrada dados) {
        WarframePrime entidade = buscarEntidade(id);
        entidade.atualizar(dados.nome().strip());
        return montarSaida(entidade);
    }

    @Transactional
    public void excluir(Long id) {
        repository.delete(buscarEntidade(id));
    }

    private WarframePrime buscarEntidade(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Warframe Prime", id));
    }

    private Saida montarSaida(WarframePrime entidade) {
        return new Saida(entidade.getId(), entidade.getNome());
    }
}
