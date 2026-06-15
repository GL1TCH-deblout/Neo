 
  const firebaseConfig = {
    apiKey: "AIzaSyBlE0M9ktslMOZuqqrtmKUDRFbVgw_7KZQ",
    authDomain: "neoatendimento-a4a1c.firebaseapp.com",
    projectId: "neoatendimento-a4a1c",
    storageBucket: "neoatendimento-a4a1c.firebasestorage.app",
    messagingSenderId: "275664195100",
    appId: "1:275664195100:web:b742d8c8a54dfc590c59d9"
  };

  firebase.initializeApp(firebaseConfig);
  const db = firebase.firestore();

  async function registrarVisita() {
    try {
      const statsRef = db.collection("stats").doc("global");
      const snap = await statsRef.get();
      if (!snap.exists) {
        await statsRef.set({ visitas: 1, downloads: 0, feedbacks: 0 });
      } else {
        await statsRef.update({ visitas: firebase.firestore.FieldValue.increment(1) });
      }
      await atualizarContadores();
    } catch(e) { console.warn("Firebase offline:", e.message); }
  }

  window.registrarDownload = async function(plataforma) {
    try {
      const statsRef = db.collection("stats").doc("global");
      await statsRef.update({ downloads: firebase.firestore.FieldValue.increment(1) });

      await db.collection("historico").add({
        tipo: "download",
        plataforma: plataforma,
        userAgent: navigator.userAgent,
        idioma: navigator.language,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
      });

      await atualizarContadores();
      mostrarToast("✅ Download registrado! Obrigado por usar o NeoAtendimento.");
    } catch(e) { console.warn("Erro ao registrar download:", e.message); }
  }

  window.salvarFeedback = async function() {
    const nome = document.getElementById('fb-nome').value.trim();
    const nota = document.querySelector('.star.selected')?.dataset.val;
    const msg  = document.getElementById('fb-msg').value.trim();

    if (!nota) { mostrarToast("⚠️ Selecione uma avaliação (estrelas)."); return; }
    if (!msg)  { mostrarToast("⚠️ Escreva sua mensagem antes de enviar."); return; }

    const btn = document.getElementById('btn-feedback');
    btn.disabled = true;
    btn.textContent = "Enviando...";

    try {
      await db.collection("feedbacks").add({
        nome: nome || "Anônimo",
        nota: parseInt(nota),
        mensagem: msg,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
      });

      const statsRef = db.collection("stats").doc("global");
      await statsRef.update({ feedbacks: firebase.firestore.FieldValue.increment(1) });

      document.getElementById('fb-nome').value = '';
      document.getElementById('fb-msg').value = '';
      document.querySelectorAll('.star').forEach(s => s.classList.remove('selected'));
      mostrarToast("💙 Feedback enviado! Muito obrigado.");
      btn.textContent = "Enviado!";
      setTimeout(() => { btn.disabled = false; btn.textContent = "Enviar avaliação"; }, 3000);

      await carregarFeedbacks();
      await atualizarContadores();
    } catch(e) {
      mostrarToast("❌ Erro ao enviar. Tente novamente.");
      btn.disabled = false;
      btn.textContent = "Enviar avaliação";
    }
  }

  async function carregarFeedbacks() {
    try {
      const snap = await db.collection("feedbacks").orderBy("timestamp", "desc").get();
      const container = document.getElementById('feedbacks-lista');
      if (!container) return;

      const items = [];
      snap.forEach(d => items.push(d.data()));

      if (items.length === 0) {
        container.innerHTML = '<p style="color:var(--gray-400);text-align:center;padding:32px 0;">Seja o primeiro a avaliar!</p>';
        return;
      }

      container.innerHTML = items.slice(0,6).map(f => `
        <div class="fb-card">
          <div class="fb-header">
            <div class="fb-avatar">${(f.nome||'A')[0].toUpperCase()}</div>
            <div>
              <div class="fb-nome">${f.nome || 'Anônimo'}</div>
              <div class="fb-stars">${'★'.repeat(f.nota||0)}${'☆'.repeat(5-(f.nota||0))}</div>
            </div>
          </div>
          <p class="fb-msg">"${f.mensagem}"</p>
        </div>
      `).join('');
    } catch(e) { console.warn("Erro ao carregar feedbacks:", e.message); }
  }

  async function atualizarContadores() {
    try {
      const snap = await db.collection("stats").doc("global").get();
      if (!snap.exists) return;
      const d = snap.data();
      const el = (id, val) => { const e = document.getElementById(id); if(e) e.textContent = val.toLocaleString('pt-BR'); };
      el('stat-visitas', d.visitas || 0);
      el('stat-downloads', d.downloads || 0);
      el('stat-feedbacks', d.feedbacks || 0);
    } catch(e) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    registrarVisita();
    carregarFeedbacks();
  });


const cursor = document.getElementById('cursor');
const ring = document.getElementById('cursorRing');
document.addEventListener('mousemove', e => {
  cursor.style.transform = `translate(${e.clientX-5}px,${e.clientY-5}px)`;
  ring.style.transform = `translate(${e.clientX-16}px,${e.clientY-16}px)`;
});


const obs = new IntersectionObserver(entries => {
  entries.forEach((e,i) => { if(e.isIntersecting){ setTimeout(()=>e.target.classList.add('visible'),i*80); obs.unobserve(e.target); } });
},{ threshold:.12 });
document.querySelectorAll('.reveal').forEach(r=>obs.observe(r));


function selectStar(val) {
  document.querySelectorAll('.star').forEach(s => {
    s.classList.toggle('selected', parseInt(s.dataset.val) <= val);
  });
}


function mostrarToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 3500);
}
