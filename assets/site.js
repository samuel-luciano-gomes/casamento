// Site público do casamento (site.html?ana-e-pedro; o endereço curto ?ana-e-pedro redireciona para cá) e monta as seções ligadas.
// Em site.html?previa o painel envia os dados por postMessage para mostrar as mudanças ao vivo.
(function () {
  'use strict';
  const K = window.Casamento;
  const { esc, url, brl } = K;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const app = $('#app');
  const params = location.search.slice(1).split('&').filter(Boolean);
  const PREVIA = params.includes('previa');
  const slug = decodeURIComponent((params.find((p) => p !== 'previa' && !/^c=/.test(p)) || '').replace(/^s=/, '')).toLowerCase();
  const token = ((params.find((p) => /^c=/.test(p)) || '').slice(2)).replace(/[^a-z0-9]/gi, '');   // link pessoal do convite do grupo
  const sb = PREVIA ? null : K.cliente();
  let site = null, timer = null, reservadas = {}, filtroPresentes = '', convite = null;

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
    if (!slug) { location.replace('./'); return; }   // sem endereço de casal: vai para a página inicial
    if (!sb) return estado('Site em configuração', 'O banco de dados ainda não foi ligado.');
    const { data, error } = await sb.from('sites').select('id, slug, publicado, dados').eq('slug', slug).maybeSingle();
    if (error) return estado('Não deu para abrir o site', 'Tente de novo em alguns instantes.');
    if (!data) return estado('Site não encontrado', 'Confira o endereço que você recebeu dos noivos.');
    site = data;
    if (token) {
      const r = await sb.rpc('ler_convite', { p_token: token });
      if (r.data && r.data.site_id === site.id) convite = r.data;
    }
    await contarReservas();
    montar();
    if (!data.publicado) faixa('Rascunho: só você está vendo. Publique no painel para os convidados verem.');
  }

  function estado(t, p) { app.innerHTML = `<div class="estado"><div><h1>${esc(t)}</h1><p>${esc(p)}</p><a class="btn btn-sm btn-line" href="./">Ir para a página inicial</a></div></div>`; }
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
          ${convite ? `<p class="hero-convite">${esc(convite.grupo)}, vocês são nossos convidados!</p>` : ''}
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
    hospedagem: (s) => {
      const itens = (s.itens || []).filter((h) => h.nome);
      if (!itens.length && !PREVIA) return '';
      return titulo(s, sub(s.texto)) + `<div class="hoteis">${itens.map((h) => {
        const zap = String(h.telefone || '').replace(/\D/g, '');
        const fone = zap.length >= 12 ? `https://wa.me/${zap}` : zap.length >= 10 ? `tel:+55${zap}` : '';
        const mapaH = h.endereco ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(`${h.nome} ${h.endereco}`) : '';
        return `<article class="hotel">
          ${url(h.foto) ? `<img src="${esc(url(h.foto))}" alt="" loading="lazy">` : '<div class="hotel-sem-foto">🏨</div>'}
          <div class="hotel-corpo">
            ${h.tipo ? `<span class="hotel-tipo">${esc(h.tipo)}</span>` : ''}
            <h3>${esc(h.nome)}</h3>
            ${h.distancia ? `<p class="hotel-dist">📍 ${esc(h.distancia)}</p>` : ''}
            ${h.endereco ? `<p class="hotel-end">${esc(h.endereco)}</p>` : ''}
            ${h.preco ? `<p class="hotel-preco">${esc(h.preco)}</p>` : ''}
            ${h.cupom ? `<p class="hotel-cupom">🎟️ ${esc(h.cupom)}</p>` : ''}
            ${h.obs ? `<p class="hotel-obs">${esc(h.obs)}</p>` : ''}
            <div class="hotel-acoes">
              ${url(h.link) ? `<a class="btn btn-sm" href="${esc(url(h.link))}" target="_blank" rel="noopener">Reservar</a>` : ''}
              ${fone ? `<a class="btn btn-sm btn-line" href="${esc(fone)}" target="_blank" rel="noopener">${zap.length >= 12 ? 'WhatsApp' : 'Ligar'}</a>` : ''}
              ${mapaH ? `<a class="btn btn-sm btn-line" href="${esc(mapaH)}" target="_blank" rel="noopener">Mapa</a>` : ''}
            </div>
          </div></article>`;
      }).join('') || '<p class="subtitle">Adicione opções de hospedagem no painel.</p>'}</div>`;
    },
    padrinhos: (s) => titulo(s, sub(s.texto)) + `<div class="padrinhos">${(s.itens || []).map((p) => `
      <div class="padrinho">${url(p.foto) ? `<img src="${esc(url(p.foto))}" alt="" loading="lazy">` : `<div class="avatar">${esc((p.nome || '?')[0])}</div>`}
        <h3>${esc(p.nome)}</h3><p>${esc(p.papel)}</p></div>`).join('')}</div>`,
    rsvp: (s) => {
      const t = s.texto || (s.prazo ? `Pedimos que confirme até ${s.prazo}.` : '');
      if (convite) {   // veio pelo link do convite: cada pessoa do grupo confirma separado
        return titulo(s, sub(t)) + `
        <form class="form" id="conviteForm">
          <p class="convite-ola">Olá, <b>${esc(convite.grupo)}</b>! ${convite.respondido ? 'Vocês já responderam; podem mudar se precisar.' : 'Marquem quem vai:'}</p>
          <div class="convite-pessoas">${convite.pessoas.map((p) => `<div class="convite-pessoa">
            <span>${esc(p.nome)}${p.crianca ? ' <small>(criança)</small>' : ''}</span>
            <div class="sim-nao"><label><input type="radio" name="p-${esc(p.id)}" value="sim" ${p.resposta === true ? 'checked' : ''} required> Vai</label>
              <label><input type="radio" name="p-${esc(p.id)}" value="nao" ${p.resposta === false ? 'checked' : ''}> Não vai</label></div></div>`).join('')}</div>
          <label>Recado para os noivos (opcional)<textarea name="mensagem" rows="3" maxlength="1000">${esc(convite.mensagem || '')}</textarea></label>
          <p class="form-erro" hidden></p>
          <button class="btn" type="submit">${convite.respondido ? 'Atualizar resposta' : 'Enviar confirmação'}</button>
        </form>`;
      }
      if (s.formAberto === false) return titulo(s, sub(t)) + '<div class="form-ok"><p>Para confirmar, use o link que vocês receberam no convite. 💌</p></div>';
      return titulo(s, sub(t)) + `
      <form class="form" id="rsvpForm">
        <label>Seu nome completo<input name="nome" required minlength="2" maxlength="120" placeholder="Como está no convite"></label>
        <fieldset class="radio-group"><legend>Você vai?</legend>
          <label><input type="radio" name="vai" value="sim" checked> Sim, estarei lá!</label>
          <label><input type="radio" name="vai" value="nao"> Infelizmente não poderei ir</label></fieldset>
        ${s.pedirTelefone ? '<label>Telefone / WhatsApp<input name="telefone" type="tel" maxlength="30"></label>' : ''}
        <label>Recado para os noivos (opcional)<textarea name="mensagem" rows="3" maxlength="1000"></textarea></label>
        <p class="form-erro" hidden></p>
        <button class="btn" type="submit">Enviar confirmação</button>
      </form>`;
    },
    presentes: (s) => titulo(s, sub(s.texto)) + `<div id="listaPresentes">${listaPresentes(s)}</div>`,
    recados: (s) => titulo(s, sub(s.texto)) + `
      <form class="form" id="recadoForm">
        <label>Seu nome<input name="nome" required minlength="2" maxlength="120"></label>
        <label>Mensagem<textarea name="texto" rows="4" required minlength="2" maxlength="1000"></textarea></label>
        <p class="form-erro" hidden></p>
        <button class="btn" type="submit">Enviar recado</button>
      </form><div class="mural" id="mural"></div>`,
    dicas: (s) => titulo(s) + `<div class="tips">${(s.itens || []).map((t) => `<div class="tip"><h3>${esc(t.titulo)}</h3><p>${esc(t.texto)}</p></div>`).join('')}</div>`,
  };
  // ---------- lista de presentes ----------
  const qtdDe = (p) => Math.max(1, Math.round(+p.quantidade || 1));
  const faltam = (p) => Math.max(0, qtdDe(p) - (reservadas[p.id] || 0));
  async function contarReservas() {
    if (!sb || !site) return;
    const { data } = await sb.rpc('reservas_contagem', { p_site: site.id });
    reservadas = {}; (data || []).forEach((r) => (reservadas[r.presente_id] = r.qtd));
  }
  function listaPresentes(s) {
    const itens = (s.itens || []).map((p, i) => ({ p, i, real: p.tipo === 'produto' }));
    const temReal = itens.some((x) => x.real), temPix = itens.some((x) => !x.real);
    const filtro = temReal && temPix ? filtroPresentes : '';
    const visiveis = itens.filter((x) => !filtro || (filtro === 'produto') === x.real)
      .sort((a, b) => (a.real && !faltam(a.p)) - (b.real && !faltam(b.p)));   // já presenteados vão para o fim
    const abas = temReal && temPix ? `<div class="gift-filtros">${[['', 'Todos'], ['produto', 'Presentes'], ['pix', 'Cotas em PIX']]
      .map(([v, t]) => `<button class="${filtro === v ? 'ativo' : ''}" data-filtro-presente="${v}">${t}</button>`).join('')}</div>` : '';
    return abas + `<div class="gifts">${visiveis.map(({ p, i, real }) => {
      const resta = real ? faltam(p) : null, qtd = qtdDe(p), esgotado = real && !resta;
      return `<article class="gift${esgotado ? ' esgotado' : ''}">
        ${url(p.foto) ? `<img src="${esc(url(p.foto))}" alt="" loading="lazy">` : `<div class="gift-emoji">${esc(p.emoji || '🎁')}</div>`}
        <span class="gift-tipo">${real ? 'Presente' : 'Cota PIX'}</span>
        <h3>${esc(p.nome)}</h3>${p.obs ? `<p class="gift-obs">${esc(p.obs)}</p>` : ''}
        <p class="gift-valor">${real ? (+p.valor > 0 ? `<small>aprox.</small> ${brl(p.valor)}` : '') : (+p.valor > 0 ? brl(p.valor) : 'Valor livre')}</p>
        ${real && qtd > 1 && !esgotado ? `<p class="gift-faltam">Faltam ${resta} de ${qtd}</p>` : ''}
        ${esgotado ? '<p class="gift-ok">✓ Já presenteado</p>' : `<button class="btn btn-sm" data-gift="${i}">${real ? 'Quero dar este' : 'Presentear'}</button>`}
      </article>`;
    }).join('')}</div>`;
  }
  function ligarPresentes(d) {
    const caixa = $('#listaPresentes'); if (!caixa) return;
    caixa.onclick = (ev) => {
      const f = ev.target.closest('[data-filtro-presente]');
      if (f) { filtroPresentes = f.dataset.filtroPresente; caixa.innerHTML = listaPresentes(d.secoes.presentes); return; }
      const b = ev.target.closest('[data-gift]');
      if (b) abrirPresente(d, d.secoes.presentes.itens[+b.dataset.gift]);
    };
  }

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

    ligarPresentes(d);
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

  // Bloco do PIX (QR Code, chave e "copia e cola" já com o valor).
  function blocoPix(P, valor) {
    const chave = (P.pix.chave || '').trim();
    if (!chave) return { html: '<p class="pix-info">Os noivos ainda não cadastraram a chave PIX.</p>' };
    const codigo = K.pix({ chave, titular: P.pix.titular, cidade: P.pix.cidade, valor: +valor });
    return {
      codigo, qr: P.mostrarQr,
      html: `${P.mostrarQr ? '<div class="pix-qr" data-qr></div><p class="pix-info">Aponte a câmera do app do banco para o QR Code.</p>' : ''}
        <p class="pix-label">Chave PIX</p><div class="pix-key"><code>${esc(chave)}</code></div>
        <div class="pix-acoes"><button class="btn btn-sm" data-copiar="${esc(chave)}">Copiar chave</button>
          <button class="btn btn-sm btn-line" data-copiar="${esc(codigo)}">PIX copia e cola</button></div>
        ${P.pix.titular || P.pix.banco ? `<p class="pix-info">${esc([P.pix.titular, P.pix.banco].filter(Boolean).join(' · '))}</p>` : ''}`,
    };
  }
  function ativarPix(el, bloco) {
    const alvo = $('[data-qr]', el);
    if (alvo && bloco.codigo && window.QRCode) new window.QRCode(alvo, { text: bloco.codigo, width: 200, height: 200, correctLevel: window.QRCode.CorrectLevel.M });
    $$('[data-copiar]', el).forEach((b) => (b.onclick = () => copiar(b.dataset.copiar)));
  }

  function abrirPresente(d, p) {
    const P = d.secoes.presentes, m = $('#pixModal'), real = p.tipo === 'produto';
    const loja = url(p.link);
    const topo = `<button class="modal-close" aria-label="Fechar">×</button>
      ${url(p.foto) ? `<img class="modal-foto" src="${esc(url(p.foto))}" alt="">` : `<div class="modal-emoji">${esc(p.emoji || '🎁')}</div>`}
      <h3>${esc(p.nome)}</h3>${p.obs ? `<p class="pix-info">${esc(p.obs)}</p>` : ''}`;
    let mudou = false;
    const fechar = () => { m.close(); };
    m.onclose = () => { if (mudou) { $('#listaPresentes').innerHTML = listaPresentes(P); } };
    m.onclick = (ev) => { if (ev.target === m) fechar(); };

    function telaPix(voltar) {
      const b = blocoPix(P, p.valor);
      m.innerHTML = topo + `<p class="pix-valor">${+p.valor > 0 ? brl(p.valor) : 'O valor que desejar'}</p>${b.html}
        ${voltar ? '<button class="link-modal" data-voltar>← Voltar</button>' : ''}<p class="pix-thanks">Obrigado pelo carinho! 💛</p>`;
      ativarPix(m, b);
      $('.modal-close', m).onclick = fechar;
      const v = $('[data-voltar]', m); if (v) v.onclick = telaReserva;
    }

    function telaReserva() {
      const podePix = (P.pix.chave || '').trim() && +p.valor > 0;
      m.innerHTML = topo + `
        ${+p.valor > 0 ? `<p class="pix-valor"><small>aprox.</small> ${brl(p.valor)}</p>` : ''}
        ${loja ? `<a class="btn btn-sm btn-line" href="${esc(loja)}" target="_blank" rel="noopener">Ver na loja ↗</a>` : ''}
        <p class="pix-info">Compre ${loja ? 'nesta ou em outra loja' : 'na loja de sua preferência'} e confirme abaixo, assim ninguém dá o mesmo presente.</p>
        <form class="form form-modal" data-reserva>
          <label>Seu nome<input name="nome" required minlength="2" maxlength="120"></label>
          <label>Mensagem para os noivos (opcional)<textarea name="mensagem" rows="2" maxlength="1000"></textarea></label>
          <p class="form-erro" hidden></p>
          <button class="btn" type="submit">Vou dar este presente</button>
        </form>
        ${podePix ? '<button class="link-modal" data-pix>Prefiro dar o valor por PIX</button>' : ''}`;
      $('.modal-close', m).onclick = fechar;
      const bp = $('[data-pix]', m); if (bp) bp.onclick = () => telaPix(true);
      const f = $('[data-reserva]', m);
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const erro = $('.form-erro', f), btn = $('button[type=submit]', f);
        erro.hidden = true;
        if (PREVIA || !sb) { erro.textContent = 'Na prévia do painel a reserva fica desligada.'; erro.hidden = false; return; }
        btn.disabled = true;
        const { error } = await sb.rpc('reservar_presente', { p_site: site.id, p_presente: p.id, p_nome: f.nome.value.trim(), p_mensagem: f.mensagem.value.trim() || null });
        btn.disabled = false;
        if (error) {
          if (/esgotado/i.test(error.message)) { await contarReservas(); mudou = true; erro.textContent = 'Poxa, alguém acabou de reservar este presente. Escolha outro?'; }
          else erro.textContent = 'Não deu para reservar agora. Tente de novo.';
          erro.hidden = false; return;
        }
        reservadas[p.id] = (reservadas[p.id] || 0) + 1; mudou = true;
        const entrega = (P.entrega || '').trim();
        m.innerHTML = topo + `<div class="reserva-ok"><p class="pix-thanks">Presente reservado em seu nome! 💛</p>
          <p class="pix-info">Os noivos vão ficar muito felizes.</p>
          ${entrega ? `<p class="pix-label">Onde entregar</p><p class="entrega">${esc(entrega)}</p>` : ''}
          ${loja ? `<a class="btn btn-sm" href="${esc(loja)}" target="_blank" rel="noopener">Ir para a loja ↗</a>` : ''}</div>`;
        $('.modal-close', m).onclick = fechar;
      };
    }

    if (real) telaReserva(); else telaPix(false);
    m.showModal();
  }

  async function copiar(t) {
    try { await navigator.clipboard.writeText(t); toast('Copiado!'); }
    catch { toast('Não deu para copiar. Selecione e copie manualmente.'); }
  }

  function rsvp(d) {
    const fc = $('#conviteForm');
    if (fc) {
      fc.onsubmit = async (ev) => {
        ev.preventDefault();
        const erro = $('.form-erro', fc), btn = $('button[type=submit]', fc);
        erro.hidden = true;
        if (PREVIA || !sb) { erro.textContent = 'Na prévia do painel o envio fica desligado.'; erro.hidden = false; return; }
        const respostas = convite.pessoas.map((p) => ({ id: p.id, vai: (fc[`p-${p.id}`] || {}).value === 'sim' }));
        btn.disabled = true;
        const { error } = await sb.rpc('responder_convite', { p_token: token, p_respostas: respostas, p_mensagem: fc.mensagem.value.trim() || null });
        btn.disabled = false;
        if (error) { erro.textContent = 'Não deu para enviar agora. Tente de novo em instantes.'; erro.hidden = false; return; }
        convite.pessoas.forEach((p, i) => (p.resposta = respostas[i].vai)); convite.respondido = true;
        const vao = convite.pessoas.filter((p) => p.resposta);
        fc.outerHTML = `<div class="form-ok"><h3>${vao.length ? 'Presença confirmada! 🎉' : 'Obrigado por avisar'}</h3>
          <p>${vao.length ? `Confirmados: ${vao.map((p) => esc(p.nome)).join(', ')}.` : 'Sentiremos a falta de vocês!'}</p>
          ${convite.pessoas.length > vao.length && vao.length ? `<p class="muted">Não vão: ${convite.pessoas.filter((p) => !p.resposta).map((p) => esc(p.nome)).join(', ')}.</p>` : ''}
          <p class="muted">Se mudar algo, é só abrir este mesmo link de novo.</p></div>`;
      };
    }
    const f = $('#rsvpForm'); if (!f) return;
    const s = d.secoes.rsvp;
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const vai = f.vai.value === 'sim';
      const reg = {
        site_id: site.id, nome: f.nome.value.trim(), vai,
        telefone: f.telefone ? f.telefone.value.trim() || null : null,
        mensagem: f.mensagem.value.trim() || null,
      };
      if (!(await enviar(f, 'confirmacoes', reg))) return;
      const zap = (s.whatsapp || '').replace(/\D/g, '');
      const msg = `Olá, ${d.noiva} e ${d.noivo}! Sou ${reg.nome} e ` + (vai
        ? 'confirmo minha presença no casamento. 🎉'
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
