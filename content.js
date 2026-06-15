// ============================================================
// NeoAtendimento — content.js
// Injetado em todas as páginas. Gerencia:
// - Reconhecimento de voz (SpeechRecognition)
// - Síntese de voz (SpeechSynthesis)
// - Extração de conteúdo da página
// - Descrição de imagens via Gemini
// - Leitura de formulários
// - Resumo de página
// ============================================================

(function () {
  // Evita injeção dupla
  if (window.__NEOATENDIMENTO_ATIVO__) return;
  window.__NEOATENDIMENTO_ATIVO__ = true;

  // ─────────────────────────────────────────────────────
  // ESTADO
  // ─────────────────────────────────────────────────────
  let assistenteAtivo = false;
  let reconhecendo = false;
  let recognition = null;
  let synth = window.speechSynthesis;
  let overlayEl = null;
  let statusEl = null;

  // ─────────────────────────────────────────────────────
  // LISTENER DE MENSAGENS DO BACKGROUND
  // ─────────────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.action === "toggle-assistente") toggleAssistente();
    if (msg.action === "resumir-pagina") resumirPagina();
    if (msg.action === "descrever-imagens") descreverTodasImagens();
  });

  // ─────────────────────────────────────────────────────
  // OVERLAY VISUAL (feedback na tela)
  // ─────────────────────────────────────────────────────
  function criarOverlay() {
    if (overlayEl) return;

    overlayEl = document.createElement("div");
    overlayEl.id = "__neo_overlay__";
    overlayEl.setAttribute("role", "status");
    overlayEl.setAttribute("aria-live", "polite");
    overlayEl.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      z-index: 2147483647;
      background: rgba(13,17,23,0.95);
      border: 1px solid #2563EB;
      border-radius: 16px;
      padding: 16px 20px;
      min-width: 280px;
      max-width: 380px;
      font-family: 'DM Sans', sans-serif;
      font-size: 15px;
      color: #F0F6FF;
      box-shadow: 0 8px 32px rgba(37,99,235,0.4);
      transition: opacity 0.3s ease;
      display: flex;
      flex-direction: column;
      gap: 8px;
    `;

    // Cabeçalho
    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;gap:8px;border-bottom:1px solid rgba(37,99,235,.3);padding-bottom:10px;margin-bottom:4px;";
    header.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 80 80" fill="none">
        <circle cx="40" cy="12" r="5" fill="#3B82F6"/>
        <rect x="8" y="25" width="64" height="46" rx="18" fill="none" stroke="#3B82F6" stroke-width="5"/>
        <circle cx="27" cy="46" r="9" fill="#3B82F6"/>
        <circle cx="53" cy="46" r="9" fill="#3B82F6"/>
        <rect x="2" y="44" width="12" height="8" rx="4" fill="#3B82F6"/>
        <rect x="66" y="44" width="12" height="8" rx="4" fill="#3B82F6"/>
      </svg>
      <span style="font-weight:700;font-size:14px;color:#3B82F6;">NeoAtendimento</span>
      <span id="__neo_mic__" style="margin-left:auto;font-size:18px;">🎤</span>
    `;

    statusEl = document.createElement("div");
    statusEl.id = "__neo_status__";
    statusEl.style.cssText = "font-size:14px;color:#C9D1D9;line-height:1.5;min-height:40px;";
    statusEl.textContent = "Pronto. Diga um comando ou use os atalhos.";

    overlayEl.appendChild(header);
    overlayEl.appendChild(statusEl);
    document.body.appendChild(overlayEl);
  }

  function removerOverlay() {
    if (overlayEl) { overlayEl.remove(); overlayEl = null; statusEl = null; }
  }

  function atualizarStatus(texto, cor = "#C9D1D9") {
    if (statusEl) { statusEl.textContent = texto; statusEl.style.color = cor; }
    console.log("[NeoAtendimento]", texto);
  }

  function setMicIcon(escutando) {
    const mic = document.getElementById("__neo_mic__");
    if (mic) mic.textContent = escutando ? "🔴" : "🎤";
  }

  // ─────────────────────────────────────────────────────
  // TOGGLE ASSISTENTE
  // ─────────────────────────────────────────────────────
  function toggleAssistente() {
    assistenteAtivo = !assistenteAtivo;
    if (assistenteAtivo) {
      criarOverlay();
      falar("NeoAtendimento ativado. Diga um comando.");
      iniciarReconhecimento();
    } else {
      pararReconhecimento();
      removerOverlay();
      falar("NeoAtendimento desativado.");
    }
  }

  // ─────────────────────────────────────────────────────
  // SÍNTESE DE VOZ
  // ─────────────────────────────────────────────────────
  function falar(texto, callback) {
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(texto);
    utterance.lang = "pt-BR";
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    // Tenta usar voz feminina pt-BR
    const vozes = synth.getVoices();
    const voz = vozes.find(v => v.lang === "pt-BR") || vozes.find(v => v.lang.startsWith("pt"));
    if (voz) utterance.voice = voz;

    if (callback) utterance.onend = callback;
    atualizarStatus(texto);
    synth.speak(utterance);
  }

  // ─────────────────────────────────────────────────────
  // RECONHECIMENTO DE VOZ
  // ─────────────────────────────────────────────────────
  function iniciarReconhecimento() {
    if (!("webkitSpeechRecognition" in window) && !("SpeechRecognition" in window)) {
      falar("Reconhecimento de voz não suportado neste navegador. Use o Chrome.");
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognition = new SpeechRec();
    recognition.lang = "pt-BR";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      reconhecendo = true;
      setMicIcon(true);
      atualizarStatus("Ouvindo... fale seu comando.", "#60A5FA");
    };

    recognition.onend = () => {
      reconhecendo = false;
      setMicIcon(false);
      // Reinicia automaticamente se assistente ainda ativo
      if (assistenteAtivo) {
        setTimeout(() => { try { recognition.start(); } catch (e) { } }, 500);
      }
    };

    recognition.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") {
        atualizarStatus(`Erro no microfone: ${e.error}`, "#F87171");
      }
    };

    recognition.onresult = async (event) => {
      const transcript = event.results[event.results.length - 1][0].transcript.trim().toLowerCase();
      atualizarStatus(`Comando: "${transcript}"`, "#60A5FA");
      await processarComando(transcript);
    };

    try { recognition.start(); } catch (e) { }
  }

  function pararReconhecimento() {
    if (recognition) { try { recognition.stop(); } catch (e) { } recognition = null; }
    reconhecendo = false;
    setMicIcon(false);
  }

  // ─────────────────────────────────────────────────────
  // PROCESSAMENTO DE COMANDOS DE VOZ
  // ─────────────────────────────────────────────────────
  async function processarComando(cmd) {
    // Comandos diretos
    if (contem(cmd, ["desativar", "fechar", "parar"])) {
      toggleAssistente(); return;
    }
    if (contem(cmd, ["onde estou", "que página", "qual página", "onde eu estou"])) {
      descreverPaginaAtual(); return;
    }
    if (contem(cmd, ["resumir", "resumo", "resumir página", "me fala sobre essa página"])) {
      resumirPagina(); return;
    }
    if (contem(cmd, ["descrever imagem", "descrever imagens", "o que tem de imagem", "descreva as imagens"])) {
      descreverTodasImagens(); return;
    }
    if (contem(cmd, ["ler formulário", "ler formulario", "campos do formulário", "preencher formulário"])) {
      lerFormulario(); return;
    }
    if (contem(cmd, ["ler links", "quais links", "links da página"])) {
      lerLinks(); return;
    }
    if (contem(cmd, ["ler cabeçalhos", "ler titulos", "estrutura da página"])) {
      lerCabecalhos(); return;
    }
    if (contem(cmd, ["ajuda", "o que você faz", "o que voce faz", "comandos disponíveis"])) {
      falar("Posso resumir a página, descrever imagens, ler formulários, ler links ou responder perguntas. É só pedir."); return;
    }

    // Qualquer outra coisa → manda para o Gemini com contexto da página
    await perguntarGemini(cmd);
  }

  function contem(texto, palavras) {
    return palavras.some(p => texto.includes(p));
  }

  // ─────────────────────────────────────────────────────
  // FUNCIONALIDADE 1: ONDE ESTOU (descrição da página)
  // ─────────────────────────────────────────────────────
  function descreverPaginaAtual() {
    const titulo = document.title || "sem título";
    const url = location.hostname;
    const h1 = document.querySelector("h1")?.innerText?.substring(0, 80) || "";
    const msg = `Você está em ${url}. Título da página: ${titulo}. ${h1 ? "Conteúdo principal: " + h1 : ""}`;
    falar(msg);
  }

  // ─────────────────────────────────────────────────────
  // FUNCIONALIDADE 2: RESUMIR PÁGINA
  // ─────────────────────────────────────────────────────
  async function resumirPagina() {
    falar("Analisando o conteúdo da página. Aguarde.");
    atualizarStatus("Resumindo página...", "#FBBF24");

    const texto = extrairTextoPagina();
    if (!texto || texto.length < 50) {
      falar("Esta página não possui conteúdo de texto suficiente para resumir.");
      return;
    }

    const prompt = `Resuma em até 4 frases curtas o conteúdo principal desta página. Fale como se estivesse explicando para alguém que não pode ver a tela. Seja direto e objetivo.`;
    const contexto = `Página: ${document.title}\nURL: ${location.href}\nConteúdo:\n${texto.substring(0, 3000)}`;

    const resposta = await chamarGemini(prompt, contexto);
    falar(resposta);
  }

  // ─────────────────────────────────────────────────────
  // FUNCIONALIDADE 3: DESCREVER IMAGENS
  // ─────────────────────────────────────────────────────
  async function descreverTodasImagens() {
    const imagens = Array.from(document.querySelectorAll("img"))
      .filter(img => img.width > 80 && img.height > 80 && img.src);

    if (imagens.length === 0) {
      falar("Não encontrei imagens relevantes nesta página.");
      return;
    }

    falar(`Encontrei ${imagens.length} imagem${imagens.length > 1 ? "s" : ""}. Descrevendo a primeira.`);
    atualizarStatus(`Descrevendo ${imagens.length} imagem(ns)...`, "#FBBF24");

    // Descreve a primeira imagem visível com Gemini Vision
    const img = imagens[0];
    try {
      const base64 = await imagemParaBase64(img.src);
      if (!base64) throw new Error("Não foi possível converter a imagem.");

      const prompt = `Descreva esta imagem de forma clara e objetiva em até 3 frases. Mencione: o que é, o que está acontecendo, cores e contexto. Responda em português.`;
      const resposta = await chamarGeminiImagem(prompt, base64);
      falar(resposta);

      // Se houver mais imagens, oferece continuar
      if (imagens.length > 1) {
        setTimeout(() => falar(`Há mais ${imagens.length - 1} imagem(ns). Diga "próxima imagem" para continuar.`), 3000);
      }
    } catch (e) {
      // Fallback: usa alt text ou contexto
      const alt = img.alt || img.title || "sem descrição";
      falar(`Não consegui analisar a imagem visualmente. Texto alternativo: ${alt}`);
    }
  }

  async function imagemParaBase64(src) {
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch { return null; }
  }

  // ─────────────────────────────────────────────────────
  // FUNCIONALIDADE 4: LER FORMULÁRIO
  // ─────────────────────────────────────────────────────
  function lerFormulario() {
    const campos = Array.from(document.querySelectorAll("input, select, textarea"))
      .filter(el => el.type !== "hidden" && el.type !== "submit" && el.type !== "button");

    if (campos.length === 0) {
      falar("Não encontrei formulários nesta página.");
      return;
    }

    const descricoes = campos.map((campo, i) => {
      const label = encontrarLabel(campo);
      const tipo = traduzirTipo(campo.type || campo.tagName.toLowerCase());
      const obrig = campo.required ? ", obrigatório" : "";
      return `Campo ${i + 1}: ${label}. Tipo: ${tipo}${obrig}.`;
    });

    falar(`Este formulário tem ${campos.length} campo${campos.length > 1 ? "s" : ""}. ${descricoes.slice(0, 5).join(" ")}`);
  }

  function encontrarLabel(campo) {
    if (campo.labels?.[0]) return campo.labels[0].innerText.trim();
    if (campo.placeholder) return campo.placeholder;
    if (campo.name) return campo.name;
    if (campo.id) {
      const lbl = document.querySelector(`label[for="${campo.id}"]`);
      if (lbl) return lbl.innerText.trim();
    }
    return "sem rótulo";
  }

  function traduzirTipo(tipo) {
    const mapa = {
      text: "texto", password: "senha", email: "e-mail",
      number: "número", tel: "telefone", date: "data",
      checkbox: "caixa de seleção", radio: "opção", select: "lista de opções",
      textarea: "área de texto", file: "arquivo", search: "pesquisa"
    };
    return mapa[tipo] || tipo;
  }

  // ─────────────────────────────────────────────────────
  // FUNCIONALIDADE 5: LER LINKS
  // ─────────────────────────────────────────────────────
  function lerLinks() {
    const links = Array.from(document.querySelectorAll("a[href]"))
      .filter(a => a.innerText.trim().length > 1)
      .slice(0, 8);

    if (links.length === 0) { falar("Não encontrei links nesta página."); return; }

    const lista = links.map((l, i) => `${i + 1}: ${l.innerText.trim().substring(0, 50)}`).join(". ");
    falar(`Encontrei ${links.length} links. ${lista}`);
  }

  // ─────────────────────────────────────────────────────
  // FUNCIONALIDADE 6: LER CABEÇALHOS
  // ─────────────────────────────────────────────────────
  function lerCabecalhos() {
    const cabecalhos = Array.from(document.querySelectorAll("h1, h2, h3"))
      .slice(0, 8)
      .map(h => `${h.tagName}: ${h.innerText.trim().substring(0, 60)}`);

    if (cabecalhos.length === 0) { falar("Não encontrei títulos nesta página."); return; }
    falar(`Estrutura da página: ${cabecalhos.join(". ")}`);
  }

  // ─────────────────────────────────────────────────────
  // FUNCIONALIDADE 7: PERGUNTA LIVRE AO GEMINI
  // ─────────────────────────────────────────────────────
  async function perguntarGemini(pergunta) {
    atualizarStatus("Consultando IA...", "#FBBF24");
    const contexto = `Página atual: ${document.title} (${location.hostname})\nConteúdo resumido: ${extrairTextoPagina().substring(0, 1500)}`;
    const resposta = await chamarGemini(pergunta, contexto);
    falar(resposta);
  }

  // ─────────────────────────────────────────────────────
  // HELPERS: EXTRAÇÃO DE TEXTO
  // ─────────────────────────────────────────────────────
  function extrairTextoPagina() {
    const seletoresRemover = ["script", "style", "nav", "footer", "header", "aside", "noscript", "iframe"];
    const clone = document.body.cloneNode(true);
    seletoresRemover.forEach(s => clone.querySelectorAll(s).forEach(el => el.remove()));
    return clone.innerText.replace(/\s+/g, " ").trim();
  }

  // ─────────────────────────────────────────────────────
  // COMUNICAÇÃO COM BACKGROUND (Gemini)
  // ─────────────────────────────────────────────────────
  async function chamarGemini(prompt, contexto = "") {
    try {
      const res = await chrome.runtime.sendMessage({
        action: "chamar-gemini-texto",
        prompt,
        contexto
      });
      if (res.ok) return res.resposta;
      throw new Error(res.erro);
    } catch (e) {
      return `Não consegui conectar ao assistente de IA. Verifique sua chave da API nas configurações.`;
    }
  }

  async function chamarGeminiImagem(prompt, base64) {
    try {
      const res = await chrome.runtime.sendMessage({
        action: "chamar-gemini-imagem",
        prompt,
        imagemBase64: base64,
        mimeType: "image/jpeg"
      });
      if (res.ok) return res.resposta;
      throw new Error(res.erro);
    } catch (e) {
      return "Não consegui descrever a imagem no momento.";
    }
  }

  // ─────────────────────────────────────────────────────
  // INICIALIZAÇÃO AUTOMÁTICA (se já estava ativo)
  // ─────────────────────────────────────────────────────
  chrome.storage.local.get("assistenteAtivo", (data) => {
    if (data.assistenteAtivo) {
      assistenteAtivo = true;
      criarOverlay();
      iniciarReconhecimento();
    }
  });

})();
