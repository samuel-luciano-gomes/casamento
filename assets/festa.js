// Aba Festa: orçamento e gastos (com comparação de orçamentos), calendário de prazos (checklist sugerido,
// pagamentos e lembretes, exportação .ics) e mesas e ambiente (sugestões de espaço/equipe e mapa de mesas).
// Tudo fica no planejamento privado do casal (window.Plano); a mesa de cada pessoa fica na tabela "pessoas".
(function () {
  'use strict';
  const P = window.Painel, K = window.Casamento, Plano = window.Plano;
  const { esc, brl } = K;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const raiz = $('#abaFesta');
  let sub = 'orcamento', mesCal = null, considerar = 'previstos', selPessoa = null;
  const hoje = () => new Date().toISOString().slice(0, 10);
  const dataBR = (d) => new Date(d + 'T12:00').toLocaleDateString('pt-BR');
  const num = (v) => { const n = parseFloat(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };
  const dataCasamento = () => (P.dados.data || '').slice(0, 10);
  const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

  const CATEGORIAS = ['Local e espaço', 'Buffet', 'Bebidas', 'Decoração e flores', 'Fotografia e vídeo', 'Música (DJ/banda)', 'Bolo e doces',
    'Vestido e acessórios', 'Traje do noivo', 'Beleza (cabelo e maquiagem)', 'Convites e papelaria', 'Assessoria e cerimonial', 'Cerimônia (igreja/celebrante)',
    'Alianças', 'Lembrancinhas', 'Lua de mel', 'Outros'];

  raiz.innerHTML = `<div class="conteudo">
    <div class="seg sub-abas" id="fsAbas"><button data-sub="orcamento" class="ativa">💰 Orçamento e gastos</button><button data-sub="calendario">📅 Calendário de prazos</button><button data-sub="mesas">🍽️ Mesas e ambiente</button></div>
    <div id="fsCorpo"></div></div><dialog class="dialogo" id="fsDialogo"></dialog>`;
  const dlg = $('#fsDialogo');
  dlg.addEventListener('click', (ev) => { if (ev.target === dlg) dlg.close(); });
  $('#fsAbas').onclick = (ev) => { const b = ev.target.closest('[data-sub]'); if (!b) return; sub = b.dataset.sub; $$('#fsAbas button').forEach((x) => x.classList.toggle('ativa', x === b)); desenhar(); };

  async function abrir() { await Plano.carregar(); if (!window.Convidados.grupos.length) await window.Convidados.carregar(); desenhar(); }
  function desenhar() { ({ orcamento, calendario, mesas })[sub](); }

  // =================== ORÇAMENTO ===================
  function orcamento() {
    const O = Plano.dados.orcamento, itens = O.itens;
    const ativos = itens.filter((i) => i.status === 'contratado' || i.status === 'pago');
    const contratado = ativos.reduce((s, i) => s + (+i.valor || 0), 0), pago = ativos.reduce((s, i) => s + (+i.pago || 0), 0);
    const limite = +O.limite || 0, pct = limite ? Math.min(100, (contratado / limite) * 100) : 0;
    const cats = [...new Set(itens.map((i) => i.categoria))].sort((a, b) => CATEGORIAS.indexOf(a) - CATEGORIAS.indexOf(b));
    $('#fsCorpo').innerHTML = `
      <div class="cards-num">
        <div class="stat"><span>Orçamento total</span><input id="orcLimite" inputmode="decimal" value="${limite ? limite.toLocaleString('pt-BR') : ''}" placeholder="R$ 0,00" style="font-size:20px;font-weight:700;margin-top:4px"></div>
        <div class="stat"><b>${brl(contratado)}</b><span>contratado</span>${limite ? `<div class="barra-orc"><i class="${contratado > limite ? 'estourou' : ''}" style="width:${pct}%"></i></div><small class="muted">${Math.round((contratado / limite) * 100)}% do orçamento</small>` : ''}</div>
        <div class="stat"><b>${brl(pago)}</b><span>já pago</span></div>
        <div class="stat"><b>${brl(contratado - pago)}</b><span>falta pagar</span></div>
        ${limite ? `<div class="stat"><b style="color:${limite - contratado < 0 ? 'var(--erro)' : 'var(--ok)'}">${brl(limite - contratado)}</b><span>${limite - contratado < 0 ? 'acima do orçamento' : 'ainda disponível'}</span></div>` : ''}
      </div>
      <div class="barra-acoes"><button class="btn btn-sm" data-novo-item>+ Item ou orçamento</button>
        <span class="muted" style="align-self:center;font-size:13px">Dica: cadastre vários orçamentos do mesmo serviço como “Cotação” e clique em “Contratar” no escolhido.</span></div>
      <div class="categorias">${cats.map((c) => {
        const its = itens.filter((i) => i.categoria === c), cot = its.filter((i) => i.status === 'cotando' && +i.valor > 0);
        const menor = cot.length > 1 ? Math.min(...cot.map((i) => +i.valor)) : null;
        const totalC = its.filter((i) => i.status === 'contratado' || i.status === 'pago').reduce((s, i) => s + (+i.valor || 0), 0);
        return `<div class="categoria"><div class="categoria-cab"><b>${esc(c)}</b><span class="muted">${totalC ? 'Contratado: ' + brl(totalC) : cot.length ? `${cot.length} cotação(ões)` : ''}</span></div>
          <table class="itens-orc"><thead><tr><th>Descrição / fornecedor</th><th>Situação</th><th class="num">Valor</th><th class="num esconde-cel">Pago</th><th class="esconde-cel">Próx. vencimento</th><th></th></tr></thead><tbody>
          ${its.map((i) => `<tr class="${i.status === 'descartado' ? 'descartado' : ''}">
            <td><b>${esc(i.descricao || i.fornecedor || 'Item')}</b>${i.fornecedor && i.descricao ? `<br><small class="muted">${esc(i.fornecedor)}${i.contato ? ' · ' + esc(i.contato) : ''}</small>` : ''}${menor != null && +i.valor === menor && i.status === 'cotando' ? ' <span class="pill sim">menor preço</span>' : ''}</td>
            <td><span class="pill ${i.status}">${{ cotando: 'Cotação', contratado: 'Contratado', pago: 'Pago', descartado: 'Descartado' }[i.status]}</span></td>
            <td class="num">${brl(i.valor)}</td><td class="num esconde-cel">${brl(i.pago)}</td>
            <td class="esconde-cel">${i.vencimento && i.status !== 'pago' && i.status !== 'descartado' ? `<span class="${i.vencimento < hoje() ? 'txt-alerta' : ''}">${dataBR(i.vencimento)}</span>` : ''}</td>
            <td class="num">${i.status === 'cotando' ? `<button class="btn btn-sm" data-contratar="${i.id}">Contratar</button> ` : ''}<button class="icone" data-editar-item="${i.id}" title="Editar">✎</button> <button class="icone" data-apagar-item="${i.id}" title="Apagar">✕</button></td></tr>`).join('')}
          </tbody></table></div>`;
      }).join('') || '<div class="vazio">Nenhum gasto ainda. Comecem pelo orçamento total e cadastrem os orçamentos que forem recebendo.</div>'}</div>`;
    $('#orcLimite').onchange = (ev) => { O.limite = num(ev.target.value); Plano.mudou(); orcamento(); };
  }
  function editarItem(item) {
    const i = item || { id: Plano.id(), categoria: CATEGORIAS[0], descricao: '', fornecedor: '', contato: '', valor: 0, pago: 0, vencimento: '', status: 'cotando', obs: '' };
    dlg.innerHTML = `<form class="dlg-form" id="fItem"><h3>${item ? 'Editar item' : 'Novo item ou orçamento'}</h3>
      <div class="dupla"><label>Categoria<input name="categoria" list="listaCats" value="${esc(i.categoria)}" required maxlength="60"></label>
        <label>Situação<select name="status">${[['cotando', 'Cotação (ainda decidindo)'], ['contratado', 'Contratado'], ['pago', 'Pago (quitado)'], ['descartado', 'Descartado']].map(([v, t]) => `<option value="${v}" ${i.status === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <datalist id="listaCats">${CATEGORIAS.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
      <label>Descrição<input name="descricao" value="${esc(i.descricao)}" maxlength="120" placeholder="Pacote 120 convidados, 6 horas"></label>
      <div class="dupla"><label>Fornecedor<input name="fornecedor" value="${esc(i.fornecedor)}" maxlength="120"></label><label>Contato<input name="contato" value="${esc(i.contato)}" maxlength="120" placeholder="Telefone, Instagram…"></label></div>
      <div class="dupla"><label>Valor total (R$)<input name="valor" inputmode="decimal" value="${i.valor ? String(i.valor).replace('.', ',') : ''}"></label><label>Já pago (R$)<input name="pago" inputmode="decimal" value="${i.pago ? String(i.pago).replace('.', ',') : ''}"></label></div>
      <label>Próximo vencimento (opcional)<input type="date" name="vencimento" value="${esc(i.vencimento)}"><small class="dica">Aparece no calendário de prazos.</small></label>
      <label>Observações<textarea name="obs" rows="2" maxlength="1000">${esc(i.obs)}</textarea></label>
      <div class="dlg-acoes"><button type="button" class="btn btn-line" data-cancelar>Cancelar</button><button class="btn" type="submit">Salvar</button></div></form>`;
    const f = $('#fItem');
    $('[data-cancelar]', f).onclick = () => dlg.close();
    f.onsubmit = (ev) => {
      ev.preventDefault();
      Object.assign(i, { categoria: f.categoria.value.trim() || 'Outros', status: f.status.value, descricao: f.descricao.value.trim(), fornecedor: f.fornecedor.value.trim(), contato: f.contato.value.trim(),
        valor: num(f.valor.value), pago: num(f.pago.value), vencimento: f.vencimento.value, obs: f.obs.value.trim() });
      if (i.status === 'pago' && !i.pago) i.pago = i.valor;
      if (!item) Plano.dados.orcamento.itens.push(i);
      Plano.mudou(); dlg.close(); orcamento();
    };
    dlg.showModal(); f.descricao.focus();
  }

  // =================== CALENDÁRIO ===================
  const CHECKLIST = [
    [365, 'Definir o orçamento total'], [365, 'Escolher a data e o local'], [360, 'Montar a lista inicial de convidados'],
    [300, 'Contratar assessoria/cerimonial'], [300, 'Contratar o buffet'], [300, 'Contratar fotografia e vídeo'],
    [240, 'Contratar música (DJ/banda)'], [240, 'Escolher os padrinhos'], [240, 'Reservar igreja/celebrante'], [240, 'Criar o site do casamento'],
    [180, 'Escolher vestido e traje'], [180, 'Contratar decoração e flores'], [180, 'Montar a lista de presentes'], [180, 'Separar opções de hospedagem para convidados'],
    [120, 'Comprar as alianças'], [120, 'Contratar bolo e doces'], [120, 'Degustação e cardápio do buffet'],
    [90, 'Enviar os convites pelo painel (aba Convidados)'], [90, 'Agendar as provas de roupa'], [90, 'Contratar cabelo e maquiagem'],
    [60, 'Agendar lembrete de confirmação para quem não respondeu'], [60, 'Planejar a lua de mel'],
    [30, 'Fechar o número de confirmados com o buffet'], [30, 'Montar o mapa de mesas (aba Festa)'], [30, 'Confirmar horários com todos os fornecedores'],
    [14, 'Último lembrete aos convidados'], [14, 'Fazer os pagamentos finais'], [14, 'Prova final do vestido'],
    [7, 'Separar os pagamentos do dia'], [7, 'Enviar a lista de músicas ao DJ/banda'], [7, 'Montar o kit de emergência do dia'],
    [-3, 'Agradecer os convidados e os presentes'],
  ];
  function eventos() {
    const ev = [];
    const dc = dataCasamento();
    if (dc) ev.push({ data: dc, titulo: '💍 Casamento!', tipo: 'casamento' });
    Plano.dados.tarefas.forEach((t) => t.data && ev.push({ data: t.data, titulo: t.titulo, tipo: 'tarefa', feito: t.feito, id: t.id }));
    Plano.dados.orcamento.itens.filter((i) => i.vencimento && i.status !== 'descartado' && i.status !== 'pago')
      .forEach((i) => ev.push({ data: i.vencimento, titulo: `Pagar: ${i.descricao || i.fornecedor || i.categoria}${+i.valor - (+i.pago || 0) > 0 ? ' · falta ' + brl(+i.valor - (+i.pago || 0)) : ''}`, tipo: 'pagamento', item: i.id }));
    Plano.dados.lembretes.forEach((l) => l.data && ev.push({ data: l.data, titulo: `Lembrete aos convidados: ${l.titulo}`, tipo: 'lembrete', feito: l.feito }));
    return ev.sort((a, b) => a.data.localeCompare(b.data));
  }
  function calendario() {
    const ev = eventos();
    if (!mesCal) { const d = new Date(); mesCal = new Date(d.getFullYear(), d.getMonth(), 1); }
    const ano = mesCal.getFullYear(), mes = mesCal.getMonth(), primeiro = new Date(ano, mes, 1).getDay(), dias = new Date(ano, mes + 1, 0).getDate();
    const pad = (n) => String(n).padStart(2, '0');
    let grade = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d) => `<div class="dsem">${d}</div>`).join('');
    for (let i = 0; i < primeiro; i++) grade += '<div class="dia fora"></div>';
    for (let d = 1; d <= dias; d++) {
      const iso = `${ano}-${pad(mes + 1)}-${pad(d)}`, doDia = ev.filter((e) => e.data === iso);
      const mostrar = doDia.length > 3 ? doDia.slice(0, 2) : doDia;
      grade += `<div class="dia ${iso === hoje() ? 'hoje' : ''}" title="${esc(doDia.map((e) => e.titulo).join('\n'))}"><span class="n">${d}</span>${mostrar.map((e) => `<span class="ev t-${e.tipo} ${e.feito ? 'feito' : ''}">${esc(e.titulo)}</span>`).join('')}${doDia.length > 3 ? `<span class="ev mais">+${doDia.length - 2} mais</span>` : ''}</div>`;
    }
    const proximos = ev.filter((e) => !e.feito && e.tipo !== 'casamento' && e.data >= hoje()).slice(0, 12);
    const atrasados = ev.filter((e) => !e.feito && e.tipo !== 'casamento' && e.data < hoje());
    const dc = dataCasamento(), faltam = dc ? Math.ceil((new Date(dc + 'T12:00') - new Date()) / 864e5) : null;
    const linha = (e) => `<div class="prox ${e.data < hoje() ? 'atrasado' : ''}"><span class="quando">${new Date(e.data + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>
      <span>${esc(e.titulo)}</span><span class="acoes-prox">${e.tipo === 'tarefa' ? `<button class="icone" data-feito="${e.id}" title="Marcar como feito">✓</button><button class="icone" data-tirar-tarefa="${e.id}" title="Apagar">✕</button>` : e.tipo === 'pagamento' ? `<button class="icone" data-editar-item="${e.item}" title="Abrir no orçamento">✎</button>` : ''}</span></div>`;
    $('#fsCorpo').innerHTML = `
      ${faltam != null ? `<div class="aviso aviso-vagas" style="margin-bottom:14px">💍 ${faltam > 0 ? `Faltam <b>${faltam} dias</b> para o casamento (${dataBR(dc)}).` : faltam === 0 ? '<b>É hoje!</b>' : 'O casamento já passou. Parabéns! 🎉'}</div>`
        : '<div class="aviso aviso-lembrete" style="margin-bottom:14px">Defina a data do casamento em Site → Informações gerais para gerar o checklist com prazos.</div>'}
      <div class="barra-acoes"><button class="btn btn-sm" data-nova-tarefa>+ Tarefa</button>
        <button class="btn btn-line btn-sm" data-checklist ${dc ? '' : 'disabled'}>✨ Gerar checklist sugerido</button>
        <button class="btn btn-line btn-sm" data-ics>Baixar para Google Agenda/Celular (.ics)</button></div>
      <div class="calendario">
        <div><div class="mes-cab"><button class="icone" data-mes="-1" title="Mês anterior">◀</button><b>${mesCal.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</b><button class="icone" data-mes="1" title="Próximo mês">▶</button></div>
          <div class="mes">${grade}</div></div>
        <div>${atrasados.length ? `<h3 class="sub-titulo" style="margin-top:0;color:var(--erro)">Atrasados (${atrasados.length})</h3><div class="proximos">${atrasados.map(linha).join('')}</div>` : ''}
          <h3 class="sub-titulo" style="${atrasados.length ? '' : 'margin-top:0'}">Próximos</h3>
          <div class="proximos">${proximos.map(linha).join('') || '<div class="vazio">Nada pendente pela frente.</div>'}</div></div>
      </div>`;
  }
  function novaTarefa() {
    dlg.innerHTML = `<form class="dlg-form" id="fTarefa"><h3>Nova tarefa</h3>
      <label>O que fazer<input name="titulo" required maxlength="120" placeholder="Prova do vestido"></label>
      <label>Data<input type="date" name="data" required></label>
      <div class="dlg-acoes"><button type="button" class="btn btn-line" data-cancelar>Cancelar</button><button class="btn" type="submit">Adicionar</button></div></form>`;
    const f = $('#fTarefa'); $('[data-cancelar]', f).onclick = () => dlg.close();
    f.onsubmit = (ev) => { ev.preventDefault(); Plano.dados.tarefas.push({ id: Plano.id(), titulo: f.titulo.value.trim(), data: f.data.value, feito: false }); Plano.mudou(); dlg.close(); calendario(); };
    dlg.showModal(); f.titulo.focus();
  }
  function gerarChecklist() {
    const dc = new Date(dataCasamento() + 'T12:00'), T = Plano.dados.tarefas;
    let novos = 0;
    CHECKLIST.forEach(([dias, titulo]) => {
      if (T.some((t) => t.titulo === titulo)) return;
      const d = new Date(dc - dias * 864e5).toISOString().slice(0, 10);
      T.push({ id: Plano.id(), titulo, data: d < hoje() && dias > 0 ? hoje() : d, feito: false, sugerida: true }); novos++;
    });
    Plano.mudou(); calendario();
    P.toast(novos ? `${novos} tarefas adicionadas com prazos contados a partir da data do casamento.` : 'O checklist sugerido já está todo no calendário.');
  }
  function baixarIcs() {
    const ev = eventos().filter((e) => !e.feito);
    if (!ev.length) return P.toast('Nada para exportar ainda.', true);
    const limpa = (s) => String(s).replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, ' ');
    const carimbo = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Honey List//Planejamento//PT-BR', 'CALSCALE:GREGORIAN'];
    ev.forEach((e, i) => {
      const d = e.data.replace(/-/g, ''), fim = new Date(e.data + 'T12:00'); fim.setDate(fim.getDate() + 1);
      linhas.push('BEGIN:VEVENT', `UID:${d}-${i}-${P.site.id}@honeylist`, `DTSTAMP:${carimbo}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${fim.toISOString().slice(0, 10).replace(/-/g, '')}`, `SUMMARY:${limpa(e.titulo)}`, 'END:VEVENT');
    });
    linhas.push('END:VCALENDAR');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([linhas.join('\r\n')], { type: 'text/calendar' }));
    a.download = 'casamento-prazos.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // =================== MESAS E AMBIENTE ===================
  function mesas() {
    const C = window.Convidados, M = Plano.dados.mesas;
    const princ = C.grupos.filter((g) => g.lista === 'principal').map((g) => g.id);
    const todas = C.pessoas.filter((p) => princ.includes(p.grupo_id) && p.resposta !== false);
    const base = considerar === 'confirmados' ? todas.filter((p) => p.resposta === true) : todas;
    const N = base.length, criancas = base.filter((p) => p.crianca).length, adultos = N - criancas, lug = Math.max(2, +M.lugares || 10);
    const area = Math.ceil(N * 1.5), pista = Math.max(20, Math.ceil(N * 0.3)), garcons = Math.max(1, Math.ceil(N / 15)), mesasSug = Math.ceil(N / lug);
    const grupoDe = (p) => C.grupos.find((g) => g.id === p.grupo_id);
    const semMesa = todas.filter((p) => !p.mesa || !M.lista.some((m) => m.id === p.mesa));
    const chip = (p) => `<span class="ocupante ${p.resposta === true ? 'conf' : ''} ${selPessoa === p.id ? 'sel' : ''}" draggable="true" data-pessoa="${p.id}" title="${esc(grupoDe(p) ? grupoDe(p).nome : '')}${p.resposta === true ? ' · confirmado' : ' · sem resposta'}">${esc(p.nome)}${p.crianca ? ' 🧒' : ''}</span>`;
    $('#fsCorpo').innerHTML = `
      <div class="filtros"><span class="muted" style="align-self:center">Calcular com:</span>
        <div class="seg" id="msBase"><button data-base="previstos" class="${considerar === 'previstos' ? 'ativa' : ''}">Confirmados + sem resposta</button><button data-base="confirmados" class="${considerar === 'confirmados' ? 'ativa' : ''}">Só confirmados</button></div></div>
      <div class="ambiente">
        <div class="amb"><b>${N}</b><span>convidados previstos · ${pl(adultos, 'adulto', 'adultos')}, ${pl(criancas, 'criança', 'crianças')}</span></div>
        <div class="amb"><b>${pl(mesasSug, 'mesa', 'mesas')}</b><span>de ${lug} lugares (+ mesa dos noivos, se quiserem)</span></div>
        <div class="amb"><b>≈ ${area} m²</b><span>de salão para mesas e circulação (cerca de 1,5 m² por convidado)</span></div>
        <div class="amb"><b>≈ ${pista} m²</b><span>de pista de dança (cerca de 0,3 m² por convidado)</span></div>
        <div class="amb"><b>${pl(garcons, 'garçom', 'garçons')}</b><span>em média 1 para cada 15 convidados no serviço à mesa</span></div>
        <div class="amb"><b>${pl(Math.ceil(N * 1.05), 'cadeira', 'cadeiras')}</b><span>com 5% de folga${criancas ? ` · ${pl(criancas, 'prato infantil', 'pratos infantis')}` : ''}</span></div>
      </div>
      <ul class="dicas-amb">
        <li>Mesa dos noivos em lugar visível, perto da pista e com boa luz para as fotos.</li>
        <li>Idosos e avós longe das caixas de som, perto da saída e dos banheiros.</li>
        <li>Crianças perto dos pais; se forem muitas, um espaço kids com monitores ajuda.</li>
        <li>Família e amigos próximos nas mesas da frente; grupos que se conhecem na mesma mesa.</li>
        <li>Deixem passagem livre entre buffet, bar, pista e banheiros. <span class="muted">Valores de referência: confirmem com o espaço e o buffet.</span></li>
      </ul>
      <div class="barra-acoes"><label class="ck" style="font-weight:700">Lugares por mesa <input type="number" id="msLug" min="2" max="30" value="${lug}" style="width:70px;padding:6px"></label>
        <button class="btn btn-sm" data-sugerir-mesas>Criar ${mesasSug} mesas sugeridas</button><button class="btn btn-line btn-sm" data-nova-mesa>+ Mesa</button>
        <button class="btn btn-line btn-sm" data-auto ${M.lista.length ? '' : 'disabled'}>Distribuir automaticamente (família junta)</button></div>
      <div class="sem-mesa-box"><b>Sem mesa (${semMesa.length})</b> <span class="muted" style="font-size:13px">· arraste para uma mesa, ou clique na pessoa e depois na mesa</span>
        <div class="sem-mesa" data-mesa-alvo="">${semMesa.map(chip).join('') || '<span class="muted">Todo mundo já tem mesa. 🎉</span>'}</div></div>
      <div class="mesas-grade">${M.lista.map((m) => {
        const oc = todas.filter((p) => p.mesa === m.id), lugM = +m.lugares || lug;
        return `<div class="mesa ${oc.length === lugM ? 'cheia' : oc.length > lugM ? 'passou' : ''}" data-mesa-alvo="${m.id}">
          <div class="mesa-cab"><input value="${esc(m.nome)}" data-nome-mesa="${m.id}" maxlength="40"><span class="muted" style="white-space:nowrap">${oc.length}/<input type="number" min="1" max="40" value="${lugM}" data-lug-mesa="${m.id}" style="width:46px;padding:2px 4px"></span>
            <button class="icone" data-tirar-mesa="${m.id}" title="Apagar mesa">✕</button></div>
          <div class="ocupantes">${oc.map(chip).join('')}</div></div>`;
      }).join('') || '<div class="vazio">Nenhuma mesa ainda. Clique em “Criar mesas sugeridas”.</div>'}</div>`;
    ligarMesas(todas);
  }
  function ligarMesas(todas) {
    const M = Plano.dados.mesas, corpo = $('#fsCorpo');
    $('#msBase').onclick = (ev) => { const b = ev.target.closest('[data-base]'); if (b) { considerar = b.dataset.base; mesas(); } };
    $('#msLug').onchange = (ev) => { M.lugares = Math.max(2, +ev.target.value || 10); Plano.mudou(); mesas(); };
    corpo.oninput = (ev) => {
      const n = ev.target.dataset.nomeMesa, l = ev.target.dataset.lugMesa;
      if (n) { M.lista.find((m) => m.id === n).nome = ev.target.value; Plano.mudou(); }
      if (l) { M.lista.find((m) => m.id === l).lugares = Math.max(1, +ev.target.value || 1); Plano.mudou(); }
    };
    corpo.onchange = (ev) => { if (ev.target.dataset.lugMesa) mesas(); };
    const mover = async (pid, mesa) => { if (await window.Convidados.salvarMesa(pid, mesa)) { selPessoa = null; mesas(); } };
    corpo.addEventListener('dragstart', (ev) => { const c = ev.target.closest('[data-pessoa]'); if (c) ev.dataTransfer.setData('text/plain', c.dataset.pessoa); });
    corpo.addEventListener('dragover', (ev) => { const a = ev.target.closest('[data-mesa-alvo]'); if (a) { ev.preventDefault(); a.classList.add('alvo'); } });
    corpo.addEventListener('dragleave', (ev) => { const a = ev.target.closest('[data-mesa-alvo]'); if (a) a.classList.remove('alvo'); });
    corpo.addEventListener('drop', (ev) => { const a = ev.target.closest('[data-mesa-alvo]'); if (!a) return; ev.preventDefault(); const pid = ev.dataTransfer.getData('text/plain'); if (pid) mover(pid, a.dataset.mesaAlvo); });
    corpo.onclick = async (ev) => {
      const c = ev.target.closest('[data-pessoa]');
      if (c) { selPessoa = selPessoa === c.dataset.pessoa ? null : c.dataset.pessoa; mesas(); return; }
      const alvo = ev.target.closest('[data-mesa-alvo]');
      if (alvo && selPessoa && !ev.target.closest('input,button')) return mover(selPessoa, alvo.dataset.mesaAlvo);
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.sugerirMesas != null) {
        const lug = Math.max(2, +M.lugares || 10), qtd = Math.ceil(todas.length / lug);
        for (let i = M.lista.length; i < qtd; i++) M.lista.push({ id: Plano.id(), nome: `Mesa ${i + 1}`, lugares: lug });
        Plano.mudou(); mesas(); return;
      }
      if (b.dataset.novaMesa != null) { M.lista.push({ id: Plano.id(), nome: `Mesa ${M.lista.length + 1}`, lugares: +M.lugares || 10 }); Plano.mudou(); mesas(); return; }
      if (b.dataset.tirarMesa) {
        const oc = todas.filter((p) => p.mesa === b.dataset.tirarMesa);
        if (oc.length && !confirm(`Apagar a mesa? ${oc.length} pessoa(s) voltam para “Sem mesa”.`)) return;
        for (const p of oc) await window.Convidados.salvarMesa(p.id, null);
        M.lista = M.lista.filter((m) => m.id !== b.dataset.tirarMesa); Plano.mudou(); mesas(); return;
      }
      if (b.dataset.auto != null) return distribuir(todas);
    };
  }
  // Coloca as famílias inteiras nas mesas (maiores primeiro, na mesa com mais espaço que comporte o grupo).
  async function distribuir(todas) {
    const M = Plano.dados.mesas, C = window.Convidados;
    const livres = todas.filter((p) => !p.mesa || !M.lista.some((m) => m.id === p.mesa));
    if (!livres.length) return P.toast('Todo mundo já tem mesa.');
    const espaco = Object.fromEntries(M.lista.map((m) => [m.id, (+m.lugares || +M.lugares || 10) - todas.filter((p) => p.mesa === m.id).length]));
    const porGrupo = {}; livres.forEach((p) => (porGrupo[p.grupo_id] = porGrupo[p.grupo_id] || []).push(p));
    const blocos = Object.values(porGrupo).sort((a, b) => b.length - a.length);
    let colocados = 0, sobrou = 0;
    for (const bloco of blocos) {
      let mesa = M.lista.filter((m) => espaco[m.id] >= bloco.length).sort((a, b) => espaco[a.id] - espaco[b.id])[0];
      const pessoasBloco = mesa ? bloco : [];
      if (!mesa) {   // família maior que qualquer espaço livre: divide entre as mesas com mais espaço
        for (const p of bloco) { const m = M.lista.filter((x) => espaco[x.id] > 0).sort((a, b) => espaco[b.id] - espaco[a.id])[0]; if (!m) { sobrou++; continue; } if (await C.salvarMesa(p.id, m.id)) { espaco[m.id]--; colocados++; } }
        continue;
      }
      for (const p of pessoasBloco) if (await C.salvarMesa(p.id, mesa.id)) { espaco[mesa.id]--; colocados++; }
    }
    mesas();
    P.toast(sobrou ? `${colocados} pessoas distribuídas; ${sobrou} ficaram sem lugar. Criem mais mesas.` : `${colocados} pessoas distribuídas, com as famílias juntas.`);
  }

  // ---------- cliques gerais ----------
  raiz.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b || dlg.contains(b)) return;
    if (b.dataset.novoItem != null) return editarItem(null);
    if (b.dataset.editarItem) { const it = Plano.dados.orcamento.itens.find((i) => i.id === b.dataset.editarItem); if (it) editarItem(it); return; }
    if (b.dataset.apagarItem) { if (!confirm('Apagar este item do orçamento?')) return; const O = Plano.dados.orcamento; O.itens = O.itens.filter((i) => i.id !== b.dataset.apagarItem); Plano.mudou(); return orcamento(); }
    if (b.dataset.contratar) {
      const it = Plano.dados.orcamento.itens.find((i) => i.id === b.dataset.contratar); it.status = 'contratado';
      const outras = Plano.dados.orcamento.itens.filter((i) => i.categoria === it.categoria && i.status === 'cotando');
      if (outras.length && confirm(`Marcar as outras ${outras.length} cotação(ões) de “${it.categoria}” como descartadas?`)) outras.forEach((i) => (i.status = 'descartado'));
      Plano.mudou(); return orcamento();
    }
    if (b.dataset.mes) { mesCal = new Date(mesCal.getFullYear(), mesCal.getMonth() + +b.dataset.mes, 1); return calendario(); }
    if (b.dataset.novaTarefa != null) return novaTarefa();
    if (b.dataset.checklist != null) return gerarChecklist();
    if (b.dataset.ics != null) return baixarIcs();
    if (b.dataset.feito) { const t = Plano.dados.tarefas.find((x) => x.id === b.dataset.feito); t.feito = true; Plano.mudou(); return calendario(); }
    if (b.dataset.tirarTarefa) { Plano.dados.tarefas = Plano.dados.tarefas.filter((x) => x.id !== b.dataset.tirarTarefa); Plano.mudou(); return calendario(); }
  });

  window.PainelAbas = window.PainelAbas || {};
  window.PainelAbas.festa = () => abrir();
})();
