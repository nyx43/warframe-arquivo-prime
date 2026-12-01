package br.com.warframe.api.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;

@RestController
@RequestMapping("/api/catalogo")
public class CatalogoController {

    private final Resource integrado = new ClassPathResource("catalogo/warframe.json");
    private final ReentrantLock atualizacao = new ReentrantLock();
    private final Path dados;
    private final Path importador;

    public CatalogoController(
            @Value("${WARFRAME_CATALOGO_ARQUIVO:}") String dados,
            @Value("${WARFRAME_CATALOGO_SCRIPT:}") String importador) {
        this.dados = dados.isBlank() ? null : Path.of(dados).toAbsolutePath();
        this.importador = importador.isBlank() ? null : Path.of(importador).toAbsolutePath();
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> consultar() throws IOException {
        Resource recurso = dados != null && Files.isRegularFile(dados) ? new FileSystemResource(dados) : integrado;
        try (InputStream conteudo = recurso.getInputStream()) {
            return ResponseEntity.ok().cacheControl(CacheControl.noCache())
                    .contentType(MediaType.APPLICATION_JSON).body(conteudo.readAllBytes());
        }
    }

    @PostMapping(path = "/atualizar", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Void> atualizar() {
        if (dados == null || importador == null || !Files.isRegularFile(importador)) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Este ambiente usa o catálogo incluído no projeto. Consulte o README para atualizá-lo.");
        }
        if (!atualizacao.tryLock()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "O catálogo já está sendo atualizado.");
        }

        Process processo = null;
        try {
            processo = new ProcessBuilder("python3", importador.toString(), "--saida", dados.toString())
                    .redirectErrorStream(true)
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                    .start();
            if (!processo.waitFor(100, TimeUnit.SECONDS) || processo.exitValue() != 0) {
                throw falhaImportacao();
            }
            return ResponseEntity.noContent().build();
        } catch (IOException erro) {
            throw falhaImportacao();
        } catch (InterruptedException erro) {
            Thread.currentThread().interrupt();
            throw falhaImportacao();
        } finally {
            if (processo != null && processo.isAlive()) {
                processo.destroyForcibly();
            }
            atualizacao.unlock();
        }
    }

    private ResponseStatusException falhaImportacao() {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "A atualização nas fontes oficiais falhou. O catálogo anterior continua disponível.");
    }
}
