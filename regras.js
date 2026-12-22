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
    const danos = [{ dano: a.dano, tipo: a.tipoDano, principal: true }, ...(a.extras || [])].filter(x => x.dano).map(x => {
      const expr = crit && x.principal ? multiplicar(x.dano, mult) : x.dano;
      return { expr, tipo: x.tipo, r: rolar(expr, false, rnd) };
    });
    return { ataque, crit, mult, danos, total: danos.reduce((t, d) => t + (d.r ? d.r.total : 0), 0) };
  }

  // duração: número de rodadas ou 'X' (infinita)
  function passarRodada(c) {
    c.rodada = (+c.rodada || 1) + 1;
    const fim = [];
    for (const [k, v] of Object.entries(c.cond || {})) {
      if (v === 'X') continue;
      if (v <= 1) { delete c.cond[k]; fim.push(k); } else c.cond[k] = v - 1;
    }
    let curou = 0;
    if ((c.esp || []).includes('cura') && +c.pv > 0) {
      const teto = +c.pvMax - (+c.naoCura || 0);
      curou = Math.max(0, Math.min(+c.cura || 0, teto - +c.pv));
      c.pv = +c.pv + curou;
    }
    return { fim, curou };
  }
  // dano de um tipo que a Cura Acelerada não recupera
  const bloqueiaCura = (c, tipo) => lista(c.curaExc).some(x => x.tipo === norm(tipo));
  const MANOBRAS = {
    'Agarrar': 'Com ataque desarmado, usando uma mão. O alvo fica desprevenido e imóvel, sofre –1d20 em ataques e só usa armas leves; solta-se com ação padrão e teste de manobra oposto. Quem agarra move-se à metade (arrastando o alvo), solta com ação livre, pode atacar com a mão livre ou trocar um ataque por teste de manobra para causar dano desarmado de impacto. Ataques à distância contra os envolvidos têm 50% de chance de atingir o alvo errado.',
    'Derrubar': 'O alvo fica caído, normalmente sem dano. Vencendo por 5 ou mais, também o empurra 1 quadrado; se cair de um parapeito, pode fazer Reflexos DT 20 para se agarrar.',
    'Desarmar': 'Derruba um item que o alvo segura, normalmente no mesmo lugar. Vencendo por 5 ou mais, o item vai 1 quadrado na direção escolhida.',
    'Empurrar': 'Empurra 1,5m, mais 1,5m a cada 5 pontos de diferença. Pode gastar uma ação de movimento para avançar junto.',
    'Quebrar': 'Atinge um item que o alvo segura (ver “Quebrando Objetos” no livro).',
    'Atropelar': 'Ação padrão durante um movimento, para passar pelo espaço de um ser. Se ele der passagem, não há teste. Se resistir, teste de manobra oposto: vencendo, ele fica caído e você segue; perdendo, o avanço é impedido. É ação livre durante uma investida.',
    'Fintar': 'Enganação contra Reflexos de um ser em alcance curto. Passando, ele fica desprevenido contra seu próximo ataque, até o fim do próximo turno dele.'
  };
  const CONDICOES = {
    'Abalado': '–1d20 em testes. De novo: apavorado. (medo)',
    'Agarrado': 'Desprevenido, imóvel, –1d20 em ataques, só armas leves. (paralisia)',
    'Alquebrado': 'Habilidades e rituais custam +1 PE. (mental)',
    'Apavorado': '–2d20 em perícias; foge da fonte e não se aproxima dela. (medo)',
    'Asfixiado': 'Prende o ar por rodadas = Vigor; depois Fortitude (DT 5, +5 por teste). Falha: inconsciente e 1d6 PV por rodada.',
    'Atordoado': 'Desprevenido e sem ações. (mental)',
    'Caído': '–2d20 em ataques corpo a corpo, desloca 1,5m. Defesa –5 contra corpo a corpo, +5 contra distância.',
    'Cego': 'Desprevenido, lento, não observa, –2d20 em perícias de AGI/FOR; alvos têm camuflagem total. (sentidos)',
    'Confuso': '1d6 por turno: 1 move em direção 1d8; 2-3 sem ações; 4-5 ataca o mais próximo ou a si; 6 termina. (mental)',
    'Debilitado': '–2d20 em AGI, FOR e VIG. De novo: inconsciente.',
    'Desprevenido': 'Defesa –5 e –1d20 em Reflexos.',
    'Doente': 'Sob efeito de uma doença.',
    'Em Chamas': '1d6 de fogo no início do turno. Apaga com ação padrão ou água.',
    'Enjoado': 'Só uma ação padrão ou de movimento por rodada.',
    'Enredado': 'Lento, vulnerável e –1d20 em ataques. (paralisia)',
    'Esmorecido': '–2d20 em INT e PRE. (mental)',
    'Exausto': 'Debilitado, lento e vulnerável. De novo: inconsciente. (fadiga)',
    'Fascinado': '–2d20 em Percepção, só observa. Ação hostil encerra; sacudir gasta ação padrão. (mental)',
    'Fatigado': 'Fraco e vulnerável. De novo: exausto. (fadiga)',
    'Fraco': '–1d20 em AGI, FOR e VIG. De novo: debilitado.',
    'Frustrado': '–1d20 em INT e PRE. De novo: esmorecido. (mental)',
    'Imóvel': 'Deslocamento 0m. (paralisia)',
    'Inconsciente': 'Indefeso, sem ações nem reações. Acordar gasta ação padrão.',
    'Indefeso': 'Desprevenido, mas Defesa –10; falha em Reflexos; sujeito a golpe de misericórdia.',
    'Lento': 'Deslocamento pela metade; não corre nem faz investida. (paralisia)',
    'Machucado': 'Com metade dos PV ou menos.',
    'Ofuscado': '–1d20 em ataques e Percepção. (sentidos)',
    'Paralisado': 'Imóvel e indefeso; só ações mentais. (paralisia)',
    'Pasmo': 'Não pode fazer ações. (mental)',
    'Petrificado': 'Inconsciente, com resistência a dano 10.',
    'Sangrando': 'Início do turno: Vigor DT 20. Passa: encerra. Falha: perde 1d6 PV. Medicina DT 20 (ação completa) estabiliza.',
    'Surdo': 'Não ouve, –2d20 em Iniciativa, ruim para rituais. (sentidos)',
    'Surpreendido': 'Desprevenido e sem ações.',
    'Vulnerável': '–2 na Defesa.'
  };

  const api = { passarRodada, bloqueiaCura, MANOBRAS, CONDICOES, atacar, TIPOS, DEFESAS, HAB, migrar, calcularDano, rolar };
  if (typeof module !== 'undefined') module.exports = api; else g.Regras = api;
})(this);
