// Aba Ajuda do painel: chat do casal com a equipe (tabela suporte_mensagens) e botão para o WhatsApp do suporte.
// A equipe responde pela página suporte.html. O painel procura respostas novas a cada 30 segundos.
(function () {
  'use strict';
  const P = window.Painel, K = window.Casamento;
  const { esc } = K;
  const $ = (s, el = document) => el.querySelector(s);
  const raiz = $('#abaAjuda');
  const S = window.CASAMENTO_SUPORTE || {};
  const zap = String(S.whatsapp || '').replace(/\D/g, '');
  let msgs = [], timer = null, aberta = false;

  raiz.innerHTML = `<div class="chat">
    <div class="chat-cab"><div><h2 style="margin:0">Precisa de ajuda?</h2><p class="muted" style="margin:2px 0 0">Escreva para a equipe da Honey List. Respondemos aqui mesmo.</p></div>
      ${zap ? `<a class="btn btn-sm zap-suporte" target="_blank" rel="noopener" href="https://wa.me/${zap}?text=${encodeURIComponent('Olá! Preciso de ajuda com o meu site na Honey List.')}">Chamar no WhatsApp</a>` : ''}</div>
    <div class="chat-msgs" id="chatMsgs"></div>
    <form class="chat-form" id="chatForm"><textarea name="texto" rows="2" maxlength="4000" placeholder="Escreva sua dúvida… (Enter envia, Shift+Enter quebra linha)" required></textarea>
      <button class="btn" type="submit">Enviar</button></form></div>`;

  async function carregar() {
    const { data, error } = await P.sb.from('suporte_mensagens').select('*').eq('conversa', P.user.id).order('criado_em', { ascending: true });
    if (error) return;
    msgs = data || [];
    const naoLidas = msgs.filter((m) => m.autor === 'suporte' && !m.lida);
    $('#cntAjuda').textContent = aberta ? '' : naoLidas.length || '';
    if (aberta) {
      desenhar();
      if (naoLidas.length) {
        await P.sb.from('suporte_mensagens').update({ lida: true }).eq('conversa', P.user.id).eq('autor', 'suporte').eq('lida', false);
        naoLidas.forEach((m) => (m.lida = true));
      }
    }
  }
  function desenhar() {
    const caixa = $('#chatMsgs');
    caixa.innerHTML = `<div class="msg-b suporte">Olá! 👋 Conte para a gente o que precisa: dúvidas sobre o site, convidados, lista de presentes ou qualquer outra coisa.<small>Equipe Honey List</small></div>`
      + msgs.map((m) => `<div class="msg-b ${m.autor}">${esc(m.texto)}<small>${m.autor === 'suporte' ? 'Equipe Honey List · ' : ''}${new Date(m.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></div>`).join('');
    caixa.scrollTop = caixa.scrollHeight;
  }
  const f = $('#chatForm');
  f.texto.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); f.requestSubmit(); } });
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const texto = f.texto.value.trim(); if (!texto) return;
    const btn = $('button', f); btn.disabled = true;
    const { data, error } = await P.sb.from('suporte_mensagens').insert({ conversa: P.user.id, autor: 'cliente', email: P.user.email || null, texto }).select('*').single();
    btn.disabled = false;
    if (error) return P.toast('Não deu para enviar. Tente de novo.', true);
    msgs.push(data); f.texto.value = ''; desenhar();
  };

  window.PainelAbas = window.PainelAbas || {};
  window.PainelAbas.ajuda = () => { aberta = true; carregar(); setTimeout(() => f.texto.focus(), 50); };
  // ao trocar de aba, para de marcar como lida
  document.addEventListener('click', (ev) => { const b = ev.target.closest('#abas button'); if (b && b.dataset.aba !== 'ajuda') aberta = false; });
  document.addEventListener('painel:pronto', () => { carregar(); clearInterval(timer); timer = setInterval(carregar, 30000); });
})();
