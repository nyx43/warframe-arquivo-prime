package br.com.warframe.api.service;

import br.com.warframe.api.dto.PecaPrimeDto.Entrada;
import br.com.warframe.api.dto.PecaPrimeDto.Saida;
import br.com.warframe.api.exception.RecursoNaoEncontradoException;
import br.com.warframe.api.model.PecaPrime;
import br.com.warframe.api.model.WarframePrime;
import br.com.warframe.api.repository.PecaPrimeRepository;
import br.com.warframe.api.repository.WarframePrimeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class PecaPrimeService {

    private final PecaPrimeRepository repository;
    private final WarframePrimeRepository warframes;

    public PecaPrimeService(PecaPrimeRepository repository, WarframePrimeRepository warframes) {
        this.repository = repository;
        this.warframes = warframes;
    }

    public List<Saida> listar(Long warframeId) {
        List<PecaPrime> registros = warframeId == null
                ? repository.findAllByOrderByIdAsc()
                : repository.findByWarframe_IdOrderByIdAsc(warframeId);
        return registros.stream().map(this::montarSaida).toList();
    }

    public Saida buscar(Long id) {
        return montarSaida(buscarEntidade(id));
    }

    @Transactional
    public Saida criar(Entrada dados) {
        PecaPrime entidade = new PecaPrime(dados.nome().strip(), buscarWarframe(dados.warframeId()));
        return montarSaida(repository.save(entidade));
    }

    @Transactional
    public Saida atualizar(Long id, Entrada dados) {
        PecaPrime entidade = buscarEntidade(id);
        entidade.atualizar(dados.nome().strip(), buscarWarframe(dados.warframeId()));
        return montarSaida(entidade);
    }

    @Transactional
    public void excluir(Long id) {
        repository.delete(buscarEntidade(id));
    }

    private PecaPrime buscarEntidade(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Peça Prime", id));
    }

    private WarframePrime buscarWarframe(Long id) {
        return warframes.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Warframe Prime", id));
    }

    private Saida montarSaida(PecaPrime entidade) {
        WarframePrime warframe = entidade.getWarframe();
        return new Saida(entidade.getId(), entidade.getNome(), warframe.getId(), warframe.getNome());
    }
}
