// Limpieza de nombres duplicados en la base de datos de Scores.
//   node --import tsx scores/fix-names.mjs          (simula)
//   node --import tsx scores/fix-names.mjs --yes    (aplica)
// 1) Une las grafías de un mismo patinador (lista MERGES: [nombre que se queda, nombre que se une]).
// 2) Separa las parejas guardadas como una sola persona ("A B-C D") en sus dos patinadores.
import { PrismaClient } from "./generated/client/index.js";
import { normalizeName } from "../src/lib/normalizeName.ts";
import { splitTeam } from "./pdfMeta.mjs";

const yes = process.argv.includes("--yes");

const MERGES = [
  // ESP
  ["ALEX SERRADOR SAEZ", "ALEX SERRADOR"],
  ["DANIELA RUIZ RECA", "DANIELA RUIZ"],
  ["LUCÍA RODRÍGUEZ MARTÍNEZ", "LUCÍA RDORÍGUEZ MARTÍNEZ"],
  ["BIEL LLOBET RIBAS", "BIEL RIBAS"],
  ["ALEX RUIZ VALIENTE", "ALEX RUIX VALIENTE"],
  ["OSCAR GRAÑA CHAVARRIA", "OSCAR GRAÑA"],
  ["ELNA FRANCÉS MARÍN", "ELNA FRANCES"],
  ["JOSÉ SAMPOL RODRÍGUEZ", "JOSE SAMPOL"],
  ["PABLO RIEGO VACAS", "PABLO RIEGO"],
  ["SARA APARICIO OMS", "SARA AAPRICIO OMS"],
  ["YERAY FAUS CUDINACH", "YERAY FAUS"],
  ["GERARD TORRO TORREGROSSA", "GERARD TORRÓ"],
  ["EDGAR CABACAS DE JESÚS", "EDGAR CABACAS"],
  ["NATALIA GANGONELLS FREIXA", "NATÀLIA GANGONELLS"],
  ["ERIK ANDREU GERICÓ GONZÁLEZ", "ERIK GERICO GONZALEZ"],
  ["NAROA RUIZ MONGE", "NAROA RUIZ"],
  ["KILIAN GOMIS SANCHEZ", "KILIAN GOMIS"],
  ["ADRIÁN BLANCO DOMÍNGUEZ", "ADRÍAN BLANCO DOMÍNIGUEZ"],
  ["MARTA BLANCO DOMÍNIGUEZ", "MARTA BLANCO DIMINGUEZ"],
  ["AINHOA MAYORLAS BIURRUN", "AINHOA MAYORALAS BIURRUN"],
  ["CLUB PATINATGE ARTISTIC OLOT", "CLUB PATINAGE ARTISTIC OLOT"],
  // ITA
  ["MIRKO MAZZO", "MIRCO MAZZO"],
  ["MARIACLAUDIA PARZIALE", "MARIA CLAUDIA PARZIALE"],
  ["GIACOMO TIBERIO SERAFINI", "GIACOMO SERAFINI"],
  ["ANTHONY RUSSI", "ANTONY RUSSI"],
  ["GHERARDO ALTIERI DEGRASSI", "GHERARDO ALTIERI DE GRASSI"],
  ["ANNA MARIA PAGNOTTA", "ANNAMARIA PAGNOTTA"],
  ["JOSÉ ENRICO INGLESE", "JOSE INGLESE"],
  ["ALESSANDRO BOZZINI", "ALESSADRO BOZZINI"],
  // POR
  ["DIOGO FRANCISCO NOGUEIRA", "DIOGO NOGUEIRA"],
  ["MARTIM PRATA RODRIGUES", "MARTIM RODRIGUES"],
  ["MICAEL PASISHNYK SANTOS", "MICAEL SANTOS"],
  ["CATARINA RIBEIRO COELHO", "CATARINA COELHO"],
  ["TIAGO MESQUITA LEITE", "TIAGO LEITE"],
  ["LEONOR CORREIA OLIVEIRA", "LEONOR OLIVEIRA"],
  ["SANTIAGO PORTAS BARQUEIRA", "SANTIAGO BARQUEIRA"],
  ["GONÇALO MANUEL CUNHA", "GONÇALO CUNHA"],
  ["RITA SOFIA RODRIGUES", "RITA RODRIGUES"],
  ["RODRIGO FERNANDES SILVA", "RODRIGO SILVA"],
  ["EMA PITOCO SOUSA", "EMA SOUSA"],
  ["VÍTOR MORAIS CASTRO", "VÍTOR CASTRO"],
  ["MARIA FREDERICO BARROSO", "MARIA BARROSO"],
  ["SEBASTIÃO RODRIGUES COSTA", "SEBASTIÃO COSTA"],
  ["GUILHERME VIEGAS ROSEIRO", "GUILHERME ROSEIRO"],
  ["LUAN AZEVEDO ANDRADE", "LUAN ANDRADE"],
  ["RITA LOURENÇO AZINHEIRA", "RITA AZINHEIRA"],
  ["RITA CUSTÓDIO AFONSO", "RITA AFONSO"],
  ["JOÃO PEDRO CRUZ", "JOAO CRUZ"],
  ["MADALENA RODRIGUES COSTA", "MADALENA COSTA"],
  ["LETÍCIA CARVALHO MARINHO", "LETÍCIA MARINHO"],
  ["CAROLINA RODRIGUES PEREIRA", "CAROLINA PEREIRA"],
  ["MARGARIDA RODRIGUES COSTA", "MARGARIDA COSTA"],
  ["DIANA SEGURO VIEIRA", "DIANA VIEIRA"],
  ["FRANCISCO NOGUEIRA GONÇALVES", "FRANCISCO GONÇALVES"],
  ["BEATRIZ PINTO BRANDÃO", "BEATRIZ BRANDAO"],
  ["RITA MIRANDA VENDAS", "RITA VENDAS"],
  ["MARTIM SANTOS SOUSA", "MARTIM SOUSA"],
  ["CATARINA CUNHA CRAVEIRO", "CATARINA CRAVEIRO"],
  ["BARBARA LOURENÇO FANECO", "BÁRBARA FANECO"],
  ["ERNESTO JOSÉ SILVA", "ERNESTO SILVA"],
  ["LEONOR SOUSA CARNEIRO", "LEONOR CARNEIRO"],
  ["MARIA CLARA SIMOES", "MARIA SIMÕES"],
  ["MARTIM MAGALHAES MACHADO", "MARTIM MACHADO"],
  // GER / ISR
  ["VALENTINA SOPHIA MARKAKIS", "VALENTINA MARKAKIS"],
  ["LUISA KRISTINA SCHERF", "LUISA SCHERF"],
  ["GUY REEM COHEN", "GUY COHEN"],
  // BRA
  ["ANNA GUIMARÃES FRUCHI", "ANNA FRUCHI"],
  ["LUCAS XAVIER FREITAS BENITE", "LUCAS BENITE"],
  ["LORENA MALBURG SCHEAD", "LORENA SCHEAD"],
  ["LUÍSA MENUZZI DE QUADROS", "LUÍSA MENUZZI"],
  ["LARA ZANON RUSSO", "LARA ZANON"],
  ["HELENA DRESCHER MURILLO", "HELENA MURILLO"],
  ["RAFAEL JOHANN SCHAEFER", "RAFAEL SCHAEFER"],
  ["ANABEL KETTNER DE CARVALHO", "ANABEL DE CARVALHO"],
  ["ANTÔNIA HOMEM CORNELY", "ANTÔNIA CORNELY"],
  ["MANUELA LIZ LAMB MUNCHEN", "MANUELA LIZ MUNCHEN"],
  ["JÚLIA CADORI LENGLER", "JÚLIA LENGLER"],
  ["MARINA MARTINS NETTO", "MARINA NETTO"],
  ["BRUNO PADULA SUZUKI", "BRUNO SUZUKI"],
  ["BIBIANA RUARO SCOPEL DE MORAIS", "BIBIANA DE MORAIS"],
  ["RAFAELA MAI FUJITA ARENA", "RAFAELA ARENA"],
  ["HELENA FRARE FRANCHINI TORRES", "HELENA TORRES"],
  ["LARA SOPHIA KOEPP SOARES", "LARA SOARES"],
  ["FIORELLA CRIVELLARO DE AZEVEDO", "FIORELLA CRIVELLARO"],
  // PAR
  ["NAHIR GUADALUPE SANTACRUZ CÁCERES", "NAHIR SANTACRUZ"],
];

const db = new PrismaClient();
const log = (...a) => console.log(...a);

async function one(name) {
  const rows = await db.person.findMany({ where: { normName: normalizeName(name) } });
  return rows.length === 1 ? rows[0] : rows.length ? "ambiguo" : null;
}

// Categorías en las que ha competido una persona (como patinador principal o como pareja).
async function cats(person) {
  const rows = await db.entry.findMany({
    where: { OR: [{ personId: person.id }, { partnerId: person.id }] },
    select: { event: { select: { category: true } } },
  });
  return new Set(rows.map((r) => r.event.category ?? "?"));
}

async function merge(keep, drop) {
  const own = await db.entry.findMany({ where: { personId: drop.id } });
  const keepEntries = await db.entry.findMany({ where: { personId: keep.id } });
  const keepByEvent = new Map(keepEntries.map((e) => [e.eventId, e]));
  const movable = own.filter((e) => !keepByEvent.has(e.eventId));
  // Misma prueba con las dos grafías (p.ej. el corto con una y el libre con otra): se fusionan
  // las dos participaciones en una, pasando los resultados de segmento a la del principal.
  const fusable = own.filter((e) => keepByEvent.has(e.eventId));
  // Si en esa prueba los dos nombres tienen resultado en el MISMO segmento, no pueden ser la misma
  // persona (nadie compite dos veces en el mismo segmento): no se une nada.
  for (const e of fusable) {
    const target = keepByEvent.get(e.eventId);
    const a = new Set((await db.segmentResult.findMany({ where: { entryId: target.id }, select: { segmentId: true } })).map((r) => r.segmentId));
    const b = await db.segmentResult.findMany({ where: { entryId: e.id }, select: { segmentId: true } });
    if (b.some((r) => a.has(r.segmentId))) return { blocked: true, moved: 0, fused: 0 };
  }
  if (yes) {
    for (const e of movable) await db.entry.update({ where: { id: e.id }, data: { personId: keep.id } });
    for (const e of fusable) {
      const target = keepByEvent.get(e.eventId);
      const have = new Set((await db.segmentResult.findMany({ where: { entryId: target.id }, select: { segmentId: true } })).map((r) => r.segmentId));
      for (const r of await db.segmentResult.findMany({ where: { entryId: e.id } })) {
        if (!have.has(r.segmentId)) await db.segmentResult.update({ where: { id: r.id }, data: { entryId: target.id } });
      }
      const data = {};
      if (target.finalRank == null && e.finalRank != null) data.finalRank = e.finalRank;
      if (target.points == null && e.points != null) data.points = e.points;
      if (target.partnerId == null && e.partnerId != null) data.partnerId = e.partnerId;
      if (target.country == null && e.country != null) data.country = e.country;
      if (target.club == null && e.club != null) data.club = e.club;
      if (Object.keys(data).length) await db.entry.update({ where: { id: target.id }, data });
      await db.entry.delete({ where: { id: e.id } });
    }
    await db.entry.updateMany({ where: { partnerId: drop.id }, data: { partnerId: keep.id } });
    await db.personAlias.updateMany({ where: { personId: drop.id }, data: { personId: keep.id } });
    await db.personAlias.upsert({ where: { alias: drop.normName }, create: { personId: keep.id, alias: drop.normName }, update: { personId: keep.id } });
    const left = await db.entry.count({ where: { OR: [{ personId: drop.id }, { partnerId: drop.id }] } });
    if (!left) await db.person.delete({ where: { id: drop.id } });
    else log(`   (conflicto: "${drop.name}" conserva ${left} participaciones)`);
  }
  return { moved: movable.length, fused: fusable.length };
}

try {
  log(yes ? "== APLICANDO ==" : "== SIMULACIÓN ==");
  let merged = 0;
  const problems = [];
  for (const [k, d] of MERGES) {
    const keep = await one(k);
    const drop = await one(d);
    if (!keep || !drop || keep === "ambiguo" || drop === "ambiguo") {
      // Ya unido en una pasada anterior, o el nombre no existe: no es un error.
      if (keep && !drop) continue;
      problems.push(`${k} <- ${d}: ${!keep ? "no existe el principal" : drop === "ambiguo" || keep === "ambiguo" ? "nombre ambiguo" : "ok"}`);
      continue;
    }
    if (keep.id === drop.id) continue;
    // Misma temporada => deben coincidir en categoría (y en país). Si no comparten ninguna, no se une.
    const ck = await cats(keep);
    const cd = await cats(drop);
    const same = [...cd].some((c) => ck.has(c));
    if (!same || (keep.country && drop.country && keep.country !== drop.country)) {
      problems.push(`${k} <- ${d}: NO se une (categorías ${[...ck].join("/")} vs ${[...cd].join("/")}${keep.country !== drop.country ? ", país distinto" : ""})`);
      continue;
    }
    const n = await merge(keep, drop);
    if (n.blocked) {
      problems.push(`${k} <- ${d}: NO se une (los dos compiten en el mismo segmento de una prueba: personas distintas)`);
      continue;
    }
    merged++;
    log(`  unir: "${drop.name}" -> "${keep.name}" (${n.moved} participaciones${n.fused ? `, ${n.fused} fusionadas con otra de la misma prueba` : ""})`);
  }
  log(`\nUniones: ${merged}`);
  if (problems.length) log("Revisar:\n  " + problems.join("\n  "));

  // 2) Parejas guardadas como una sola persona: "A B-C D"
  log("\n== Parejas guardadas como una sola persona ==");
  const all = await db.person.findMany();
  let split = 0;
  for (const p of all) {
    const parts = splitTeam(p.name);
    if (parts.length !== 2) continue;
    const entries = await db.entry.findMany({ where: { personId: p.id } });
    if (!entries.length) continue;
    const find = async (nm) => {
      const rows = await db.person.findMany({ where: { normName: normalizeName(nm) } });
      return rows.find((r) => r.country === p.country) ?? rows[0] ?? null;
    };
    log(`  separar: "${p.name}" -> "${parts[0]}" + "${parts[1]}" (${entries.length} participaciones)`);
    split++;
    if (!yes) continue;
    const mk = async (nm) =>
      (await find(nm)) ?? (await db.person.create({ data: { name: nm, normName: normalizeName(nm), country: p.country } }));
    const a = await mk(parts[0]);
    const b = await mk(parts[1]);
    for (const e of entries) await db.entry.update({ where: { id: e.id }, data: { personId: a.id, partnerId: b.id } });
    const left = await db.entry.count({ where: { OR: [{ personId: p.id }, { partnerId: p.id }] } });
    if (!left) await db.person.delete({ where: { id: p.id } });
  }
  log(`\nParejas separadas: ${split}`);
  if (!yes) log("\n(Simulación: no se ha cambiado nada. Añade --yes para aplicar.)");
} finally {
  await db.$disconnect();
}
