package br.com.warframe.api.controller;

import br.com.warframe.api.dto.RecompensaDto.Entrada;
import br.com.warframe.api.dto.RecompensaDto.Saida;
import br.com.warframe.api.service.RecompensaService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/recompensas")
public class RecompensaController {

    private final RecompensaService service;

    public RecompensaController(RecompensaService service) {
        this.service = service;
    }

    @GetMapping
    public List<Saida> listar(@RequestParam(required = false) Long pecaId) {
        return service.listar(pecaId);
    }

    @GetMapping("/{id}")
    public Saida buscar(@PathVariable Long id) {
        return service.buscar(id);
    }

    @PostMapping
    public ResponseEntity<Saida> criar(@Valid @RequestBody Entrada dados) {
        Saida criado = service.criar(dados);
        return ResponseEntity.created(URI.create("/api/recompensas/" + criado.id())).body(criado);
    }

    @PutMapping("/{id}")
    public Saida atualizar(@PathVariable Long id, @Valid @RequestBody Entrada dados) {
        return service.atualizar(id, dados);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> excluir(@PathVariable Long id) {
        service.excluir(id);
        return ResponseEntity.noContent().build();
    }
}
