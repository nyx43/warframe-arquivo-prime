package br.com.warframe.api.service;

import br.com.warframe.api.dto.RecompensaDto.Entrada;
import br.com.warframe.api.dto.RecompensaDto.Saida;
import br.com.warframe.api.exception.RecursoNaoEncontradoException;
import br.com.warframe.api.model.PecaPrime;
import br.com.warframe.api.model.Recompensa;
import br.com.warframe.api.model.Reliquia;
import br.com.warframe.api.repository.PecaPrimeRepository;
import br.com.warframe.api.repository.RecompensaRepository;
import br.com.warframe.api.repository.ReliquiaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class RecompensaService {

    private final RecompensaRepository repository;
    private final PecaPrimeRepository pecas;
    private final ReliquiaRepository reliquias;

    public RecompensaService(RecompensaRepository repository, PecaPrimeRepository pecas, ReliquiaRepository reliquias) {
        this.repository = repository;
        this.pecas = pecas;
        this.reliquias = reliquias;
    }

    public List<Saida> listar(Long pecaId) {
        List<Recompensa> registros = pecaId == null
                ? repository.findAllByOrderByChancePercentualDescIdAsc()
                : repository.findByPeca_IdOrderByChancePercentualDescIdAsc(pecaId);
        return registros.stream().map(this::montarSaida).toList();
    }

    public Saida buscar(Long id) {
        return montarSaida(buscarEntidade(id));
    }

    @Transactional
    public Saida criar(Entrada dados) {
        Recompensa entidade = new Recompensa(buscarPeca(dados.pecaId()), buscarReliquia(dados.reliquiaId()),
                dados.raridade(), dados.chancePercentual());
        return montarSaida(repository.save(entidade));
    }

    @Transactional
    public Saida atualizar(Long id, Entrada dados) {
        Recompensa entidade = buscarEntidade(id);
        entidade.atualizar(buscarPeca(dados.pecaId()), buscarReliquia(dados.reliquiaId()),
                dados.raridade(), dados.chancePercentual());
        return montarSaida(entidade);
    }

    @Transactional
    public void excluir(Long id) {
        repository.delete(buscarEntidade(id));
    }

    private Recompensa buscarEntidade(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Recompensa", id));
    }

    private PecaPrime buscarPeca(Long id) {
        return pecas.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Peça Prime", id));
    }

    private Reliquia buscarReliquia(Long id) {
        return reliquias.findById(id)
                .orElseThrow(() -> new RecursoNaoEncontradoException("Relíquia", id));
    }

    private Saida montarSaida(Recompensa entidade) {
        PecaPrime peca = entidade.getPeca();
        Reliquia reliquia = entidade.getReliquia();
        return new Saida(entidade.getId(), peca.getId(), peca.getNome(),
                reliquia.getId(), reliquia.getCodigo(), entidade.getRaridade(), entidade.getChancePercentual());
    }
}
