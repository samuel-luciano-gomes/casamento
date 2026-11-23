// Aba Convidados: grupos ("Cristina e Família") com as pessoas de cada um, confirmação por pessoa pelo link do grupo,
// importação de Excel/CSV, envio de convites e lembretes pelo WhatsApp (fila, um a um), lista de reserva (suplentes)
// e as respostas que chegaram pelo formulário aberto do site.
(function () {
  'use strict';
  const P = window.Painel, K = window.Casamento, Plano = window.Plano;
  const { esc } = K;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const raiz = $('#abaConvidados');
  let grupos = [], pessoas = [], abertas = [], carregado = false;
  const filtro = { lista: 'principal', status: '', busca: '' };

  const MSG_CONVITE = 'Olá, {grupo}! 💍\n{noiva} e {noivo} vão se casar e fazem questão da presença de vocês.\n\nConfirmem quem vai pelo link (cada pessoa responde separado):\n{link}\n\nCom carinho, {noiva} e {noivo}';
  const MSG_LEMBRETE = 'Oi, {grupo}! Passando para lembrar de confirmar a presença no casamento de {noiva} e {noivo} 💛\n{link}';
  const hoje = () => new Date().toISOString().slice(0, 10);
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const zapDe = (t) => { const d = String(t || '').replace(/\D/g, ''); return d.length === 10 || d.length === 11 ? '55' + d : d; };
  const linkDe = (g) => `${P.BASE}?${P.slug}&c=${g.token}`;
  const pessoasDe = (g) => pessoas.filter((p) => p.grupo_id === g.id).sort((a, b) => a.ordem - b.ordem);
  function statusDe(g) {
    const ps = pessoasDe(g), vao = ps.filter((p) => p.resposta === true).length, nao = ps.filter((p) => p.resposta === false).length;
    return { total: ps.length, vao, nao, sem: ps.length - vao - nao };
  }
  function preencher(msg, g) {
    const d = P.dados, data = K.dataDe(d.data);
    return msg.replace(/\{grupo\}/g, g.nome).replace(/\{link\}/g, linkDe(g)).replace(/\{noiva\}/g, d.noiva).replace(/\{noivo\}/g, d.noivo)
      .replace(/\{data\}/g, data ? data.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Sao_Paulo' }) : '');
  }

  // ---------- estrutura da aba ----------
  raiz.innerHTML = `<div class="conteudo">
    <div class="avisos" id="cvAvisos"></div>
    <div class="stats" id="cvStats"></div>
    <div class="barra-acoes">
      <button class="btn btn-sm" data-acao="novo">+ Grupo de convidados</button>
      <button class="btn btn-line btn-sm" data-acao="importar">Importar Excel/CSV</button>
      <button class="btn btn-line btn-sm" data-acao="enviar">📲 Enviar convites</button>
      <button class="btn btn-line btn-sm" data-acao="lembretes">⏰ Lembretes</button>
      <button class="btn btn-line btn-sm" data-acao="exportar">Baixar planilha</button>
    </div>
    <div class="filtros">
      <div class="seg" id="cvLista"><button data-lista="principal" class="ativa">Lista principal</button><button data-lista="reserva">Lista de reserva</button></div>
      <input type="search" id="cvBusca" placeholder="Buscar grupo ou pessoa">
      <select id="cvStatus"><option value="">Todos</option><option value="sem">Falta responder</option><option value="vao">Com confirmados</option>
        <option value="nao">Com recusas</option><option value="naoconvidado">Convite não enviado</option></select>
    </div>
    <div class="grupos" id="cvGrupos"></div>
    <div id="cvAbertas"></div>
  </div>
  <dialog class="dialogo" id="cvDialogo"></dialog>`;
  const dlg = $('#cvDialogo');
  const fecharDlg = () => dlg.close();
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) fecharDlg(); });

  // ---------- carregar ----------
  async function carregar() {
    const [g, p, c] = await Promise.all([
      P.sb.from('grupos').select('*').eq('site_id', P.site.id).order('criado_em', { ascending: true }),
      P.sb.from('pessoas').select('*').eq('site_id', P.site.id),
      P.sb.from('confirmacoes').select('*').eq('site_id', P.site.id).order('criado_em', { ascending: false }),
      Plano.carregar(),
    ]);
    if (g.error || p.error) { P.toast('Não deu para carregar os convidados.', true); return; }
    grupos = g.data || []; pessoas = p.data || []; abertas = c.data || [];
    carregado = true; desenhar();
    window.dispatchEvent(new CustomEvent('convidados:carregados', { detail: { grupos, pessoas } }));
  }
  window.Convidados = { get grupos() { return grupos; }, get pessoas() { return pessoas; }, carregar, salvarMesa };

  // ---------- desenhar ----------
  function desenhar() {
    const princ = grupos.filter((g) => g.lista === 'principal'), reserva = grupos.filter((g) => g.lista === 'reserva');
    const pp = pessoas.filter((p) => princ.some((g) => g.id === p.grupo_id));
    const vao = pp.filter((p) => p.resposta === true), nao = pp.filter((p) => p.resposta === false), sem = pp.length - vao.length - nao.length;
    const abertasVao = abertas.filter((c) => c.vai).length;
    $('#cntConv').textContent = pp.length || '';
    $('#cvStats').innerHTML = [
      [pp.length, 'convidados na lista', `${pl(princ.length, 'grupo', 'grupos')} · ${pl(pp.filter((p) => p.crianca).length, 'criança', 'crianças')}`],
      [vao.length, 'confirmados', vao.filter((p) => p.crianca).length ? pl(vao.filter((p) => p.crianca).length, 'criança', 'crianças') : ''],
      [nao.length, 'não vão', ''],
      [sem, 'falta responder', ''],
      [princ.filter((g) => g.convidado_em).length + '/' + princ.length, 'convites enviados', ''],
    ].map(([n, t, s]) => `<div class="stat"><b>${n}</b><span>${t}</span>${s ? `<small class="muted">${s}</small>` : ''}</div>`).join('')
      + (abertasVao ? `<div class="stat"><b>${abertasVao}</b><span>pelo formulário aberto</span><small class="muted">fora dos grupos</small></div>` : '');

    // avisos: lembretes do dia e vagas abertas
    const avisos = [];
    (Plano.dados.lembretes || []).filter((l) => !l.feito && l.data && l.data <= hoje()).forEach((l) => {
      const alvo = publicoDe(l.publico);
      avisos.push(`<div class="aviso aviso-lembrete">⏰ <b>Lembrete${l.data < hoje() ? ' atrasado' : ' de hoje'}:</b> ${esc(l.titulo || 'Lembrete')} · ${pl(alvo.length, 'grupo', 'grupos')}
        <span class="aviso-acoes"><button class="btn btn-sm" data-lembrete-enviar="${l.id}">Enviar agora</button><button class="link" data-lembrete-feito="${l.id}">Marcar como feito</button></span></div>`);
    });
    const pessoasReserva = pessoas.filter((p) => reserva.some((g) => g.id === p.grupo_id)).length;
    if (nao.length && reserva.length) avisos.push(`<div class="aviso aviso-vagas">🪑 <b>${pl(nao.length, 'vaga abriu', 'vagas abriram')}</b> (${pl(nao.length, 'pessoa não vai', 'pessoas não vão')}). Na lista de reserva: ${pl(reserva.length, 'grupo', 'grupos')}, ${pl(pessoasReserva, 'pessoa', 'pessoas')}.
      <span class="aviso-acoes"><button class="btn btn-sm btn-line" data-ver-reserva>Ver lista de reserva</button></span></div>`);
    $('#cvAvisos').innerHTML = avisos.join('');

    // lista de grupos
    const b = K.slugDe(filtro.busca);
    const lista = grupos.filter((g) => g.lista === filtro.lista).filter((g) => {
      const s = statusDe(g);
      if (filtro.status === 'sem' && !s.sem) return false;
      if (filtro.status === 'vao' && !s.vao) return false;
      if (filtro.status === 'nao' && !s.nao) return false;
      if (filtro.status === 'naoconvidado' && g.convidado_em) return false;
      return !b || K.slugDe(g.nome).includes(b) || pessoasDe(g).some((p) => K.slugDe(p.nome).includes(b));
    });
    $('#cvGrupos').innerHTML = lista.map((g) => {
      const s = statusDe(g), ps = pessoasDe(g);
      return `<article class="grupo" data-g="${g.id}">
        <div class="grupo-cab">
          <div><b class="grupo-nome">${esc(g.nome)}</b>
            <span class="muted grupo-info">${pl(s.total, 'pessoa', 'pessoas')}${g.telefone ? ` · 📱 ${esc(g.telefone)}` : ''}${g.convidado_em ? ` · convite enviado ${new Date(g.convidado_em).toLocaleDateString('pt-BR')}` : ' · <span class="txt-alerta">convite não enviado</span>'}</span></div>
          <div class="grupo-status">${s.vao ? `<span class="pill sim">${s.vao} ${s.vao === 1 ? 'vai' : 'vão'}</span>` : ''}${s.nao ? `<span class="pill nao">${s.nao} não</span>` : ''}${s.sem ? `<span class="pill pendente">${s.sem} sem resposta</span>` : ''}</div>
        </div>
        <div class="pessoas">${ps.map((p) => `<span class="pessoa ${p.resposta === true ? 'vai' : p.resposta === false ? 'nao' : ''}">${p.resposta === true ? '✓' : p.resposta === false ? '✕' : '•'} ${esc(p.nome)}${p.crianca ? ' <small>criança</small>' : ''}</span>`).join('') || '<span class="muted">Nenhuma pessoa no grupo.</span>'}</div>
        ${g.mensagem ? `<p class="grupo-msg">💬 “${esc(g.mensagem)}”</p>` : ''}
        <div class="grupo-acoes">
          <button class="btn btn-sm" data-zap="${g.id}">📲 WhatsApp</button>
          <button class="btn btn-line btn-sm" data-link="${g.id}">Copiar link</button>
          <button class="btn btn-line btn-sm" data-editar="${g.id}">Editar</button>
          ${g.lista === 'reserva' ? `<button class="btn btn-line btn-sm" data-mover="${g.id}" data-para="principal">Promover para a lista principal</button>`
            : `<button class="btn btn-line btn-sm" data-mover="${g.id}" data-para="reserva">Mover para reserva</button>`}
          <button class="icone" data-apagar="${g.id}" title="Apagar grupo">✕</button>
        </div></article>`;
    }).join('') || `<div class="vazio">${grupos.some((g) => g.lista === filtro.lista)
      ? 'Nenhum grupo com esse filtro.'
      : filtro.lista === 'reserva' ? 'Nenhum grupo na lista de reserva. Coloque aqui quem vocês convidariam se abrir uma vaga.'
        : 'Nenhum convidado ainda. Crie um grupo (ex.: “Cristina e Família”) ou importe a planilha que vocês já têm.'}</div>`;

    // respostas do formulário aberto (sem link de convite)
    $('#cvAbertas').innerHTML = abertas.length ? `<h3 class="sub-titulo">Respostas pelo formulário aberto do site <small class="muted">(de quem respondeu sem o link do convite)</small></h3>
      <div class="tabela-wrap"><table class="tabela"><thead><tr><th>Nome</th><th>Resposta</th><th>Telefone</th><th>Mensagem</th><th>Data</th><th></th></tr></thead><tbody>
      ${abertas.map((c) => `<tr><td><b>${esc(c.nome)}</b></td><td><span class="pill ${c.vai ? 'sim' : 'nao'}">${c.vai ? 'Vai' : 'Não vai'}</span></td><td>${esc(c.telefone || '')}</td>
        <td class="msg">${esc(c.mensagem || '')}</td><td>${new Date(c.criado_em).toLocaleDateString('pt-BR')}</td>
        <td><button class="icone" data-apagar-aberta="${c.id}" title="Apagar">✕</button></td></tr>`).join('')}</tbody></table></div>` : '';
  }

  function publicoDe(publico) {
    const princ = grupos.filter((g) => g.lista === 'principal');
    if (publico === 'todos') return princ;
    if (publico === 'confirmados') return princ.filter((g) => statusDe(g).vao);
    if (publico === 'naoconvidados') return princ.filter((g) => !g.convidado_em);
    return princ.filter((g) => statusDe(g).sem);      // padrão: quem ainda não respondeu
  }

  // ---------- filtros ----------
  $('#cvLista').onclick = (ev) => { const b = ev.target.closest('[data-lista]'); if (!b) return; filtro.lista = b.dataset.lista; $$('#cvLista button').forEach((x) => x.classList.toggle('ativa', x === b)); desenhar(); };
  $('#cvBusca').oninput = (ev) => { filtro.busca = ev.target.value; desenhar(); };
  $('#cvStatus').onchange = (ev) => { filtro.status = ev.target.value; desenhar(); };

  // ---------- ações ----------
  raiz.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button'); if (!b || dlg.contains(b)) return;
    const g = (id) => grupos.find((x) => x.id === id);
    if (b.dataset.acao === 'novo') return editar(null);
    if (b.dataset.acao === 'importar') return importar();
    if (b.dataset.acao === 'enviar') return escolherEnvio();
    if (b.dataset.acao === 'lembretes') return lembretes();
    if (b.dataset.acao === 'exportar') return exportar();
    if (b.dataset.editar) return editar(g(b.dataset.editar));
    if (b.dataset.zap) return fila([g(b.dataset.zap)], Plano.dados.convite.mensagem || MSG_CONVITE, { marcarConvite: true });
    if (b.dataset.link) { try { await navigator.clipboard.writeText(linkDe(g(b.dataset.link))); P.toast('Link do convite copiado'); } catch { prompt('Copie o link:', linkDe(g(b.dataset.link))); } return; }
    if (b.dataset.mover) {
      const { error } = await P.sb.from('grupos').update({ lista: b.dataset.para }).eq('id', b.dataset.mover);
      if (error) return P.toast('Não deu para mover.', true);
      g(b.dataset.mover).lista = b.dataset.para; desenhar();
      P.toast(b.dataset.para === 'principal' ? 'Grupo promovido para a lista principal. Que tal já enviar o convite?' : 'Grupo movido para a lista de reserva.');
      return;
    }
    if (b.dataset.apagar) {
      const x = g(b.dataset.apagar);
      if (!confirm(`Apagar “${x.nome}” e as ${pessoasDe(x).length} pessoa(s) do grupo? As respostas também somem.`)) return;
      const { error } = await P.sb.from('grupos').delete().eq('id', x.id);
      if (error) return P.toast('Não deu para apagar.', true);
      grupos = grupos.filter((y) => y.id !== x.id); pessoas = pessoas.filter((p) => p.grupo_id !== x.id); desenhar(); return;
    }
    if (b.dataset.apagarAberta) {
      if (!confirm('Apagar esta resposta? Não dá para desfazer.')) return;
      const { error } = await P.sb.from('confirmacoes').delete().eq('id', +b.dataset.apagarAberta);
      if (error) return P.toast('Não deu para apagar.', true);
      abertas = abertas.filter((c) => c.id !== +b.dataset.apagarAberta); desenhar(); return;
    }
    if (b.dataset.verReserva != null) { $('#cvLista [data-lista="reserva"]').click(); return; }
    if (b.dataset.lembreteEnviar) {
      const l = Plano.dados.lembretes.find((x) => x.id === b.dataset.lembreteEnviar);
      return fila(publicoDe(l.publico), l.mensagem || MSG_LEMBRETE, { aoTerminar: () => { l.feito = true; Plano.mudou(); desenhar(); } });
    }
    if (b.dataset.lembreteFeito) { Plano.dados.lembretes.find((x) => x.id === b.dataset.lembreteFeito).feito = true; Plano.mudou(); desenhar(); }
  });

  // ---------- criar / editar grupo ----------
  function editar(g) {
    const membros = g ? pessoasDe(g).map((p) => Object.assign({}, p)) : [{ nome: '', crianca: false, resposta: null }];
    const linhaMembro = (m, i) => `<div class="membro" data-i="${i}">
      <input data-m="nome" value="${esc(m.nome)}" placeholder="Nome da pessoa" maxlength="120">
      <label class="ck"><input type="checkbox" data-m="crianca" ${m.crianca ? 'checked' : ''}> criança</label>
      <select data-m="resposta"><option value="" ${m.resposta == null ? 'selected' : ''}>Sem resposta</option><option value="sim" ${m.resposta === true ? 'selected' : ''}>Vai</option><option value="nao" ${m.resposta === false ? 'selected' : ''}>Não vai</option></select>
      <button type="button" class="icone" data-tirar-membro="${i}" title="Tirar">✕</button></div>`;
    const campos = {};   // guarda o que já foi digitado quando a lista de pessoas é redesenhada
    const salvarCampos = () => { const f = $('#fGrupo'); ['nome', 'telefone', 'email', 'lista', 'observacao'].forEach((k) => { campos[k] = f[k].value; }); };
    const desenharDlg = () => {
      dlg.innerHTML = `<form method="dialog" class="dlg-form" id="fGrupo">
        <h3>${g ? 'Editar grupo' : 'Novo grupo de convidados'}</h3>
        <label>Nome do grupo<input name="nome" required maxlength="120" value="${esc(g ? g.nome : '')}" placeholder="Cristina e Família"></label>
        <div class="dupla"><label>WhatsApp<input name="telefone" maxlength="30" value="${esc(g ? g.telefone || '' : '')}" placeholder="31 99999-0000"></label>
          <label>E-mail (opcional)<input name="email" type="email" maxlength="200" value="${esc(g ? g.email || '' : '')}"></label></div>
        <label>Lista<select name="lista"><option value="principal" ${!g || g.lista === 'principal' ? 'selected' : ''}>Principal</option><option value="reserva" ${g && g.lista === 'reserva' ? 'selected' : ''}>Reserva (suplentes)</option></select></label>
        <div><div class="lista-titulo">Pessoas do grupo (${membros.length})<button type="button" class="btn btn-line btn-sm" data-add-membro>+ Pessoa</button></div>
          <div class="membros">${membros.map(linhaMembro).join('')}</div>
          <small class="dica">Cada pessoa confirma separado pelo link do grupo. Vocês também podem marcar a resposta aqui (ex.: confirmou por telefone).</small></div>
        <label>Observação (opcional)<textarea name="observacao" rows="2" maxlength="1000">${esc(g ? g.observacao || '' : '')}</textarea></label>
        <p class="erro" hidden></p>
        <div class="dlg-acoes"><button type="button" class="btn btn-line" data-cancelar>Cancelar</button><button class="btn" type="submit">Salvar</button></div>
      </form>`;
      const f = $('#fGrupo');
      f.oninput = (ev) => { const row = ev.target.closest('.membro'); if (!row) return; const m = membros[+row.dataset.i], k = ev.target.dataset.m;
        m[k] = k === 'crianca' ? ev.target.checked : k === 'resposta' ? (ev.target.value === '' ? null : ev.target.value === 'sim') : ev.target.value; };
      f.onclick = (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.addMembro != null) { ev.preventDefault(); membros.push({ nome: '', crianca: false, resposta: null }); salvarCampos(); desenharDlg(); $$('.membro input[data-m="nome"]', dlg).pop().focus(); }
        if (b.dataset.tirarMembro != null) { ev.preventDefault(); membros.splice(+b.dataset.tirarMembro, 1); salvarCampos(); desenharDlg(); }
        if (b.dataset.cancelar != null) { ev.preventDefault(); fecharDlg(); }
      };
      f.onsubmit = async (ev) => {
        ev.preventDefault();
        const erro = $('.erro', f), lista = membros.filter((m) => m.nome.trim());
        if (!lista.length) { erro.textContent = 'Coloque pelo menos uma pessoa no grupo.'; erro.hidden = false; return; }
        const reg = { nome: f.nome.value.trim(), telefone: f.telefone.value.trim() || null, email: f.email.value.trim() || null, lista: f.lista.value, observacao: f.observacao.value.trim() || null };
        $('button[type=submit]', f).disabled = true;
        const ok = await salvarGrupo(g, reg, lista);
        if (!ok) { $('button[type=submit]', f).disabled = false; erro.textContent = 'Não deu para salvar. Tente de novo.'; erro.hidden = false; return; }
        fecharDlg(); desenhar(); P.toast(g ? 'Grupo atualizado' : 'Grupo criado');
      };
      if (Object.keys(campos).length) Object.entries(campos).forEach(([k, v]) => { f[k].value = v; });
    };
    desenharDlg(); dlg.showModal(); $('[name=nome]', dlg).focus();
  }

  async function salvarGrupo(g, reg, membros) {
    let grupo = g;
    if (g) {
      const { error } = await P.sb.from('grupos').update(reg).eq('id', g.id);
      if (error) return false;
      Object.assign(g, reg);
    } else {
      const { data, error } = await P.sb.from('grupos').insert(Object.assign({ site_id: P.site.id }, reg)).select('*').single();
      if (error) return false;
      grupo = data; grupos.push(data);
    }
    const atuais = pessoasDe(grupo), manter = membros.filter((m) => m.id).map((m) => m.id);
    const sair = atuais.filter((p) => !manter.includes(p.id)).map((p) => p.id);
    for (const id of sair) { const { error } = await P.sb.from('pessoas').delete().eq('id', id); if (error) return false; }
    pessoas = pessoas.filter((p) => !sair.includes(p.id));
    for (const [i, m] of membros.entries()) {
      const dadosP = { nome: m.nome.trim(), crianca: !!m.crianca, resposta: m.resposta, ordem: i };
      if (m.id) {
        const antes = pessoas.find((p) => p.id === m.id);
        if (antes.resposta !== m.resposta) dadosP.respondido_em = m.resposta == null ? null : new Date().toISOString();
        const { error } = await P.sb.from('pessoas').update(dadosP).eq('id', m.id); if (error) return false;
        Object.assign(antes, dadosP);
      } else {
        const { data, error } = await P.sb.from('pessoas').insert(Object.assign({ grupo_id: grupo.id, site_id: P.site.id }, dadosP)).select('*').single();
        if (error) return false; pessoas.push(data);
      }
    }
    return true;
  }

  async function salvarMesa(pessoaId, mesa) {
    const { error } = await P.sb.from('pessoas').update({ mesa: mesa || null }).eq('id', pessoaId);
    if (error) { P.toast('Não deu para salvar a mesa.', true); return false; }
    const p = pessoas.find((x) => x.id === pessoaId); if (p) p.mesa = mesa || null;
    return true;
  }

  // ---------- envio pelo WhatsApp (fila, um a um) ----------
  function escolherEnvio() {
    const princ = grupos.filter((g) => g.lista === 'principal');
    if (!princ.length) return P.toast('Cadastre os convidados antes de enviar os convites.', true);
    const n = (p) => publicoDe(p).length;
    dlg.innerHTML = `<form class="dlg-form" id="fEnvio">
      <h3>Enviar convites pelo WhatsApp</h3>
      <label>Para quem?<select name="publico">
        <option value="naoconvidados">Quem ainda não recebeu o convite (${n('naoconvidados')})</option>
        <option value="sem">Quem ainda não respondeu (${n('sem')})</option>
        <option value="todos">Todos da lista principal (${n('todos')})</option></select></label>
      <label>Mensagem<textarea name="msg" rows="8">${esc(Plano.dados.convite.mensagem || MSG_CONVITE)}</textarea>
        <small class="dica">Use {grupo}, {noiva}, {noivo}, {data} e {link}: são trocados pelos dados de cada grupo. O {link} é o convite pessoal do grupo.</small></label>
      <div class="dlg-acoes"><button type="button" class="link" data-padrao>Voltar ao texto padrão</button><span style="flex:1"></span>
        <button type="button" class="btn btn-line" data-cancelar>Cancelar</button><button class="btn" type="submit">Começar envio</button></div></form>`;
    const f = $('#fEnvio');
    f.onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.cancelar != null) fecharDlg(); if (b.dataset.padrao != null) f.msg.value = MSG_CONVITE; };
    f.onsubmit = (ev) => {
      ev.preventDefault();
      Plano.dados.convite.mensagem = f.msg.value === MSG_CONVITE ? '' : f.msg.value; Plano.mudou();
      const alvo = publicoDe(f.publico.value);
      if (!alvo.length) return P.toast('Ninguém nesse grupo de envio.', true);
      fila(alvo, f.msg.value, { marcarConvite: true });
    };
    dlg.showModal();
  }

  // Mostra um grupo por vez: um clique abre o WhatsApp com a mensagem pronta (o navegador só permite abrir uma janela por clique).
  function fila(lista, msg, opc = {}) {
    let i = 0, enviados = 0;
    const passo = () => {
      if (i >= lista.length) {
        dlg.innerHTML = `<div class="dlg-form"><h3>Pronto! 🎉</h3><p>${pl(enviados, 'mensagem aberta', 'mensagens abertas')} no WhatsApp de ${pl(lista.length, 'grupo', 'grupos')}.</p>
          <div class="dlg-acoes"><button class="btn" data-fechar>Fechar</button></div></div>`;
        $('[data-fechar]', dlg).onclick = fecharDlg;
        if (opc.aoTerminar) opc.aoTerminar();
        desenhar(); return;
      }
      const g = lista[i], texto = preencher(msg, g), num = zapDe(g.telefone);
      dlg.innerHTML = `<div class="dlg-form">
        <div class="fila-topo"><span class="muted">${i + 1} de ${lista.length}</span><div class="fila-barra"><i style="width:${(i / lista.length) * 100}%"></i></div></div>
        <h3>${esc(g.nome)}</h3>
        <p class="muted">${num ? '📱 ' + esc(g.telefone) : 'Sem telefone: o WhatsApp vai pedir para escolher o contato.'}</p>
        <pre class="fila-msg">${esc(texto)}</pre>
        <div class="dlg-acoes"><button class="link" data-parar>Parar</button><span style="flex:1"></span>
          <button class="btn btn-line" data-pular>Pular</button><button class="btn" data-abrir>Abrir WhatsApp ${i + 1 < lista.length ? 'e ir para o próximo' : ''}</button></div></div>`;
      $('[data-parar]', dlg).onclick = () => { fecharDlg(); desenhar(); };
      $('[data-pular]', dlg).onclick = () => { i++; passo(); };
      $('[data-abrir]', dlg).onclick = async () => {
        window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
        enviados++;
        if (opc.marcarConvite && !g.convidado_em) {
          const quando = new Date().toISOString();
          const { error } = await P.sb.from('grupos').update({ convidado_em: quando }).eq('id', g.id);
          if (!error) g.convidado_em = quando;
        }
        i++; passo();
      };
    };
    passo(); if (!dlg.open) dlg.showModal();
  }

  // ---------- lembretes agendados ----------
  function lembretes() {
    const L = Plano.dados.lembretes;
    const nomes = { sem: 'quem não respondeu', confirmados: 'quem confirmou', todos: 'todos', naoconvidados: 'quem não recebeu o convite' };
    const desenharL = () => {
      dlg.innerHTML = `<div class="dlg-form">
        <h3>Lembretes agendados</h3>
        <p class="muted">No dia marcado, o painel avisa aqui na aba Convidados e já separa os grupos certos para vocês enviarem pelo WhatsApp. Os lembretes também aparecem no calendário da aba Festa.</p>
        <div class="lembretes">${L.slice().sort((a, b) => (a.data || '').localeCompare(b.data || '')).map((l) => `<div class="lembrete ${l.feito ? 'feito' : ''}">
          <div><b>${l.data ? new Date(l.data + 'T12:00').toLocaleDateString('pt-BR') : 'sem data'}</b> · ${esc(l.titulo || 'Lembrete')} <span class="muted">· para ${nomes[l.publico] || nomes.sem}</span>${l.feito ? ' <span class="pill sim">feito</span>' : ''}</div>
          <button class="icone" data-tirar-lembrete="${l.id}" title="Apagar">✕</button></div>`).join('') || '<div class="vazio">Nenhum lembrete ainda.</div>'}</div>
        <form class="dlg-form novo-lembrete" id="fLembrete">
          <h4>Novo lembrete</h4>
          <div class="dupla"><label>Data<input type="date" name="data" required min="${hoje()}"></label>
            <label>Para quem<select name="publico"><option value="sem">Quem ainda não respondeu</option><option value="confirmados">Quem confirmou (ex.: lembrar a data)</option><option value="todos">Todos da lista principal</option></select></label></div>
          <label>Título<input name="titulo" maxlength="80" placeholder="Último aviso para confirmar"></label>
          <label>Mensagem<textarea name="mensagem" rows="4">${esc(MSG_LEMBRETE)}</textarea><small class="dica">Use {grupo}, {noiva}, {noivo}, {data} e {link}.</small></label>
          <div class="dlg-acoes"><button type="button" class="btn btn-line" data-fechar>Fechar</button><button class="btn" type="submit">Agendar lembrete</button></div>
        </form></div>`;
      $('[data-fechar]', dlg).onclick = () => { fecharDlg(); desenhar(); };
      $$('[data-tirar-lembrete]', dlg).forEach((b) => (b.onclick = () => { L.splice(L.findIndex((x) => x.id === b.dataset.tirarLembrete), 1); Plano.mudou(); desenharL(); }));
      $('#fLembrete').onsubmit = (ev) => {
        ev.preventDefault(); const f = ev.target;
        L.push({ id: Plano.id(), data: f.data.value, publico: f.publico.value, titulo: f.titulo.value.trim() || 'Lembrete de confirmação', mensagem: f.mensagem.value, feito: false });
        Plano.mudou(); P.toast('Lembrete agendado'); desenharL();
      };
    };
    desenharL(); dlg.showModal();
  }

  // ---------- importar Excel / CSV ----------
  function carregarSheetJS() {
    if (window.XLSX) return Promise.resolve();
    return new Promise((ok, falha) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = ok; s.onerror = falha; document.head.append(s); });
  }
  const COLUNAS = {
    grupo: { nome: 'Grupo / família', re: /grupo|famil|convite|mesa de/ },
    nome: { nome: 'Nome da pessoa', re: /^nome|convidad|^pessoa$/ },
    membros: { nome: 'Outras pessoas do grupo', re: /membros|acompanhant|pessoas|integrantes/ },
    telefone: { nome: 'Telefone / WhatsApp', re: /telefone|whats|celular|fone|contato/ },
    email: { nome: 'E-mail', re: /e-?mail/ },
    crianca: { nome: 'Criança', re: /crian|infantil|idade/ },
    lista: { nome: 'Lista (principal/reserva)', re: /^lista|reserva|suplente/ },
  };
  async function importar() {
    dlg.innerHTML = `<div class="dlg-form"><h3>Importar convidados</h3>
      <p class="muted">Envie a planilha que vocês já têm (Excel .xlsx/.xls ou CSV). Na próxima tela vocês conferem as colunas e veem uma prévia antes de importar.</p>
      <ul class="dica-lista"><li>Uma linha por <b>pessoa</b>, com uma coluna de <b>grupo/família</b> para juntar quem é do mesmo convite; ou</li>
        <li>uma linha por <b>convite</b>, com o nome do grupo e uma coluna com <b>as outras pessoas</b> separadas por vírgula.</li></ul>
      <label class="btn soltar">Escolher planilha<input type="file" accept=".xlsx,.xls,.csv,.ods" hidden id="fArquivo"></label>
      <div class="dlg-acoes"><button class="link" data-modelo>Baixar planilha modelo</button><span style="flex:1"></span><button class="btn btn-line" data-fechar>Cancelar</button></div></div>`;
    dlg.showModal();
    $('[data-fechar]', dlg).onclick = fecharDlg;
    $('[data-modelo]', dlg).onclick = async () => {
      try { await carregarSheetJS(); } catch { return P.toast('Não deu para carregar o leitor de planilhas.', true); }
      const ws = window.XLSX.utils.aoa_to_sheet([['Grupo', 'Nome', 'Criança', 'Telefone', 'Lista'],
        ['Cristina e Família', 'Cristina Souza', 'não', '31 99999-0001', 'principal'], ['Cristina e Família', 'Marcos Souza', 'não', '', 'principal'],
        ['Cristina e Família', 'Lia Souza', 'sim', '', 'principal'], ['Tio Jorge', 'Jorge Lima', 'não', '31 98888-0002', 'principal'], ['Amigos do trabalho', 'Paula Reis', 'não', '31 97777-0003', 'reserva']]);
      const wb = window.XLSX.utils.book_new(); window.XLSX.utils.book_append_sheet(wb, ws, 'Convidados'); window.XLSX.writeFile(wb, 'modelo-convidados.xlsx');
    };
    $('#fArquivo').onchange = async (ev) => {
      const arq = ev.target.files[0]; if (!arq) return;
      try { await carregarSheetJS(); } catch { return P.toast('Não deu para carregar o leitor de planilhas. Confira a internet.', true); }
      let linhas;
      try {
        const bytes = new Uint8Array(await arq.arrayBuffer());
        let wb;
        if (/\.csv$/i.test(arq.name) || /csv|text\/plain/i.test(arq.type)) {
          // CSV: UTF-8 ou, se não for, Windows-1252 (o "CSV" que o Excel em português costuma salvar)
          let texto;
          try { texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { texto = new TextDecoder('windows-1252').decode(bytes); }
          wb = window.XLSX.read(texto.replace(/^﻿/, ''), { type: 'string' });
        } else wb = window.XLSX.read(bytes, { type: 'array' });
        linhas = window.XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false });
      } catch { return P.toast('Não deu para ler essa planilha.', true); }
      linhas = linhas.filter((l) => l.some((c) => String(c).trim()));
      if (linhas.length < 2) return P.toast('A planilha parece vazia (precisa de cabeçalho e pelo menos uma linha).', true);
      mapear(linhas[0].map((c) => String(c).trim()), linhas.slice(1));
    };
  }
  function mapear(cab, linhas) {
    const norm = (s) => K.slugDe(s).replace(/-/g, ' ');
    const mapa = {};
    Object.entries(COLUNAS).forEach(([k, c]) => { const i = cab.findIndex((h, j) => c.re.test(norm(h)) && !Object.values(mapa).includes(j)); mapa[k] = i; });
    if (mapa.nome < 0 && mapa.grupo < 0) mapa.nome = 0;
    const opcoes = (sel) => `<option value="-1">— não usar —</option>` + cab.map((h, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(h || 'Coluna ' + (i + 1))}</option>`).join('');
    const desenharM = () => {
      const res = montar(linhas, mapa);
      dlg.innerHTML = `<div class="dlg-form dlg-largo"><h3>Conferir colunas</h3>
        <div class="mapa">${Object.entries(COLUNAS).map(([k, c]) => `<label>${c.nome}<select data-col="${k}">${opcoes(mapa[k])}</select></label>`).join('')}</div>
        <p><b>${pl(res.grupos.length, 'grupo', 'grupos')}</b> com <b>${pl(res.total, 'pessoa', 'pessoas')}</b> ${res.grupos.length === 1 ? 'será criado' : 'serão criados'}${res.reserva ? `, ${res.reserva} na lista de reserva` : ''}.${res.ignoradas ? ` <span class="muted">${res.ignoradas} linha(s) sem nome foram ignoradas.</span>` : ''}</p>
        <div class="tabela-wrap previa-import"><table class="tabela"><thead><tr><th>Grupo</th><th>Pessoas</th><th>Telefone</th><th>Lista</th></tr></thead><tbody>
          ${res.grupos.slice(0, 8).map((g) => `<tr><td><b>${esc(g.nome)}</b></td><td>${g.pessoas.map((p) => esc(p.nome) + (p.crianca ? ' <small>(criança)</small>' : '')).join(', ')}</td><td>${esc(g.telefone || '')}</td><td>${g.lista}</td></tr>`).join('')}
          ${res.grupos.length > 8 ? `<tr><td colspan="4" class="muted">… e mais ${res.grupos.length - 8} grupos</td></tr>` : ''}</tbody></table></div>
        <p class="erro" hidden></p>
        <div class="dlg-acoes"><button class="btn btn-line" data-fechar>Cancelar</button><button class="btn" data-importar ${res.grupos.length ? '' : 'disabled'}>Importar ${pl(res.grupos.length, 'grupo', 'grupos')}</button></div></div>`;
      $$('[data-col]', dlg).forEach((s) => (s.onchange = () => { mapa[s.dataset.col] = +s.value; desenharM(); }));
      $('[data-fechar]', dlg).onclick = fecharDlg;
      $('[data-importar]', dlg).onclick = async (ev) => {
        ev.target.disabled = true; ev.target.textContent = 'Importando…';
        const ok = await gravarImportacao(res.grupos);
        if (!ok) { const e = $('.erro', dlg); e.textContent = 'A importação parou no meio. Os grupos já criados continuam na lista; confira e tente de novo com o resto.'; e.hidden = false; ev.target.disabled = false; ev.target.textContent = 'Tentar de novo'; desenhar(); return; }
        fecharDlg(); desenhar(); P.toast(`${pl(res.grupos.length, 'grupo importado', 'grupos importados')} com ${pl(res.total, 'pessoa', 'pessoas')}!`);
      };
    };
    desenharM();
  }
  function montar(linhas, m) {
    const val = (l, k) => (m[k] >= 0 ? String(l[m[k]] == null ? '' : l[m[k]]).trim() : '');
    const sim = (s) => /^(s|sim|x|yes|y|1|true|verdadeiro|crian[cç]a)$/i.test(s);
    const porNome = new Map(); let ignoradas = 0;
    linhas.forEach((l) => {
      const nome = val(l, 'nome'), grupo = val(l, 'grupo') || nome;
      if (!grupo) { ignoradas++; return; }
      const chave = K.slugDe(grupo);
      if (!porNome.has(chave)) porNome.set(chave, { nome: grupo, telefone: '', email: '', lista: 'principal', pessoas: [] });
      const g = porNome.get(chave);
      g.telefone = g.telefone || val(l, 'telefone'); g.email = g.email || val(l, 'email');
      if (/reserva|suplente/i.test(val(l, 'lista'))) g.lista = 'reserva';
      const crianca = sim(val(l, 'crianca'));
      if (nome) g.pessoas.push({ nome, crianca });
      val(l, 'membros').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean).forEach((n) => g.pessoas.push({ nome: n.replace(/\s*\((crian[cç]a)\)\s*$/i, ''), crianca: /crian[cç]a/i.test(n) }));
      if (!g.pessoas.length && !nome) g.pessoas.push({ nome: grupo, crianca: false });
    });
    const grupos = [...porNome.values()];
    return { grupos, total: grupos.reduce((s, g) => s + g.pessoas.length, 0), reserva: grupos.filter((g) => g.lista === 'reserva').length, ignoradas };
  }
  async function gravarImportacao(lista) {
    for (let i = 0; i < lista.length; i += 50) {
      const lote = lista.slice(i, i + 50);
      const { data, error } = await P.sb.from('grupos').insert(lote.map((g) => ({ site_id: P.site.id, nome: g.nome.slice(0, 120), telefone: g.telefone.slice(0, 30) || null, email: g.email.slice(0, 200) || null, lista: g.lista }))).select('*');
      if (error || !data) return false;
      grupos.push(...data);
      const novas = [];
      data.forEach((gr, j) => lote[j].pessoas.forEach((p, k) => novas.push({ grupo_id: gr.id, site_id: P.site.id, nome: p.nome.slice(0, 120), crianca: p.crianca, ordem: k })));
      if (novas.length) {
        const r = await P.sb.from('pessoas').insert(novas).select('*');
        if (r.error) return false;
        pessoas.push(...(r.data || []));
      }
    }
    return true;
  }

  // ---------- exportar ----------
  function exportar() {
    const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const mesas = Object.fromEntries((Plano.dados.mesas.lista || []).map((m) => [m.id, m.nome]));
    const linhas = [['Grupo', 'Nome', 'Criança', 'Resposta', 'Mesa', 'Telefone', 'Lista', 'Convite enviado', 'Link do convite']];
    grupos.forEach((g) => pessoasDe(g).forEach((p) => linhas.push([g.nome, p.nome, p.crianca ? 'sim' : 'não', p.resposta === true ? 'Vai' : p.resposta === false ? 'Não vai' : 'Sem resposta',
      mesas[p.mesa] || '', g.telefone, g.lista, g.convidado_em ? new Date(g.convidado_em).toLocaleDateString('pt-BR') : '', linkDe(g)])));
    abertas.forEach((c) => linhas.push(['(formulário aberto)', c.nome, '', c.vai ? 'Vai' : 'Não vai', '', c.telefone, 'principal', '', '']));
    const csv = '﻿' + linhas.map((l) => l.map(q).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `convidados-${P.slug}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  window.PainelAbas = window.PainelAbas || {};
  window.PainelAbas.convidados = () => carregar();
  document.addEventListener('painel:pronto', () => carregar());
})();
