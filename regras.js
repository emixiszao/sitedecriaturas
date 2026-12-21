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

  const DEFESAS = [...TIPOS, 'paranormal'];
  const HAB = {
    faro: ['Faro', 'Olfato apurado: não fica desprevenida contra inimigos que não vê, e camuflagem total causa só 20% de falha em alcance curto.'],
    incorporeo: ['Incorpóreo', 'Sem corpo físico: só é afetada por itens amaldiçoados, rituais ou ameaças incorpóreas. Atravessa sólidos, mas não os manipula. Sem Força: usa Agilidade nos ataques.'],
    cegas: ['Percepção às Cegas', 'Usa outros sentidos: escuridão e invisibilidade não a afetam. Alcance curto, salvo indicação.'],
    penumbra: ['Visão na Penumbra', 'Enxerga no escuro (exceto escuridão paranormal) em alcance curto e ignora camuflagem leve por escuridão.'],
    escuro: ['Visão no Escuro', 'Enxerga no escuro (exceto escuridão paranormal) em alcance médio e ignora camuflagem por escuridão.'],
    cura: ['Cura Acelerada', 'No início do turno recupera esse valor em PV, exceto dano dos tipos após a barra. Não recupera perdas por fome, sede ou sufocamento.']
  };
  // converte fichas antigas (texto) para um campo por tipo
  function migrar(c) {
    const achar = n => DEFESAS.find(t => norm(t) === n);
    if (typeof c.res !== 'object' || !c.res) c.res = Object.fromEntries(lista(c.res).filter(x => achar(x.tipo)).map(x => [achar(x.tipo), x.valor]));
    for (const k of ['vul', 'imu']) if (!Array.isArray(c[k])) c[k] = lista(c[k]).map(x => achar(x.tipo)).filter(Boolean);
    c.esp ||= [];
    return c;
  }
  function calcularDano(c, bruto, tipo) {
    bruto = Math.max(0, Math.floor(+bruto || 0));
    const chaves = ELEM.includes(tipo) ? [tipo, 'paranormal'] : [tipo];
    const tem = l => chaves.some(k => (l || []).includes(k));
    if (tem(c.imu)) return { final: 0, texto: `${bruto} de ${tipo}: imune, 0 de dano` };
    let final = bruto; const passos = [];
    if (tem(c.vul)) { final *= 2; passos.push('vulnerável ×2'); }
    const rd = Math.max(0, ...chaves.map(k => +(c.res || {})[k] || 0));
    if (rd) { final = Math.max(0, final - rd); passos.push(`resistência ${rd}`); }
    return { final, texto: `${bruto} de ${tipo}${passos.length ? ', ' + passos.join(', ') : ''}: ${final} de dano` };
  }

  // teste=true: nos d20 vale o maior dado. Sufixo "p" (2d20p+5): vale o pior.
  function rolar(expr, teste, rnd = Math.random) {
    const e = String(expr).replace(/\s/g, '').toLowerCase();
    if (!/^[+-]?(\d*d\d+p?|\d+)([+-](\d*d\d+p?|\d+))*$/.test(e)) return null;
    let total = 0, natural = 0; const partes = [];
    for (const [, s, termo] of e.matchAll(/([+-]?)([\ddp]+)/g)) {
      const sinal = s === '-' ? -1 : 1, m = termo.match(/^(\d*)d(\d+)(p?)$/);
      if (!m) { total += sinal * +termo; partes.push(s + termo); continue; }
      const n = +(m[1] || 1), faces = +m[2];
      if (n < 1 || n > 100 || faces < 2) return null;
      const d = Array.from({ length: n }, () => 1 + Math.floor(rnd() * faces));
      const v = m[3] ? Math.min(...d) : teste && faces === 20 ? Math.max(...d) : d.reduce((a, b) => a + b, 0);
      if (faces === 20 && (teste || m[3])) natural = v;
      total += sinal * v; partes.push(`${s}[${d.join(', ')}]`);
    }
    return { total, natural, detalhe: partes.join(' ') };
  }

  // crítico: o dado (sem bônus) atinge a margem; multiplica só a quantidade de dados
  const multiplicar = (e, m) => String(e).replace(/(\d*)d(\d)/gi, (_, n, f) => `${(+n || 1) * m}d${f}`);
  function atacar(a, rnd = Math.random) {
    const ataque = a.ataque ? rolar(a.ataque, true, rnd) : null;
    const margem = +a.margem || 20, mult = +a.mult || 2;
    const crit = !!ataque && ataque.natural >= margem;
    const danos = [{ dano: a.dano, tipo: a.tipoDano }, ...(a.extras || [])].filter(x => x.dano).map(x => {
      const expr = crit && x.multi !== false ? multiplicar(x.dano, mult) : x.dano;
      return { expr, tipo: x.tipo, r: rolar(expr, false, rnd) };
    });
    return { ataque, crit, mult, danos, total: danos.reduce((t, d) => t + (d.r ? d.r.total : 0), 0) };
  }

  const api = { atacar, TIPOS, DEFESAS, HAB, migrar, calcularDano, rolar };
  if (typeof module !== 'undefined') module.exports = api; else g.Regras = api;
})(this);
