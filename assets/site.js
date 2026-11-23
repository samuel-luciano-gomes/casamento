// Site público do casamento: lê o site pelo endereço (index.html?ana-e-pedro) e monta as seções ligadas.
// Em index.html?previa o painel envia os dados por postMessage para mostrar as mudanças ao vivo.
(function () {
  'use strict';
  const K = window.Casamento;
  const { esc, url, brl } = K;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $('#app');
  const params = location.search.slice(1).split('&').filter(Boolean);
  const PREVIA = params.includes('previa');
  const slug = decodeURIComponent((params.find((p) => p !== 'previa') || '').replace(/^s=/, '')).toLowerCase();
  const sb = PREVIA ? null : K.cliente();
  let site = null, timer = null;

  // ---------- carregar ----------
  async function iniciar() {
    if (PREVIA) {
      window.addEventListener('message', (ev) => {
        if (ev.origin !== location.origin || !ev.data || ev.data.tipo !== 'previa') return;
        const rolagem = window.scrollY;
        site = ev.data.site; montar(); window.scrollTo(0, rolagem);
        if (ev.data.secao) { const el = document.getElementById(ev.data.secao); if (el) el.scrollIntoView({ behavior: 'instant' }); }
      });
      parent.postMessage({ tipo: 'previa-pronta' }, location.origin);
      return;
    }
    if (!slug) return inicio();
    if (!sb) return estado('Site em configuração', 'O banco de dados ainda não foi ligado.');
    const { data, error } = await sb.from('sites').select('id, slug, publicado, dados').eq('slug', slug).maybeSingle();
    if (error) return estado('Não deu para abrir o site', 'Tente de novo em alguns instantes.');
    if (!data) return estado('Site não encontrado', 'Confira o endereço que você recebeu dos noivos.');
    site = data; montar();
    if (!data.publicado) faixa('Rascunho: só você está vendo. Publique no painel para os convidados verem.');
  }

  function inicio() {
    document.title = 'Site de casamento';
    app.innerHTML = `<div class="estado"><div><div class="marca">&amp;</div><h1>O site do seu casamento</h1>
      <p>Conte a história de vocês, receba as confirmações de presença, recados e presentes por PIX, tudo num só lugar.</p>
      <a class="btn" href="painel.html">Criar o nosso site</a></div></div>`;
  }
  function estado(t, p) { app.innerHTML = `<div class="estado"><div><h1>${esc(t)}</h1><p>${esc(p)}</p></div></div>`; }
  function faixa(t) { const d = document.createElement('div'); d.className = 'faixa-rascunho'; d.textContent = t; document.body.append(d); }

  // ---------- montar ----------
  function montar() {
    const d = K.completar(site.dados);
    const S = d.secoes;
    K.aplicarTema(d.tema);
    document.body.classList.toggle('nomes-serif', d.fonteNomes === 'serif');
    document.title = `${d.noiva} & ${d.noivo} · Nosso Casamento`;
    const data = K.dataDe(d.data);
    const tz = { timeZone: 'America/Sao_Paulo' };
    const extenso = data ? cap(data.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...tz })) : '';
    const curta = data ? data.toLocaleDateString('pt-BR', tz).replace(/\//g, ' · ') : '';
    const corpos = {};
    const ativas = d.ordem.filter((k) => S[k] && S[k].ativo && (corpos[k] = SECAO[k](S[k], d)));

    const nav = ativas.filter((k) => K.SECOES[k].menu).map((k) => `<a href="#${k}">${esc(K.SECOES[k].menu)}</a>`).join('');
    const capa = S.capa, foto = url(capa.foto);
    let html = `
      <header class="nav" id="nav">
        <a href="#inicio" class="nav-logo">${esc((d.noiva || ' ')[0])} &amp; ${esc((d.noivo || ' ')[0])}</a>
        <button class="nav-toggle" aria-label="Abrir menu" id="navToggle">☰</button>
        <nav class="nav-links" id="navLinks">${nav}</nav>
      </header>
      <section class="hero" id="inicio" ${foto ? `style="background-image: linear-gradient(rgba(30,22,18,.42), rgba(30,22,18,.55)), url('${esc(foto)}')"` : ''}>
        <div class="hero-inner">
          ${capa.pre ? `<p class="hero-pre">${esc(capa.pre)}</p>` : ''}
          <h1 class="hero-names">${esc(d.noiva)} <em>&amp;</em> ${esc(d.noivo)}</h1>
          ${extenso ? `<p class="hero-date">${esc(extenso)}</p>` : ''}
          ${d.cidade ? `<p class="hero-city">${esc(d.cidade)}</p>` : '<p class="hero-city"></p>'}
          ${capa.contagem && data ? `<div class="countdown" id="countdown">
            <div><strong data-cd="d">0</strong><span>dias</span></div><div><strong data-cd="h">0</strong><span>horas</span></div>
            <div><strong data-cd="m">0</strong><span>min</span></div><div><strong data-cd="s">0</strong><span>seg</span></div></div>` : ''}
          ${capa.botao && S.rsvp.ativo ? '<a href="#rsvp" class="btn btn-light">Confirmar presença</a>' : ''}
        </div>
      </section>`;
    let alt = false;
    for (const k of ativas) {
      const corpo = corpos[k];
      if (k === 'frase') { html += corpo; continue; }
      html += `<section class="section${alt ? ' alt' : ''}" id="${k}">${corpo}</section>`;
      alt = !alt;
    }
    html += `<footer class="footer"><p class="footer-names">${esc(d.noiva)} &amp; ${esc(d.noivo)}</p>
      ${S.rodape.texto ? `<p class="footer-texto">${esc(S.rodape.texto)}</p>` : ''}<p class="footer-data">${esc(curta)}</p></footer>
      <dialog class="modal" id="pixModal"></dialog><dialog class="lightbox" id="lightbox"><img alt=""></dialog>`;
    app.innerHTML = html;
    ligar(d, data);
  }

  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const titulo = (s, sub) => `<h2 class="title">${esc(s.titulo)}</h2>${sub ? `<p class="subtitle">${sub}</p>` : ''}`;
  const sub = (t) => (t ? esc(t) : '');

  const SECAO = {
    frase: (s) => (s.texto ? `<section class="section quote" id="frase"><p>“${esc(s.texto)}”</p>${s.autor ? `<cite>${esc(s.autor)}</cite>` : ''}</section>` : ''),
    historia: (s) => titulo(s) + `<div class="timeline">${(s.itens || []).map((h) => `
      <div class="tl-item">${url(h.foto) ? `<img src="${esc(url(h.foto))}" alt="" loading="lazy">` : ''}
        ${h.ano ? `<div class="tl-ano">${esc(h.ano)}</div>` : ''}<h3>${esc(h.titulo)}</h3><p>${esc(h.texto)}</p></div>`).join('')}</div>`,
    galeria: (s) => {
      const fotos = (s.fotos || []).map(url).filter(Boolean);
      if (!fotos.length && !PREVIA) return '';
      return titulo(s, sub(s.texto)) + `<div class="galeria">${fotos.map((f) => `<button data-foto="${esc(f)}"><img src="${esc(f)}" alt="" loading="lazy"></button>`).join('')
        || '<p class="subtitle">Adicione fotos no painel.</p>'}</div>`;
    },
    evento: (s, d) => titulo(s, d.data ? esc(cap(K.dataDe(d.data).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }))) : '')
      + `<div class="cards">${(s.itens || []).map((e) => `
      <article class="card"><div class="card-tipo">${esc(e.tipo)}</div><h3>${esc(e.local)}</h3>
        ${e.horario ? `<p class="card-hora">${esc(e.horario)}</p>` : ''}<p>${esc(e.endereco)}</p>
        ${mapa(e) ? `<a class="btn btn-sm" href="${esc(mapa(e))}" target="_blank" rel="noopener">Ver no mapa</a>` : ''}</article>`).join('')}</div>`,
    padrinhos: (s) => titulo(s, sub(s.texto)) + `<div class="padrinhos">${(s.itens || []).map((p) => `
      <div class="padrinho">${url(p.foto) ? `<img src="${esc(url(p.foto))}" alt="" loading="lazy">` : `<div class="avatar">${esc((p.nome || '?')[0])}</div>`}
        <h3>${esc(p.nome)}</h3><p>${esc(p.papel)}</p></div>`).join('')}</div>`,
    rsvp: (s) => {
      const max = Math.max(0, Math.min(20, +s.maxAcomp || 0));
      const t = s.texto || (s.prazo ? `Pedimos que confirme até ${s.prazo}.` : '');
      return titulo(s, sub(t)) + `
      <form class="form" id="rsvpForm">
        <label>Seu nome completo<input name="nome" required minlength="2" maxlength="120" placeholder="Como está no convite"></label>
        <fieldset class="radio-group"><legend>Você vai?</legend>
          <label><input type="radio" name="vai" value="sim" checked> Sim, estarei lá!</label>
          <label><input type="radio" name="vai" value="nao"> Infelizmente não poderei ir</label></fieldset>
        ${max ? `<label data-se-vai>Quantos acompanhantes? (até ${max})<input type="number" name="acomp" min="0" max="${max}" value="0"></label>
        <label data-acomp hidden>Nome dos acompanhantes<input name="nomesAcomp" maxlength="500" placeholder="Separe por vírgula"></label>` : ''}
        ${s.pedirTelefone ? '<label>Telefone / WhatsApp<input name="telefone" type="tel" maxlength="30"></label>' : ''}
        <label>Recado para os noivos (opcional)<textarea name="mensagem" rows="3" maxlength="1000"></textarea></label>
        <p class="form-erro" hidden></p>
        <button class="btn" type="submit">Enviar confirmação</button>
      </form>`;
    },
    presentes: (s) => titulo(s, sub(s.texto)) + `<div class="gifts">${(s.itens || []).map((p, i) => `
      <article class="gift">${url(p.foto) ? `<img src="${esc(url(p.foto))}" alt="" loading="lazy">` : `<div class="gift-emoji">${esc(p.emoji || '🎁')}</div>`}
        <h3>${esc(p.nome)}</h3><p class="gift-valor">${+p.valor > 0 ? brl(p.valor) : 'Valor livre'}</p>
        <button class="btn btn-sm" data-gift="${i}">Presentear</button></article>`).join('')}</div>`,
    recados: (s) => titulo(s, sub(s.texto)) + `
      <form class="form" id="recadoForm">
        <label>Seu nome<input name="nome" required minlength="2" maxlength="120"></label>
        <label>Mensagem<textarea name="texto" rows="4" required minlength="2" maxlength="1000"></textarea></label>
        <p class="form-erro" hidden></p>
        <button class="btn" type="submit">Enviar recado</button>
      </form><div class="mural" id="mural"></div>`,
    dicas: (s) => titulo(s) + `<div class="tips">${(s.itens || []).map((t) => `<div class="tip"><h3>${esc(t.titulo)}</h3><p>${esc(t.texto)}</p></div>`).join('')}</div>`,
  };
  function mapa(e) { return url(e.mapa) || (e.endereco ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${e.local || ''} ${e.endereco}`) : ''); }

  // ---------- interações ----------
  function ligar(d, data) {
    clearTimeout(timer);
    if ($('#countdown')) tick(data);
    const nav = $('#nav');
    const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 40);
    window.onscroll = onScroll; onScroll();
    $('#navToggle').onclick = () => $('#navLinks').classList.toggle('open');
    $$('#navLinks a').forEach((a) => (a.onclick = () => $('#navLinks').classList.remove('open')));

    const lb = $('#lightbox');
    $$('[data-foto]').forEach((b) => (b.onclick = () => { $('img', lb).src = b.dataset.foto; lb.showModal(); }));
    lb.onclick = () => lb.close();

    $$('[data-gift]').forEach((b) => (b.onclick = () => abrirPix(d, d.secoes.presentes.itens[+b.dataset.gift])));
    rsvp(d); recados(d);
  }

  function tick(data) {
    const diff = Math.max(0, data - Date.now()) / 1000;
    const el = $('#countdown'); if (!el) return;
    if (diff === 0) { el.innerHTML = '<div><strong>Hoje é o grande dia!</strong></div>'; return; }
    const v = { d: Math.floor(diff / 86400), h: Math.floor((diff % 86400) / 3600), m: Math.floor((diff % 3600) / 60), s: Math.floor(diff % 60) };
    for (const k in v) $(`[data-cd="${k}"]`, el).textContent = v[k];
    timer = setTimeout(() => tick(data), 1000);
  }

  function abrirPix(d, p) {
    const P = d.secoes.presentes, m = $('#pixModal');
    const chave = (P.pix.chave || '').trim();
    const codigo = chave ? K.pix({ chave, titular: P.pix.titular, cidade: P.pix.cidade, valor: +p.valor }) : '';
    m.innerHTML = `<button class="modal-close" aria-label="Fechar">×</button>
      <div class="modal-emoji">${esc(p.emoji || '🎁')}</div><h3>${esc(p.nome)}</h3>
      <p class="pix-valor">${+p.valor > 0 ? brl(p.valor) : 'O valor que desejar'}</p>
      ${!chave ? '<p class="pix-info">Os noivos ainda não cadastraram a chave PIX.</p>' : `
      ${P.mostrarQr ? '<div class="pix-qr" id="pixQr"></div><p class="pix-info">Aponte a câmera do app do banco para o QR Code.</p>' : ''}
      <p class="pix-label">Chave PIX</p><div class="pix-key"><code>${esc(chave)}</code></div>
      <div class="pix-acoes"><button class="btn btn-sm" data-copiar="${esc(chave)}">Copiar chave</button>
        <button class="btn btn-sm btn-line" data-copiar="${esc(codigo)}">PIX copia e cola</button></div>
      ${P.pix.titular || P.pix.banco ? `<p class="pix-info">${esc([P.pix.titular, P.pix.banco].filter(Boolean).join(' · '))}</p>` : ''}`}
      <p class="pix-thanks">Obrigado pelo carinho! 💛</p>`;
    if (chave && P.mostrarQr && window.QRCode) new window.QRCode($('#pixQr', m), { text: codigo, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M });
    $('.modal-close', m).onclick = () => m.close();
    m.onclick = (ev) => { if (ev.target === m) m.close(); };
    $$('[data-copiar]', m).forEach((b) => (b.onclick = () => copiar(b.dataset.copiar)));
    m.showModal();
  }

  async function copiar(t) {
    try { await navigator.clipboard.writeText(t); toast('Copiado!'); }
    catch { toast('Não deu para copiar. Selecione e copie manualmente.'); }
  }

  function rsvp(d) {
    const f = $('#rsvpForm'); if (!f) return;
    const s = d.secoes.rsvp;
    const atualizar = () => {
      const vai = f.vai.value === 'sim';
      $$('[data-se-vai]', f).forEach((el) => (el.hidden = !vai));
      const a = $('[data-acomp]', f); if (a) a.hidden = !vai || !(+f.acomp.value > 0);
    };
    f.oninput = atualizar; atualizar();
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const vai = f.vai.value === 'sim';
      const reg = {
        site_id: site.id, nome: f.nome.value.trim(), vai,
        acompanhantes: vai && f.acomp ? Math.max(0, Math.min(+s.maxAcomp || 0, +f.acomp.value || 0)) : 0,
        nomes_acompanhantes: vai && f.nomesAcomp ? f.nomesAcomp.value.trim() || null : null,
        telefone: f.telefone ? f.telefone.value.trim() || null : null,
        mensagem: f.mensagem.value.trim() || null,
      };
      if (!(await enviar(f, 'confirmacoes', reg))) return;
      const zap = (s.whatsapp || '').replace(/\D/g, '');
      const msg = `Olá, ${d.noiva} e ${d.noivo}! Sou ${reg.nome} e ` + (vai
        ? `confirmo minha presença no casamento${reg.acompanhantes ? ` com ${reg.acompanhantes} acompanhante(s)` : ''}. 🎉`
        : 'infelizmente não poderei comparecer ao casamento. 😢');
      f.outerHTML = `<div class="form-ok"><h3>${vai ? 'Presença confirmada!' : 'Obrigado por avisar'}</h3>
        <p>${vai ? 'Mal podemos esperar para celebrar com você.' : 'Sentiremos sua falta!'}</p>
        ${zap ? `<a class="btn btn-sm btn-line" target="_blank" rel="noopener" href="https://wa.me/${zap}?text=${encodeURIComponent(msg)}">Avisar também pelo WhatsApp</a>` : ''}</div>`;
    };
  }

  async function recados() {
    const f = $('#recadoForm'); if (!f) return;
    if (sb) {
      const { data } = await sb.from('recados').select('nome, texto, criado_em').eq('site_id', site.id).eq('aprovado', true).order('criado_em', { ascending: false });
      const mural = $('#mural');
      if (mural && data) mural.innerHTML = data.map((r) => `<div class="recado"><p>${esc(r.texto)}</p><strong>— ${esc(r.nome)}</strong></div>`).join('');
    }
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!(await enviar(f, 'recados', { site_id: site.id, nome: f.nome.value.trim(), texto: f.texto.value.trim() }))) return;
      f.outerHTML = '<div class="form-ok"><h3>Recado enviado!</h3><p>Ele aparece no mural assim que os noivos lerem. Obrigado pelo carinho!</p></div>';
    };
  }

  async function enviar(f, tabela, reg) {
    const erro = $('.form-erro', f), btn = $('button[type=submit]', f);
    erro.hidden = true;
    if (PREVIA || !sb) { erro.textContent = 'Na prévia do painel o envio fica desligado.'; erro.hidden = false; return false; }
    btn.disabled = true;
    const { error } = await sb.from(tabela).insert(reg);
    btn.disabled = false;
    if (error) { erro.textContent = 'Não deu para enviar agora. Confira os dados e tente de novo.'; erro.hidden = false; return false; }
    return true;
  }

  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  iniciar();
})();
