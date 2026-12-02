(function () {
  "use strict";

  var STORAGE_KEY = "arquivo-prime.questionario.v1";
  var data = window.QUESTIONARIO;

  if (!data || !Array.isArray(data.secoes) || !Array.isArray(data.perguntas)) {
    return;
  }

  var secoes = data.secoes;
  var perguntas = data.perguntas;
  var perguntasPorSecao = {};
  var i;

  for (i = 0; i < secoes.length; i++) {
    perguntasPorSecao[secoes[i].id] = [];
  }
  for (i = 0; i < perguntas.length; i++) {
    var qInit = perguntas[i];
    if (perguntasPorSecao[qInit.secao]) {
      perguntasPorSecao[qInit.secao].push(qInit);
    }
  }

  var ui = {
    secaoAtual: 0,
    soNaoRespondidas: false,
    outraAberta: new Set(),
    comentarioAberto: new Set()
  };

  var saveTimer = null;
  var statusTimer = null;

  function criarEstadoVazio() {
    return {
      versao: 1,
      atualizadoEm: new Date().toISOString(),
      respostas: {}
    };
  }

  function normalizarResposta(raw) {
    var src = raw && typeof raw === "object" ? raw : {};
    var escolhas = Array.isArray(src.escolhas)
      ? src.escolhas.filter(function (v) { return typeof v === "string" && v.length > 0; })
      : [];
    return {
      escolhas: escolhas,
      opiniao: typeof src.opiniao === "string" ? src.opiniao : "",
      deixarIA: Boolean(src.deixarIA),
      comentario: typeof src.comentario === "string" ? src.comentario : ""
    };
  }

  function validarENormalizarEstado(raw) {
    if (!raw || typeof raw !== "object" || raw.versao !== 1 || !raw.respostas || typeof raw.respostas !== "object") {
      return null;
    }
    var limpo = {
      versao: 1,
      atualizadoEm: typeof raw.atualizadoEm === "string" ? raw.atualizadoEm : new Date().toISOString(),
      respostas: {}
    };
    var keys = Object.keys(raw.respostas);
    for (var k = 0; k < keys.length; k++) {
      var id = keys[k];
      var norm = normalizarResposta(raw.respostas[id]);
      if (norm.escolhas.length > 0 || norm.opiniao !== "" || norm.deixarIA || norm.comentario !== "") {
        limpo.respostas[id] = norm;
      }
    }
    return limpo;
  }

  function carregarEstado() {
    try {
      var salvo = localStorage.getItem(STORAGE_KEY);
      if (!salvo) return criarEstadoVazio();
      var parsed = JSON.parse(salvo);
      return validarENormalizarEstado(parsed) || criarEstadoVazio();
    } catch (e) {
      return criarEstadoVazio();
    }
  }

  var state = carregarEstado();

  function sincronizarUiDeEstado() {
    ui.outraAberta.clear();
    ui.comentarioAberto.clear();
    for (var k = 0; k < perguntas.length; k++) {
      var q = perguntas[k];
      var r = state.respostas[q.id];
      if (!r) continue;
      if (q.tipo !== "texto" && r.opiniao.trim().length > 0) {
        ui.outraAberta.add(q.id);
      }
      if (r.comentario.trim().length > 0) {
        ui.comentarioAberto.add(q.id);
      }
    }
  }

  sincronizarUiDeEstado();

  function obterResposta(id) {
    if (!state.respostas[id]) {
      state.respostas[id] = {
        escolhas: [],
        opiniao: "",
        deixarIA: false,
        comentario: ""
      };
    }
    return state.respostas[id];
  }

  function limparVaziaSeNecessario(id) {
    var r = state.respostas[id];
    if (!r) return;
    if (r.escolhas.length === 0 && r.opiniao === "" && !r.deixarIA && r.comentario === "") {
      delete state.respostas[id];
    }
  }

  function isRespondida(id) {
    var r = state.respostas[id];
    if (!r) return false;
    return r.escolhas.length > 0 || r.opiniao.trim().length > 0 || Boolean(r.deixarIA);
  }

  function salvarAgora() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    state.atualizadoEm = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      mostrarStatus("Não foi possível salvar no navegador: " + e.message);
    }
  }

  function agendarSalvamento() {
    if (saveTimer) {
      clearTimeout(saveTimer);
    }
    saveTimer = setTimeout(function () {
      salvarAgora();
    }, 300);
  }

  // Elementos do DOM
  var elListaSecoes = document.getElementById("lista-secoes");
  var elListaPerguntas = document.getElementById("lista-perguntas");
  var elSecaoKicker = document.getElementById("secao-kicker");
  var elSecaoTitulo = document.getElementById("secao-titulo");
  var elSecaoDescricao = document.getElementById("secao-descricao");
  var elProgressoTexto = document.getElementById("progresso-texto");
  var elProgressoBarra = document.getElementById("progresso-barra");
  var elProgressoWrap = document.getElementById("progresso-barra-wrap");
  var elFiltroNaoRespondidas = document.getElementById("filtro-nao-respondidas");
  var elBtnAnterior = document.getElementById("btn-anterior");
  var elBtnProxima = document.getElementById("btn-proxima");
  var elPagerInfo = document.getElementById("pager-info");
  var elStatus = document.getElementById("status-msg");
  var elSidebar = document.getElementById("sidebar-secoes");
  var elBackdrop = document.getElementById("sidebar-backdrop");
  var elBtnToggleSidebar = document.getElementById("btn-toggle-sidebar");
  var elBtnFecharSidebar = document.getElementById("btn-fechar-sidebar");
  var elMain = document.getElementById("main-content");

  function mostrarStatus(msg) {
    if (statusTimer) clearTimeout(statusTimer);
    elStatus.textContent = msg;
    elStatus.hidden = false;
    statusTimer = setTimeout(function () {
      elStatus.hidden = true;
    }, 4500);
  }

  function abrirSidebar() {
    elSidebar.classList.add("is-open");
    elBackdrop.hidden = false;
    elBtnToggleSidebar.setAttribute("aria-expanded", "true");
  }

  function fecharSidebar() {
    elSidebar.classList.remove("is-open");
    elBackdrop.hidden = true;
    elBtnToggleSidebar.setAttribute("aria-expanded", "false");
  }

  function atualizarContadores() {
    var total = perguntas.length;
    var respondidas = 0;
    var j;

    for (j = 0; j < total; j++) {
      if (isRespondida(perguntas[j].id)) respondidas++;
    }

    var pct = total > 0 ? Math.round((respondidas / total) * 100) : 0;
    elProgressoTexto.textContent = respondidas + " / " + total + " respondidas (" + pct + "%)";
    elProgressoBarra.style.width = pct + "%";
    elProgressoWrap.setAttribute("aria-valuenow", String(pct));

    var botoesSecao = elListaSecoes.querySelectorAll("[data-secao-index]");
    for (j = 0; j < botoesSecao.length; j++) {
      var idx = Number(botoesSecao[j].dataset.secaoIndex);
      var sec = secoes[idx];
      var qs = perguntasPorSecao[sec.id] || [];
      var secResp = 0;
      for (var m = 0; m < qs.length; m++) {
        if (isRespondida(qs[m].id)) secResp++;
      }
      var countSpan = botoesSecao[j].querySelector(".secao-count");
      if (countSpan) {
        countSpan.textContent = secResp + "/" + qs.length;
        countSpan.classList.toggle("is-complete", qs.length > 0 && secResp === qs.length);
      }
      botoesSecao[j].classList.toggle("is-active", idx === ui.secaoAtual);
      if (idx === ui.secaoAtual) {
        botoesSecao[j].setAttribute("aria-current", "step");
      } else {
        botoesSecao[j].removeAttribute("aria-current");
      }
    }
  }

  function renderSidebar() {
    elListaSecoes.innerHTML = "";
    for (var s = 0; s < secoes.length; s++) {
      var sec = secoes[s];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "secao-btn";
      btn.dataset.secaoIndex = String(s);

      var nomeWrap = document.createElement("span");
      nomeWrap.className = "secao-btn-nome";

      var num = document.createElement("span");
      num.className = "secao-num";
      num.textContent = String(s + 1).padStart(2, "0");

      var nome = document.createElement("span");
      nome.textContent = sec.titulo;

      nomeWrap.appendChild(num);
      nomeWrap.appendChild(nome);

      var count = document.createElement("span");
      count.className = "secao-count";
      count.textContent = "0/0";

      btn.appendChild(nomeWrap);
      btn.appendChild(count);

      (function (targetIdx) {
        btn.addEventListener("click", function () {
          irParaSecao(targetIdx);
          fecharSidebar();
        });
      })(s);

      elListaSecoes.appendChild(btn);
    }
    atualizarContadores();
  }

  function construirQuadroRecomendacao(q) {
    if (!q.recomendacao) return null;
    var box = document.createElement("div");
    box.className = "ai-box";

    var title = document.createElement("div");
    title.className = "ai-box-title";
    title.textContent = "Recomendação sugerida pela IA";

    var choice = document.createElement("p");
    choice.className = "ai-box-choice";
    var escolhaTexto = Array.isArray(q.recomendacao.escolha) && q.recomendacao.escolha.length > 0
      ? q.recomendacao.escolha.join(", ")
      : "—";
    choice.innerHTML = "<strong>Escolha:</strong> ";
    choice.appendChild(document.createTextNode(escolhaTexto));

    var reason = document.createElement("p");
    reason.className = "ai-box-reason";
    reason.innerHTML = "<strong>Motivo:</strong> ";
    reason.appendChild(document.createTextNode(q.recomendacao.motivo || ""));

    box.appendChild(title);
    box.appendChild(choice);
    box.appendChild(reason);
    return box;
  }

  function atualizarCartaoEstadoVisual(card, q) {
    var resp = state.respostas[q.id];
    var respondida = isRespondida(q.id);
    card.classList.toggle("is-answered", respondida);
    var badge = card.querySelector(".question-badge");
    if (badge) {
      badge.textContent = respondida ? "Respondida" : "Pendente";
    }

    var optionInputs = card.querySelectorAll("[data-role='opcao']");
    for (var iOpt = 0; iOpt < optionInputs.length; iOpt++) {
      var inp = optionInputs[iOpt];
      var marcado = Boolean(resp && resp.escolhas.indexOf(inp.value) !== -1);
      inp.checked = marcado;
      if (inp.parentElement) {
        inp.parentElement.classList.toggle("is-selected", marcado);
      }
    }

    var outraInp = card.querySelector("[data-role='outra-check']");
    var outraWrap = card.querySelector("[data-role='outra-wrap']");
    if (outraInp) {
      var outraAtiva = ui.outraAberta.has(q.id) || Boolean(resp && resp.opiniao.trim().length > 0);
      outraInp.checked = outraAtiva;
      if (outraInp.parentElement) {
        outraInp.parentElement.classList.toggle("is-selected", outraAtiva);
      }
      if (outraWrap) {
        outraWrap.hidden = !outraAtiva;
      }
    }

    var iaInp = card.querySelector("[data-role='ia-check']");
    var iaBox = card.querySelector("[data-role='ia-box']");
    if (iaInp) {
      var iaAtiva = Boolean(resp && resp.deixarIA);
      iaInp.checked = iaAtiva;
      if (iaInp.parentElement) {
        iaInp.parentElement.classList.toggle("is-selected", iaAtiva);
      }
      if (iaBox) {
        iaBox.hidden = !iaAtiva;
      }
    }

    var comBtn = card.querySelector("[data-role='comentario-toggle']");
    var comWrap = card.querySelector("[data-role='comentario-wrap']");
    if (comBtn && comWrap) {
      var comAberto = ui.comentarioAberto.has(q.id) || Boolean(resp && resp.comentario.trim().length > 0);
      comBtn.setAttribute("aria-expanded", String(comAberto));
      comWrap.hidden = !comAberto;
      var temCom = Boolean(resp && resp.comentario.trim().length > 0);
      comBtn.textContent = temCom ? "Comentar (preenchido)" : "Comentar";
    }
  }

  function renderPergunta(q) {
    var resp = state.respostas[q.id];
    var card = document.createElement("article");
    card.className = "question-card";
    card.dataset.questionId = q.id;

    var fieldset = document.createElement("fieldset");
    fieldset.className = "question-fieldset";

    var legend = document.createElement("legend");
    legend.className = "question-legend";

    var tituloSpan = document.createElement("span");
    tituloSpan.textContent = q.titulo;

    var badge = document.createElement("span");
    badge.className = "question-badge";
    badge.textContent = "Pendente";

    legend.appendChild(tituloSpan);
    legend.appendChild(badge);
    fieldset.appendChild(legend);

    if (q.ajuda) {
      var ajuda = document.createElement("p");
      ajuda.className = "question-help";
      ajuda.textContent = q.ajuda;
      fieldset.appendChild(ajuda);
    }

    var isUnica = q.tipo === "unica" || q.tipo === "prioridade";

    if (q.tipo !== "texto" && Array.isArray(q.opcoes)) {
      var optionsGroup = document.createElement("div");
      optionsGroup.className = "options-group" + (q.tipo === "prioridade" ? " is-priority" : "");

      for (var o = 0; o < q.opcoes.length; o++) {
        var optText = q.opcoes[o];
        var label = document.createElement("label");
        label.className = "option-label";

        var input = document.createElement("input");
        input.type = isUnica ? "radio" : "checkbox";
        if (isUnica) {
          input.name = "q-" + q.id;
        }
        input.value = optText;
        input.dataset.role = "opcao";

        var spanText = document.createElement("span");
        spanText.textContent = optText;

        input.addEventListener("change", (function (valor) {
          return function () {
            var r = obterResposta(q.id);
            if (isUnica) {
              r.escolhas = [valor];
              r.deixarIA = false;
              r.opiniao = "";
              ui.outraAberta.delete(q.id);
            } else {
              if (this.checked) {
                if (r.escolhas.indexOf(valor) === -1) r.escolhas.push(valor);
              } else {
                r.escolhas = r.escolhas.filter(function (v) { return v !== valor; });
              }
            }
            limparVaziaSeNecessario(q.id);
            salvarAgora();
            atualizarCartaoEstadoVisual(card, q);
            atualizarContadores();
          };
        })(optText));

        label.appendChild(input);
        label.appendChild(spanText);
        optionsGroup.appendChild(label);
      }

      fieldset.appendChild(optionsGroup);
    } else if (q.tipo === "texto") {
      var mainTextWrap = document.createElement("div");
      mainTextWrap.className = "field-wrap";

      var mainTextId = "texto-" + q.id;
      var mainTextLabel = document.createElement("label");
      mainTextLabel.className = "field-label";
      mainTextLabel.setAttribute("for", mainTextId);
      mainTextLabel.textContent = "Sua resposta";

      var mainTextarea = document.createElement("textarea");
      mainTextarea.className = "text-input";
      mainTextarea.id = mainTextId;
      mainTextarea.placeholder = "Escreva sua resposta aqui...";
      mainTextarea.value = resp ? resp.opiniao : "";

      mainTextarea.addEventListener("input", function () {
        var r = obterResposta(q.id);
        r.opiniao = this.value;
        if (this.value.trim().length > 0 && r.deixarIA) {
          r.deixarIA = false;
        }
        limparVaziaSeNecessario(q.id);
        agendarSalvamento();
        atualizarCartaoEstadoVisual(card, q);
        atualizarContadores();
      });

      mainTextWrap.appendChild(mainTextLabel);
      mainTextWrap.appendChild(mainTextarea);
      fieldset.appendChild(mainTextWrap);
    }

    // Controles especiais: Outra / minha opinião (para não-texto), Deixo você escolher (quando aplicável), Comentar
    var specials = document.createElement("div");
    specials.className = "special-controls";

    var outraWrap = null;
    var outraTextarea = null;

    if (q.tipo !== "texto") {
      var outraLabel = document.createElement("label");
      outraLabel.className = "special-option";

      var outraCheck = document.createElement("input");
      outraCheck.type = "checkbox";
      outraCheck.dataset.role = "outra-check";

      var outraSpan = document.createElement("span");
      outraSpan.textContent = "Outra / minha opinião";

      outraLabel.appendChild(outraCheck);
      outraLabel.appendChild(outraSpan);
      specials.appendChild(outraLabel);

      outraWrap = document.createElement("div");
      outraWrap.className = "field-wrap";
      outraWrap.dataset.role = "outra-wrap";
      outraWrap.hidden = true;

      var outraFieldId = "opiniao-" + q.id;
      var outraFieldLabel = document.createElement("label");
      outraFieldLabel.className = "field-label";
      outraFieldLabel.setAttribute("for", outraFieldId);
      outraFieldLabel.textContent = "Escreva sua própria alternativa ou opinião";

      outraTextarea = document.createElement("textarea");
      outraTextarea.className = "text-input";
      outraTextarea.id = outraFieldId;
      outraTextarea.placeholder = "Descreva como você prefere...";
      outraTextarea.value = resp ? resp.opiniao : "";

      outraCheck.addEventListener("change", function () {
        var r = obterResposta(q.id);
        if (this.checked) {
          ui.outraAberta.add(q.id);
          if (isUnica) {
            r.escolhas = [];
            r.deixarIA = false;
          }
        } else {
          ui.outraAberta.delete(q.id);
          r.opiniao = "";
          outraTextarea.value = "";
        }
        limparVaziaSeNecessario(q.id);
        salvarAgora();
        atualizarCartaoEstadoVisual(card, q);
        atualizarContadores();
        if (this.checked) {
          outraTextarea.focus();
        }
      });

      outraTextarea.addEventListener("input", function () {
        var r = obterResposta(q.id);
        r.opiniao = this.value;
        if (this.value.trim().length > 0) {
          ui.outraAberta.add(q.id);
          if (isUnica) {
            r.escolhas = [];
            r.deixarIA = false;
          }
        }
        limparVaziaSeNecessario(q.id);
        agendarSalvamento();
        atualizarCartaoEstadoVisual(card, q);
        atualizarContadores();
      });

      outraWrap.appendChild(outraFieldLabel);
      outraWrap.appendChild(outraTextarea);
    }

    var iaBox = null;
    if (q.recomendacao) {
      var iaLabel = document.createElement("label");
      iaLabel.className = "special-option is-ai";

      var iaCheck = document.createElement("input");
      iaCheck.type = "checkbox";
      iaCheck.dataset.role = "ia-check";

      var iaSpan = document.createElement("span");
      iaSpan.textContent = "Deixo você escolher";

      iaLabel.appendChild(iaCheck);
      iaLabel.appendChild(iaSpan);
      specials.appendChild(iaLabel);

      iaBox = construirQuadroRecomendacao(q);
      if (iaBox) {
        iaBox.dataset.role = "ia-box";
        iaBox.hidden = true;
      }

      iaCheck.addEventListener("change", function () {
        var r = obterResposta(q.id);
        r.deixarIA = this.checked;
        if (this.checked && isUnica) {
          r.escolhas = [];
          r.opiniao = "";
          ui.outraAberta.delete(q.id);
          if (outraTextarea) outraTextarea.value = "";
        }
        if (this.checked && q.tipo === "texto") {
          r.opiniao = "";
          var txt = card.querySelector("#texto-" + q.id);
          if (txt) txt.value = "";
        }
        limparVaziaSeNecessario(q.id);
        salvarAgora();
        atualizarCartaoEstadoVisual(card, q);
        atualizarContadores();
      });
    }

    var comBtn = document.createElement("button");
    comBtn.type = "button";
    comBtn.className = "btn btn-quiet";
    comBtn.dataset.role = "comentario-toggle";
    comBtn.setAttribute("aria-expanded", "false");
    comBtn.textContent = "Comentar";
    specials.appendChild(comBtn);

    fieldset.appendChild(specials);

    if (outraWrap) fieldset.appendChild(outraWrap);
    if (iaBox) fieldset.appendChild(iaBox);

    var comWrap = document.createElement("div");
    comWrap.className = "field-wrap";
    comWrap.dataset.role = "comentario-wrap";
    comWrap.hidden = true;

    var comId = "comentario-" + q.id;
    var comLabel = document.createElement("label");
    comLabel.className = "field-label";
    comLabel.setAttribute("for", comId);
    comLabel.textContent = "Comentário sobre esta pergunta (opcional)";

    var comTextarea = document.createElement("textarea");
    comTextarea.className = "text-input";
    comTextarea.id = comId;
    comTextarea.placeholder = "Observações adicionais, exceções ou contexto...";
    comTextarea.value = resp ? resp.comentario : "";

    comBtn.addEventListener("click", function () {
      var abertoAgora = ui.comentarioAberto.has(q.id) || comTextarea.value.trim().length > 0;
      if (abertoAgora && comTextarea.value.trim().length === 0) {
        ui.comentarioAberto.delete(q.id);
      } else if (abertoAgora) {
        // Quando já tem texto, alterna apenas a visibilidade da caixa sem apagar o comentário
        var isHidden = comWrap.hidden;
        comWrap.hidden = !isHidden;
        comBtn.setAttribute("aria-expanded", String(!comWrap.hidden));
        if (!comWrap.hidden) comTextarea.focus();
        return;
      } else {
        ui.comentarioAberto.add(q.id);
      }
      atualizarCartaoEstadoVisual(card, q);
      if (!comWrap.hidden) {
        comTextarea.focus();
      }
    });

    comTextarea.addEventListener("input", function () {
      var r = obterResposta(q.id);
      r.comentario = this.value;
      if (this.value.trim().length > 0) {
        ui.comentarioAberto.add(q.id);
      }
      limparVaziaSeNecessario(q.id);
      agendarSalvamento();
      atualizarCartaoEstadoVisual(card, q);
    });

    comWrap.appendChild(comLabel);
    comWrap.appendChild(comTextarea);
    fieldset.appendChild(comWrap);

    card.appendChild(fieldset);
    atualizarCartaoEstadoVisual(card, q);
    return card;
  }

  function renderSecaoAtual() {
    var sec = secoes[ui.secaoAtual];
    var lista = perguntasPorSecao[sec.id] || [];
    var visiveis = ui.soNaoRespondidas
      ? lista.filter(function (q) { return !isRespondida(q.id); })
      : lista;

    elSecaoKicker.textContent = "SEÇÃO " + (ui.secaoAtual + 1) + " DE " + secoes.length;
    elSecaoTitulo.textContent = sec.titulo;
    elSecaoDescricao.textContent = sec.descricao || "";
    elPagerInfo.textContent = "Seção " + (ui.secaoAtual + 1) + " de " + secoes.length;

    elBtnAnterior.disabled = ui.secaoAtual === 0;
    elBtnProxima.disabled = ui.secaoAtual === secoes.length - 1;

    elListaPerguntas.innerHTML = "";

    if (visiveis.length === 0) {
      var empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = ui.soNaoRespondidas
        ? "Todas as perguntas desta seção já foram respondidas! Desmarque o filtro para revisar suas respostas ou avance para a próxima seção."
        : "Nenhuma pergunta nesta seção.";
      elListaPerguntas.appendChild(empty);
    } else {
      for (var idx = 0; idx < visiveis.length; idx++) {
        elListaPerguntas.appendChild(renderPergunta(visiveis[idx]));
      }
    }

    atualizarContadores();
  }

  function irParaSecao(novoIndice) {
    if (novoIndice < 0 || novoIndice >= secoes.length) return;
    salvarAgora();
    ui.secaoAtual = novoIndice;
    renderSecaoAtual();
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function gerarMarkdown() {
    salvarAgora();
    var linhas = [
      "# Respostas do Questionário · Arquivo Prime",
      "",
      "- **Versão:** " + state.versao,
      "- **Atualizado em:** " + state.atualizadoEm,
      ""
    ];

    for (var s = 0; s < secoes.length; s++) {
      var sec = secoes[s];
      var qs = perguntasPorSecao[sec.id] || [];
      linhas.push("## " + sec.titulo);
      linhas.push("");

      for (var p = 0; p < qs.length; p++) {
        var q = qs[p];
        var r = state.respostas[q.id];
        linhas.push("### " + q.titulo);

        if (!r) {
          linhas.push("- _sem resposta_");
          linhas.push("");
          continue;
        }

        var temPrincipal = false;

        if (q.tipo === "texto") {
          if (r.opiniao.trim().length > 0) {
            linhas.push("- **Resposta:** " + r.opiniao.trim());
            temPrincipal = true;
          }
        } else {
          if (r.escolhas.length > 0) {
            linhas.push("- **Resposta:** " + r.escolhas.join("; "));
            temPrincipal = true;
          }
          if (r.opiniao.trim().length > 0) {
            linhas.push("- **Minha opinião:** " + r.opiniao.trim());
            temPrincipal = true;
          }
        }

        if (r.deixarIA) {
          var recTexto = "—";
          var motivoTexto = "";
          if (q.recomendacao) {
            if (Array.isArray(q.recomendacao.escolha) && q.recomendacao.escolha.length > 0) {
              recTexto = q.recomendacao.escolha.join(", ");
            }
            motivoTexto = q.recomendacao.motivo ? " (" + q.recomendacao.motivo + ")" : "";
          }
          linhas.push("- **Deixou a IA escolher:** sim → " + recTexto + motivoTexto);
          temPrincipal = true;
        }

        if (!temPrincipal) {
          linhas.push("- **Resposta:** _sem resposta_");
        }

        if (r.comentario.trim().length > 0) {
          linhas.push("- **Comentário:** " + r.comentario.trim());
        }

        linhas.push("");
      }
    }

    return linhas.join("\n");
  }

  function baixarArquivo(nomeArquivo, conteudo, mimeType) {
    var blob = new Blob([conteudo], { type: mimeType });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function copiarTexto(texto) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(texto).catch(function () {
        return copiarViaTextarea(texto);
      });
    }
    return copiarViaTextarea(texto);
  }

  function copiarViaTextarea(texto) {
    return new Promise(function (resolve, reject) {
      try {
        var aux = document.createElement("textarea");
        aux.value = texto;
        aux.setAttribute("readonly", "");
        aux.style.position = "fixed";
        aux.style.opacity = "0";
        document.body.appendChild(aux);
        aux.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(aux);
        if (ok) resolve();
        else reject(new Error("Cópia bloqueada pelo navegador"));
      } catch (err) {
        reject(err);
      }
    });
  }

  // Eventos globais
  elFiltroNaoRespondidas.addEventListener("change", function () {
    ui.soNaoRespondidas = this.checked;
    renderSecaoAtual();
  });

  elBtnAnterior.addEventListener("click", function () {
    irParaSecao(ui.secaoAtual - 1);
  });

  elBtnProxima.addEventListener("click", function () {
    irParaSecao(ui.secaoAtual + 1);
  });

  elBtnToggleSidebar.addEventListener("click", abrirSidebar);
  elBtnFecharSidebar.addEventListener("click", fecharSidebar);
  elBackdrop.addEventListener("click", fecharSidebar);

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && elSidebar.classList.contains("is-open")) {
      fecharSidebar();
      elBtnToggleSidebar.focus();
    }
  });

  document.getElementById("btn-exportar-md").addEventListener("click", function () {
    var md = gerarMarkdown();
    baixarArquivo("respostas-questionario-arquivo-prime.md", md, "text/markdown;charset=utf-8");
    mostrarStatus("Markdown exportado! Salve o arquivo em docs/planejamento/questionario/respostas/ se desejar.");
  });

  document.getElementById("btn-exportar-json").addEventListener("click", function () {
    salvarAgora();
    baixarArquivo(
      "respostas-questionario-arquivo-prime.json",
      JSON.stringify(state, null, 2),
      "application/json;charset=utf-8"
    );
    mostrarStatus("Backup JSON exportado.");
  });

  document.getElementById("btn-copiar-md").addEventListener("click", function () {
    var md = gerarMarkdown();
    copiarTexto(md).then(function () {
      mostrarStatus("Respostas em Markdown copiadas para a área de transferência.");
    }).catch(function () {
      mostrarStatus("Não foi possível copiar automaticamente; use Exportar Markdown.");
    });
  });

  var elInputImportar = document.getElementById("input-importar-json");
  document.getElementById("btn-importar-json").addEventListener("click", function () {
    elInputImportar.value = "";
    elInputImportar.click();
  });

  elInputImportar.addEventListener("change", function () {
    var file = this.files && this.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ""));
        var validado = validarENormalizarEstado(parsed);
        if (!validado) {
          mostrarStatus("JSON inválido: esperado formato com versao === 1 e objeto respostas.");
          return;
        }
        state = validado;
        sincronizarUiDeEstado();
        salvarAgora();
        renderSecaoAtual();
        mostrarStatus("Respostas importadas com sucesso.");
      } catch (err) {
        mostrarStatus("Erro ao ler o arquivo JSON: " + err.message);
      }
    };
    reader.readAsText(file, "utf-8");
  });

  document.getElementById("btn-recomecar").addEventListener("click", function () {
    var confirmado = window.confirm("Tem certeza que deseja apagar todas as respostas salvas neste navegador?");
    if (!confirmado) return;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    state = criarEstadoVazio();
    ui.outraAberta.clear();
    ui.comentarioAberto.clear();
    ui.secaoAtual = 0;
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      // ignora erro de storage
    }
    renderSecaoAtual();
    mostrarStatus("Questionário reiniciado.");
    elMain.focus({ preventScroll: true });
  });

  window.addEventListener("beforeunload", function () {
    if (saveTimer) salvarAgora();
  });

  // Exposição somente leitura para depuração/exportação em testes
  window.QUESTIONARIO_APP = {
    gerarMarkdown: gerarMarkdown,
    getEstado: function () { return state; }
  };

  renderSidebar();
  renderSecaoAtual();
})();
