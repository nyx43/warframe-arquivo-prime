package br.com.warframe.api.service;

import br.com.warframe.api.dto.ReliquiaDto.Entrada;
import br.com.warframe.api.dto.ReliquiaDto.Saida;
import br.com.warframe.api.exception.RecursoNaoEncontradoException;
import br.com.warframe.api.model.Reliquia;
import br.com.warframe.api.repository.ReliquiaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class ReliquiaService {

    private final ReliquiaRepository repository;

    public ReliquiaService(ReliquiaRepository repository) {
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
        Reliquia entidade = new Reliquia(dados.codigo().strip());
        return montarSaida(repository.save(entidade));
    }

    @Transactional
    public Saida atualizar(Long id, Entrada dados) {
        Reliquia entidade = buscarEntidade(id);
        entidade.atualizar(dados.codigo().strip());
        return montarSaida(entidade);
    }

    @Transactional
    public void excluir(Long id) {
        repository.delete(buscarEntidade(id));
    }

    private Reliquia buscarEntidade(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Relíquia", id));
    }

    private Saida montarSaida(Reliquia entidade) {
        return new Saida(entidade.getId(), entidade.getCodigo());
    }
}
