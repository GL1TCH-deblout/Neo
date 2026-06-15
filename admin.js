import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, collection, doc, getDoc, getDocs, query, orderBy, limit, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDnmaVXl-IBpw1CJWXI7DfCKkYbN6jhan4",
  authDomain: "neoatendimento-a4a1c.firebaseapp.com",
  projectId: "neoatendimento-a4a1c",
  storageBucket: "neoatendimento-a4a1c.firebasestorage.app",
  messagingSenderId: "275664195100",
  appId: "1:275664195100:web:b742d8c8a54dfc590c59d9"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

document.addEventListener('DOMContentLoaded', async () => {

  onSnapshot(doc(db, "stats", "global"), snap => {
    if (!snap.exists()) return;
    const d = snap.data();
    document.getElementById('c-visitas').textContent   = (d.visitas   || 0).toLocaleString('pt-BR');
    document.getElementById('c-downloads').textContent = (d.downloads || 0).toLocaleString('pt-BR');
    document.getElementById('c-feedbacks').textContent = (d.feedbacks || 0).toLocaleString('pt-BR');

    calcularMedia();
  });

  const hSnap = await getDocs(query(collection(db, "historico"), orderBy("timestamp","desc"), limit(20)));
  const hist = [];
  hSnap.forEach(d => hist.push({id:d.id,...d.data()}));
  renderHistorico(hist);

  onSnapshot(query(collection(db, "feedbacks"), orderBy("timestamp","desc")), snap => {
    const fbs = [];
    snap.forEach(d => fbs.push({id:d.id,...d.data()}));
    renderFeedbacks(fbs);
    renderGrafico(fbs);
  });
});

async function calcularMedia() {
  try {
    const snap = await getDocs(collection(db, "feedbacks"));
    let total = 0, count = 0;
    snap.forEach(d => { total += d.data().nota || 0; count++; });
    const media = count > 0 ? (total/count).toFixed(1) : '—';
    document.getElementById('c-media').textContent = media;
  } catch(e) {}
}

function renderHistorico(items) {
  const el = document.getElementById('hist-lista');
  if (!items.length) { el.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--gray-400);padding:24px">Nenhum registro ainda.</td></tr>'; return; }
  el.innerHTML = items.map(h => {
    const ts = h.timestamp?.toDate ? h.timestamp.toDate().toLocaleString('pt-BR') : '—';
    const plat = h.plataforma || '—';
    const ua = h.userAgent ? h.userAgent.substring(0,50)+'...' : '—';
    return `<tr>
      <td><span class="badge-tipo">${h.tipo || 'visita'}</span></td>
      <td>${plat}</td>
      <td style="font-size:12px;color:var(--gray-400)">${ua}</td>
      <td style="font-size:12px;white-space:nowrap">${ts}</td>
    </tr>`;
  }).join('');
}

function renderFeedbacks(items) {
  const el = document.getElementById('fb-admin-lista');
  if (!items.length) { el.innerHTML = '<p style="color:var(--gray-400);padding:24px 0">Nenhum feedback ainda.</p>'; return; }
  el.innerHTML = items.map(f => {
    const ts = f.timestamp?.toDate ? f.timestamp.toDate().toLocaleString('pt-BR') : '—';
    return `<div class="fb-row">
      <div class="fb-row-top">
        <div class="fb-av">${(f.nome||'A')[0].toUpperCase()}</div>
        <div>
          <div class="fb-name">${f.nome||'Anônimo'}</div>
          <div class="fb-stars">${'★'.repeat(f.nota||0)}${'☆'.repeat(5-(f.nota||0))}</div>
        </div>
        <div class="fb-date">${ts}</div>
      </div>
      <p class="fb-text">"${f.mensagem}"</p>
    </div>`;
  }).join('');
}

function renderGrafico(items) {
  const contagem = {1:0,2:0,3:0,4:0,5:0};
  items.forEach(f => { if(f.nota) contagem[f.nota]++; });
  const max = Math.max(...Object.values(contagem), 1);
  const el = document.getElementById('grafico-notas');
  el.innerHTML = [5,4,3,2,1].map(n => {
    const pct = Math.round((contagem[n]/max)*100);
    return `<div class="bar-row">
      <span class="bar-label">${n}★</span>
      <div class="bar-track">
        <div class="bar-fill" style="width:${pct}%"></div>
      </div>
      <span class="bar-count">${contagem[n]}</span>
    </div>`;
  }).join('');
}
