// Lê nome, foto e preço de uma página de produto (o mesmo que o WhatsApp usa para montar a prévia de um link):
// dados estruturados (JSON-LD "Product"), metatags Open Graph/Twitter e microdados. Sem dependências: roda no Deno e no Node.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
function texto(s) {
  return String(s || '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
      return ENT[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ').trim();
}

function atributos(tag) {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)) out[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? '';
  return out;
}

function absoluta(u, base) {
  if (!u) return '';
  try { const x = new URL(texto(u), base); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; }
}

function preco(v) {
  if (v == null || v === '') return 0;
  if (typeof v === 'number') return v > 0 ? Math.round(v * 100) / 100 : 0;
  let s = String(v).replace(/[^\d.,]/g, '');
  if (!s) return 0;
  // "1.299,90" (BR) ou "1,299.90" / "1299.90"
  if (s.includes(',') && (!s.includes('.') || s.lastIndexOf(',') > s.lastIndexOf('.'))) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) && n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : 0;
}

function produtosJsonLd(html) {
  const achados = [];
  const visitar = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(visitar);
    const t = [].concat(o['@type'] || []).map(String);
    if (t.some((x) => /Product|ProductGroup/i.test(x))) achados.push(o);
    if (o['@graph']) visitar(o['@graph']);
    if (o.mainEntity) visitar(o.mainEntity);
  };
  for (const m of html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { visitar(JSON.parse(m[1].trim())); } catch { /* JSON quebrado: ignora */ }
  }
  return achados;
}

function imagemDe(img) {
  if (!img) return '';
  if (typeof img === 'string') return img;
  if (Array.isArray(img)) return imagemDe(img[0]);
  return img.url || img.contentUrl || '';
}

function precoDe(offers) {
  if (!offers) return 0;
  const lista = [].concat(offers);
  for (const o of lista) {
    const v = preco(o.price ?? o.lowPrice ?? (o.priceSpecification && [].concat(o.priceSpecification)[0]?.price));
    if (v) return v;
    if (o.offers) { const w = precoDe(o.offers); if (w) return w; }
  }
  return 0;
}

export function extrair(html, base) {
  html = String(html || '').slice(0, 3_000_000);
  const meta = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = atributos(m[0]);
    const chave = (a.property || a.name || a.itemprop || '').toLowerCase();
    if (chave && a.content != null && !(chave in meta)) meta[chave] = a.content;
  }
  const ld = produtosJsonLd(html)[0] || {};
  const tituloTag = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  const imgItemprop = (html.match(/<img\b[^>]*itemprop\s*=\s*["']image["'][^>]*>/i) || [])[0];

  const titulo = texto(ld.name || meta['og:title'] || meta['twitter:title'] || tituloTag || '')
    .replace(/\s*[|\-–—]\s*[^|\-–—]{2,40}$/, '')   // tira " | Nome da Loja" do fim
    .slice(0, 120);
  const foto = absoluta(imagemDe(ld.image) || meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'] || meta['twitter:image:src']
    || meta.image || (imgItemprop ? atributos(imgItemprop).src : ''), base);
  const valor = precoDe(ld.offers) || preco(meta['product:price:amount'] || meta['og:price:amount'] || meta.price || meta['twitter:data1']);
  return { titulo, foto, preco: valor };
}

// Recusa endereços que apontam para a rede interna (localhost, IPs privados) antes de buscar a página.
export function urlPermitida(u) {
  let x; try { x = new URL(u); } catch { return false; }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password) return false;
  if (x.port && !['80', '443'].includes(x.port)) return false;
  const h = x.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!h.includes('.') || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(h)) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
  }
  if (h.includes(':')) return false;          // IPv6 literal: não precisamos aceitar
  return true;
}

// Busca a página (com redirecionamentos conferidos, tempo e tamanho limitados) e extrai os dados.
export async function lerProduto(url, fetchFn = fetch) {
  let atual = String(url || '').trim();
  for (let i = 0; i < 4; i++) {
    if (!urlPermitida(atual)) return { erro: 'link inválido' };
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    let r;
    try {
      r = await fetchFn(atual, { redirect: 'manual', signal: ctl.signal, headers: {
        // Identificação honesta: lojas que bloqueiam robôs continuam bloqueando (o painel oferece colar a foto à mão).
        'User-Agent': 'Mozilla/5.0 (compatible; SiteCasamentoPreview/1.0; leitor de prévia de link para listas de presentes)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.5' } });
    } catch { clearTimeout(t); return { erro: 'não deu para abrir a página' }; }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { clearTimeout(t); atual = new URL(r.headers.get('location'), atual).href; continue; }
    if (!r.ok) { clearTimeout(t); return { erro: `a loja recusou o acesso (${r.status})` }; }
    const tipo = r.headers.get('content-type') || '';
    if (/^image\//i.test(tipo)) { clearTimeout(t); ctl.abort(); return { titulo: '', foto: atual, preco: 0 }; }   // colaram o link da própria foto
    if (!/html|xml/i.test(tipo)) { clearTimeout(t); return { erro: 'o link não é uma página de produto' }; }
    // lê no máximo ~2,5 MB
    const leitor = r.body.getReader(); const partes = []; let total = 0;
    try { for (;;) { const { done, value } = await leitor.read(); if (done) break; partes.push(value); total += value.length; if (total > 2_500_000) { ctl.abort(); break; } } } catch { /* cortado */ }
    clearTimeout(t);
    const bytes = new Uint8Array(total); let o = 0; for (const p of partes) { bytes.set(p.subarray(0, Math.min(p.length, total - o)), o); o += p.length; if (o >= total) break; }
    const html = new TextDecoder('utf-8').decode(bytes);
    const dados = extrair(html, atual);
    // Sem foto e sem preço costuma ser página de verificação de robô ou página inicial da loja, não o produto.
    if (!dados.foto && !dados.preco) return { erro: 'a loja não mostrou os dados do produto' };
    return dados;
  }
  return { erro: 'redirecionamentos demais' };
}
