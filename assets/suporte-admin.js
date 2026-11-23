// Página de atendimento da equipe: conversas dos casais (suporte_mensagens) e contatos deixados na página inicial.
// Só abre para contas cadastradas na tabela "admins" (cadastro feito no SQL Editor do Supabase).
(function () {
  'use strict';
  const K = window.Casamento, { esc } = K;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const sb = K.cliente();
  let msgs = [], contatos = [], atual = null, timer = null;

  function toast(t, erro) { const el = $('#toast'); el.textContent = t; el.classList.toggle('erro', !!erro); el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2500); }
  function mostrar(id) { ['telaEntrar', 'telaSemAcesso', 'telaAtend'].forEach((t) => ($('#' + t).hidden = t !== id)); }
  $$('[data-sair]').forEach((b) => (b.onclick = async () => { await sb.auth.signOut(); location.reload(); }));

  async function iniciar() {
    if (!sb) { document.body.innerHTML = '<p style="padding:24px">Banco de dados não configurado (assets/config.js).</p>'; return; }
    const { data } = await sb.auth.getSession();
    if (!data.session) { mostrar('telaEntrar'); return; }
    const { data: admin } = await sb.rpc('e_admin');
    if (!admin) { mostrar('telaSemAcesso'); return; }
    mostrar('telaAtend'); await carregar(); clearInterval(timer); timer = setInterval(carregar, 20000);
  }
  $('#fEntrar').onsubmit = async (ev) => {
    ev.preventDefault(); const f = ev.target;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
    if (error) { const e = $('.erro', f); e.textContent = 'E-mail ou senha incorretos.'; e.hidden = false; return; }
    iniciar();
  };

  async function carregar() {
    const [m, c] = await Promise.all([
      sb.from('suporte_mensagens').select('*').order('criado_em', { ascending: true }),
      sb.from('contatos').select('*').order('criado_em', { ascending: false }),
    ]);
    if (m.error || c.error) return toast('Não deu para carregar.', true);
    msgs = m.data || []; contatos = c.data || [];
    desenharLista(); desenharContatos(); if (atual) desenharThread();
  }
  function conversas() {
    const mapa = new Map();
    msgs.forEach((x) => { const c = mapa.get(x.conversa) || { id: x.conversa, email: '', ultima: null, naoLidas: 0 }; if (x.email) c.email = x.email; c.ultima = x; if (x.autor === 'cliente' && !x.lida) c.naoLidas++; mapa.set(x.conversa, c); });
    return [...mapa.values()].sort((a, b) => b.ultima.criado_em.localeCompare(a.ultima.criado_em));
  }
  function desenharLista() {
    const cs = conversas();
    $('#cntChats').textContent = cs.filter((c) => c.naoLidas).length || '';
    $('#listaConv').innerHTML = cs.map((c) => `<button class="conv ${atual === c.id ? 'ativa' : ''}" data-conv="${c.id}"><b>${esc(c.email || 'Casal sem e-mail')}${c.naoLidas ? ` <span class="contador alerta">${c.naoLidas}</span>` : ''}</b>
      <span>${c.ultima.autor === 'suporte' ? 'Você: ' : ''}${esc(c.ultima.texto)}</span></button>`).join('') || '<div class="vazio" style="margin:12px">Nenhuma conversa ainda.</div>';
  }
  async function desenharThread() {
    const lista = msgs.filter((x) => x.conversa === atual), c = conversas().find((x) => x.id === atual);
    $('#thread').innerHTML = `<div><b>${esc(c ? c.email : '')}</b></div>
      <div class="chat-msgs" id="tMsgs">${lista.map((m) => `<div class="msg-b ${m.autor === 'suporte' ? 'cliente' : 'suporte'}">${esc(m.texto)}<small>${m.autor === 'suporte' ? 'Você' : 'Casal'} · ${new Date(m.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></div>`).join('')}</div>
      <form class="chat-form" id="fResp"><textarea name="texto" rows="2" maxlength="4000" placeholder="Responder… (Enter envia)" required></textarea><button class="btn" type="submit">Responder</button></form>`;
    const box = $('#tMsgs'); box.scrollTop = box.scrollHeight;
    const f = $('#fResp');
    f.texto.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); f.requestSubmit(); } });
    f.onsubmit = async (ev) => {
      ev.preventDefault(); const texto = f.texto.value.trim(); if (!texto) return;
      const { data, error } = await sb.from('suporte_mensagens').insert({ conversa: atual, autor: 'suporte', texto }).select('*').single();
      if (error) return toast('Não deu para enviar.', true);
      msgs.push(data); desenharThread(); desenharLista();
    };
    const naoLidas = lista.filter((m) => m.autor === 'cliente' && !m.lida);
    if (naoLidas.length) {
      const { error } = await sb.from('suporte_mensagens').update({ lida: true }).eq('conversa', atual).eq('autor', 'cliente').eq('lida', false);
      if (!error) { naoLidas.forEach((m) => (m.lida = true)); desenharLista(); }
    }
  }
  function desenharContatos() {
    $('#cntContatos').textContent = contatos.filter((c) => !c.respondido).length || '';
    $('#listaContatos').innerHTML = contatos.map((c) => {
      const d = c.contato.replace(/\D/g, ''), eEmail = c.contato.includes('@');
      const link = eEmail ? `mailto:${c.contato}?subject=${encodeURIComponent('Honey List')}` : d.length >= 10 ? `https://wa.me/${d.length <= 11 ? '55' + d : d}` : '';
      return `<div class="recado-ed"><div class="texto"><b>${esc(c.nome)}</b> · ${esc(c.contato)}<br>${esc(c.texto)}<div class="quem">${new Date(c.criado_em).toLocaleString('pt-BR')} · <span class="pill ${c.respondido ? 'sim' : 'pendente'}">${c.respondido ? 'Respondido' : 'Aguardando'}</span></div></div>
        <div class="acoes">${link ? `<a class="btn btn-sm" target="_blank" rel="noopener" href="${esc(link)}">${eEmail ? 'Responder por e-mail' : 'Responder no WhatsApp'}</a>` : ''}
          ${c.respondido ? '' : `<button class="btn btn-line btn-sm" data-respondido="${c.id}">Marcar respondido</button>`}</div></div>`;
    }).join('') || '<div class="vazio">Nenhum contato pela página inicial ainda.</div>';
  }

  document.addEventListener('click', async (ev) => {
    const cv = ev.target.closest('[data-conv]'); if (cv) { atual = cv.dataset.conv; desenharLista(); desenharThread(); return; }
    const ab = ev.target.closest('.abas [data-aba]');
    if (ab) { $$('.abas button').forEach((x) => x.classList.toggle('ativa', x === ab)); $('#abaChats').hidden = ab.dataset.aba !== 'chats'; $('#abaContatos').hidden = ab.dataset.aba !== 'contatos'; return; }
    const r = ev.target.closest('[data-respondido]');
    if (r) { const { error } = await sb.from('contatos').update({ respondido: true }).eq('id', +r.dataset.respondido); if (error) return toast('Não deu para atualizar.', true); contatos.find((c) => c.id === +r.dataset.respondido).respondido = true; desenharContatos(); }
  });

  iniciar();
})();
