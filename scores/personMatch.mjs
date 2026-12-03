import { normalizeName } from "../src/lib/normalizeName.ts";

// Clave sin orden de palabras ni signos: "GARCIA-LOPEZ Juan" == "Juan Garcia Lopez".
const tokenKey = (norm) => norm.replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).sort().join(" ");

const accents = (s) => (s.match(/[^\x00-\x7F]/g) || []).length;

// Encuentra (o crea) a la Persona de un resultado. Devuelve { person, how }
// con how = "matched" | "created" | "homonym" | "ambiguous" para que el
// importador lo enseñe y puedas revisar los casos dudosos.
export async function resolvePerson(db, name, country) {
  const norm = normalizeName(name);
  const alias = await db.personAlias.findUnique({ where: { alias: norm } });
  let cands;
  let viaSubset = false;
  if (alias) {
    const p = await db.person.findUnique({ where: { id: alias.personId } });
    cands = p ? [p] : [];
  } else {
    cands = await db.person.findMany({ where: { normName: norm } });
    if (!cands.length) {
      // Mismo nombre con otro orden de palabras / guiones / puntos.
      if (!db.__tokenIdx) {
        db.__tokenIdx = new Map();
        for (const p of await db.person.findMany()) {
          const k = tokenKey(p.normName);
          db.__tokenIdx.set(k, [...(db.__tokenIdx.get(k) || []), p]);
        }
      }
      cands = db.__tokenIdx.get(tokenKey(norm)) || [];
    }
    if (!cands.length && country) {
      // "Madalena Costa" == "Madalena Rodrigues Costa": mismo país y las palabras de uno
      // (mínimo 2) están todas en el otro. Solo si hay UNA persona candidata.
      if (!db.__people) db.__people = await db.person.findMany();
      const mine = tokenKey(norm).split(" ");
      const hits = db.__people.filter((p) => {
        if (p.country !== country) return false;
        const theirs = tokenKey(p.normName).split(" ");
        const [small, big] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine];
        return small.length >= 2 && small.every((t) => big.includes(t));
      });
      if (hits.length === 1) {
        cands = hits;
        viaSubset = true;
      }
    }
  }
  let match = null;
  let how = "created";
  if (cands.length === 1) {
    const c = cands[0];
    if (!country || !c.country || c.country === country) {
      match = c;
      how = "matched";
    } else how = "homonym"; // mismo nombre, país distinto: se crea otra persona
  } else if (cands.length > 1) {
    match = cands.find((c) => c.country === country) || null;
    if (match) how = "matched";
    else if (!country) {
      match = cands[0];
      how = "ambiguous";
    } else how = "homonym";
  }
  if (!match) {
    const person = await db.person.create({ data: { name, normName: norm, country: country || null } });
    if (db.__people) db.__people.push(person);
    if (db.__tokenIdx) {
      const k = tokenKey(norm);
      db.__tokenIdx.set(k, [...(db.__tokenIdx.get(k) || []), person]);
    }
    return { person, how };
  }
  const data = {};
  if (country && !match.country) data.country = country;
  if (accents(name) > accents(match.name)) data.name = name;
  if (viaSubset) {
    // Se queda el nombre más completo. NO se guarda alias: con nombres comunes ("Pau Garcia") un
    // alias fijaría la unión para siempre y mezclaría a dos personas distintas. Así, si más
    // adelante hay dos candidatos, se crea otra ficha en vez de adivinar.
    if (name.split(/\s+/).length > match.name.split(/\s+/).length) data.name = name;
    console.log(`   PARECIDO: "${name}" se ha unido a "${match.name}" (mismo país, nombre parcial). Revísalo.`);
    (globalThis.__parecidos ||= []).push(`"${name}" -> "${match.name}" [${country}] id:${match.id}`);
  }
  if (Object.keys(data).length) match = await db.person.update({ where: { id: match.id }, data });
  return { person: match, how };
}
