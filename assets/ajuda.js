// Botão "Ajuda" da página inicial: WhatsApp do suporte (se configurado) e formulário de contato para visitantes.
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const botao = $('#ajudaBotao'), painel = $('#ajudaPainel');
  if (!botao || !painel) return;
  const S = window.CASAMENTO_SUPORTE || {};
  const zap = String(S.whatsapp || '').replace(/\D/g, '');
  if (zap) {
    const a = $('#ajudaZap');
    a.href = `https://wa.me/${zap}?text=${encodeURIComponent('Olá! Tenho uma dúvida sobre a Honey List.')}`;
    a.hidden = false;
  }
  const abrir = (sim) => { painel.hidden = !sim; botao.setAttribute('aria-expanded', String(sim)); if (sim) painel.querySelector('input').focus(); };
  botao.onclick = () => abrir(painel.hidden);
  $('#ajudaFechar').onclick = () => abrir(false);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !painel.hidden) abrir(false); });

  $('#ajudaForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = ev.target, erro = $('.ajuda-erro'), btn = f.querySelector('button');
    erro.hidden = true;
    const C = window.CASAMENTO_SUPABASE || {};
    if (!window.supabase || !C.url || !C.key) {
      erro.textContent = zap ? 'O formulário ainda não está ativo. Use o botão do WhatsApp.' : 'O formulário ainda não está ativo. Tente de novo mais tarde.';
      erro.hidden = false; return;
    }
    btn.disabled = true;
    const sb = window.supabase.createClient(C.url, C.key);
    const { error } = await sb.from('contatos').insert({
      nome: f.nome.value.trim(), contato: f.contato.value.trim(), texto: f.texto.value.trim(), origem: 'pagina-inicial',
    });
    btn.disabled = false;
    if (error) { erro.textContent = 'Não deu para enviar agora. Tente de novo em instantes.'; erro.hidden = false; return; }
    f.hidden = true; $('#ajudaOk').hidden = false;
  };
})();
