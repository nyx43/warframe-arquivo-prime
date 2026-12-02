(function () {
  "use strict";

  var PRIORIDADES = [
    "Essencial (v1)",
    "Importante",
    "Mais tarde",
    "Não quero"
  ];

  var secoes = [
    {
      id: "visao",
      titulo: "Visão e objetivo",
      descricao: "Alinhamento básico do propósito, público, idioma, plataformas e formato final do Arquivo Prime."
    },
    {
      id: "perfil",
      titulo: "Seu perfil no jogo",
      descricao: "Como você joga Warframe hoje e o que funciona ou atrapalha nas ferramentas atuais."
    },
    {
      id: "prioridades",
      titulo: "Prioridade dos recursos",
      descricao: "Classifique cada funcionalidade entre essencial na v1, importante, para depois ou descartada."
    },
    {
      id: "inventario",
      titulo: "Inventário e entrada de dados",
      descricao: "Como seus itens, peças Prime, relíquias e mods serão registrados sem depender de invasão ao cliente."
    },
    {
      id: "mapa",
      titulo: "Mapa Estelar",
      descricao: "Navegação 3D/2D, editor visual de nós, camadas de informação, animações e exibição de inimigos."
    },
    {
      id: "fichas",
      titulo: "Fichas e enciclopédia",
      descricao: "Profundidade da wiki interna, hover cards, cartas de mods e fontes oficiais de dados."
    },
    {
      id: "visual",
      titulo: "Visual e design",
      descricao: "Tema, cores de destaque, densidade de tela, navegação e referências estéticas."
    },
    {
      id: "economia",
      titulo: "Economia e Mercado",
      descricao: "Fontes de preço, métricas de Platina/Ducats, frequência de cache e integração com warframe.market."
    },
    {
      id: "mundo",
      titulo: "Mundo ao vivo",
      descricao: "Fissuras, Baro Ki'Teer, ciclos de mundos abertos, alertas e notificações."
    },
    {
      id: "tecnica",
      titulo: "Arquitetura e distribuição",
      descricao: "Momento da migração para Rust + SQLite, funcionamento offline-first e empacotamento Windows/Linux."
    },
    {
      id: "seguranca",
      titulo: "Segurança e privacidade",
      descricao: "Limites seguros em relação aos Termos de Uso da DE, backups automáticos e credenciais locais."
    },
    {
      id: "processo",
      titulo: "Processo de trabalho",
      descricao: "Ritmo das entregas, forma de revisão, Git, rigor de testes e próximo passo imediato."
    },
    {
      id: "final",
      titulo: "Considerações finais",
      descricao: "Espaço aberto para pontos não cobertos e observações gerais sobre o projeto."
    }
  ];

  var perguntas = [
    // 1. Visão e objetivo
    {
      id: "visao-objetivo",
      secao: "visao",
      titulo: "Qual é o principal objetivo do Arquivo Prime para você?",
      ajuda: "Define se priorizamos ergonomia pessoal imediata ou acabamento genérico para terceiros.",
      tipo: "unica",
      opcoes: [
        "Uso pessoal no meu dia a dia de Warframe",
        "Ferramenta pública para a comunidade usar",
        "Portfólio e estudo técnico",
        "Mistura: uso pessoal primeiro, podendo abrir para comunidade depois"
      ],
      recomendacao: {
        escolha: ["Mistura: uso pessoal primeiro, podendo abrir para comunidade depois"],
        motivo: "Construir primeiro para resolver suas dores reais garante foco e utilidade prática, mantendo a base limpa para abrir depois."
      }
    },
    {
      id: "visao-publico",
      secao: "visao",
      titulo: "Quem vai usar o projeto no médio prazo?",
      tipo: "unica",
      opcoes: [
        "Só eu",
        "Eu e um grupo próximo de amigos / clã",
        "Comunidade aberta (qualquer jogador)"
      ],
      recomendacao: {
        escolha: ["Eu e um grupo próximo de amigos / clã"],
        motivo: "Pensar em uso próprio + amigos força instalação simples e backups fáceis sem exigir infraestrutura pesada de servidor público."
      }
    },
    {
      id: "visao-idioma",
      secao: "visao",
      titulo: "Qual estratégia de idiomas você prefere na interface e nos dados?",
      ajuda: "Muitos jogadores no Brasil alternam entre client em PT-BR e buscas de itens em inglês para trade.",
      tipo: "unica",
      opcoes: [
        "Só PT-BR",
        "PT-BR e EN alternáveis (com busca bilíngue)",
        "EN como idioma principal"
      ],
      recomendacao: {
        escolha: ["PT-BR e EN alternáveis (com busca bilíngue)"],
        motivo: "Manter PT-BR na interface e EN disponível para termos de trade/wiki evita atrito com o warframe.market e já está previsto no plano."
      }
    },
    {
      id: "visao-plataformas",
      secao: "visao",
      titulo: "Qual prioridade de plataformas o projeto deve seguir?",
      tipo: "unica",
      opcoes: [
        "Linux primeiro",
        "Windows e Linux com suporte igual desde a arquitetura",
        "Aplicação web hospedada na nuvem"
      ],
      recomendacao: {
        escolha: ["Windows e Linux com suporte igual desde a arquitetura"],
        motivo: "Projetar em Rust + SQLite + Tauri garante execução local rápida no Linux hoje sem fechar a porta para o Windows."
      }
    },
    {
      id: "visao-formato",
      secao: "visao",
      titulo: "Qual formato final de uso você prefere?",
      tipo: "unica",
      opcoes: [
        "Site local rodando no navegador (localhost)",
        "Aplicativo desktop nativo (Tauri)",
        "Ambos: navegador agora durante o desenvolvimento e app Tauri na entrega final",
        "Site online hospedado"
      ],
      recomendacao: {
        escolha: ["Ambos: navegador agora durante o desenvolvimento e app Tauri na entrega final"],
        motivo: "Desenvolver no navegador acelera iteração e depuração, enquanto o Tauri empacota a mesma interface como app desktop leve depois."
      }
    },
    {
      id: "visao-nome",
      secao: "visao",
      titulo: "Quer manter o nome \"Arquivo Prime\"?",
      tipo: "unica",
      opcoes: [
        "Sim, manter Arquivo Prime",
        "Quero pensar em outro nome"
      ],
      recomendacao: {
        escolha: ["Sim, manter Arquivo Prime"],
        motivo: "O nome já reflete o foco inicial (acervo/enciclopédia + itens Prime) e tem identidade própria sem depender de marcas de terceiros."
      }
    },
    {
      id: "visao-repositorio",
      secao: "visao",
      titulo: "Como prefere manter o repositório no GitHub?",
      tipo: "unica",
      opcoes: [
        "Privado (como está hoje)",
        "Público open source desde já",
        "Decidir só quando houver uma versão estável"
      ],
      recomendacao: {
        escolha: ["Decidir só quando houver uma versão estável"],
        motivo: "Manter privado durante a estruturação e migração para Rust permite experimentar sem pressão, abrindo depois com histórico limpo."
      }
    },
    {
      id: "visao-ritmo",
      secao: "visao",
      titulo: "Qual prazo ou ritmo de evolução você espera para o projeto?",
      ajuda: "Ex.: prefiro ver algo usável toda semana, não tenho pressa, quero focar em fins de semana etc.",
      tipo: "texto",
      recomendacao: {
        escolha: ["Entregas incrementais pequenas e sempre usáveis, sem prazo rígido artificial"],
        motivo: "Avançar por blocos verificáveis evita quebrar o que já funciona e mantém o projeto testável a cada etapa."
      }
    },

    // 2. Seu perfil no jogo
    {
      id: "perfil-mr",
      secao: "perfil",
      titulo: "Qual é a sua Maestria (MR) atual e há quanto tempo joga Warframe?",
      ajuda: "Ajuda a calibrar o que mostrar primeiro (conteúdo de início, meio ou endgame).",
      tipo: "texto"
    },
    {
      id: "perfil-como-joga",
      secao: "perfil",
      titulo: "Em qual ambiente você joga Warframe na maior parte do tempo?",
      tipo: "unica",
      opcoes: [
        "Steam no Linux via Proton",
        "Windows",
        "Outro (Lutris, console com cross-save, dual boot etc.)"
      ],
      recomendacao: {
        escolha: ["Steam no Linux via Proton"],
        motivo: "É o cenário que motiva uma alternativa nativa ao AlecaFrame no Linux sem depender de Overwolf ou gambiarras no prefixo Proton."
      }
    },
    {
      id: "perfil-atividades",
      secao: "perfil",
      titulo: "O que você mais faz dentro do jogo?",
      tipo: "multipla",
      opcoes: [
        "Farm de relíquias e partes Prime",
        "Trade e compra/venda no mercado",
        "Subir Maestria (craft e XP)",
        "Endgame / Percurso de Aço / Arquimedeia",
        "Colecionar todos os Primes e equipamentos",
        "Fashion Frame e cosméticos",
        "Montar e testar builds"
      ],
      recomendacao: {
        escolha: [
          "Farm de relíquias e partes Prime",
          "Trade e compra/venda no mercado",
          "Subir Maestria (craft e XP)",
          "Colecionar todos os Primes e equipamentos"
        ],
        motivo: "São exatamente os quatro pilares onde uma ferramenta companion externa gera mais economia de tempo."
      }
    },
    {
      id: "perfil-ferramentas",
      secao: "perfil",
      titulo: "Quais ferramentas ou sites de Warframe você usa hoje?",
      tipo: "multipla",
      opcoes: [
        "AlecaFrame",
        "WFInfo",
        "Overframe",
        "warframe.market",
        "Warframe Wiki",
        "Warframestat.us / Hub",
        "Nenhuma atualmente"
      ],
      recomendacao: {
        escolha: ["warframe.market", "Warframe Wiki", "Overframe"],
        motivo: "Substituir várias abas soltas (Wiki + Market + planilhas) por um fluxo integrado é o maior ganho imediato no Linux."
      }
    },
    {
      id: "perfil-incomoda-aleca",
      secao: "perfil",
      titulo: "O que mais te incomoda no AlecaFrame (ou na falta dele no Linux)?",
      tipo: "multipla",
      opcoes: [
        "Depender do Overwolf / não ter suporte oficial ao Linux",
        "Consumo de memória ou anúncios / modelo pago de extras",
        "Preocupação com risco de leitura de memória / processo do jogo",
        "Interface poluída ou excesso de informação junta",
        "Falta de um Mapa Estelar visual e enciclopédia integrada",
        "Falta de personalização ou controle local dos dados"
      ],
      recomendacao: {
        escolha: [
          "Depender do Overwolf / não ter suporte oficial ao Linux",
          "Preocupação com risco de leitura de memória / processo do jogo",
          "Falta de um Mapa Estelar visual e enciclopédia integrada"
        ],
        motivo: "Esses três pontos definem os diferenciais centrais da arquitetura offline-first e externa do Arquivo Prime."
      }
    },
    {
      id: "perfil-incomoda-detalhe",
      secao: "perfil",
      titulo: "Quer detalhar algum incômodo específico com o AlecaFrame ou outras ferramentas?",
      tipo: "texto",
      recomendacao: {
        escolha: ["Foco em fluidez visual, zero anúncios e independência total do Overwolf"],
        motivo: "Deixar claro o que não queremos copiar evita reproduzir complexidade ou ruído visual desnecessário."
      }
    },
    {
      id: "perfil-gosta-aleca",
      secao: "perfil",
      titulo: "O que você mais gosta no AlecaFrame e gostaria de manter equivalente aqui?",
      ajuda: "Ex.: ver rápido o que dá para construir na Forja, comparar Platina/Ducat, saber se um set está completo.",
      tipo: "texto",
      recomendacao: {
        escolha: ["Visão rápida de sets completos, filtros da Forja, Ducanator e valores em Platina lado a lado"],
        motivo: "Essas visões condensam decisões de venda, derretimento no Baro e craft em poucos segundos."
      }
    },

    // 3. Prioridade dos recursos (23 itens)
    {
      id: "prio-inventario",
      secao: "prioridades",
      titulo: "Prioridade: Inventário completo (Primes, peças, relíquias, mods e recursos)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Essencial (v1)"],
        motivo: "Todo o resto (planejador de farm, venda, forja e filtro de fissuras) depende de saber o que você já possui."
      }
    },
    {
      id: "prio-colecao-venda",
      secao: "prioridades",
      titulo: "Prioridade: Separação automática entre Reserva de Coleção vs. Excedente para Venda",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Essencial (v1)"],
        motivo: "Evita vender por engano a última cópia de uma peça necessária para sua coleção."
      }
    },
    {
      id: "prio-set-manager",
      secao: "prioridades",
      titulo: "Prioridade: Set Manager (sets Prime completos vs. peças avulsas)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Agrega muito valor no trade comparando quanto vale vender o set fechado versus peças separadas."
      }
    },
    {
      id: "prio-relic-planner",
      secao: "prioridades",
      titulo: "Prioridade: Relic Planner (melhores missões e relíquias por eficiência/hora e AABC)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Essencial (v1)"],
        motivo: "Conecta diretamente seu objetivo de farm ao Mapa Estelar usando as drop tables oficiais."
      }
    },
    {
      id: "prio-relic-simulador",
      secao: "prioridades",
      titulo: "Prioridade: Simulador de probabilidade de relíquias (1–4 jogadores e refinamento)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Complementa o planejador mostrando quantas rodadas e traços do Void são esperados."
      }
    },
    {
      id: "prio-market-precos",
      secao: "prioridades",
      titulo: "Prioridade: Consulta de preços do warframe.market (menor preço, mediana e volume)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Essencial (v1)"],
        motivo: "É a base econômica para decidir o que farmar, segurar ou vender sem abrir várias abas."
      }
    },
    {
      id: "prio-ducanator",
      secao: "prioridades",
      titulo: "Prioridade: Ducanator (razão Platina / Ducat para o Baro Ki'Teer)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Depende só de cruzar dados do catálogo Prime com os preços do market já cacheados."
      }
    },
    {
      id: "prio-fissuras",
      secao: "prioridades",
      titulo: "Prioridade: Fissuras do Void ao vivo (Normal e Percurso de Aço)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Essencial (v1)"],
        motivo: "Mostra onde abrir suas relíquias agora em tempo real e combina naturalmente com o Mapa Estelar."
      }
    },
    {
      id: "prio-baro",
      secao: "prioridades",
      titulo: "Prioridade: Contador e estoque do Baro Ki'Teer",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Útil para planejar gasto de Ducats antes do fim de semana do Baro."
      }
    },
    {
      id: "prio-ciclos-mundo",
      secao: "prioridades",
      titulo: "Prioridade: Ciclos de mundo aberto (Cetus/Vallis/Cambion/Duviri), Incursão e Arconte",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Usa a mesma API de WorldState das fissuras, com custo de implementação bem baixo."
      }
    },
    {
      id: "prio-foundry",
      secao: "prioridades",
      titulo: "Prioridade: Foundry Helper / Forja (pronto para construir, falta 1 peça, timers manuais)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Facilita transformar peças acumuladas em equipamentos construídos e faltantes para Maestria."
      }
    },
    {
      id: "prio-mastery",
      secao: "prioridades",
      titulo: "Prioridade: Mastery Helper (rastreador de XP de Maestria e itens mais fáceis de pegar)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Ajuda a enxergar claramente o que falta masterizar e onde conseguir cada diagrama."
      }
    },
    {
      id: "prio-riven",
      secao: "prioridades",
      titulo: "Prioridade: Riven Grader e organizador manual / busca de Rivens",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Mais tarde"],
        motivo: "Exige regras detalhadas por arma e disposição; faz mais sentido após o núcleo de Prime/economia estar sólido."
      }
    },
    {
      id: "prio-trade-log",
      secao: "prioridades",
      titulo: "Prioridade: Histórico manual de trocas (Trade Log) e estatísticas de Platina",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Mais tarde"],
        motivo: "É um recurso agradável de acompanhamento, mas não bloqueia o uso diário de farm e consulta."
      }
    },
    {
      id: "prio-wiki",
      secao: "prioridades",
      titulo: "Prioridade: Enciclopédia / Wiki interna integrada com busca global",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Essencial (v1)"],
        motivo: "Conecta recompensas do Mapa Estelar, receitas da Forja e fichas de itens em uma consulta rápida offline-first."
      }
    },
    {
      id: "prio-cartas-mod",
      secao: "prioridades",
      titulo: "Prioridade: Cartas completas de Mod (arte, polaridade, raridade, dreno e slider de rank)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Resolve diretamente a dificuldade que você apontou de reconhecer mods só pelo nome em tabela."
      }
    },
    {
      id: "prio-builds",
      secao: "prioridades",
      titulo: "Prioridade: Construtor de builds completo (tipo Overframe)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Mais tarde"],
        motivo: "Simular DPS, status, habilidades e formas corretamente é um projeto gigante por si só; melhor tratar em etapa própria."
      }
    },
    {
      id: "prio-mapa-3d",
      secao: "prioridades",
      titulo: "Prioridade: Mapa Estelar 3D interativo unificado como parte principal do app",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Essencial (v1)"],
        motivo: "É um dos maiores diferenciais do projeto e você já investiu bastante nele até aqui."
      }
    },
    {
      id: "prio-editor-mapa",
      secao: "prioridades",
      titulo: "Prioridade: Editor visual de posições dos nós e planetas no Mapa Estelar",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Importante"],
        motivo: "Permite que você mesmo ajuste visualmente os 11 nós pendentes e futuras regiões sem editar coordenadas na mão."
      }
    },
    {
      id: "prio-notificacoes",
      secao: "prioridades",
      titulo: "Prioridade: Notificações locais (fissura compatível, ciclo, fim de timer na Forja)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Mais tarde"],
        motivo: "Brilha de verdade quando o app estiver rodando como desktop nativo em segundo plano no Tauri."
      }
    },
    {
      id: "prio-overlay-ocr",
      secao: "prioridades",
      titulo: "Prioridade: Overlay por captura de tela + OCR para escolha de recompensas de relíquia (pós-1.0)",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Mais tarde"],
        motivo: "Wayland/X11/Windows têm desafios grandes de captura de tela e exige avaliação cuidadosa frente aos Termos de Uso da DE."
      }
    },
    {
      id: "prio-ordens-market",
      secao: "prioridades",
      titulo: "Prioridade: Criar/editar ordens no warframe.market em 1 clique com sua conta do Market",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Mais tarde"],
        motivo: "Consultar preços já entrega grande parte do valor sem precisar lidar logo com autenticação e mutação de anúncios externos."
      }
    },
    {
      id: "prio-ee-log",
      secao: "prioridades",
      titulo: "Prioridade: Leitura passiva e opcional do EE.log para detectar eventos de sessão",
      tipo: "prioridade",
      opcoes: PRIORIDADES,
      recomendacao: {
        escolha: ["Mais tarde"],
        motivo: "O formato do EE.log muda sem aviso e não traz o inventário completo; vale só como experimento opcional isolado."
      }
    },

    // 4. Inventário e entrada de dados
    {
      id: "inv-preencher",
      secao: "inventario",
      titulo: "Como você gostaria de preencher e atualizar seu inventário sem leitura de memória?",
      tipo: "multipla",
      opcoes: [
        "Cliques rápidos manuais (+1 / -1 e filtros ágeis)",
        "Importar / exportar arquivo JSON",
        "Colar uma lista em texto livre para reconhecimento em lote",
        "OCR opcional de capturas de tela no futuro"
      ],
      recomendacao: {
        escolha: [
          "Cliques rápidos manuais (+1 / -1 e filtros ágeis)",
          "Importar / exportar arquivo JSON",
          "Colar uma lista em texto livre para reconhecimento em lote"
        ],
        motivo: "Combinar cliques instantâneos com colagem em lote e backup JSON deixa a manutenção diária rápida sem esperar OCR."
      }
    },
    {
      id: "inv-granularidade",
      secao: "inventario",
      titulo: "Qual nível de detalhe você quer ao registrar peças Prime e itens?",
      tipo: "unica",
      opcoes: [
        "Quantidade exata de cada peça/diagrama",
        "Apenas marcar se já tenho ou não"
      ],
      recomendacao: {
        escolha: ["Quantidade exata de cada peça/diagrama"],
        motivo: "Saber a quantidade exata permite calcular excedentes para venda e sets completos no Set Manager e Ducanator."
      }
    },
    {
      id: "inv-reliquias-refinamento",
      secao: "inventario",
      titulo: "Quer continuar controlando relíquias separadas por refinamento (Intacta, Excepcional, Impecável, Radiante)?",
      tipo: "unica",
      opcoes: [
        "Sim, separar por cada nível de refinamento",
        "Não, só quantidade total por relíquia"
      ],
      recomendacao: {
        escolha: ["Sim, separar por cada nível de refinamento"],
        motivo: "Você já usa os 4 refinamentos hoje e isso muda totalmente o cálculo de chance no planejador e simulador."
      }
    },
    {
      id: "inv-reserva-colecao",
      secao: "inventario",
      titulo: "Como deve funcionar a regra de reserva da sua coleção ao calcular excedentes para venda?",
      tipo: "unica",
      opcoes: [
        "Automática: guardar sempre 1 cópia de cada item não construído/não masterizado",
        "Manual: eu marco o que quero reservar",
        "Configurável por item/set (com padrão automático)"
      ],
      recomendacao: {
        escolha: ["Configurável por item/set (com padrão automático)"],
        motivo: "Um padrão automático seguro evita erros no dia a dia, mas permite travar cópias extras para um amigo ou liberar peças já masterizadas."
      }
    },
    {
      id: "inv-rastrear-mods",
      secao: "inventario",
      titulo: "Como deseja rastrear Mods no seu inventário?",
      tipo: "unica",
      opcoes: [
        "Não rastrear posse de mods, só consultar catálogo",
        "Só quantidade (tenho X cópias)",
        "Quantidade + rank (ex.: 1 no rank máximo e 2 no rank 0 para vender)"
      ],
      recomendacao: {
        escolha: ["Quantidade + rank (ex.: 1 no rank máximo e 2 no rank 0 para vender)"],
        motivo: "Mods rank 0 e rank máximo têm preços completamente diferentes no warframe.market."
      }
    },
    {
      id: "inv-rastrear-recursos",
      secao: "inventario",
      titulo: "Quer controlar seu estoque de recursos de farm (Plastids, Célula Orokin, Argon etc.) para a Forja?",
      tipo: "unica",
      opcoes: [
        "Sim, desde o início da Forja",
        "Não precisa, eu confiro direto no jogo",
        "Mais tarde, depois que Primes e Relíquias estiverem completos"
      ],
      recomendacao: {
        escolha: ["Mais tarde, depois que Primes e Relíquias estiverem completos"],
        motivo: "Manter quantidades de dezenas de recursos manualmente dá trabalho; melhor focar primeiro em peças Prime, relíquias e equipamentos."
      }
    },
    {
      id: "inv-rastrear-masterizados",
      secao: "inventario",
      titulo: "Deseja marcar itens como já masterizados (nível 30/40) além de peças obtidas?",
      tipo: "unica",
      opcoes: [
        "Sim, separar \"já masterizei\" de \"tenho no inventário\"",
        "Não precisa"
      ],
      recomendacao: {
        escolha: ["Sim, separar \"já masterizei\" de \"tenho no inventário\""],
        motivo: "É indispensável para o Mastery Helper e para liberar peças Prime duplicadas para venda depois de dominar o item."
      }
    },

    // 5. Mapa Estelar
    {
      id: "mapa-estilo",
      secao: "mapa",
      titulo: "Qual estilo visual você prefere para o Mapa Estelar?",
      tipo: "unica",
      opcoes: [
        "3D interativo fiel ao jogo (evolução do mapa beta atual)",
        "2D simples e direto em lista/grade",
        "Ambos alternáveis (3D principal + modo lista/2D rápido)"
      ],
      recomendacao: {
        escolha: ["Ambos alternáveis (3D principal + modo lista/2D rápido)"],
        motivo: "O 3D traz a imersão do Sistema de Origem que você quer, enquanto um modo compacto/lista agiliza buscas rápidas em notebook ou tela pequena."
      }
    },
    {
      id: "mapa-pagina-inicial",
      secao: "mapa",
      titulo: "O Mapa Estelar deve abrir direto como página inicial do site/app?",
      tipo: "unica",
      opcoes: [
        "Sim, abrir direto no Mapa Estelar",
        "Não, abrir no Dashboard geral",
        "Dashboard como início com um atalho grande em destaque para o Mapa"
      ],
      recomendacao: {
        escolha: ["Dashboard como início com um atalho grande em destaque para o Mapa"],
        motivo: "Um dashboard leve resume metas, fissuras e inventário na abertura, deixando o Mapa Estelar a um clique (e podendo até fixar preferências)."
      }
    },
    {
      id: "mapa-editor-modo",
      secao: "mapa",
      titulo: "Como prefere que funcione o editor manual para ajustar a posição dos nós e planetas?",
      tipo: "unica",
      opcoes: [
        "Arrastar diretamente em cima do mapa / planeta 3D",
        "Uma ferramenta separada focada em calibração",
        "Campos numéricos de coordenadas (x, y / lat, lon)",
        "Combinação: arrastar visualmente no mapa com ajuste fino numérico"
      ],
      recomendacao: {
        escolha: ["Combinação: arrastar visualmente no mapa com ajuste fino numérico"],
        motivo: "Arrastar dá velocidade para posicionar os 11 nós pendentes e os números garantem alinhamento limpo sem sobreposição."
      }
    },
    {
      id: "mapa-editor-salvamento",
      secao: "mapa",
      titulo: "Onde as alterações feitas no editor de posições devem ser salvas?",
      tipo: "unica",
      opcoes: [
        "Só localmente no seu navegador/banco de usuário",
        "Exportar arquivo JSON pronto para substituir os dados oficiais do repositório",
        "Ambos: aplica na hora localmente e permite exportar patch/JSON para o repo"
      ],
      recomendacao: {
        escolha: ["Ambos: aplica na hora localmente e permite exportar patch/JSON para o repo"],
        motivo: "Você vê o resultado imediatamente e depois consolida no Git sem perder nada."
      }
    },
    {
      id: "mapa-camadas",
      secao: "mapa",
      titulo: "Quais camadas visuais sobrepostas você quer poder ligar e desligar no Mapa Estelar?",
      tipo: "multipla",
      opcoes: [
        "Rotas mais rápidas para farm de relíquias",
        "Fissuras do Void ativas",
        "Relíquias específicas dropadas em cada nó",
        "Recursos raros por planeta/nó",
        "Conclusão de nós / progresso pessoal",
        "Percurso de Aço (Steel Path)",
        "Metas pessoais / Wishlist destacada"
      ],
      recomendacao: {
        escolha: [
          "Rotas mais rápidas para farm de relíquias",
          "Fissuras do Void ativas",
          "Relíquias específicas dropadas em cada nó",
          "Recursos raros por planeta/nó",
          "Metas pessoais / Wishlist destacada"
        ],
        motivo: "Transforma o mapa de consulta estática em uma central interativa de decisão."
      }
    },
    {
      id: "mapa-animacoes",
      secao: "mapa",
      titulo: "Como devem se comportar as animações de câmera e transição no mapa?",
      tipo: "unica",
      opcoes: [
        "Completas e cinematográficas (travando cliques acidentais durante o voo)",
        "Reduzidas / mais curtas",
        "Desligáveis nas configurações (respeitando também prefers-reduced-motion)"
      ],
      recomendacao: {
        escolha: ["Desligáveis nas configurações (respeitando também prefers-reduced-motion)"],
        motivo: "Dá fluidez visual para explorar, mas permite velocidade instantânea quando você só quer consultar rápido."
      }
    },
    {
      id: "mapa-inimigos-exibicao",
      secao: "mapa",
      titulo: "Como exibir os inimigos dentro da ficha de cada missão?",
      tipo: "unica",
      opcoes: [
        "Imagem real / retrato do inimigo + drops",
        "Só nomes e drops em texto",
        "Esconder a aba Inimigos até ter presença exata confirmada por nó"
      ],
      recomendacao: {
        escolha: ["Imagem real / retrato do inimigo + drops"],
        motivo: "Atende diretamente ao seu feedback visual na ficha da Terra, melhorando muito o reconhecimento."
      }
    },
    {
      id: "mapa-inimigos-precisao",
      secao: "mapa",
      titulo: "Sobre a precisão da lista de inimigos por nó (enquanto os spawns exatos não forem todos mapeados):",
      tipo: "unica",
      opcoes: [
        "Mostrar só quando a presença naquele nó exato estiver confirmada",
        "Mostrar unidades típicas da facção com um aviso honesto de que estão em validação"
      ],
      recomendacao: {
        escolha: ["Mostrar unidades típicas da facção com um aviso honesto de que estão em validação"],
        motivo: "Mantém a aba útil desde já sem enganar você como se cada inimigo listado estivesse 100% garantido naquele nó."
      }
    },
    {
      id: "mapa-areas-extras",
      secao: "mapa",
      titulo: "Quais regiões e modos especiais precisam aparecer bem representados no Mapa Estelar?",
      tipo: "multipla",
      opcoes: [
        "Railjack / Próxima",
        "Duviri",
        "Zariman Ten Zero",
        "Sanctum Anatomica (Deimos)",
        "Territórios Kuva Lich / Irmãs de Parvos / Technocyte Coda",
        "Arquimedeia Profunda / Temporal"
      ],
      recomendacao: {
        escolha: [
          "Zariman Ten Zero",
          "Sanctum Anatomica (Deimos)",
          "Duviri",
          "Railjack / Próxima"
        ],
        motivo: "Zariman e Sanctum já possuem nós no mapa aguardando validação/acabamento, e Duviri/Railjack completam o farm moderno."
      }
    },
    {
      id: "mapa-clique-recompensa",
      secao: "mapa",
      titulo: "O que deve acontecer ao passar o mouse e ao clicar em uma recompensa na ficha da missão?",
      tipo: "unica",
      opcoes: [
        "Passar o mouse abre hover card resumido; clicar abre a ficha completa do item no Arquivo Prime",
        "Só abrir hover card / modal sem sair da página",
        "Abrir diretamente a página da Wiki externa"
      ],
      recomendacao: {
        escolha: ["Passar o mouse abre hover card resumido; clicar abre a ficha completa do item no Arquivo Prime"],
        motivo: "Foi exatamente o fluxo que você pediu ao comentar o Phase Specter Blueprint e os mods na ficha da Terra."
      }
    },

    // 6. Fichas e enciclopédia
    {
      id: "fichas-profundidade",
      secao: "fichas",
      titulo: "Qual profundidade você quer nas páginas internas da enciclopédia?",
      tipo: "unica",
      opcoes: [
        "Wiki completa dentro do app (lore, mecânicas, status detalhados, tudo local)",
        "Resumo prático (onde dropa, receita, preço, posse) + link direto para a Wiki oficial",
        "Intermediário: ficha técnica e de farm completas locais + link externo para detalhes extensos"
      ],
      recomendacao: {
        escolha: ["Intermediário: ficha técnica e de farm completas locais + link externo para detalhes extensos"],
        motivo: "Entrega 95% do que você precisa no gameplay sem obrigar a manter uma cópia pesada de textos longos da Wiki."
      }
    },
    {
      id: "fichas-hover-card",
      secao: "fichas",
      titulo: "Quais informações devem aparecer no hover card ao passar o mouse em um item?",
      tipo: "multipla",
      opcoes: [
        "Imagem grande do item ou carta do mod",
        "Descrição curta / efeito",
        "Raridade / categoria",
        "Principais locais onde dropa",
        "Preço médio no warframe.market",
        "Quantidade que você já tem no inventário"
      ],
      recomendacao: {
        escolha: [
          "Imagem grande do item ou carta do mod",
          "Descrição curta / efeito",
          "Raridade / categoria",
          "Quantidade que você já tem no inventário",
          "Preço médio no warframe.market"
        ],
        motivo: "Com isso você bate o olho e já decide se precisa daquela recompensa sem sequer mudar de tela."
      }
    },
    {
      id: "fichas-clique-item",
      secao: "fichas",
      titulo: "Onde abrir os detalhes completos ao clicar em um item, mod ou relíquia?",
      tipo: "unica",
      opcoes: [
        "Página interna dedicada no Arquivo Prime",
        "Modal ou gaveta lateral sem perder a tela atual",
        "Nova aba na Wiki externa"
      ],
      recomendacao: {
        escolha: ["Página interna dedicada no Arquivo Prime"],
        motivo: "Página dedicada com botão voltar e breadcrumbs permite linkar itens entre si (relíquia ↔ peça ↔ warframe ↔ nó do mapa)."
      }
    },
    {
      id: "fichas-cartas-mod",
      secao: "fichas",
      titulo: "Como os Mods devem ser desenhados nas fichas e na grade de catálogo?",
      tipo: "unica",
      opcoes: [
        "Réplica visual de carta do jogo (moldura por raridade, arte, polaridade, dreno e slider de rank)",
        "Card técnico simplificado (ícone pequeno + texto em linha)"
      ],
      recomendacao: {
        escolha: ["Réplica visual de carta do jogo (moldura por raridade, arte, polaridade, dreno e slider de rank)"],
        motivo: "Combina diretamente com o print de referência do mod Parry que você mandou para facilitar o reconhecimento visual."
      }
    },
    {
      id: "fichas-mod-prefixo",
      secao: "fichas",
      titulo: "Em tabelas mistas (ex.: recompensas de missão), quer exibir o prefixo \"Mod ·\" antes do nome?",
      tipo: "unica",
      opcoes: [
        "Sim, deixar claro \"Mod · Reflex Guard\" para diferenciar rápido de recursos e diagramas",
        "Não precisa se já houver ícone/etiqueta de raridade"
      ],
      recomendacao: {
        escolha: ["Sim, deixar claro \"Mod · Reflex Guard\" para diferenciar rápido de recursos e diagramas"],
        motivo: "Evita qualquer ambiguidade quando a tabela mistura créditos, endo, espectro, relíquia e mod na mesma lista."
      }
    },
    {
      id: "fichas-fontes",
      secao: "fichas",
      titulo: "Quais fontes de dados abertas você aprova integrar para alimentar o catálogo?",
      tipo: "multipla",
      opcoes: [
        "PublicExport oficial da Digital Extremes",
        "Drop Tables oficiais da Digital Extremes",
        "warframe-items (WFCD)",
        "Warframe Wiki (referência complementar / links)",
        "Warframestat (WorldState e endpoints estruturados)"
      ],
      recomendacao: {
        escolha: [
          "PublicExport oficial da Digital Extremes",
          "Drop Tables oficiais da Digital Extremes",
          "warframe-items (WFCD)",
          "Warframestat (WorldState e endpoints estruturados)"
        ],
        motivo: "Priorizar dados oficiais da DE complementados pelo ecossistema WFCD garante precisão alta e licenças claras."
      }
    },
    {
      id: "fichas-creditos",
      secao: "fichas",
      titulo: "Mostrar créditos e data do snapshot das fontes no rodapé / página Sobre?",
      tipo: "unica",
      opcoes: [
        "Sim, sempre mostrar de onde veio o dado e a data de atualização",
        "Não precisa mostrar na interface"
      ],
      recomendacao: {
        escolha: ["Sim, sempre mostrar de onde veio o dado e a data de atualização"],
        motivo: "Dá confiança imediata para saber se as tabelas de drop ou preços estão frescas ou em cache antigo."
      }
    },

    // 7. Visual e design
    {
      id: "visual-tema",
      secao: "visual",
      titulo: "Qual paleta de tema você prefere para a interface?",
      tipo: "unica",
      opcoes: [
        "Só tema escuro (Obsidian & Orokin Void)",
        "Só tema claro (Orokin Ivory)",
        "Ambos com botão rápido de alternância"
      ],
      recomendacao: {
        escolha: ["Ambos com botão rápido de alternância"],
        motivo: "O tema escuro como padrão preserva a imersão do jogo e o modo claro opcional ajuda em ambientes muito iluminados."
      }
    },
    {
      id: "visual-destaque",
      secao: "visual",
      titulo: "Qual cor de destaque principal combina mais com o que você imagina?",
      tipo: "unica",
      opcoes: [
        "Dourado Orokin como cor principal + Ciano Void nos focos e estados ativos",
        "Ciano Lotus como cor principal",
        "Personalizável nas configurações (escolher paleta)"
      ],
      recomendacao: {
        escolha: ["Dourado Orokin como cor principal + Ciano Void nos focos e estados ativos"],
        motivo: "Já alinhado ao Mapa Estelar e ao Design System para evitar visual genérico."
      }
    },
    {
      id: "visual-densidade",
      secao: "visual",
      titulo: "Qual densidade visual de telas e tabelas funciona melhor para você?",
      tipo: "unica",
      opcoes: [
        "Compacta (muita informação visível de uma vez, estilo AlecaFrame)",
        "Espaçosa e respirada (mais conforto de leitura)",
        "Ajustável nas configurações (Compacta / Confortável)"
      ],
      recomendacao: {
        escolha: ["Ajustável nas configurações (Compacta / Confortável)"],
        motivo: "Você pode usar compacta no inventário/economia e confortável quando estiver consultando enciclopédia ou fichas."
      }
    },
    {
      id: "visual-navegacao",
      secao: "visual",
      titulo: "Qual estrutura de navegação principal prefere?",
      tipo: "unica",
      opcoes: [
        "Sidebar lateral fixa/recolhível",
        "Barra superior horizontal (Topbar)",
        "Ambas: Sidebar para áreas principais + Topbar para busca global, breadcrumbs e ações rápidas"
      ],
      recomendacao: {
        escolha: ["Ambas: Sidebar para áreas principais + Topbar para busca global, breadcrumbs e ações rápidas"],
        motivo: "Escala muito melhor quando o app crescer para 10+ telas sem esconder seções."
      }
    },
    {
      id: "visual-imagens-jogo",
      secao: "visual",
      titulo: "Quanto do visual deve usar artes e ícones originais extraídos dos dados do jogo?",
      tipo: "unica",
      opcoes: [
        "O máximo possível (planetas, itens, mods, inimigos, recursos e relíquias reais)",
        "Moderado (só nos destaques principais para manter a página super leve)"
      ],
      recomendacao: {
        escolha: ["O máximo possível (planetas, itens, mods, inimigos, recursos e relíquias reais)"],
        motivo: "Os ícones .webp locais são leves, carregam offline instantaneamente e deixam o site com cara real de Warframe."
      }
    },
    {
      id: "visual-sons",
      secao: "visual",
      titulo: "Você quer efeitos sonoros sutis na interface (cliques, notificações, seleção de nó)?",
      tipo: "unica",
      opcoes: [
        "Sim, ativados por padrão",
        "Não, prefiro interface totalmente silenciosa",
        "Opcional (desligado por padrão, podendo ativar nas configurações)"
      ],
      recomendacao: {
        escolha: ["Opcional (desligado por padrão, podendo ativar nas configurações)"],
        motivo: "Evita atrapalhar áudio do jogo ou música no fundo, mas deixa a porta aberta para alertas sonoros de mundo ao vivo."
      }
    },
    {
      id: "visual-referencia",
      secao: "visual",
      titulo: "Existe algum site, jogo ou app cuja aparência ou ergonomia seja sua referência favorita?",
      tipo: "texto",
      recomendacao: {
        escolha: ["HUD/Codex do próprio Warframe para atmosfera + clareza tabular do warframe.market/AlecaFrame"],
        motivo: "Une estética fiel ao jogo com eficiência na hora de comparar preços e peças."
      }
    },

    // 8. Economia
    {
      id: "eco-fonte-precos",
      secao: "economia",
      titulo: "De onde o módulo de economia deve puxar cotações de mercado?",
      tipo: "unica",
      opcoes: [
        "Só do warframe.market (API v2)",
        "warframe.market + outras referências complementares se disponíveis"
      ],
      recomendacao: {
        escolha: ["Só do warframe.market (API v2)"],
        motivo: "O warframe.market é o padrão real de liquidez da comunidade; manter uma fonte confiável evita ruído e complexidade."
      }
    },
    {
      id: "eco-metrica",
      secao: "economia",
      titulo: "Qual métrica de preço quer ver em destaque nas listas?",
      tipo: "unica",
      opcoes: [
        "Menor preço de vendedor online no momento",
        "Mediana / média das últimas 48h",
        "Ambas lado a lado (preço imediato + mediana para não cair em manipulação)"
      ],
      recomendacao: {
        escolha: ["Ambas lado a lado (preço imediato + mediana para não cair em manipulação)"],
        motivo: "Mostrar só o menor preço pode enganar quando alguém coloca um anúncio falso barato; a mediana protege suas decisões."
      }
    },
    {
      id: "eco-frequencia",
      secao: "economia",
      titulo: "Com que frequência os preços devem ser atualizados da internet?",
      tipo: "unica",
      opcoes: [
        "Automaticamente ao abrir o app (respeitando cache local)",
        "Automaticamente em intervalo periódico (ex.: a cada 30–60 min)",
        "Manualmente só quando eu clicar em atualizar"
      ],
      recomendacao: {
        escolha: ["Automaticamente ao abrir o app (respeitando cache local)"],
        motivo: "Garante preços frescos quando você começa a jogar sem ficar disparando requisições sem necessidade."
      }
    },
    {
      id: "eco-plataforma",
      secao: "economia",
      titulo: "Qual plataforma de trade deve ser consultada por padrão?",
      tipo: "unica",
      opcoes: [
        "PC",
        "Crossplay / PC unificado",
        "Outra (PlayStation / Xbox / Switch)"
      ],
      recomendacao: {
        escolha: ["Crossplay / PC unificado"],
        motivo: "Hoje a maior liquidez do warframe.market no PC já opera no mercado cross-trade."
      }
    },
    {
      id: "eco-historico",
      secao: "economia",
      titulo: "Por quanto tempo o cache.db local deve guardar histórico de preços consultados?",
      tipo: "unica",
      opcoes: [
        "Não guardar histórico (só preço atual em cache curto)",
        "Guardar últimos 30 dias",
        "Guardar até 1 ano",
        "Guardar sempre (com limpeza só se passar de um limite de tamanho)"
      ],
      recomendacao: {
        escolha: ["Guardar últimos 30 dias"],
        motivo: "Já permite enxergar tendências recentes de alta/queda após Prime Resurgence sem inflar o banco local."
      }
    },
    {
      id: "eco-conectar-market",
      secao: "economia",
      titulo: "Você pretende conectar sua conta do warframe.market (API v2) para gerenciar ordens direto pelo app?",
      ajuda: "Nota: trata-se apenas da conta do site warframe.market, nunca da conta do jogo Warframe.",
      tipo: "unica",
      opcoes: [
        "Sim, quero gerenciar minhas ordens pelo Arquivo Prime",
        "Não, prefiro só consultar preços sem autenticar nada",
        "Decidir depois na Fase 5/8"
      ],
      recomendacao: {
        escolha: ["Decidir depois na Fase 5/8"],
        motivo: "Primeiro validamos toda a consulta de preços, Ducanator e Set Manager sem risco de credencial; a autenticação entra só se fizer falta."
      }
    },

    // 9. Mundo ao vivo
    {
      id: "mundo-eventos",
      secao: "mundo",
      titulo: "Quais eventos em tempo real você quer acompanhar no módulo Mundo ao Vivo?",
      tipo: "multipla",
      opcoes: [
        "Fissuras do Void (Normal)",
        "Fissuras do Percurso de Aço (Steel Path)",
        "Baro Ki'Teer (timer e itens quando chegar)",
        "Ciclos de mundo aberto (Plains/Vallis/Cambion/Duviri)",
        "Incursão diária (Sortie)",
        "Caça Arconte semanal",
        "Invasões (catalisadores/reatores/forma)",
        "Nightwave",
        "Alertas especiais e eventos globais"
      ],
      recomendacao: {
        escolha: [
          "Fissuras do Void (Normal)",
          "Fissuras do Percurso de Aço (Steel Path)",
          "Baro Ki'Teer (timer e itens quando chegar)",
          "Ciclos de mundo aberto (Plains/Vallis/Cambion/Duviri)",
          "Incursão diária (Sortie)",
          "Caça Arconte semanal",
          "Invasões (catalisadores/reatores/forma)"
        ],
        motivo: "Cobre tudo o que define sua rotina diária/semanal e o melhor lugar para abrir relíquias no momento."
      }
    },
    {
      id: "mundo-notificacoes",
      secao: "mundo",
      titulo: "Como prefere ser avisado de eventos importantes (ex.: fissura rápida da sua era desejada)?",
      tipo: "unica",
      opcoes: [
        "Notificação do desktop do sistema",
        "Som discreto dentro do app",
        "Desktop + som (configurável por tipo de evento)",
        "Nenhuma notificação, só visual na tela"
      ],
      recomendacao: {
        escolha: ["Nenhuma notificação, só visual na tela"],
        motivo: "Durante o uso no navegador é menos invasivo; alertas de desktop podem ser ativados depois no app Tauri."
      }
    },
    {
      id: "mundo-filtrar-fissuras",
      secao: "mundo",
      titulo: "Quer filtrar e destacar fissuras automaticamente conforme as relíquias do seu estoque/wishlist?",
      tipo: "unica",
      opcoes: [
        "Sim, destacar fissuras para as quais tenho relíquias desejadas",
        "Não, mostrar todas as fissuras por igual"
      ],
      recomendacao: {
        escolha: ["Sim, destacar fissuras para as quais tenho relíquias desejadas"],
        motivo: "Faz você bater o olho e saber imediatamente se vale entrar numa Captura/Extermínio ativa agora."
      }
    },
    {
      id: "mundo-fuso",
      secao: "mundo",
      titulo: "Como exibir horários de reset, Baro e ciclos?",
      tipo: "unica",
      opcoes: [
        "Automático pelo fuso do navegador/sistema",
        "Fixo no horário de Brasília (-03:00)"
      ],
      recomendacao: {
        escolha: ["Automático pelo fuso do navegador/sistema"],
        motivo: "Funciona corretamente para você no Brasil hoje e para qualquer pessoa em outro fuso no futuro."
      }
    },

    // 10. Técnica
    {
      id: "tec-quando-rust",
      secao: "tecnica",
      titulo: "Quando você prefere fazer a migração do backend Java atual para Rust + Axum + SQLite?",
      tipo: "unica",
      opcoes: [
        "Agora (logo após a auditoria/paridade da Fase 0, antes das grandes features)",
        "Só depois de construir mais funcionalidades no Java",
        "Nunca — prefiro continuar no Java/Spring Boot"
      ],
      recomendacao: {
        escolha: ["Agora (logo após a auditoria/paridade da Fase 0, antes das grandes features)"],
        motivo: "O backend Java tem apenas ~1.000 linhas; migrar agora evita reescrever dezenas de módulos novos depois e já prepara o terreno do Tauri."
      }
    },
    {
      id: "tec-paridade-java",
      secao: "tecnica",
      titulo: "Durante a migração, devemos manter o servidor Java funcionando intacto até o Rust atingir 100% de paridade?",
      tipo: "unica",
      opcoes: [
        "Sim, só aposentar o Java quando tudo atual passar nos testes no Rust",
        "Não precisa manter, pode trocar direto"
      ],
      recomendacao: {
        escolha: ["Sim, só aposentar o Java quando tudo atual passar nos testes no Rust"],
        motivo: "Garante que você nunca perca seu inventário atual nem fique sem o site funcionando no meio da transição."
      }
    },
    {
      id: "tec-offline-first",
      secao: "tecnica",
      titulo: "O app deve continuar totalmente funcional offline após sincronizar catálogo/drops?",
      tipo: "unica",
      opcoes: [
        "Sim, offline-first (inventário, mapa e enciclopédia funcionam sem internet; só mercado e mundo ao vivo dependem de rede)",
        "Não precisa, pode exigir internet sempre"
      ],
      recomendacao: {
        escolha: ["Sim, offline-first (inventário, mapa e enciclopédia funcionam sem internet; só mercado e mundo ao vivo dependem de rede)"],
        motivo: "Deixa o app instantâneo, resiliente quando uma API externa cair e protege seus dados localmente."
      }
    },
    {
      id: "tec-atualizacao-dados",
      secao: "tecnica",
      titulo: "Como devem ocorrer as atualizações do catálogo do jogo (PublicExport, Drop Tables, novos Primes)?",
      tipo: "unica",
      opcoes: [
        "Checar automaticamente ao abrir e atualizar cache quando houver patch novo",
        "Só manualmente quando eu clicar em \"Atualizar catálogo\"",
        "Agendado periodicamente em segundo plano"
      ],
      recomendacao: {
        escolha: ["Checar automaticamente ao abrir e atualizar cache quando houver patch novo"],
        motivo: "Mantém itens e relíquias recém-lançadas no Warframe sempre sincronizados sem você precisar lembrar de rodar script."
      }
    },
    {
      id: "tec-distribuicao",
      secao: "tecnica",
      titulo: "Quais formatos de instalação/execução final você quer suportar?",
      tipo: "multipla",
      opcoes: [
        "AppImage (Linux universal)",
        ".deb (Ubuntu / Debian / Mint / Pop!_OS)",
        "Flatpak",
        ".msi / .exe (Windows)",
        "Rodar localmente via script/binário sem instalador"
      ],
      recomendacao: {
        escolha: [
          "AppImage (Linux universal)",
          ".msi / .exe (Windows)",
          "Rodar localmente via script/binário sem instalador"
        ],
        motivo: "AppImage cobre praticamente qualquer distro Linux (Arch, Fedora, Ubuntu etc.) e o Tauri gera instaladores Windows nativos facilmente."
      }
    },
    {
      id: "tec-auto-update",
      secao: "tecnica",
      titulo: "No app desktop futuro, como devem funcionar atualizações de versão do Arquivo Prime?",
      tipo: "unica",
      opcoes: [
        "Atualizar automaticamente",
        "Não atualizar sozinho (eu baixo quando quiser)",
        "Avisar quando houver versão nova e perguntar antes"
      ],
      recomendacao: {
        escolha: ["Avisar quando houver versão nova e perguntar antes"],
        motivo: "Evita surpresas no meio de uma sessão e ainda garante que você fique ciente de correções importantes."
      }
    },
    {
      id: "tec-sync-dispositivos",
      secao: "tecnica",
      titulo: "Você precisa sincronizar seu inventário entre mais de um computador?",
      tipo: "unica",
      opcoes: [
        "Não, uso em um computador só",
        "Sim, exportando/importando arquivo manualmente (ou pasta sincronizada por mim)",
        "Sim, sincronização automática em nuvem própria no futuro"
      ],
      recomendacao: {
        escolha: ["Sim, exportando/importando arquivo manualmente (ou pasta sincronizada por mim)"],
        motivo: "Como tudo fica em um arquivo `usuario.db` + export JSON versionado, funciona em qualquer nuvem pessoal (Syncthing/Drive) sem backend caro."
      }
    },
    {
      id: "tec-telemetria",
      secao: "tecnica",
      titulo: "Qual política de telemetria e métricas o projeto deve adotar?",
      tipo: "unica",
      opcoes: [
        "Zero telemetria — nada sai da máquina além das consultas públicas de dados/preços",
        "Telemetria anônima opcional (opt-in) se virar app comunitário"
      ],
      recomendacao: {
        escolha: ["Zero telemetria — nada sai da máquina além das consultas públicas de dados/preços"],
        motivo: "Máxima privacidade e simplicidade, mantendo total transparência sobre o que o programa acessa na rede."
      }
    },

    // 11. Segurança e privacidade
    {
      id: "seg-ee-log",
      secao: "seguranca",
      titulo: "Qual sua posição sobre leitura passiva e opcional do arquivo local EE.log do Warframe?",
      ajuda: "Não lê memória nem modifica o jogo, apenas lê o arquivo de log local se o usuário ativar.",
      tipo: "unica",
      opcoes: [
        "Sim, quero como opção ativável",
        "Não, prefiro nunca tocar em nenhum arquivo do jogo",
        "Estudar melhor depois quando o restante já estiver pronto"
      ],
      recomendacao: {
        escolha: ["Estudar melhor depois quando o restante já estiver pronto"],
        motivo: "Mantém a v1.0 100% independente de arquivos internos do cliente do jogo e avalia o custo-benefício real lá na frente."
      }
    },
    {
      id: "seg-overlay-ocr",
      secao: "seguranca",
      titulo: "E sobre um futuro overlay externo por captura de tela + OCR (semelhante ao WFInfo)?",
      tipo: "unica",
      opcoes: [
        "Sim, tenho interesse em ter isso no futuro",
        "Não quero nada que faça overlay sobre o jogo",
        "Estudar depois (após avaliar impacto técnico e Termos de Uso da DE)"
      ],
      recomendacao: {
        escolha: ["Estudar depois (após avaliar impacto técnico e Termos de Uso da DE)"],
        motivo: "É complexo no Linux (Wayland/X11) e requer revisão cuidadosa das regras da DE antes de escrever qualquer código."
      }
    },
    {
      id: "seg-backups",
      secao: "seguranca",
      titulo: "Quantos backups automáticos locais do seu banco de usuário (`usuario.db`) devemos manter?",
      tipo: "unica",
      opcoes: [
        "Manter os últimos 5 backups",
        "Manter os últimos 10 backups",
        "Manter os últimos 30 backups",
        "Nenhum backup automático (só exportação manual)"
      ],
      recomendacao: {
        escolha: ["Manter os últimos 10 backups"],
        motivo: "Arquivos SQLite pessoais são pequenos (alguns KB/MB); guardar 10 rotações automáticas protege contra qualquer bug ou erro acidental."
      }
    },
    {
      id: "seg-credenciais-market",
      secao: "seguranca",
      titulo: "Caso use integração autenticada no warframe.market no futuro, onde guardar o token?",
      tipo: "unica",
      opcoes: [
        "No cofre seguro do sistema operacional (Keyring/Credential Manager)",
        "Pedir login por sessão sem guardar em disco",
        "Não usar autenticação do warframe.market"
      ],
      recomendacao: {
        escolha: ["No cofre seguro do sistema operacional (Keyring/Credential Manager)"],
        motivo: "Nunca grava tokens em texto puro no SQLite ou JSON, seguindo boas práticas de segurança desktop."
      }
    },

    // 12. Processo de trabalho
    {
      id: "proc-tamanho-entregas",
      secao: "processo",
      titulo: "Como você prefere receber as entregas de desenvolvimento?",
      tipo: "unica",
      opcoes: [
        "Entregas pequenas e frequentes com revisão a cada passo",
        "Blocos grandes completos de uma vez"
      ],
      recomendacao: {
        escolha: ["Entregas pequenas e frequentes com revisão a cada passo"],
        motivo: "Facilita validar o visual e comportamento cedo antes de empilhar muitas mudanças."
      }
    },
    {
      id: "proc-revisao",
      secao: "processo",
      titulo: "Como você gosta de revisar e validar cada mudança?",
      tipo: "unica",
      opcoes: [
        "Vendo capturas de tela que eu gero após os testes",
        "Abrindo e testando você mesmo no navegador",
        "Ambos: eu valido com testes + capturas e você confirma na prática"
      ],
      recomendacao: {
        escolha: ["Ambos: eu valido com testes + capturas e você confirma na prática"],
        motivo: "Garante que erros visuais ou de fluxo já cheguem filtrados até você, e você valida o feeling final."
      }
    },
    {
      id: "proc-git",
      secao: "processo",
      titulo: "Qual fluxo você prefere para commits e push no GitHub?",
      tipo: "unica",
      opcoes: [
        "Fazer commit e push automaticamente ao fechar cada entrega",
        "Sempre perguntar antes de fazer commit ou push",
        "Fazer commits locais após testes e só dar push quando você pedir"
      ],
      recomendacao: {
        escolha: ["Fazer commits locais após testes e só dar push quando você pedir"],
        motivo: "Mantém pontos seguros de restauração no Git local sem enviar nada para o repositório remoto sem seu OK."
      }
    },
    {
      id: "proc-rigor-testes",
      secao: "processo",
      titulo: "Qual nível de rigor nos testes automatizados você quer exigir em cada fase?",
      tipo: "unica",
      opcoes: [
        "Alto (testes unitários, paridade de dados e verificação no navegador antes de avançar)",
        "Moderado (foco em testes principais para andar mais rápido)"
      ],
      recomendacao: {
        escolha: ["Alto (testes unitários, paridade de dados e verificação no navegador antes de avançar)"],
        motivo: "Como a migração para Rust e a expansão de funcionalidades serão grandes, testes fortes impedem regressões silenciosas."
      }
    },
    {
      id: "proc-idioma-docs",
      secao: "processo",
      titulo: "Em qual idioma devemos escrever documentação técnica, relatórios e mensagens de commit?",
      tipo: "unica",
      opcoes: [
        "Português (PT-BR)",
        "Inglês (EN)"
      ],
      recomendacao: {
        escolha: ["Português (PT-BR)"],
        motivo: "Mantém consistência total com toda a documentação já produzida em docs/planejamento/."
      }
    },
    {
      id: "proc-proxima-prioridade",
      secao: "processo",
      titulo: "Logo após analisarmos suas respostas deste questionário, por onde você quer começar?",
      tipo: "unica",
      opcoes: [
        "Bloco 0: corrigir os bugs pontuais de hoje (clique Saturno→Urano, ligar botão do Mapa novo, aviso de inimigos e path do script)",
        "Fase 0 oficial: auditoria completa, snapshot de paridade e suíte de testes base",
        "Migrar logo a base atual para Rust + SQLite (Fase 1)",
        "Implementar um recurso específico antes de tudo (detalhar abaixo)"
      ],
      recomendacao: {
        escolha: ["Bloco 0: corrigir os bugs pontuais de hoje (clique Saturno→Urano, ligar botão do Mapa novo, aviso de inimigos e path do script)"],
        motivo: "É rápido, deixa a versão atual já agradável para usar enquanto preparamos a Fase 0 e a migração para Rust."
      }
    },
    {
      id: "proc-proxima-detalhe",
      secao: "processo",
      titulo: "Se escolheu um recurso específico ou quer ajustar a ordem da próxima entrega, detalhe aqui:",
      tipo: "texto",
      recomendacao: {
        escolha: ["Fazer Bloco 0 seguido imediatamente da Fase 0 + Fase 1 (Rust + SQLite)"],
        motivo: "Estabiliza o que já existe hoje e constrói o alicerce definitivo sem retrabalho."
      }
    },

    // 13. Final
    {
      id: "final-faltou-algo",
      secao: "final",
      titulo: "Tem algo importante que eu não perguntei neste questionário?",
      ajuda: "Qualquer funcionalidade, detalhe de interface, regra de farm ou preferência pessoal.",
      tipo: "texto"
    },
    {
      id: "final-comentario-geral",
      secao: "final",
      titulo: "Comentário geral sobre o projeto Arquivo Prime",
      ajuda: "Expectativas gerais, preocupações ou ideias que você quer registrar como norte do projeto.",
      tipo: "texto"
    }
  ];

  window.QUESTIONARIO = {
    versao: 1,
    secoes: secoes,
    perguntas: perguntas
  };
})();
