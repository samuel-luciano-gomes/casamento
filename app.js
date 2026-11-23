(function () {
  const C = window.CASAMENTO;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const data = new Date(C.data);
  const dataExtenso = data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
  const dataCurta = data.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }).replace(/\//g, " · ");

  // Textos simples
  document.title = `${C.noiva} & ${C.noivo} · Nosso Casamento`;
  $$("[data-noiva]").forEach((el) => (el.textContent = C.noiva));
  $$("[data-noivo]").forEach((el) => (el.textContent = C.noivo));
  $$("[data-iniciais]").forEach((el) => (el.textContent = `${C.noiva[0]} & ${C.noivo[0]}`));
  $$("[data-data-extenso]").forEach((el) => (el.textContent = dataExtenso.charAt(0).toUpperCase() + dataExtenso.slice(1)));
  $$("[data-data-curta]").forEach((el) => (el.textContent = dataCurta));
  $$("[data-cidade]").forEach((el) => (el.textContent = C.cidade));
  $$("[data-frase]").forEach((el) => (el.textContent = `“${C.frase}”`));
  $$("[data-prazo]").forEach((el) => (el.textContent = C.prazoConfirmacao));

  // Contagem regressiva
  const cd = { d: $('[data-cd="d"]'), h: $('[data-cd="h"]'), m: $('[data-cd="m"]'), s: $('[data-cd="s"]') };
  function tick() {
    let diff = Math.max(0, data - Date.now()) / 1000;
    if (diff === 0) { $("#countdown").innerHTML = '<div><strong>Hoje é o grande dia!</strong></div>'; return; }
    cd.d.textContent = Math.floor(diff / 86400);
    cd.h.textContent = Math.floor((diff % 86400) / 3600);
    cd.m.textContent = Math.floor((diff % 3600) / 60);
    cd.s.textContent = Math.floor(diff % 60);
    setTimeout(tick, 1000);
  }
  tick();

  // História
  $("#timeline").innerHTML = C.historia.map((h) => `
    <div class="tl-item"><div class="tl-ano">${esc(h.ano)}</div><h3>${esc(h.titulo)}</h3><p>${esc(h.texto)}</p></div>`).join("");

  // Eventos
  $("#eventos").innerHTML = C.eventos.map((e) => `
    <article class="card">
      <div class="card-tipo">${esc(e.tipo)}</div>
      <h3>${esc(e.local)}</h3>
      <p class="card-hora">${esc(e.horario)}</p>
      <p>${esc(e.endereco)}</p>
      <a class="btn btn-sm" href="${esc(e.mapa)}" target="_blank" rel="noopener">Ver no mapa</a>
    </article>`).join("");

  // Dicas
  $("#tips").innerHTML = C.dicas.map((d) => `<div class="tip"><h3>${esc(d.titulo)}</h3><p>${esc(d.texto)}</p></div>`).join("");

  // Presentes
  $("#gifts").innerHTML = C.presentes.map((p, i) => `
    <article class="gift">
      <div class="gift-emoji">${p.emoji || "🎁"}</div>
      <h3>${esc(p.nome)}</h3>
      <p class="gift-valor">${p.valor ? brl(p.valor) : "Valor livre"}</p>
      <button class="btn btn-sm" data-gift="${i}">Presentear</button>
    </article>`).join("");

  const modal = $("#pixModal");
  $("#gifts").addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-gift]");
    if (!btn) return;
    const p = C.presentes[+btn.dataset.gift];
    $("#pixEmoji").textContent = p.emoji || "🎁";
    $("#pixNome").textContent = p.nome;
    $("#pixValor").textContent = p.valor ? brl(p.valor) : "O valor que desejar";
    $("#pixChave").textContent = C.pix.chave;
    $("#pixInfo").textContent = `${C.pix.titular} · ${C.pix.banco}`;
    modal.showModal();
  });
  $("#pixClose").addEventListener("click", () => modal.close());
  modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.close(); });
  $("#pixCopy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(C.pix.chave); toast("Chave PIX copiada!"); }
    catch { toast("Não deu para copiar — selecione a chave manualmente."); }
  });

  // RSVP via WhatsApp
  const form = $("#rsvpForm");
  const acomp = $(".acomp", form);
  form.addEventListener("change", () => { acomp.hidden = form.vai.value !== "sim"; });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    const vai = f.get("vai") === "sim";
    let msg = `Olá, ${C.noiva} e ${C.noivo}! Sou ${f.get("nome").trim()} e `;
    msg += vai
      ? `confirmo minha presença no casamento${+f.get("acomp") > 0 ? ` com ${f.get("acomp")} acompanhante(s)` : ""}. 🎉`
      : "infelizmente não poderei comparecer ao casamento. 😢";
    const recado = f.get("recado").trim();
    if (recado) msg += `\n\nRecado: ${recado}`;
    window.open(`https://wa.me/${C.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  });

  // Navegação
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 40);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  $("#navToggle").addEventListener("click", () => $("#navLinks").classList.toggle("open"));
  $$("#navLinks a").forEach((a) => a.addEventListener("click", () => $("#navLinks").classList.remove("open")));

  function toast(t) {
    const el = $("#toast");
    el.textContent = t;
    el.classList.add("show");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove("show"), 2200);
  }
})();
