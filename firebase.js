
const FIREBASE_CONFIG = {
  apiKey: "[GCP_API_KEY]",
  authDomain: "neoatendimento-a4a1c.firebaseapp.com",
  projectId: "neoatendimento-a4a1c",
  storageBucket: "neoatendimento-a4a1c.firebasestorage.app",
  messagingSenderId: "275664195100",
  appId: "1:275664195100:web:b742d8c8a54dfc590c59d9"
};

const BASE_URL = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents`;

async function salvarNoFirestore(colecao, dados) {
  try {
    const fields = objetoParaFirestore(dados);
    const res = await fetch(`${BASE_URL}/${colecao}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": FIREBASE_CONFIG.apiKey
      },
      body: JSON.stringify({ fields })
    });
    if (!res.ok) {
      const err = await res.json();
      console.warn("[NeoAtendimento Firebase] Erro:", err?.error?.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn("[NeoAtendimento Firebase] Falha:", e.message);
    return false;
  }
}

async function incrementarContador(campo) {
  try {
    const res = await fetch(`${BASE_URL}/stats/global`, {
      headers: { "x-goog-api-key": FIREBASE_CONFIG.apiKey }
    });
    let valorAtual = 0;
    if (res.ok) {
      const data = await res.json();
      valorAtual = parseInt(data?.fields?.[campo]?.integerValue || 0);
    }
    await fetch(`${BASE_URL}/stats/global?updateMask.fieldPaths=${campo}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": FIREBASE_CONFIG.apiKey
      },
      body: JSON.stringify({
        fields: { [campo]: { integerValue: valorAtual + 1 } }
      })
    });
  } catch (e) {
    console.warn("[NeoAtendimento Firebase] Erro ao incrementar:", e.message);
  }
}


export async function registrarAtivacao() {
  await incrementarContador("ativacoes");
  await salvarNoFirestore("sessoes", {
    tipo: "ativacao",
    timestamp: new Date().toISOString()
  });
}

export async function registrarComando(comando, sucesso = true) {
  await incrementarContador("comandos_total");
  await salvarNoFirestore("historico_comandos", {
    comando: comando,
    sucesso: sucesso,
    timestamp: new Date().toISOString()
  });
}

export async function registrarDescricaoImagem() {
  await incrementarContador("imagens_descritas");
}

export async function registrarResumoPagina(dominio) {
  await incrementarContador("paginas_resumidas");
  await salvarNoFirestore("historico_resumos", {
    dominio: dominio || "desconhecido",
    timestamp: new Date().toISOString()
  });
}

export async function registrarErro(tipo, mensagem) {
  await salvarNoFirestore("erros", {
    tipo: tipo,
    mensagem: mensagem,
    timestamp: new Date().toISOString()
  });
}

function objetoParaFirestore(obj) {
  const fields = {};
  for (const [key, val] of Object.entries(obj)) {
    if (typeof val === "string") fields[key] = { stringValue: val };
    if (typeof val === "number") fields[key] = { integerValue: val };
    if (typeof val === "boolean") fields[key] = { booleanValue: val };
  }
  return fields;
}
