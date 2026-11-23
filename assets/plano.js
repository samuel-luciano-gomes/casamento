// Planejamento privado do casal (tabela "planejamento": um documento jsonb por site).
// Usado pelos módulos Convidados (lembretes, mensagem do convite) e Festa (orçamento, calendário, mesas).
// Salva sozinho, alguns instantes depois de cada mudança.
(function () {
  'use strict';
  const P = window.Painel;
  let dados = null, timer = null, carregando = null;
  const ouvintes = [];

  const Plano = {
    get dados() { return dados; },
    async carregar() {
      if (dados) return dados;
      if (carregando) return carregando;
      carregando = (async () => {
        const { data, error } = await P.sb.from('planejamento').select('dados').eq('site_id', P.site.id).maybeSingle();
        if (error) { P.toast('Não deu para carregar o planejamento.', true); dados = {}; }
        else dados = (data && data.dados) || {};
        dados.lembretes = dados.lembretes || [];
        dados.tarefas = dados.tarefas || [];
        dados.orcamento = Object.assign({ limite: 0, itens: [] }, dados.orcamento || {});
        dados.mesas = Object.assign({ lugares: 10, lista: [] }, dados.mesas || {});
        dados.convite = Object.assign({ mensagem: '' }, dados.convite || {});
        return dados;
      })();
      return carregando;
    },
    // Marca como alterado e agenda o salvamento.
    mudou() {
      clearTimeout(timer);
      timer = setTimeout(Plano.salvar, 800);
      ouvintes.forEach((f) => f());
    },
    async salvar() {
      clearTimeout(timer);
      if (!dados) return;
      const { error } = await P.sb.from('planejamento').upsert({ site_id: P.site.id, dados, atualizado_em: new Date().toISOString() });
      if (error) P.toast('Não deu para salvar o planejamento. Confira a conexão.', true);
    },
    aoMudar(f) { ouvintes.push(f); },
    id: () => Math.random().toString(36).slice(2, 10),
  };
  window.addEventListener('beforeunload', () => { if (timer) Plano.salvar(); });
  window.Plano = Plano;
})();
