// Plantillas HTML de Rollart Scores (versión local). Funciones puras: reciben
// datos y devuelven HTML, para poder portarlas luego a páginas de Next.
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const f2 = (n) => (n == null ? "–" : Number(n).toFixed(2));
const sg = (n) => (n == null ? "–" : (n > 0 ? "+" : "") + n);

const CSS = `
:root{--bg:#0a1f33;--card:#0f2f4a;--line:#1d4a6e;--tx:#e2edf5;--mut:#9aa5ad;--gold:#c9a227;--acc:#2fb6a3;--bad:#e5736a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:15px/1.5 Inter,system-ui,sans-serif}
a{color:var(--acc);text-decoration:none}a:hover{text-decoration:underline}
.wrap{max-width:980px;margin:0 auto;padding:20px 16px 60px}
header.top{border-bottom:1px solid var(--line);background:#0a1f33}
header.top .wrap{padding:14px 16px;display:flex;gap:18px;align-items:baseline;flex-wrap:wrap}
.logo{font:700 20px Georgia,serif;color:var(--tx)}.logo b{color:var(--gold)}
h1{font:700 28px Georgia,serif;margin:18px 0 4px}h2{font:600 19px Georgia,serif;margin:28px 0 8px;color:var(--gold)}
.mut{color:var(--mut)}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:8px 0}
form.s{display:flex;gap:8px;margin:14px 0;flex-wrap:wrap}
input,select,button{background:#0a1f33;color:var(--tx);border:1px solid var(--line);border-radius:8px;padding:9px 12px;font:inherit}
input[type=text]{flex:1;min-width:200px}button{background:var(--acc);color:#04201c;border:0;font-weight:600;cursor:pointer}
table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:6px 8px;text-align:right;border-bottom:1px solid #16405f}
th{color:var(--mut);font-weight:500;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
th:first-child,td:first-child,td.l,th.l{text-align:left}
.rk{display:inline-block;min-width:26px;text-align:center;border-radius:6px;padding:0 6px;font-weight:700;background:#0a1f33}
.r1{color:#111;background:var(--gold)}.r2{color:#111;background:#9aa5ad}.r3{color:#fff;background:#a5652f}
details{margin:6px 0;border:1px solid var(--line);border-radius:10px;background:#0c2740}
summary{cursor:pointer;padding:9px 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
summary .grow{flex:1}.tot{font-weight:700;color:var(--gold)}
.det{padding:4px 12px 12px;overflow-x:auto}.det table{min-width:560px}
.dt{table-layout:auto}.dt th.n,.dt td.n{width:28px;text-align:center;color:var(--mut)}
.dt .j{text-align:center;width:40px;padding:6px 2px;font-variant-numeric:tabular-nums}.dt td.j{border-left:1px solid #123a58}
.dt .zero{color:var(--mut)}.dt .nm{color:#c9d8e4}.dt tr.first td{border-top:1px solid #1d4a6e}
.dt tr.hd th{padding-top:12px}.dt tr.sum td{border-bottom:0;padding-top:8px}.dt tr.tt td{border-top:1px solid var(--line);font-size:15px;color:var(--gold)}
.el td.c{font-weight:600}.neg{color:var(--bad)}.pos{color:var(--acc)}.sub td{color:var(--mut);font-size:13px}
.pill{font-size:12px;padding:1px 8px;border-radius:99px;border:1px solid var(--line);color:var(--mut)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:8px}
`;

export function layout(title, body) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Rollart Scores</title><style>${CSS}</style></head><body>
<header class="top"><div class="wrap"><a class="logo" href="/">Rollart <b>Scores</b></a>
<a href="/">Patinadores</a><a href="/competiciones">Competiciones</a></div></header>
<div class="wrap">${body}</div></body></html>`;
}

const rk = (n) => (n == null ? `<span class="mut">–</span>` : `<span class="rk ${n <= 3 ? "r" + n : ""}">${n}</span>`);

export function renderSearch({ q, country, people, countries }) {
  const opts = ['<option value="">Todos los países</option>']
    .concat(countries.map((c) => `<option ${c === country ? "selected" : ""}>${esc(c)}</option>`)).join("");
  const list = people.length
    ? people.map((p) => `<a class="card" href="/p/${p.id}" style="display:block;color:inherit">
        <b>${esc(p.name)}</b> <span class="pill">${esc(p.country || "–")}</span>
        <div class="mut" style="font-size:13px">${p.n} participación${p.n === 1 ? "" : "es"}</div></a>`).join("")
    : `<p class="mut">Sin resultados.</p>`;
  return layout("Patinadores", `<h1>Patinadores</h1><p class="mut">Busca por nombre y mira todos sus resultados con detalle.</p>
<form class="s" action="/"><input type="text" name="q" value="${esc(q)}" placeholder="Nombre del patinador…" autofocus>
<select name="country">${opts}</select><button>Buscar</button></form>
<div class="grid">${list}</div>`);
}

function detailHtml(d) {
  if (!d || !Array.isArray(d.elements)) return `<p class="mut">Sin detalle.</p>`;
  const jc = d.judgeCount || 0;
  const jcls = (j) => (j < 0 ? "neg" : j > 0 ? "pos" : "zero");
  const head = (first, second, c3, c4, last) =>
    `<tr class="hd"><th class="n">${first}</th><th class="l">${second}</th><th class="l"></th><th>${c3}</th>` +
    Array.from({ length: jc }, (_, i) => `<th class="j">J${i + 1}</th>`).join("") + `<th>${c4}</th><th>${last}</th></tr>`;
  let rows = head("#", "Elemento", "Base", "QOE", "Total");
  for (const e of d.elements) {
    const n = e.rows.length;
    e.rows.forEach((r, i) => {
      let js;
      if (r.judges?.length) js = r.judges.map((j) => `<td class="j ${jcls(j)}">${sg(j)}</td>`).join("");
      else if (e.judges?.length) js = i === 0 ? e.judges.map((j) => `<td class="j ${jcls(j)}" rowspan="${n}">${sg(j)}</td>`).join("") : "";
      else js = `<td class="j" colspan="${jc}"></td>`;
      const cell = r.flags || r.marks ? ` <span class="mut">${esc(r.marks)}${esc(r.flags)}</span>` : "";
      rows += `<tr class="el ${i === 0 ? "first" : ""}"><td class="n">${i === 0 ? e.n : ""}</td>
<td class="l c">${esc(r.code)}${cell}</td><td class="l nm">${esc(r.name)}${i === 0 && n > 1 ? ` <span class="pill">${esc(e.type)}</span>` : ""}</td>
<td>${f2(r.base)}</td>${js}<td>${sg(r.qoe)}</td><td><b>${f2(r.score)}</b></td></tr>`;
    });
  }
  rows += `<tr class="sum"><td></td><td class="l" colspan="2"><b>TES</b></td><td>${f2(d.baseTotal)}</td><td class="j" colspan="${jc}"></td><td>${sg(d.qoeTotal)}</td><td><b>${f2(d.tes)}</b></td></tr>`;
  rows += head("", "Componentes", "Factor", "", "Puntos");
  for (const c of d.components || []) {
    const js = Array.from({ length: jc }, (_, i) => `<td class="j">${c.judges?.[i] ?? ""}</td>`).join("");
    rows += `<tr class="el first"><td></td><td class="l" colspan="2">${esc(c.name)}</td><td>×${c.factor}</td>${js}<td></td><td><b>${f2(c.score)}</b></td></tr>`;
  }
  rows += `<tr class="sum"><td></td><td class="l" colspan="2"><b>PCS</b></td><td></td><td class="j" colspan="${jc}"></td><td></td><td><b>${f2(d.pcs)}</b></td></tr>`;
  rows += `<tr class="sum"><td></td><td class="l" colspan="2">Deducciones</td><td></td><td class="j" colspan="${jc}"></td><td></td><td>${f2(d.ded)}</td></tr>`;
  rows += `<tr class="sum tt"><td></td><td class="l" colspan="2"><b>Total</b></td><td></td><td class="j" colspan="${jc}"></td><td></td><td><b>${f2(d.total)}</b></td></tr>`;
  return `<div class="det"><table class="dt">${rows}</table></div>`;
}

const resultHtml = (r) => `<details><summary>${rk(r.rank)}<span class="grow"><b>${esc(r.segmentName)}</b></span>
<span class="mut">TES ${f2(r.tes)} · PCS ${f2(r.pcs)} · DED ${f2(r.ded)}</span><span class="tot">${f2(r.total)}</span></summary>${detailHtml(r.detail)}</details>`;

export function renderPerson({ person, groups }) {
  const body = groups.map((g) => `<div class="card"><div><a href="/c/${g.competitionId}"><b>${esc(g.competition)}</b></a>
<span class="pill">${esc(g.season)}</span></div>
<div style="margin:6px 0 2px">${esc(g.event)}${g.partner ? ` · con <a href="/p/${g.partnerId}">${esc(g.partner)}</a>` : ""}
${g.finalRank ? ` · Final: ${rk(g.finalRank)}${g.points != null ? ` <span class="mut">${f2(g.points)} pts</span>` : ""}` : ""}
<span class="mut"> ${esc(g.origin || "")}</span></div>${g.results.map(resultHtml).join("")}</div>`).join("");
  return layout(person.name, `<h1>${esc(person.name)}</h1><p class="mut">${esc(person.country || "")}
${groups.length} participación${groups.length === 1 ? "" : "es"}</p>${body || '<p class="mut">Sin resultados.</p>'}`);
}

export function renderCompetitions(comps) {
  const rows = comps.map((c) => `<a class="card" href="/c/${c.id}" style="display:block;color:inherit"><b>${esc(c.name)}</b>
<span class="pill">${esc(c.season)}</span><div class="mut" style="font-size:13px">${esc(c.location || "")} · ${c.events} pruebas</div></a>`).join("");
  return layout("Competiciones", `<h1>Competiciones</h1><div class="grid">${rows || '<p class="mut">Vacío.</p>'}</div>`);
}

export function renderCompetition({ comp, events }) {
  const body = events.map((e) => `<h2>${esc(e.name)}</h2>` + e.segments.map((s) => `<div class="card"><b>${esc(s.name)}</b>
<table><tr><th>#</th><th class="l">Patinador</th><th>País</th><th>TES</th><th>PCS</th><th>DED</th><th>Total</th></tr>
${s.rows.map((r) => `<tr><td>${rk(r.rank)}</td><td class="l"><a href="/p/${r.personId}">${esc(r.name)}</a>${r.partner ? ` / <a href="/p/${r.partnerId}">${esc(r.partner)}</a>` : ""}</td>
<td>${esc(r.origin || "")}</td><td>${f2(r.tes)}</td><td>${f2(r.pcs)}</td><td>${f2(r.ded)}</td><td><b>${f2(r.total)}</b></td></tr>`).join("")}</table></div>`).join("")).join("");
  return layout(comp.name, `<h1>${esc(comp.name)}</h1><p class="mut">${esc(comp.season)} · ${esc(comp.location || "")}</p>${body}`);
}
