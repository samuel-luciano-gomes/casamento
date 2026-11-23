// Partes compartilhadas entre o site público e o painel dos noivos.
(function () {
  'use strict';

  const TEMAS = {
    terracota: { nome: 'Terracota', bg: '#fbf8f4', alt: '#f3ece3', ink: '#3d3530', muted: '#8a7f76', accent: '#b8866b', dark: '#9a6c53', line: '#e4d9cc', hero: 'radial-gradient(circle at 30% 20%, #d9b8a0, #8c6551 60%, #5a4034)' },
    salvia:    { nome: 'Sálvia',    bg: '#f8f9f5', alt: '#ebeee4', ink: '#2f3a32', muted: '#7a857c', accent: '#7f9479', dark: '#5f7559', line: '#dce2d4', hero: 'radial-gradient(circle at 30% 20%, #b9c9b0, #66805f 60%, #3d4f3a)' },
    serenity:  { nome: 'Azul serenity', bg: '#f7f9fc', alt: '#e8eef6', ink: '#2c3646', muted: '#76829a', accent: '#6f8fb8', dark: '#4f6f99', line: '#d8e1ee', hero: 'radial-gradient(circle at 30% 20%, #b8cbe3, #5b7aa3 60%, #33496b)' },
    rose:      { nome: 'Rosé',      bg: '#fdf8f8', alt: '#f6eaea', ink: '#43333a', muted: '#937f86', accent: '#c48b97', dark: '#a56b78', line: '#eedadd', hero: 'radial-gradient(circle at 30% 20%, #e8c2c8, #a86f7c 60%, #6b4550)' },
    noite:     { nome: 'Preto e dourado', bg: '#faf8f3', alt: '#f0ebdf', ink: '#2a2620', muted: '#857c6c', accent: '#b8975a', dark: '#94763e', line: '#e3dccb', hero: 'radial-gradient(circle at 30% 20%, #4a4236, #24201a 60%, #110f0c)' },
  };

  // Seções que os noivos podem ligar, desligar e reordenar.
  const SECOES = {
    frase:     { nome: 'Mensagem',            menu: '' },
    historia:  { nome: 'Nossa história',      menu: 'Nossa história' },
    galeria:   { nome: 'Galeria de fotos',    menu: 'Fotos' },
    evento:    { nome: 'O grande dia',        menu: 'O grande dia' },
    hospedagem: { nome: 'Hospedagem',         menu: 'Hospedagem' },
    padrinhos: { nome: 'Padrinhos',           menu: 'Padrinhos' },
    rsvp:      { nome: 'Confirmação de presença', menu: 'Confirmar presença' },
    presentes: { nome: 'Lista de presentes',  menu: 'Presentes' },
    recados:   { nome: 'Mural de recados',    menu: 'Recados' },
    dicas:     { nome: 'Dicas para convidados', menu: 'Dicas' },
  };
  const ORDEM = Object.keys(SECOES);

  // Identificador curto e estável de cada presente (as reservas dos convidados apontam para ele).
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  // tipo "produto" = presente de verdade (link da loja, convidado reserva); tipo "pix" = cota em dinheiro.
  function presente(p = {}) {
    return Object.assign({ id: rid(), tipo: 'produto', nome: '', valor: 0, emoji: '🎁', foto: '', link: '', quantidade: 1, obs: '' }, p);
  }

  function padrao({ noiva = 'Noiva', noivo = 'Noivo', data = '' } = {}) {
    return {
      noiva, noivo, data, cidade: '', tema: 'terracota', fonteNomes: 'script',
      ordem: ORDEM.slice(),
      secoes: {
        capa: { pre: 'Vamos nos casar', foto: '', contagem: true, botao: true },
        frase: { ativo: true, texto: 'O amor não se vê com os olhos, mas com o coração.', autor: '' },
        historia: { ativo: true, titulo: 'Nossa história', itens: [
          { ano: '', titulo: 'Como nos conhecemos', texto: 'Conte aqui como vocês se conheceram.', foto: '' },
          { ano: '', titulo: 'O pedido', texto: 'E aqui, como foi o pedido.', foto: '' },
        ] },
        galeria: { ativo: false, titulo: 'Nossos momentos', texto: '', fotos: [] },
        evento: { ativo: true, titulo: 'O grande dia', itens: [
          { tipo: 'Cerimônia', horario: '', local: '', endereco: '', mapa: '' },
          { tipo: 'Recepção', horario: '', local: '', endereco: '', mapa: '' },
        ] },
        hospedagem: { ativo: false, titulo: 'Onde ficar',
          texto: 'Vem de fora? Separamos algumas opções perto da festa. Algumas têm desconto para os nossos convidados.',
          itens: [
            { nome: 'Hotel Exemplo', tipo: 'Hotel', foto: '', endereco: '', distancia: '5 min da recepção', preco: 'A partir de R$ 280/noite',
              cupom: 'Informe “Casamento Ana e Pedro” e ganhe 10% de desconto', link: '', telefone: '', obs: '' },
          ] },
        padrinhos: { ativo: false, titulo: 'Padrinhos', texto: '', itens: [] },
        rsvp: { ativo: true, titulo: 'Confirme sua presença', texto: '', prazo: '', formAberto: true, pedirTelefone: false, whatsapp: '' },
        presentes: { ativo: true, titulo: 'Lista de presentes',
          texto: 'Sua presença é o nosso maior presente. Se quiser nos presentear, escolha um item: dá para comprar o presente na loja ou contribuir por PIX.',
          pix: { chave: '', titular: '', cidade: '', banco: '' }, mostrarQr: true, entrega: '',
          itens: [
            presente({ tipo: 'produto', nome: 'Jogo de panelas', valor: 600, emoji: '🍳', quantidade: 1, obs: 'Antiaderente, 5 peças' }),
            presente({ tipo: 'produto', nome: 'Taças de vinho', valor: 120, emoji: '🍷', quantidade: 2, obs: 'Jogo com 6 taças' }),
            presente({ tipo: 'pix', nome: 'Passeio de barco na lua de mel', valor: 400, emoji: '⛵' }),
            presente({ tipo: 'pix', nome: 'Cota livre', valor: 0, emoji: '💝' }),
          ] },
        recados: { ativo: true, titulo: 'Mural de recados', texto: 'Deixe uma mensagem para os noivos.' },
        dicas: { ativo: false, titulo: 'Dicas para os convidados', itens: [
          { titulo: 'Traje', texto: 'Esporte fino.' },
        ] },
        rodape: { texto: '' },
      },
    };
  }

  // Completa dados antigos com campos novos sem perder o que os noivos escreveram.
  function completar(d) {
    const base = padrao(d || {});
    const out = Object.assign({}, base, d || {});
    out.secoes = Object.assign({}, base.secoes);
    for (const k of Object.keys(base.secoes)) out.secoes[k] = Object.assign({}, base.secoes[k], (d && d.secoes && d.secoes[k]) || {});
    out.secoes.presentes.pix = Object.assign({}, base.secoes.presentes.pix, out.secoes.presentes.pix || {});
    // Itens antigos (só cota PIX, sem id) viram { tipo: 'pix' } com id; o painel grava o id ao salvar.
    out.secoes.presentes.itens = (out.secoes.presentes.itens || []).map((p) => Object.assign(p, presente(Object.assign({ tipo: 'pix' }, p))));
    const ordem = (out.ordem || []).filter((k) => SECOES[k]);
    ORDEM.forEach((k) => { if (!ordem.includes(k)) ordem.push(k); });
    out.ordem = ordem;
    return out;
  }

  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const url = (u) => (/^(https?:\/\/|blob:|data:image\/)/i.test(String(u || '').trim()) ? String(u).trim() : '');
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dataDe = (s) => (s ? new Date(s.length <= 16 ? s + ':00-03:00' : s) : null);

  function slugDe(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/&/g, ' e ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
  }

  // PIX "copia e cola" (padrão BR Code do Banco Central), com valor opcional.
  function pix({ chave, titular, cidade, valor }) {
    const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;
    const limpa = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim().toUpperCase();
    let p = campo('00', '01') + campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', String(chave).trim()))
      + campo('52', '0000') + campo('53', '986');
    if (valor > 0) p += campo('54', Number(valor).toFixed(2));
    p += campo('58', 'BR') + campo('59', limpa(titular).slice(0, 25) || 'NOIVOS')
      + campo('60', limpa(cidade).slice(0, 15) || 'BRASIL') + campo('62', campo('05', '***')) + '6304';
    let crc = 0xffff;
    for (const ch of p) { crc ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff; }
    return p + crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function aplicarTema(nome, el = document.documentElement) {
    const t = TEMAS[nome] || TEMAS.terracota;
    const m = { bg: '--bg', alt: '--bg-alt', ink: '--ink', muted: '--muted', accent: '--accent', dark: '--accent-dark', line: '--line', hero: '--hero' };
    for (const k in m) el.style.setProperty(m[k], t[k]);
  }

  function cliente() {
    const C = window.CASAMENTO_SUPABASE || {};
    if (!window.supabase || !C.url || !C.key) return null;
    return window.supabase.createClient(C.url, C.key);
  }

  window.Casamento = { TEMAS, SECOES, ORDEM, rid, presente, padrao, completar, esc, url, brl, dataDe, slugDe, pix, aplicarTema, cliente };
})();
