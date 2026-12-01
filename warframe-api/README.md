# Arquivo Prime — Catálogo de Warframe

Aplicação web e API REST em Java 17, Spring Boot, Spring Web e Spring Data JPA, com Maven e MySQL. A interface pesquisa Warframes Prime, armas, companheiros e relíquias, mostra a disponibilidade por peça, compara os quatro refinamentos e ordena os locais de farm pela chance por recompensa.

O catálogo de consulta vem preenchido com dados da Digital Extremes. O CRUD do trabalho continua disponível no Postman e grava os cadastros manuais no MySQL. A coleção do Postman usa o diagrama de sistemas da Valkyr Prime como exemplo, com **11% na Axi V9** e **2% na Meso V3** em relíquias intactas. As fontes de aquisição têm disponibilidade própria. [Tabela oficial de recompensas da Digital Extremes](https://www.warframe.com/droptables)

## Usar a interface

Nos detalhes de um Warframe Prime, marque as peças no quadro **Peças que eu tenho**. O cartão mostra o progresso e o navegador mantém as marcações entre visitas.

Abra `http://localhost:8080` depois de iniciar a aplicação. Em **Warframes**, abra um Prime, selecione a peça e compare as chances por refinamento. **Primes ativos** mostra os Warframes com fonte confirmada para cada peça. Em **Armas** e **Companheiros**, você pode filtrar por categoria e abrir os detalhes de obtenção. Em **Relíquias**, pesquise por código, peça ou missão. O detalhe da relíquia mostra o local, a rotação ou etapa da missão e a chance por recompensa.

O catálogo identifica fontes em missões, contratos e ofertas verificadas de Varzia e Baro. Um Prime aparece como farmável quando cada peça tem pelo menos uma fonte ativa. As chances no jogo são atualizadas pela Digital Extremes. O painel **Fontes e critérios** mostra a data que o publicador atribui à tabela e a data do estado do jogo consultado. A ordenação por chance usa a recompensa indicada. A duração de uma missão varia com a rota e o esquadrão.

### Atualizar os dados oficiais

O projeto inclui uma cópia do catálogo. Para atualizá-la com as fontes atuais, instale as dependências do importador Python e execute o script na pasta do projeto.

```bash
python3 -m pip install -r scripts/requirements.txt
python3 scripts/atualizar_catalogo.py
```

Acrescente `--artes` para atualizar também as imagens oficiais. A aplicação pode ler a cópia atualizada diretamente quando iniciada com estas variáveis. Assim, o botão **Atualizar dados** também fica disponível para consultar as fontes oficiais sem reiniciar o Spring Boot.

```bash
export WARFRAME_CATALOGO_ARQUIVO="$PWD/src/main/resources/catalogo/warframe.json"
export WARFRAME_CATALOGO_SCRIPT="$PWD/scripts/atualizar_catalogo.py"
```

Os arquivos JSON oficiais são cruzados por identificadores. O catálogo usa `itens`, `pecas`, `reliquias` e `recompensas`. Cada item traz `tipo` e `variante`. Armas e companheiros têm uma categoria, e as receitas podem especificar quantidades e depender de outros itens, como a Aklex Prime, que usa duas Lex Prime. Armas robóticas e algumas habilidades trazem um vínculo ao item que as concede. A coleira Kavasa Prime aparece como acessório para Kubrow.

## Modelo de dados

```mermaid
erDiagram
    WARFRAME_PRIME ||--o{ PECA_PRIME : possui
    PECA_PRIME ||--o{ RECOMPENSA : "pode aparecer em"
    RELIQUIA ||--o{ RECOMPENSA : oferece

    WARFRAME_PRIME {
        bigint id PK
        varchar nome UK
    }
    PECA_PRIME {
        bigint id PK
        varchar nome
        bigint warframe_id FK
    }
    RELIQUIA {
        bigint id PK
        varchar codigo UK
    }
    RECOMPENSA {
        bigint id PK
        bigint peca_id FK
        bigint reliquia_id FK
        enum raridade
        decimal chance_percentual
    }
```

- Cada peça pertence a um Warframe Prime. O nome da peça é único dentro do mesmo Warframe.
- Cada recompensa aponta para uma peça e uma relíquia. Uma peça pode sair de várias relíquias, e uma relíquia pode oferecer várias peças.
- A combinação de peça e relíquia é única. A chance pertence à combinação e é armazenada como decimal. Por exemplo, `11.00` representa 11%.

## Como executar

1. Tenha Java 17, Maven e MySQL instalados. Inicie o MySQL e abra o MySQL Workbench ou o cliente de terminal `mysql -u root -p`. Rode os comandos abaixo com uma conta que possa criar bancos e usuários. Troque `TROQUE_POR_UMA_SENHA_LOCAL` pela senha que você vai usar.

   ```sql
   CREATE DATABASE IF NOT EXISTS warframe CHARACTER SET utf8mb4;
   CREATE USER IF NOT EXISTS 'warframe_app'@'localhost'
       IDENTIFIED BY 'TROQUE_POR_UMA_SENHA_LOCAL';
   GRANT ALL PRIVILEGES ON warframe.* TO 'warframe_app'@'localhost';
   ```

2. No terminal, dentro da pasta do projeto, informe a senha e inicie a API. Use a senha do passo anterior.

   **Bash ou Zsh**

   ```bash
   read -rs DB_PASSWORD
   export DB_PASSWORD
   mvn spring-boot:run
   ```

   **PowerShell 7.2 ou superior**

   ```powershell
   $env:DB_PASSWORD = Read-Host "Senha do MySQL" -MaskInput
   mvn spring-boot:run
   ```

A API roda em `http://localhost:8080`. Por padrão, usa o MySQL em `127.0.0.1:3306`, banco `warframe` e usuário `warframe_app`. Para mudar esses valores, configure `DB_URL` ou `DB_USER`. Para mudar a porta da API, configure `PORT` e ajuste a variável `baseUrl` no Postman.

O Hibernate cria as tabelas no banco existente na primeira execução. Os registros ficam no MySQL quando a aplicação é fechada. Se a conta `warframe_app` já existir, use a senha que ela já tem ou escolha outra conta para a demonstração.

## Endpoints

| Recurso | Caminho | Filtro opcional na listagem |
|---|---|---|
| Warframe Prime | `/api/warframes` | |
| Peça Prime | `/api/pecas` | `?warframeId=1` |
| Relíquia | `/api/reliquias` | |
| Recompensa | `/api/recompensas` | `?pecaId=1` |

Cada recurso tem `GET` para listar, `GET /{id}` para consultar um registro, `POST` para cadastrar, `PUT /{id}` para atualizar e `DELETE /{id}` para excluir. O `POST` responde com `201 Created` e o `DELETE` com `204 No Content`. No `PUT`, envie todos os campos obrigatórios do recurso.

A consulta principal é `GET /api/recompensas?pecaId=1`. Use o ID da peça retornado pela API. A resposta mostra o código da relíquia, a raridade e a chance percentual, em ordem decrescente de chance.

## Demonstração no Postman

1. No Postman, clique em **Import** e selecione [Warframe-API.postman_collection.json](postman/Warframe-API.postman_collection.json).
2. Use um banco vazio para a primeira demonstração. Na pasta **1. Cadastro, atualização e consulta**, abra cada requisição na ordem listada e clique em **Send**. Os testes de cada `POST` salvam automaticamente os IDs nas variáveis da coleção.
3. Abra a resposta de **Consultar relíquias e chances da peça**. O Postman deve mostrar Axi V9 com 11% e Meso V3 com 2%.
4. Para demonstrar a persistência, reinicie a API e repita a consulta antes de avançar.
5. Para demonstrar `DELETE`, execute a pasta **2. Exclusão dos registros da demonstração** na ordem listada. Ela apaga primeiro as recompensas e depois os registros aos quais elas estavam ligadas. A última consulta deve responder `404`.

A API recusa uma recompensa duplicada ou a exclusão de um registro que ainda está relacionado a outro. Os endpoints retornam `409 Conflict` nesses casos. Um cadastro com chance acima de 100% retorna `400 Bad Request`.

Para estudar como o código foi construído, leia o [guia em português](COMO-FIZ.md).
