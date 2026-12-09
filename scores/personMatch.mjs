import { normalizeName } from "../src/lib/normalizeName.ts";

// Clave sin orden de palabras ni signos: "GARCIA-LOPEZ Juan" == "Juan Garcia Lopez".
const tokenKey = (norm) => norm.replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean).sort().join(" ");


// Algunos PDFs escriben la tilde al revés (CÌGARZON, MARÌA, BOLLAÌN): acento grave donde va el agudo.
// Ì y Ù no existen en español, portugués ni catalán, así que se corrigen siempre salvo en Italia (ITA).
// È Ò À sí existen en catalán (ESP, AND) y À en portugués (POR, BRA), y en italiano y francés: solo se corrigen
// en países hispanohablantes de América. En el resto no se toca (fix-accents.mjs los lista para revisarlos a mano).
const LATAM = new Set(["COL", "ARG", "CHI", "MEX", "URU", "PAR", "PER", "VEN", "ECU", "BOL", "CRC", "CUB", "DOM", "PAN", "GUA", "ESA", "HON", "NCA", "PUR"]);
const ACUTE = { "Ì": "Í", "ì": "í", "Ù": "Ú", "ù": "ú", "È": "É", "è": "é", "Ò": "Ó", "ò": "ó", "À": "Á", "à": "á" };
export function fixGrave(name, country) {
  if (!name) return name;
  const c = (country || "").toUpperCase();
  const set = LATAM.has(c) ? "ÌìÙùÈèÒòÀà" : c === "ITA" ? "" : "ÌìÙù";
  if (!set) return name;
  return name.replace(new RegExp(`[${set}]`, "g"), (ch) => ACUTE[ch]);
}
// Los que NO se corrigen solos (pueden ser legítimos): para revisarlos.
export const dudosoGrave = (name, country) => name !== fixGrave(name, country) ? false : /[ÈèÒòÀà]/.test(name) && /^(ESP|AND|POR|BRA)$/i.test(country || "");

const accents = (s) => (s.match(/[^\x00-\x7F]/g) || []).length;

// Encuentra (o crea) a la Persona de un resultado. Devuelve { person, how }
// con how = "matched" | "created" | "homonym" | "ambiguous" para que el
// importador lo enseñe y puedas revisar los casos dudosos.
export async function resolvePerson(db, name, country) {
  // Las actas portuguesas traen el nº de licencia delante del nombre ("71183 MADALENA ..."): se quita.
  name = fixGrave(name, country).replace(/^\s*(?:\d{3,}\s*-\s*)*\d{3,}\s+/, "");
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
