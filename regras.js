// Regras puras, sem DOM: reutilizáveis na extensão do Owlbear Rodeo.
(function (g) {
  const TIPOS = ['balístico','corte','eletricidade','fogo','frio','impacto','mental','perfuração','químico','sangue','morte','conhecimento','energia','medo'];
  const ELEM = TIPOS.slice(9);
  const norm = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // "balístico 10, corte 5" -> [{tipo:'balistico', valor:10}]
  const lista = txt => String(txt || '').split(/[,;\n]/).map(p => {
    const m = p.trim().match(/^(.*?)\s*(\d+)?$/);
    return { tipo: norm(m[1]), valor: +m[2] || 0 };
  }).filter(x => x.tipo);

  function calcularDano(c, bruto, tipo) {
    bruto = Math.max(0, Math.floor(+bruto || 0));
    const t = norm(tipo), paranormal = ELEM.map(norm).includes(t);
    const vale = x => x.tipo === t || x.tipo === 'todos' || (paranormal && x.tipo === 'paranormal');
    if (lista(c.imu).some(vale)) return { final: 0, texto: `${bruto} de ${tipo}: imune, 0 de dano` };
    let final = bruto, passos = [];
    if (lista(c.vul).some(vale)) { final *= 2; passos.push('vulnerável ×2'); }
    const rd = Math.max(0, ...lista(c.res).filter(vale).map(x => x.valor));
    if (rd) { final = Math.max(0, final - rd); passos.push(`resistência ${rd}`); }
    return { final, texto: `${bruto} de ${tipo}${passos.length ? ', ' + passos.join(', ') : ''}: ${final} de dano` };
  }

  // teste=true: nos d20 vale o maior dado. Sufixo "p" (2d20p+5): vale o pior.
  function rolar(expr, teste, rnd = Math.random) {
    const e = String(expr).replace(/\s/g, '').toLowerCase();
    if (!/^[+-]?(\d*d\d+p?|\d+)([+-](\d*d\d+p?|\d+))*$/.test(e)) return null;
    let total = 0; const partes = [];
    for (const [, s, termo] of e.matchAll(/([+-]?)([\ddp]+)/g)) {
      const sinal = s === '-' ? -1 : 1, m = termo.match(/^(\d*)d(\d+)(p?)$/);
      if (!m) { total += sinal * +termo; partes.push(s + termo); continue; }
      const n = +(m[1] || 1), faces = +m[2];
      if (n < 1 || n > 100 || faces < 2) return null;
      const d = Array.from({ length: n }, () => 1 + Math.floor(rnd() * faces));
      const v = m[3] ? Math.min(...d) : teste && faces === 20 ? Math.max(...d) : d.reduce((a, b) => a + b, 0);
      total += sinal * v; partes.push(`${s}[${d.join(', ')}]`);
    }
    return { total, detalhe: partes.join(' ') };
  }

  const api = { TIPOS, calcularDano, rolar };
  if (typeof module !== 'undefined') module.exports = api; else g.Regras = api;
})(this);
