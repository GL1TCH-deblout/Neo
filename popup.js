

const GEMINI_KEY = "[GCP_API_KEY]";

let ativo = false;

document.addEventListener("DOMContentLoaded", () => {

  chrome.storage.local.set({ geminiKey: "[GCP_API_KEY]" });


  chrome.storage.local.get("assistenteAtivo", (data) => {
    ativo = data.assistenteAtivo || false;
    atualizarUI();
  });

  document.getElementById("btn-toggle").addEventListener("click", toggleAssistente);
  document.getElementById("btn-resumir").addEventListener("click", () => enviarComando("resumir-pagina"));
  document.getElementById("btn-descrever").addEventListener("click", () => enviarComando("descrever-imagens"));
});


function toggleAssistente() {
  ativo = !ativo;
  chrome.storage.local.set({ assistenteAtivo: ativo });
  atualizarUI();

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.id) {
      chrome.tabs.sendMessage(tabs[0].id, { action: "toggle-assistente" }, (res) => {

        if (chrome.runtime.lastError) {
          console.warn("NeoAtendimento:", chrome.runtime.lastError.message);
        }
      });
    }
  });
}


function enviarComando(action) {
  console.log("envio")
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.id) {
      chrome.tabs.sendMessage(tabs[0].id, { action }, (res) => {
        if (chrome.runtime.lastError) {
          console.warn("NeoAtendimento:", chrome.runtime.lastError.message);
        }
        window.close();
      });
    } else {
      window.close();
    }
  });
}


function atualizarUI() {
  const btn    = document.getElementById("btn-toggle");
  const dot    = document.getElementById("status-dot");
  const status = document.getElementById("status-text");

  if (ativo) {
    btn.className    = "btn-toggle ativo";
    btn.innerHTML    = "⏹️ Desativar NeoAtendimento";
    dot.className    = "status-dot ativo";
    status.className = "status-text ativo";
    status.innerHTML = `<span class="status-dot ativo"></span> Assistente ativo · Ouvindo`;
  } else {
    btn.className    = "btn-toggle desativo";
    btn.innerHTML    = "<span>🤖</span> Ativar NeoAtendimento";
    dot.className    = "status-dot";
    status.className = "status-text";
    status.innerHTML = `<span class="status-dot"></span> Assistente desativado`;
  }
}
