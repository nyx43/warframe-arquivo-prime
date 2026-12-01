# Como a API de Warframe foi feita

Quem joga Warframe pode usar a API para descobrir **qual relíquia abrir para tentar conseguir a peça Prime que está faltando**. A consulta mostra as relíquias cadastradas para a peça, com a raridade e a chance de obter o item em cada relíquia intacta.

## 1. Modelei os dados antes de criar os endpoints

Um Warframe Prime tem várias peças. Uma peça pode aparecer em várias relíquias e uma relíquia pode ter várias peças como recompensa. Por isso, criei a entidade `Recompensa` entre `PecaPrime` e `Reliquia`. Ela guarda a raridade e a chance daquela combinação.

```text
WarframePrime  1 ─── N  PecaPrime  1 ─── N  Recompensa  N ─── 1  Reliquia
```

O diagrama de sistemas da Valkyr Prime ilustra o motivo. A peça é a mesma, mas tem 11% de chance na Axi V9 e 2% na Meso V3. Assim, cada um desses pares tem sua própria recompensa. [Tabela oficial da Digital Extremes](https://www.warframe.com/droptables)

## 2. Mapeei as entidades para o MySQL

As classes de `model` usam `@Entity` para o JPA reconhecer cada entidade. `@Id` identifica a chave primária e `@GeneratedValue` permite que o banco gere o ID. Em `Recompensa`, cada `@ManyToOne` representa uma referência a uma peça ou relíquia que já existe. `@JoinColumn` indica o nome da coluna de chave estrangeira.

Usei `BigDecimal` para representar o percentual com até duas casas decimais. O campo aceita valores acima de zero e até 100. Uma restrição de unicidade no banco impede que o mesmo par de peça e relíquia seja cadastrado duas vezes.

## 3. Dividi a aplicação em camadas

| Pasta | Responsabilidade | Exemplo |
|---|---|---|
| `controller` | Recebe requisições HTTP e devolve a resposta. | `RecompensaController` recebe `POST /api/recompensas`. |
| `service` | Busca as entidades relacionadas e executa a operação em uma transação. | `RecompensaService` procura a peça e a relíquia antes de salvar. |
| `repository` | Consulta e grava dados usando o Spring Data JPA. | `RecompensaRepository` filtra por peça e ordena pela chance. |
| `model` | Define as entidades e seus relacionamentos. | `Recompensa` tem os campos `peca`, `reliquia`, `raridade` e `chancePercentual`. |
| `dto` | Define os campos que entram e saem da API. | `RecompensaDto.Entrada` recebe os IDs e o percentual. `Saida` também mostra o nome da peça e o código da relíquia. |
| `exception` | Converte falhas esperadas em respostas HTTP. | Um ID inexistente retorna `404`. |

## 4. Siga uma requisição pelo código

Ao enviar este corpo para `POST /api/recompensas`, use IDs que realmente existam no seu banco.

```json
{
  "pecaId": 1,
  "reliquiaId": 2,
  "raridade": "INCOMUM",
  "chancePercentual": 11.00
}
```

1. Em `RecompensaController.java`, `@RequestBody` transforma o JSON em `Entrada`. `@Valid` aciona as validações antes de chamar o serviço.
2. Em `RecompensaService.java`, `criar` usa os IDs para buscar a peça e a relíquia. Com os dois registros encontrados, monta a entidade e chama `repository.save`.
3. O Spring Data JPA grava o registro na tabela `recompensas` do MySQL. O serviço monta o DTO de saída e o controller devolve `201 Created` e o JSON.
4. Na consulta `GET /api/recompensas?pecaId=1`, o serviço usa `findByPeca_IdOrderByChancePercentualDescIdAsc`. O nome do método diz ao Spring Data para filtrar pelo ID da peça e organizar as chances da maior para a menor. O ID da recompensa desempata.

No Postman, você envia a requisição e lê o status HTTP e o corpo JSON. O `README.md` explica como iniciar a aplicação e importar a coleção.

## 5. Acrescentei a interface e as fontes oficiais

O Spring Boot serve a interface na página inicial. `index.html` define a estrutura, `arquivo-prime.css` cuida da apresentação e `arquivo-prime.js` usa `/api/catalogo` para preencher a busca, os filtros e os detalhes.

O importador `scripts/atualizar_catalogo.py` cruza três fontes. O Public Export identifica os Warframes, suas receitas e os IDs das relíquias. A tabela oficial fornece as chances das missões e dos quatro refinamentos. O estado do jogo confirma as ofertas dos vendedores e as rotações de contratos que podem ser identificadas. O importador salva um novo JSON após montar o catálogo completo.

O JavaScript indexa as recompensas pelo ID da peça. Quando você escolhe **Sistemas**, por exemplo, a interface acha as relíquias que têm essa recompensa, verifica as fontes ativas e mostra a chance do refinamento selecionado. Ao abrir uma relíquia, a lista de farm mostra a chance de consegui-la em uma missão. A tabela de recompensas mostra uma segunda chance, a de encontrar a peça ao abrir a relíquia.

O catálogo oficial usa os campos `tipo` e `variante` para organizar Warframes Prime, armas e companheiros. O importador cruza as receitas e a lista de recursos com os IDs das recompensas para identificar as peças e suas quantidades. Ele também guarda vínculos de obtenção, como o de Verglas Prime com Nautilus Prime. O CRUD original ainda usa o MySQL e pode ser demonstrado pelo Postman.

## Para continuar estudando em outro chat

Extraia o ZIP e anexe este guia com `RecompensaController.java`, `RecompensaService.java`, `RecompensaRepository.java`, `Recompensa.java` e `RecompensaDto.java`. Eles ficam nas pastas correspondentes em `src/main/java/br/com/warframe/api/`. Você pode copiar esta mensagem.

> Estou estudando Java e Spring Boot e quero entender este projeto para conseguir explicá-lo ao professor. Use os arquivos anexados para me explicar, passo a passo e em português, o caminho de um POST em /api/recompensas, do JSON no Postman até o MySQL. Depois explique como o GET filtra as relíquias de uma peça, o motivo de a chance ficar em Recompensa e o que acontece se eu mandar um ID inexistente. No fim, me faça três perguntas para eu praticar a apresentação.
