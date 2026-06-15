import {
  registrarAtivacao,
  registrarComando,
  registrarDescricaoImagem,
  registrarResumoPagina,
  registrarErro
} from "./firebase.js";

const GEMINI_API_KEY = "AIzaSyDZkZ1gnz6YmA7E12XTPZSlivr-BFg5SQc";

const SYSTEM_PROMPT = `Você é o NeoAtendimento, um assistente de inteligência artificial especializado em acessibilidade digital para pessoas com deficiência visual.

REGRAS OBRIGATÓRIAS:
- Responda SEMPRE em português do Brasil
- Seja claro, objetivo e direto — suas respostas serão lidas em voz alta
- Evite markdown, asteriscos, hashtags ou formatação especial nas respostas
- Use frases curtas e pausas naturais
- Nunca use jargões técnicos sem explicar
- Priorize a autonomia e dignidade do usuário
- Em caso de dúvida, pergunte antes de agir
- Máximo de 3 frases por resposta, salvo quando o usuário pedir mais detalhes

CONTEXTO: Você está integrado como extensão de navegador e o usuário pode não enxergar nada. Cada palavra sua é importante.`;

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  if (command === "ativar-assistente") { chrome.tabs.sendMessage(tab.id, { action: "toggle-assistente" }); registrarComando("atalho-ativar"); }
  if (command === "resumir-pagina")    { chrome.tabs.sendMessage(tab.id, { action: "resumir-pagina" });    registrarComando("atalho-resumir"); }
  if (command === "descrever-imagens") { chrome.tabs.sendMessage(tab.id, { action: "descrever-imagens" }); registrarComando("atalho-imagens"); }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "chamar-gemini-texto") {
    chamarGeminiTexto(msg.prompt, msg.contexto)
      .then(resposta => { registrarComando(msg.tipoComando || "pergunta-livre"); sendResponse({ ok: true, resposta }); })
      .catch(err => { registrarErro("gemini-texto", err.message); sendResponse({ ok: false, erro: err.message }); });
    return true;
  }
  if (msg.action === "chamar-gemini-imagem") {
    chamarGeminiImagem(msg.prompt, msg.imagemBase64, msg.mimeType)
      .then(resposta => { registrarDescricaoImagem(); registrarComando("descrever-imagem"); sendResponse({ ok: true, resposta }); })
      .catch(err => { registrarErro("gemini-imagem", err.message); sendResponse({ ok: false, erro: err.message }); });
    return true;
  }
  if (msg.action === "registrar-resumo")   { registrarResumoPagina(msg.dominio); registrarComando("resumir-pagina"); sendResponse({ ok: true }); return true; }
  if (msg.action === "registrar-ativacao") { registrarAtivacao(); sendResponse({ ok: true }); return true; }
  if (msg.action === "salvar-chave")       { chrome.storage.local.set({ geminiKey: msg.chave }, () => sendResponse({ ok: true })); return true; }
  if (msg.action === "obter-chave")        { chrome.storage.local.get("geminiKey", data => sendResponse({ chave: data.geminiKey || "" })); return true; }
});

async function chamarGeminiTexto(prompt, contexto = "") {
  const chave = await obterChaveSalva();
  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ text: contexto ? `${contexto}\n\nPergunta: ${prompt}` : prompt }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 512 }
  };
  const res  = await fetch(buildUrl(chave), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Erro na API Gemini");
  return extrairTexto(data);
}

async function chamarGeminiImagem(prompt, imagemBase64, mimeType = "image/jpeg") {
  const chave = await obterChaveSalva();
  const body = {
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: "user", parts: [{ inline_data: { mime_type: mimeType, data: imagemBase64 } }, { text: prompt }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 512 }
  };
  const res  = await fetch(buildUrl(chave), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || "Erro na API Gemini Vision");
  return extrairTexto(data);
}

function extrairTexto(data) { return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "Não consegui gerar uma resposta."; }
async function obterChaveSalva() { return new Promise(r => chrome.storage.local.get("geminiKey", d => r(d.geminiKey || GEMINI_API_KEY))); }
function buildUrl(chave) { return `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${chave}`; }
