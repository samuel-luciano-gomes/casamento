// Painel dos noivos: conta, criação do site, editor de seções (mostrar/ocultar/ordem), prévia ao vivo,
// lista de confirmações de presença e moderação do mural de recados.
(function () {
  'use strict';
  const K = window.Casamento;
  const { esc, url, brl } = K;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const sb = K.cliente();
  const BASE = location.href.replace(/[^/]*([?#].*)?$/, '');
  let user = null, site = null, dados = null, slugSalvo = '', sujo = false, secaoAtual = 'geral';
  let confirmacoes = [], recados = [], previaPronta = false, previaTimer = null;

  // ---------- utilidades ----------
  function toast(t, erro) {
    const el = $('#toast'); el.textContent = t; el.classList.toggle('erro', !!erro); el.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), erro ? 4000 : 2200);
  }
  function mostrar(id) { ['telaAuth', 'telaCriar', 'telaEditor'].forEach((t) => ($('#' + t).hidden = t !== id)); $('#carregando').hidden = true; }
  const pegar = (obj, cam) => cam.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  function por(obj, cam, v) { const ks = cam.split('.'); const ult = ks.pop(); const alvo = ks.reduce((o, k) => (o[k] = o[k] || {}), obj); alvo[ult] = v; }
  const traduzErro = (e) => {
    const m = (e && e.message) || '';
    if (/Invalid login/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/already registered/i.test(m)) return 'Esse e-mail já tem conta. Use “Entrar”.';
    if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
    if (/Password should/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/duplicate key.*slug/i.test(m)) return 'Esse endereço já está em uso. Escolha outro.';
    return 'Algo deu errado. Tente de novo.';
  };

  // ---------- conta ----------
  let modoAuth = 'entrar';
  function modo(m) {
    modoAuth = m;
    $$('#abasAuth button').forEach((b) => b.classList.toggle('ativa', b.dataset.modo === m));
    $$('[data-modo-campo]').forEach((el) => (el.hidden = !el.dataset.modoCampo.split(' ').includes(m)));
    $('#formAuth').senha.required = m !== 'recuperar';
    $('#formAuth').senha.autocomplete = m === 'criar' ? 'new-password' : 'current-password';
    $('#authBtn').textContent = { entrar: 'Entrar', criar: 'Criar conta', recuperar: 'Enviar link para trocar a senha' }[m];
    $('#esqueci').textContent = m === 'recuperar' ? 'Voltar para entrar' : 'Esqueci minha senha';
    $('#abasAuth').hidden = m === 'recuperar';
    $('#authErro').hidden = $('#authOk').hidden = true;
  }
  $$('#abasAuth button').forEach((b) => (b.onclick = () => modo(b.dataset.modo)));
  $('#esqueci').onclick = () => modo(modoAuth === 'recuperar' ? 'entrar' : 'recuperar');
  $('#formAuth').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = ev.target, email = f.email.value.trim(), senha = f.senha.value, btn = $('#authBtn');
    $('#authErro').hidden = $('#authOk').hidden = true; btn.disabled = true;
    let r;
    if (modoAuth === 'entrar') r = await sb.auth.signInWithPassword({ email, password: senha });
    else if (modoAuth === 'criar') r = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: BASE + 'painel.html' } });
    else r = await sb.auth.resetPasswordForEmail(email, { redirectTo: BASE + 'painel.html' });
    btn.disabled = false;
    if (r.error) { $('#authErro').textContent = traduzErro(r.error); $('#authErro').hidden = false; return; }
    if (modoAuth === 'criar' && !r.data.session) { ok('Conta criada! Enviamos um link de confirmação para ' + email + '.'); return; }
    if (modoAuth === 'recuperar') { ok('Se o e-mail tiver conta, enviamos um link para trocar a senha.'); return; }
  };
  function ok(t) { $('#authOk').textContent = t; $('#authOk').hidden = false; }
  $('#formNovaSenha').onsubmit = async (ev) => {
    ev.preventDefault();
    const { error } = await sb.auth.updateUser({ password: ev.target.senha.value });
    if (error) { const e = $('.erro', ev.target); e.textContent = traduzErro(error); e.hidden = false; return; }
    toast('Senha alterada!'); $('#formNovaSenha').hidden = true; $('#formAuth').hidden = false; entrar();
  };
  $$('[data-sair]').forEach((b) => (b.onclick = async () => {
    if (sujo && !confirm('Há alterações não salvas. Sair mesmo assim?')) return;
    sujo = false; await sb.auth.signOut(); location.reload();
  }));

  // ---------- início ----------
  async function iniciar() {
    if (!sb) { $('#carregando').textContent = 'O banco de dados ainda não foi configurado (assets/config.js).'; return; }
    sb.auth.onAuthStateChange((evento, sessao) => {
      if (evento === 'PASSWORD_RECOVERY') {
        mostrar('telaAuth'); $('#formAuth').hidden = true; $('#abasAuth').hidden = true; $('#formNovaSenha').hidden = false;
        $('#authSub').textContent = 'Escolha uma nova senha.';
      } else if (evento === 'SIGNED_IN' && !user && sessao) { setTimeout(entrar, 0); }
    });
    await entrar();
  }

  async function entrar() {
    const { data } = await sb.auth.getSession();
    if (!data.session) { user = null; mostrar('telaAuth'); modo('entrar'); return; }
    if (!$('#formNovaSenha').hidden) return;
    user = data.session.user;
    const r = await sb.from('sites').select('id, slug, publicado, dados').eq('dono', user.id).maybeSingle();
    if (r.error) { toast('Não deu para carregar seu site.', true); return; }
    if (!r.data) return telaCriar();
    abrirEditor(r.data);
  }

  // ---------- criar site ----------
  function telaCriar() {
    mostrar('telaCriar');
    const f = $('#formCriar'); let mexeuSlug = false, timer;
    $('#slugPrefixo').textContent = BASE.replace(/^https?:\/\//, '') + '?';
    const sugerir = () => { if (!mexeuSlug) { f.slug.value = K.slugDe(`${f.noiva.value} e ${f.noivo.value}`); verificar(); } };
    f.noiva.oninput = f.noivo.oninput = sugerir;
    f.slug.oninput = () => { mexeuSlug = true; f.slug.value = K.slugDe(f.slug.value); verificar(); };
    function verificar() {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const v = f.slug.value, info = $('#slugInfo');
        if (v.length < 3) { info.textContent = 'Só letras minúsculas, números e hífen.'; info.className = 'muted'; return; }
        const { data } = await sb.rpc('slug_disponivel', { p_slug: v });
        info.textContent = data ? '✓ Endereço disponível' : '✗ Endereço em uso ou inválido';
        info.className = data ? 'ok' : 'erro';
      }, 300);
    }
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const erro = $('.erro', f); erro.hidden = true;
      const d = K.padrao({ noiva: f.noiva.value.trim(), noivo: f.noivo.value.trim(), data: f.data.value });
      const r = await sb.from('sites').insert({ slug: f.slug.value, dados: d }).select('id, slug, publicado, dados').single();
      if (r.error) { erro.textContent = traduzErro(r.error); erro.hidden = false; return; }
      toast('Site criado! Agora é só personalizar.');
      abrirEditor(r.data);
    };
  }

  // ---------- botão "Adicionar à lista" (favorito do navegador) ----------
  // Roda na página da loja, no navegador do próprio casal: lê foto, nome e preço da página aberta
  // e abre o painel com os dados depois do "#" (não passa por servidor nenhum). Sem comentários de linha: vira um link.
  function coletor(PAINEL) {
    var d = document, ld = [];
    var achar = function (o) {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(achar); return; }
      if (/Product/i.test([].concat(o['@type'] || []).join(' '))) ld.push(o);
      if (o['@graph']) achar(o['@graph']);
      if (o.mainEntity) achar(o.mainEntity);
    };
    d.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) { try { achar(JSON.parse(s.textContent)); } catch (e) { /* ignora */ } });
    var p = ld[0] || {};
    var meta = function (n) { var m = d.querySelector('meta[property="' + n + '"],meta[name="' + n + '"],meta[itemprop="' + n + '"]'); return m ? (m.getAttribute('content') || '') : ''; };
    var img = p.image; if (Array.isArray(img)) img = img[0]; if (img && typeof img === 'object') img = img.url || img.contentUrl;
    img = img || meta('og:image') || meta('twitter:image');
    if (!img) {
      var maior = null, area = 0;
      d.querySelectorAll('img').forEach(function (i) { var a = i.naturalWidth * i.naturalHeight, r = i.getBoundingClientRect(); if (a > area && r.top < 1500 && r.width > 120) { area = a; maior = i; } });
      if (maior) img = maior.currentSrc || maior.src;
    }
    try { img = new URL(img, location.href).href; } catch (e) { img = ''; }
    var preco = '';
    [].concat(p.offers || []).forEach(function (o) { preco = preco || o.price || o.lowPrice || (o.offers && [].concat(o.offers)[0] && [].concat(o.offers)[0].price) || ''; });
    preco = preco || meta('product:price:amount') || meta('og:price:amount') || meta('price');
    if (!preco) { var ep = d.querySelector('[itemprop="price"], #corePrice_feature_div .a-offscreen, .a-price .a-offscreen'); if (ep) preco = ep.getAttribute('content') || ep.textContent || ''; }
    var dados = { nome: String(p.name || meta('og:title') || d.title || '').trim().slice(0, 300), foto: img, preco: String(preco || ''), link: location.href.split('#')[0] };
    var w = window.open(PAINEL + '#adicionar=' + encodeURIComponent(JSON.stringify(dados)), 'painel-casamento');
    if (!w) alert('O navegador bloqueou a janela do painel. Permita pop-ups para este site e clique de novo no botão.');
  }
  const codigoFavorito = () => '(' + coletor.toString() + ')(' + JSON.stringify(BASE + 'painel.html') + ');void 0';
  const linkFavorito = () => 'javascript:' + encodeURIComponent(codigoFavorito());

  function precoDeTexto(v) {
    let s = String(v || '').replace(/[^\d.,]/g, ''); if (!s) return 0;
    if (s.includes(',') && (!s.includes('.') || s.lastIndexOf(',') > s.lastIndexOf('.'))) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
    const n = parseFloat(s); return Number.isFinite(n) && n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : 0;
  }
  // Guarda o presente que chegou pelo favorito (se ainda precisar entrar na conta, ele espera na sessão).
  function capturarPresente() {
    const m = location.hash.match(/^#adicionar=(.+)$/);
    if (!m) return;
    try { sessionStorage.setItem('presente-pendente', decodeURIComponent(m[1])); } catch { /* sem sessionStorage */ }
    history.replaceState(null, '', location.pathname + location.search);
    if (dados) receberPresente();
  }
  window.addEventListener('hashchange', capturarPresente);   // painel já aberto: o favorito só troca o "#"
  function receberPresente() {
    let bruto = null; try { bruto = sessionStorage.getItem('presente-pendente'); sessionStorage.removeItem('presente-pendente'); } catch { /* */ }
    if (!bruto) return;
    let p; try { p = JSON.parse(bruto); } catch { return toast('Não deu para ler os dados do presente.', true); }
    const link = /^https?:\/\//i.test(p.link || '') ? String(p.link).slice(0, 2000) : '';
    const foto = /^https:\/\//i.test(p.foto || '') ? String(p.foto).slice(0, 2000) : '';
    const nome = String(p.nome || '').replace(/\s+/g, ' ').replace(/\s*[|\-–—]\s*[^|\-–—]{2,40}$/, '').trim().slice(0, 120);
    const itens = dados.secoes.presentes.itens;
    let i = link ? itens.findIndex((x) => x.link && x.link.split('#')[0] === link) : -1;
    if (i >= 0) toast('Esse presente já estava na lista.');
    else {
      itens.push(K.presente({ tipo: 'produto', nome, foto, link, valor: precoDeTexto(p.preco), emoji: '🎁' }));
      i = itens.length - 1; marcar();
      toast(foto ? 'Presente adicionado! Confira e clique em Salvar.' : 'Presente adicionado, mas a loja não mostrou a foto: use “Colar link da foto”.', !foto);
    }
    $$('#abas button').forEach((x) => x.classList.toggle('ativa', x.dataset.aba === 'site'));
    ['abaConvidados', 'abaRecados', 'abaPresentes'].forEach((id) => ($('#' + id).hidden = true)); $('#abaSite').hidden = false;
    lista.aberto = 'itens' + i; formSecao('presentes');
    const det = $(`details.lista-item[data-i="${i}"]`); if (det) det.scrollIntoView({ block: 'center' });
    window.focus();
  }
  capturarPresente();

  // ---------- editor ----------
  function abrirEditor(s) {
    site = s; dados = K.completar(s.dados); slugSalvo = s.slug;
    mostrar('telaEditor');
    atualizarTopo(); listaSecoes(); formSecao('geral');
    carregarConvidados(); carregarRecados(); carregarReservas();
    receberPresente();
  }
  function atualizarTopo() {
    $('#topoNomes').textContent = `${dados.noiva} & ${dados.noivo}`;
    $('#publicado').checked = site.publicado;
    $('#publicadoTxt').textContent = site.publicado ? 'Publicado' : 'Rascunho';
    $('#verSite').href = 'site.html?' + slugSalvo;
  }
  function marcar() {
    sujo = true; const b = $('#salvar'); b.disabled = false; b.textContent = 'Salvar';
    clearTimeout(previaTimer); previaTimer = setTimeout(previa, 200);
  }
  window.addEventListener('beforeunload', (ev) => { if (sujo) { ev.preventDefault(); ev.returnValue = ''; } });
  document.addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && ev.key === 's') { ev.preventDefault(); if (sujo) salvar(); } });
  $('#salvar').onclick = () => salvar();

  async function salvar() {
    const b = $('#salvar');
    const slug = (dados._slug != null ? dados._slug : slugSalvo);
    if (!/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug)) { toast('O endereço do site é inválido (aba Informações gerais).', true); return false; }
    const d = Object.assign({}, dados); delete d._slug;
    b.disabled = true; b.textContent = 'Salvando…';
    const upd = { dados: d }; if (slug !== slugSalvo) upd.slug = slug;
    const { error } = await sb.from('sites').update(upd).eq('id', site.id);
    if (error) { b.disabled = false; b.textContent = 'Salvar'; toast(traduzErro(error), true); return false; }
    slugSalvo = slug; delete dados._slug; site.dados = d; sujo = false;
    b.textContent = 'Salvo'; atualizarTopo(); toast('Alterações salvas');
    return true;
  }

  $('#publicado').onchange = async (ev) => {
    const quer = ev.target.checked;
    if (sujo && !(await salvar())) { ev.target.checked = !quer; return; }
    const { error } = await sb.from('sites').update({ publicado: quer }).eq('id', site.id);
    if (error) { ev.target.checked = !quer; toast(traduzErro(error), true); return; }
    site.publicado = quer; atualizarTopo();
    toast(quer ? 'Site publicado! Já pode enviar o endereço aos convidados.' : 'Site voltou para rascunho.');
  };

  // ---------- abas ----------
  $$('#abas button').forEach((b) => (b.onclick = () => {
    $$('#abas button').forEach((x) => x.classList.toggle('ativa', x === b));
    $('#abaSite').hidden = b.dataset.aba !== 'site';
    $('#abaConvidados').hidden = b.dataset.aba !== 'convidados';
    $('#abaRecados').hidden = b.dataset.aba !== 'recados';
    $('#abaPresentes').hidden = b.dataset.aba !== 'presentes';
    if (b.dataset.aba === 'convidados') carregarConvidados();
    if (b.dataset.aba === 'recados') carregarRecados();
    if (b.dataset.aba === 'presentes') carregarReservas();
  }));

  // ---------- presentes reservados ----------
  let reservas = [];
  const reservasDe = (id) => reservas.filter((r) => r.presente_id === id).length;
  async function carregarReservas() {
    const { data, error } = await sb.from('reservas').select('*').eq('site_id', site.id).order('criado_em', { ascending: false });
    if (error) { toast('Não deu para carregar os presentes reservados.', true); return; }
    reservas = data || []; desenharReservas();
  }
  function desenharReservas() {
    const itens = dados.secoes.presentes.itens.filter((p) => p.tipo === 'produto');
    const qtd = (p) => Math.max(1, Math.round(+p.quantidade || 1));
    const completos = itens.filter((p) => reservasDe(p.id) >= qtd(p)).length;
    $('#cntPres').textContent = reservas.length || '';
    const pl = (n, um, varios) => (n === 1 ? um : varios);
    const disp = itens.length - completos;
    $('#statsPres').innerHTML = [[reservas.length, pl(reservas.length, 'presente reservado', 'presentes reservados')],
      [completos, pl(completos, 'item já completo', 'itens já completos')], [disp, pl(disp, 'item ainda disponível', 'itens ainda disponíveis')]]
      .map(([n, t]) => `<div class="stat"><b>${n}</b><span>${t}</span></div>`).join('');
    const orfas = reservas.filter((r) => !itens.some((p) => p.id === r.presente_id));
    const bloco = (titulo, sub, lista) => `<div class="presente-ed"><div class="presente-cab"><b>${titulo}</b><span class="muted">${sub}</span></div>
      ${lista.length ? `<ul>${lista.map((r) => `<li><div><b>${esc(r.nome)}</b> <span class="muted">· ${new Date(r.criado_em).toLocaleDateString('pt-BR')}</span>
        ${r.mensagem ? `<div class="msg">${esc(r.mensagem)}</div>` : ''}</div>
        <button class="btn btn-perigo btn-sm" data-cancelar="${r.id}">Cancelar reserva</button></li>`).join('')}</ul>` : '<p class="muted ninguem">Ninguém reservou ainda.</p>'}</div>`;
    $('#listaPres').innerHTML = (itens.map((p) => {
      const n = reservasDe(p.id), q = qtd(p);
      return bloco(`${esc(p.emoji || '🎁')} ${esc(p.nome || 'Presente')}`,
        `${n} de ${q} reservado${q > 1 ? 's' : ''}${n >= q ? ' · <span class="pill sim">completo</span>' : ''}`,
        reservas.filter((r) => r.presente_id === p.id));
    }).join('') + (orfas.length ? bloco('Itens removidos da lista', 'reservas de presentes que vocês tiraram da lista', orfas) : ''))
      || '<div class="vazio">Nenhum presente de verdade na lista. Adicione em Site → Lista de presentes → “+ Presente”.</div>';
  }
  $('#listaPres').onclick = async (ev) => {
    const b = ev.target.closest('[data-cancelar]'); if (!b) return;
    if (!confirm('Cancelar esta reserva? O presente volta a ficar disponível no site.')) return;
    const { error } = await sb.from('reservas').delete().eq('id', +b.dataset.cancelar);
    if (error) return toast('Não deu para cancelar.', true);
    reservas = reservas.filter((r) => r.id !== +b.dataset.cancelar); desenharReservas(); toast('Reserva cancelada');
  };
  $('#recarregarPres').onclick = () => carregarReservas().then(() => toast('Lista atualizada'));

  // ---------- lista de seções ----------
  function listaSecoes() {
    const item = (k, nome, comChave, i) => {
      const s = dados.secoes[k];
      return `<div class="item-secao${secaoAtual === k ? ' ativa' : ''}${comChave && !s.ativo ? ' desligada' : ''}" data-k="${k}">
        <button class="nome-secao" data-abrir="${k}">${esc(nome)}</button>
        ${i != null ? `<span class="ordem"><button class="icone" data-mover="${i}" data-dir="-1" title="Subir" ${i === 0 ? 'disabled' : ''}>▲</button>
          <button class="icone" data-mover="${i}" data-dir="1" title="Descer" ${i === dados.ordem.length - 1 ? 'disabled' : ''}>▼</button></span>` : ''}
        ${comChave ? `<label class="chave" title="${s.ativo ? 'Exibida no site' : 'Oculta no site'}"><input type="checkbox" data-ligar="${k}" ${s.ativo ? 'checked' : ''}><span></span></label>` : ''}
      </div>`;
    };
    $('#listaSecoes').innerHTML = '<h4>Básico</h4>'
      + `<div class="item-secao${secaoAtual === 'geral' ? ' ativa' : ''}"><button class="nome-secao" data-abrir="geral">Informações gerais</button></div>`
      + item('capa', 'Capa', false)
      + '<h4>Seções do site</h4>'
      + dados.ordem.map((k, i) => item(k, K.SECOES[k].nome, true, i)).join('')
      + '<h4>Final</h4>' + item('rodape', 'Rodapé', false);
  }
  $('#listaSecoes').addEventListener('click', (ev) => {
    const ab = ev.target.closest('[data-abrir]'), mv = ev.target.closest('[data-mover]');
    if (ab) formSecao(ab.dataset.abrir);
    if (mv) {
      const i = +mv.dataset.mover, j = i + +mv.dataset.dir, o = dados.ordem;
      [o[i], o[j]] = [o[j], o[i]]; listaSecoes(); marcar();
    }
  });
  $('#listaSecoes').addEventListener('change', (ev) => {
    const k = ev.target.dataset.ligar; if (!k) return;
    dados.secoes[k].ativo = ev.target.checked; listaSecoes(); if (secaoAtual === k) formSecao(k, true); marcar();
  });

  // ---------- formulários das seções ----------
  const T = { k: 'titulo', l: 'Título da seção' };
  const FORM = {
    geral: { nome: 'Informações gerais', desc: 'Nomes, data, endereço do site e aparência.', base: () => dados, campos: [
      { k: 'noiva', l: 'Nome da noiva', max: 40 }, { k: 'noivo', l: 'Nome do noivo', max: 40 },
      { k: 'data', l: 'Data e hora da cerimônia', t: 'datetime' },
      { k: 'cidade', l: 'Cidade', ph: 'Belo Horizonte · MG' },
      { t: 'slug' },
      { k: 'tema', l: 'Cores do site', t: 'tema' },
      { k: 'fonteNomes', l: 'Estilo dos nomes', t: 'select', op: [['script', 'Caligrafia'], ['serif', 'Clássico (itálico)']] },
    ] },
    capa: { nome: 'Capa', desc: 'A primeira coisa que os convidados veem.', campos: [
      { k: 'foto', l: 'Foto de capa', t: 'imagem', max: 2000, dica: 'Sem foto, usamos um fundo nas cores do tema.' },
      { k: 'pre', l: 'Texto acima dos nomes', ph: 'Vamos nos casar' },
      { k: 'contagem', l: 'Mostrar contagem regressiva', t: 'toggle' },
      { k: 'botao', l: 'Mostrar botão “Confirmar presença”', t: 'toggle' },
    ] },
    frase: { desc: 'Uma frase, verso ou mensagem em destaque.', campos: [{ k: 'texto', l: 'Mensagem', t: 'textarea' }, { k: 'autor', l: 'Autor (opcional)' }] },
    historia: { desc: 'Os momentos marcantes do casal, em linha do tempo.', campos: [T, { k: 'itens', t: 'lista', l: 'Momentos', item: 'Momento',
      novo: { ano: '', titulo: '', texto: '', foto: '' }, rotulo: (x) => [x.ano, x.titulo].filter(Boolean).join(' · '),
      campos: [{ k: 'ano', l: 'Ano ou data', ph: '2019' }, { k: 'titulo', l: 'Título' }, { k: 'texto', l: 'Texto', t: 'textarea' }, { k: 'foto', l: 'Foto (opcional)', t: 'imagem' }] }] },
    galeria: { desc: 'Fotos do casal: ensaio, viagens, pré-wedding.', campos: [T, { k: 'texto', l: 'Texto (opcional)', t: 'textarea' }, { k: 'fotos', l: 'Fotos', t: 'galeria' }] },
    evento: { desc: 'Onde e quando: cerimônia, recepção, missa, after…', campos: [T, { k: 'itens', t: 'lista', l: 'Eventos', item: 'Evento',
      novo: { tipo: '', horario: '', local: '', endereco: '', mapa: '' }, rotulo: (x) => [x.tipo, x.local].filter(Boolean).join(' · '),
      campos: [{ k: 'tipo', l: 'Tipo', ph: 'Cerimônia, Recepção…' }, { k: 'horario', l: 'Horário', ph: '16h00' }, { k: 'local', l: 'Nome do local' },
        { k: 'endereco', l: 'Endereço' }, { k: 'mapa', l: 'Link do mapa (opcional)', ph: 'https://maps.app.goo.gl/…', dica: 'Se ficar vazio, o botão “Ver no mapa” busca pelo endereço.' }] }] },
    hospedagem: { desc: 'Hotéis, pousadas e casas perto da festa, para quem vem de fora. Dá para destacar cupom de desconto.', campos: [T, { k: 'texto', l: 'Texto (opcional)', t: 'textarea' },
      { k: 'itens', t: 'lista', l: 'Opções de hospedagem', item: 'Hospedagem',
        novo: { nome: '', tipo: 'Hotel', foto: '', endereco: '', distancia: '', preco: '', cupom: '', link: '', telefone: '', obs: '' },
        rotulo: (x) => [x.nome || 'Hospedagem', x.tipo, x.distancia].filter(Boolean).join(' · '),
        campos: [{ k: 'nome', l: 'Nome', ph: 'Hotel Bela Vista' }, { k: 'tipo', l: 'Tipo', ph: 'Hotel, Pousada, Airbnb…' },
          { k: 'foto', l: 'Foto (opcional)', t: 'imagem', max: 1200 },
          { k: 'distancia', l: 'Distância', ph: '5 min da recepção' }, { k: 'endereco', l: 'Endereço', dica: 'Usado no botão “Mapa”.' },
          { k: 'preco', l: 'Preço', ph: 'A partir de R$ 280/noite' },
          { k: 'cupom', l: 'Desconto ou cupom (opcional)', ph: 'Informe “Casamento Ana e Pedro” e ganhe 10%' },
          { k: 'link', l: 'Link para reservar (opcional)', ph: 'https://…', dica: 'Site do hotel, Booking, Airbnb…' },
          { k: 'telefone', l: 'Telefone ou WhatsApp (opcional)', ph: '5531999999999', dica: 'Com DDI (55) e DDD vira botão de WhatsApp; só DDD + número vira “Ligar”.' },
          { k: 'obs', l: 'Observação (opcional)', t: 'textarea', ph: 'Café da manhã incluso, aceita pets…' }] }] },
    padrinhos: { desc: 'Padrinhos, madrinhas, daminhas e pajens.', campos: [T, { k: 'texto', l: 'Texto (opcional)', t: 'textarea' }, { k: 'itens', t: 'lista', l: 'Pessoas', item: 'Pessoa',
      novo: { nome: '', papel: 'Padrinho', foto: '' }, rotulo: (x) => [x.nome, x.papel].filter(Boolean).join(' · '),
      campos: [{ k: 'nome', l: 'Nome' }, { k: 'papel', l: 'Papel', ph: 'Madrinha, Padrinho, Daminha…' }, { k: 'foto', l: 'Foto (opcional)', t: 'imagem', max: 600 }] }] },
    rsvp: { desc: 'Cada convidado confirma com o próprio nome. As respostas chegam na aba Convidados.', campos: [T,
      { k: 'texto', l: 'Texto (opcional)', t: 'textarea', dica: 'Se ficar vazio, mostramos o prazo.' },
      { k: 'prazo', l: 'Confirmar até', ph: '15 de abril de 2027' },
      { k: 'pedirTelefone', l: 'Pedir telefone do convidado', t: 'toggle' },
      { k: 'whatsapp', l: 'WhatsApp dos noivos (opcional)', ph: '5531999999999', dica: 'Com DDI e DDD, só números. Depois de confirmar, o convidado pode avisar também pelo WhatsApp.' }] },
    presentes: { desc: 'Presentes de verdade (com link da loja; o convidado reserva para ninguém dar repetido) e cotas em PIX. Quem reservou aparece na aba Presentes.',
      campos: [T, { k: 'texto', l: 'Texto', t: 'textarea' }, { t: 'favorito' },
      { k: 'itens', t: 'lista', l: 'Itens da lista', item: 'Item', novo: K.presente, menu: [['produto', '+ Presente'], ['pix', '+ Cota PIX']],
        rotulo: (x) => `${x.emoji || '🎁'} ${x.nome || (x.tipo === 'produto' ? 'Presente' : 'Cota PIX')} · ${x.tipo === 'produto'
          ? `presente${+x.quantidade > 1 ? ` ×${x.quantidade}` : ''}${reservasDe(x.id) ? ` · ${reservasDe(x.id)} reservado${reservasDe(x.id) > 1 ? 's' : ''}` : ''}`
          : (+x.valor > 0 ? brl(x.valor) : 'valor livre')}`,
        campos: [
          { k: 'tipo', l: 'Tipo', t: 'select', re: true, op: [['produto', 'Presente de verdade (comprado em loja)'], ['pix', 'Cota em dinheiro (PIX)']] },
          { k: 'nome', l: 'Nome', ph: 'Jogo de panelas, Jantar na lua de mel…' },
          { k: 'obs', l: 'Detalhes (opcional)', ph: 'Cor, voltagem, modelo…', se: (x) => x.tipo === 'produto' },
          { k: 'link', t: 'linkloja', l: 'Link da loja (opcional)', ph: 'https://www.loja.com.br/produto', se: (x) => x.tipo === 'produto' },
          { k: 'quantidade', l: 'Quantidade desejada', t: 'number', min: 1, max: 50, se: (x) => x.tipo === 'produto', dica: 'Quando todos forem reservados, o item aparece como “Já presenteado”.' },
          { k: 'valor', l: 'Preço aproximado (R$, opcional)', t: 'number', min: 0, se: (x) => x.tipo === 'produto', dica: 'Se tiver chave PIX, o convidado pode escolher dar esse valor por PIX.' },
          { k: 'valor', l: 'Valor (R$)', t: 'number', min: 0, se: (x) => x.tipo !== 'produto', dica: 'Use 0 para “valor livre”.' },
          { k: 'emoji', l: 'Emoji', max: 4 }, { k: 'foto', l: 'Foto (opcional, substitui o emoji)', t: 'imagem', max: 900 }] },
      { k: 'entrega', l: 'Endereço para entrega dos presentes (opcional)', t: 'textarea', dica: 'Aparece para o convidado depois que ele reserva um presente.' },
      { k: 'pix.chave', l: 'Chave PIX', dica: 'E-mail, CPF, chave aleatória ou telefone no formato +5531999999999.' },
      { k: 'pix.titular', l: 'Nome do titular da conta' }, { k: 'pix.cidade', l: 'Cidade do titular' }, { k: 'pix.banco', l: 'Banco (opcional)' },
      { k: 'mostrarQr', l: 'Mostrar QR Code do PIX', t: 'toggle' }] },
    recados: { desc: 'Os convidados deixam mensagens; vocês aprovam na aba Recados antes de aparecerem no site.', campos: [T, { k: 'texto', l: 'Texto', t: 'textarea' }] },
    dicas: { desc: 'Traje, hospedagem, estacionamento, crianças…', campos: [T, { k: 'itens', t: 'lista', l: 'Dicas', item: 'Dica',
      novo: { titulo: '', texto: '' }, rotulo: (x) => x.titulo, campos: [{ k: 'titulo', l: 'Título' }, { k: 'texto', l: 'Texto', t: 'textarea' }] }] },
    rodape: { nome: 'Rodapé', desc: 'Texto opcional no fim da página.', campos: [{ k: 'texto', l: 'Texto do rodapé', t: 'textarea', ph: 'Com amor, Ana e Pedro' }] },
  };

  function formSecao(k, manterRolagem) {
    const area = $('.form-area'), rol = area.scrollTop;
    secaoAtual = k; listaSecoes();
    const def = FORM[k], base = def.base ? def.base() : dados.secoes[k];
    const nome = def.nome || K.SECOES[k].nome, chave = !!K.SECOES[k];
    $('#formSecao').innerHTML = `
      <div class="cabeca-secao"><div><h2>${esc(nome)}</h2><p class="descricao">${esc(def.desc || '')}</p></div>
        ${chave ? `<label class="chave"><input type="checkbox" data-ligar-form ${base.ativo ? 'checked' : ''}><span></span> ${base.ativo ? 'Exibida' : 'Oculta'}</label>` : ''}</div>
      ${chave && !base.ativo ? '<div class="aviso-off">Esta seção está oculta: ela não aparece no site. Ligue a chave para exibir.</div>' : ''}
      <div class="campos">${def.campos.map((c) => campo(c, base, '')).join('')}</div>`;
    ligarCampos($('#formSecao'), base, def);
    const lf = $('[data-ligar-form]');
    if (lf) lf.onchange = () => { base.ativo = lf.checked; formSecao(k, true); marcar(); };
    if (manterRolagem) area.scrollTop = rol; else area.scrollTop = 0;
    previa(chave ? k : (k === 'capa' || k === 'geral' ? 'inicio' : null));
  }

  function campo(c, base, pref) {
    if (c.se && !c.se(base)) return '';
    const cam = pref + (c.k || ''), v = c.k ? pegar(base, c.k) : null;
    const dica = c.dica ? `<small class="dica">${esc(c.dica)}</small>` : '';
    const ph = c.ph ? ` placeholder="${esc(c.ph)}"` : '';
    switch (c.t) {
      case 'textarea': return `<label>${esc(c.l)}<textarea data-c="${cam}" rows="3"${ph}>${esc(v)}</textarea>${dica}</label>`;
      case 'number': return `<label>${esc(c.l)}<input type="number" data-c="${cam}" data-num value="${esc(v)}" ${c.min != null ? `min="${c.min}"` : ''} ${c.max != null ? `max="${c.max}"` : ''}>${dica}</label>`;
      case 'favorito': return `<div class="caixa-favorito">
        <div><b>Botão “Adicionar à lista”</b>
        <p>No computador, arraste o botão ao lado para a barra de favoritos do navegador. Depois, na página de qualquer produto, em qualquer loja, clique nele: o presente entra aqui com foto, nome, preço e link.</p>
        <small class="dica">Não vê a barra de favoritos? Aperte Ctrl+Shift+B (no Mac, Cmd+Shift+B).${/^http:\/\/localhost/.test(BASE) ? ' Este botão aponta para o painel de teste (localhost): quando o site for publicado, arraste de novo.' : ''}</small></div>
        <a class="btn-favorito" href="${esc(linkFavorito())}" data-favorito title="Arraste para a barra de favoritos">🎁 Adicionar à lista</a></div>`;
      case 'linkloja': return `<label>${esc(c.l)}<div class="linkloja"><input type="url" data-c="${cam}" data-linkloja value="${esc(v)}"${ph}>
        <button type="button" class="btn btn-line btn-sm" data-ler="${cam}">Puxar foto e nome</button></div>
        <small class="dica" data-ler-info>Cole o endereço da página do produto: a foto, o nome e o preço são preenchidos sozinhos.</small></label>`;
      case 'datetime': return `<label>${esc(c.l)}<input type="datetime-local" data-c="${cam}" value="${esc(v)}">${dica}</label>`;
      case 'toggle': return `<label class="campo-chave">${esc(c.l)}<span class="chave"><input type="checkbox" data-c="${cam}" data-bool ${v ? 'checked' : ''}><span></span></span></label>`;
      case 'select': return `<label>${esc(c.l)}<select data-c="${cam}"${c.re ? ' data-re' : ''}>${c.op.map(([val, t]) => `<option value="${val}" ${val === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${dica}</label>`;
      case 'tema': return `<div><label>${esc(c.l)}</label><div class="temas" style="margin-top:6px">${Object.entries(K.TEMAS).map(([id, t]) =>
        `<button type="button" class="tema${v === id ? ' ativo' : ''}" data-tema="${id}"><div class="cores"><i style="background:${t.accent}"></i><i style="background:${t.alt}"></i><i style="background:${t.ink}"></i></div>${esc(t.nome)}</button>`).join('')}</div></div>`;
      case 'slug': {
        const atual = dados._slug != null ? dados._slug : slugSalvo;
        return `<label>Endereço do site<div class="slug"><span><bdi>${esc(BASE.replace(/^https?:\/\//, ''))}?</bdi></span><input data-slug value="${esc(atual)}" maxlength="50"></div>
          <small class="dica" data-slug-info>É este endereço que vocês enviam aos convidados.</small></label>`;
      }
      case 'imagem': return `<div><label>${esc(c.l)}</label><div class="imagem" style="margin-top:6px" data-img="${cam}" data-max="${c.max || 1600}">
        <div class="miniatura" style="${url(v) ? `background-image:url('${esc(url(v))}')` : ''}">${url(v) ? '' : 'sem foto'}</div>
        <div class="acoes-img"><label class="btn btn-line btn-sm">${url(v) ? 'Trocar' : 'Enviar foto'}<input type="file" accept="image/*" hidden></label>
        <button type="button" class="btn btn-line btn-sm" data-colar-img title="Na página da loja: botão direito na foto → “Copiar endereço da imagem”">Colar link da foto</button>
        ${url(v) ? '<button type="button" class="btn btn-perigo btn-sm" data-tirar>Remover</button>' : ''}</div></div>${dica}</div>`;
      case 'galeria': return `<div><label>${esc(c.l)} <small class="dica">(${(v || []).length} fotos)</small></label><div class="galeria-ed" style="margin-top:6px" data-galeria="${cam}">
        ${(v || []).map((f, i) => `<div class="foto" style="background-image:url('${esc(url(f))}')"><div class="acoes-foto">
          <button type="button" class="icone" data-gmover="${i}" data-dir="-1" title="Mover para trás" ${i === 0 ? 'disabled' : ''}>◀</button>
          <button type="button" class="icone" data-gtirar="${i}" title="Remover">✕</button>
          <button type="button" class="icone" data-gmover="${i}" data-dir="1" title="Mover para frente" ${i === v.length - 1 ? 'disabled' : ''}>▶</button></div></div>`).join('')}
        <label class="adicionar">+ Adicionar fotos<input type="file" accept="image/*" multiple hidden></label></div></div>`;
      case 'lista': {
        const itens = v || [];
        return `<div class="lista" data-lista="${cam}"><div class="lista-titulo">${esc(c.l)} (${itens.length})
          <span class="lista-add">${(c.menu || [[null, '+ ' + c.item]]).map(([tipo, t]) =>
            `<button type="button" class="btn btn-line btn-sm" data-add="${cam}"${tipo ? ` data-tipo="${tipo}"` : ''}>${esc(t)}</button>`).join('')}</span></div>
          ${itens.length ? itens.map((it, i) => `<details class="lista-item" ${lista.aberto === cam + i ? 'open' : ''} data-i="${i}">
            <summary><span class="rotulo">${esc(c.rotulo(it) || c.item + ' ' + (i + 1))}</span>
              <button type="button" class="icone" data-lmover="${i}" data-dir="-1" title="Subir" ${i === 0 ? 'disabled' : ''}>▲</button>
              <button type="button" class="icone" data-lmover="${i}" data-dir="1" title="Descer" ${i === itens.length - 1 ? 'disabled' : ''}>▼</button>
              <button type="button" class="icone" data-ltirar="${i}" title="Remover">✕</button></summary>
            <div class="campos">${c.campos.map((cc) => campo(cc, it, `${cam}.${i}.`)).join('')}</div></details>`).join('')
            : `<div class="vazio">Nenhum item ainda. Clique em “+ ${esc(c.item)}”.</div>`}</div>`;
      }
      default: return `<label>${esc(c.l)}<input data-c="${cam}" value="${esc(v)}"${ph} ${c.max ? `maxlength="${c.max}"` : ''}>${dica}</label>`;
    }
  }
  const lista = { aberto: null };

  function ligarCampos(raiz, base, def) {
    const redesenhar = () => formSecao(secaoAtual, true);
    const defLista = (cam) => def.campos.find((c) => c.k === cam);
    raiz.oninput = (ev) => {
      const el = ev.target;
      if (el.dataset.c) {
        const v = el.dataset.bool != null ? el.checked : el.dataset.num != null ? (el.value === '' ? 0 : +el.value) : el.value;
        por(base, el.dataset.c, v);
        // atualiza o rótulo do item da lista sem redesenhar (mantém o foco)
        const det = el.closest('.lista-item'), lw = el.closest('[data-lista]');
        if (det && lw) { const dl = defLista(lw.dataset.lista); const it = pegar(base, lw.dataset.lista)[+det.dataset.i]; $('.rotulo', det).textContent = dl.rotulo(it) || dl.item; }
        if (secaoAtual === 'geral' && /^(noiva|noivo)$/.test(el.dataset.c)) $('#topoNomes').textContent = `${dados.noiva} & ${dados.noivo}`;
        marcar();
        if (el.dataset.re != null) { if (det && lw) lista.aberto = lw.dataset.lista + det.dataset.i; return redesenhar(); }
        if (el.dataset.linkloja != null) {      // colou um link: preenche sozinho o que estiver vazio
          clearTimeout(ligarCampos.tl);
          if (/^https?:\/\/\S+\.\S+/.test(el.value.trim())) ligarCampos.tl = setTimeout(() => puxarProduto(el.dataset.c, false), 700);
        }
      }
      if (el.dataset.slug != null) {
        el.value = K.slugDe(el.value); dados._slug = el.value; marcar();
        const info = $('[data-slug-info]'); clearTimeout(ligarCampos.t);
        if (el.value === slugSalvo) { info.textContent = 'É este endereço que vocês enviam aos convidados.'; info.className = 'dica'; return; }
        ligarCampos.t = setTimeout(async () => {
          const { data } = await sb.rpc('slug_disponivel', { p_slug: el.value });
          info.textContent = data ? '✓ Disponível. Atenção: o endereço antigo deixa de funcionar ao salvar.' : '✗ Endereço em uso ou inválido';
          info.className = data ? 'ok' : 'erro';
        }, 300);
      }
    };
    raiz.onclick = (ev) => {
      if (ev.target.closest('[data-favorito]')) { ev.preventDefault(); toast('Arraste este botão para a barra de favoritos do navegador.'); return; }
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.tema) { dados.tema = b.dataset.tema; marcar(); return redesenhar(); }
      if (b.dataset.ler) { clearTimeout(ligarCampos.tl); return puxarProduto(b.dataset.ler, true); }
      const lw = b.closest('[data-lista]');
      if (b.dataset.add) {
        ev.preventDefault(); const arr = pegar(base, b.dataset.add) || [], nv = defLista(b.dataset.add).novo;
        arr.push(typeof nv === 'function' ? nv(b.dataset.tipo ? { tipo: b.dataset.tipo } : {}) : JSON.parse(JSON.stringify(nv))); por(base, b.dataset.add, arr); lista.aberto = b.dataset.add + (arr.length - 1); marcar(); return redesenhar(); }
      if (b.dataset.lmover != null && lw) { ev.preventDefault(); const arr = pegar(base, lw.dataset.lista), i = +b.dataset.lmover, j = i + +b.dataset.dir; [arr[i], arr[j]] = [arr[j], arr[i]]; lista.aberto = null; marcar(); return redesenhar(); }
      if (b.dataset.ltirar != null && lw) { ev.preventDefault();
        const it = pegar(base, lw.dataset.lista)[+b.dataset.ltirar], nr = it && it.id ? reservasDe(it.id) : 0;
        if (!confirm(nr ? `Este presente já tem ${nr} reserva(s) de convidados. Remover da lista mesmo assim? As reservas continuam na aba Presentes.` : 'Remover este item?')) return;
        pegar(base, lw.dataset.lista).splice(+b.dataset.ltirar, 1); lista.aberto = null; marcar(); return redesenhar(); }
      const gw = b.closest('[data-galeria]');
      if (gw && b.dataset.gtirar != null) { pegar(base, gw.dataset.galeria).splice(+b.dataset.gtirar, 1); marcar(); return redesenhar(); }
      if (gw && b.dataset.gmover != null) { const arr = pegar(base, gw.dataset.galeria), i = +b.dataset.gmover, j = i + +b.dataset.dir; [arr[i], arr[j]] = [arr[j], arr[i]]; marcar(); return redesenhar(); }
      const iw = b.closest('[data-img]');
      if (iw && b.dataset.tirar != null) { por(base, iw.dataset.img, ''); marcar(); return redesenhar(); }
      if (iw && b.dataset.colarImg != null) {
        const u = (prompt('Cole o endereço da foto.\n\nNa página do produto, clique com o botão direito na foto e escolha “Copiar endereço da imagem”.') || '').trim();
        if (!u) return;
        if (!/^https:\/\/\S+$/i.test(u)) { toast('Esse endereço não parece o de uma imagem (precisa começar com https://).', true); return; }
        const det = iw.closest('.lista-item'), lw = iw.closest('[data-lista]'); if (det && lw) lista.aberto = lw.dataset.lista + det.dataset.i;
        por(base, iw.dataset.img, u); marcar(); redesenhar(); toast('Foto adicionada. Lembre de salvar.');
      }
    };
    raiz.onchange = async (ev) => {
      const el = ev.target; if (el.type !== 'file' || !el.files.length) return;
      const iw = el.closest('[data-img]'), gw = el.closest('[data-galeria]');
      const arquivos = [...el.files];
      toast(arquivos.length > 1 ? `Enviando ${arquivos.length} fotos…` : 'Enviando foto…');
      try {
        if (iw) { por(base, iw.dataset.img, await enviarFoto(arquivos[0], +iw.dataset.max)); }
        if (gw) { const arr = pegar(base, gw.dataset.galeria) || []; for (const f of arquivos) arr.push(await enviarFoto(f, 1600)); por(base, gw.dataset.galeria, arr); }
        const det = el.closest('.lista-item'), lw = el.closest('[data-lista]');
        if (det && lw) lista.aberto = lw.dataset.lista + det.dataset.i;
        marcar(); redesenhar(); toast('Foto enviada. Lembre de salvar.');
      } catch (e) { console.error(e); toast('Não deu para enviar a foto. Use JPG ou PNG de até 5 MB.', true); }
    };
    $$('details.lista-item', raiz).forEach((d) => d.addEventListener('toggle', () => { if (d.open) lista.aberto = d.closest('[data-lista]').dataset.lista + d.dataset.i; }));

    // Lê foto, nome e preço da página da loja. Pelo botão, troca a foto; ao colar, só preenche o que está vazio.
    async function puxarProduto(cam, forcar) {
      const camItem = cam.replace(/\.link$/, ''), item = pegar(base, camItem), link = (item.link || '').trim();
      const campoEl = $(`[data-c="${cam}"]`, raiz), info = campoEl && $('[data-ler-info]', campoEl.closest('label'));
      const msg = (t, cls) => { if (info) { info.textContent = t; info.className = cls || 'dica'; } };
      if (!/^https?:\/\//i.test(link)) return msg('Cole primeiro o endereço da página do produto (começa com https://).', 'erro');
      msg('Lendo a página da loja…');
      const { data, error } = await sb.functions.invoke('ler-produto', { body: { url: link } });
      if (pegar(base, camItem) !== item || (item.link || '').trim() !== link) return;   // mudou enquanto lia
      if (error || !data || data.erro) {
        return msg(`Esta loja não deixou ler a página${data && data.erro ? ` (${data.erro})` : ''}. Use “Colar link da foto” logo abaixo: na loja, botão direito na foto → “Copiar endereço da imagem”.`, 'erro');
      }
      const feito = [];
      if (data.foto && (forcar || !item.foto)) { item.foto = data.foto; feito.push('foto'); }
      if (data.titulo && (!item.nome || (forcar && !item.nome.trim()))) { item.nome = data.titulo; feito.push('nome'); }
      if (data.preco && !(+item.valor > 0)) { item.valor = data.preco; feito.push('preço'); }
      const det = campoEl && campoEl.closest('.lista-item'); if (det) lista.aberto = camItem.replace(/\.\d+$/, '') + det.dataset.i;
      marcar(); redesenhar();
      const novo = $(`[data-c="${cam}"]`, raiz), ninfo = novo && $('[data-ler-info]', novo.closest('label'));
      if (ninfo) { ninfo.textContent = feito.length ? `✓ Preenchido: ${feito.join(', ')}. Confira e salve.` : 'A página foi lida, mas os campos já estavam preenchidos.'; ninfo.className = 'ok'; }
    }
  }

  // Reduz a foto no navegador antes de enviar (economiza espaço e deixa o site leve).
  async function enviarFoto(arquivo, max) {
    if (!/^image\//.test(arquivo.type)) throw new Error('não é imagem');
    const img = await createImageBitmap(arquivo);
    const r = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    const nome = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
    const { error } = await sb.storage.from('fotos').upload(nome, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) throw error;
    return sb.storage.from('fotos').getPublicUrl(nome).data.publicUrl;
  }

  // ---------- prévia ao vivo ----------
  function previa(secao) {
    const fr = $('#previaFrame');
    if (!previaPronta || !fr.contentWindow) return;
    const d = Object.assign({}, dados); delete d._slug;
    fr.contentWindow.postMessage({ tipo: 'previa', site: { id: site.id, dados: d }, secao: typeof secao === 'string' ? secao : null }, location.origin);
  }
  window.addEventListener('message', (ev) => {
    if (ev.origin === location.origin && ev.data && ev.data.tipo === 'previa-pronta') { previaPronta = true; if (dados) previa(); }
  });
  $$('.previa-tam button').forEach((b) => (b.onclick = () => {
    $$('.previa-tam button').forEach((x) => x.classList.toggle('ativa', x === b));
    $('#previaMoldura').classList.toggle('cel', b.dataset.tam === 'cel');
  }));
  $('#botaoPrevia').onclick = () => {
    const p = $('#previa'), aberta = p.classList.toggle('aberta');
    $('#botaoPrevia').textContent = aberta ? 'Voltar a editar' : 'Ver prévia';
    if (aberta) previa();
  };

  // ---------- convidados ----------
  async function carregarConvidados() {
    const { data, error } = await sb.from('confirmacoes').select('*').eq('site_id', site.id).order('criado_em', { ascending: false });
    if (error) { toast('Não deu para carregar as confirmações.', true); return; }
    confirmacoes = data || []; desenharConvidados();
  }
  function desenharConvidados() {
    const vao = confirmacoes.filter((c) => c.vai), nao = confirmacoes.filter((c) => !c.vai);
    const pl = (n, um, varios) => (n === 1 ? um : varios);
    $('#cntConv').textContent = confirmacoes.length || '';
    $('#stats').innerHTML = [[vao.length, pl(vao.length, 'pessoa confirmada', 'pessoas confirmadas')], [nao.length, pl(nao.length, 'não poderá ir', 'não poderão ir')],
      [confirmacoes.length, pl(confirmacoes.length, 'resposta no total', 'respostas no total')]]
      .map(([n, t]) => `<div class="stat"><b>${n}</b><span>${t}</span></div>`).join('');
    const busca = K.slugDe($('#busca').value), filtro = $('#filtro').value;
    const linhas = confirmacoes.filter((c) => (!filtro || (filtro === 'sim') === c.vai) && (!busca || K.slugDe(c.nome).includes(busca)));
    $('#tabelaConv').innerHTML = `<thead><tr><th>Nome</th><th>Resposta</th><th>Telefone</th><th>Mensagem</th><th>Data</th><th></th></tr></thead><tbody>
      ${linhas.map((c) => `<tr><td><b>${esc(c.nome)}</b></td><td><span class="pill ${c.vai ? 'sim' : 'nao'}">${c.vai ? 'Vai' : 'Não vai'}</span></td>
        <td>${esc(c.telefone || '')}</td>
        <td class="msg">${esc(c.mensagem || '')}</td><td>${new Date(c.criado_em).toLocaleDateString('pt-BR')}</td>
        <td><button class="icone" data-apagar-conv="${c.id}" title="Apagar">✕</button></td></tr>`).join('')
      || `<tr><td colspan="6" class="muted" style="text-align:center;padding:28px">${confirmacoes.length ? 'Ninguém encontrado com esse filtro.' : 'Nenhuma confirmação ainda. Quando os convidados responderem, eles aparecem aqui.'}</td></tr>`}</tbody>`;
  }
  $('#busca').oninput = desenharConvidados;
  $('#filtro').onchange = desenharConvidados;
  $('#recarregarConv').onclick = () => carregarConvidados().then(() => toast('Lista atualizada'));
  $('#tabelaConv').onclick = async (ev) => {
    const b = ev.target.closest('[data-apagar-conv]'); if (!b) return;
    if (!confirm('Apagar esta confirmação? Não dá para desfazer.')) return;
    const { error } = await sb.from('confirmacoes').delete().eq('id', +b.dataset.apagarConv);
    if (error) return toast('Não deu para apagar.', true);
    confirmacoes = confirmacoes.filter((c) => c.id !== +b.dataset.apagarConv); desenharConvidados();
  };
  $('#exportar').onclick = () => {
    const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const linhas = [['Nome', 'Resposta', 'Telefone', 'Mensagem', 'Data']]
      .concat(confirmacoes.map((c) => [c.nome, c.vai ? 'Vai' : 'Não vai', c.telefone, c.mensagem, new Date(c.criado_em).toLocaleString('pt-BR')]));
    const csv = '﻿' + linhas.map((l) => l.map(q).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `convidados-${slugSalvo}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // ---------- recados ----------
  async function carregarRecados() {
    const { data, error } = await sb.from('recados').select('*').eq('site_id', site.id).order('criado_em', { ascending: false });
    if (error) { toast('Não deu para carregar os recados.', true); return; }
    recados = data || []; desenharRecados();
  }
  function desenharRecados() {
    const pend = recados.filter((r) => !r.aprovado).length;
    $('#cntRec').textContent = pend || '';
    $('#listaRecados').innerHTML = recados.map((r) => `<div class="recado-ed">
      <div class="texto">${esc(r.texto)}<div class="quem">— ${esc(r.nome)} · ${new Date(r.criado_em).toLocaleDateString('pt-BR')}
        · <span class="pill ${r.aprovado ? 'sim' : 'pendente'}">${r.aprovado ? 'No site' : 'Aguardando'}</span></div></div>
      <div class="acoes">${r.aprovado ? `<button class="btn btn-line btn-sm" data-rec="${r.id}" data-aprovar="0">Ocultar do site</button>`
        : `<button class="btn btn-sm" data-rec="${r.id}" data-aprovar="1">Aprovar</button>`}
        <button class="btn btn-perigo btn-sm" data-rec="${r.id}" data-apagar>Apagar</button></div></div>`).join('')
      || `<div class="vazio">Nenhum recado ainda.${dados.secoes.recados.ativo ? '' : ' A seção “Mural de recados” está oculta no site.'}</div>`;
  }
  $('#listaRecados').onclick = async (ev) => {
    const b = ev.target.closest('[data-rec]'); if (!b) return;
    const id = +b.dataset.rec;
    if (b.dataset.apagar != null) {
      if (!confirm('Apagar este recado? Não dá para desfazer.')) return;
      const { error } = await sb.from('recados').delete().eq('id', id);
      if (error) return toast('Não deu para apagar.', true);
      recados = recados.filter((r) => r.id !== id);
    } else {
      const aprovado = b.dataset.aprovar === '1';
      const { error } = await sb.from('recados').update({ aprovado }).eq('id', id);
      if (error) return toast('Não deu para atualizar.', true);
      recados.find((r) => r.id === id).aprovado = aprovado;
      toast(aprovado ? 'Recado aprovado: já aparece no site.' : 'Recado ocultado do site.');
    }
    desenharRecados();
  };

  iniciar();
})();
