import Link from "next/link";
import { getLocale } from "@/lib/i18n/getLocale";
import { intlLocale } from "@/lib/i18n/config";

export const f2 = (n: number | null | undefined) => (n == null ? "–" : Number(n).toFixed(2));

export function RankBadge({ rank }: { rank: number | null | undefined }) {
  if (rank == null) return <span className="text-ice-100/40">–</span>;
  const cls =
    rank === 1
      ? "bg-gold text-black"
      : rank === 2
      ? "bg-silver text-black"
      : rank === 3
      ? "bg-bronze text-white"
      : "bg-white/10 text-ice-100";
  return (
    <span className={`inline-flex min-w-[1.5rem] justify-center rounded-md px-1 text-[11px] font-bold leading-5 sm:px-1.5 sm:text-xs ${cls}`}>
      {rank}
    </span>
  );
}

const IOC: Record<string, string> = {ESP:"ES",ITA:"IT",FRA:"FR",GER:"DE",GBR:"GB",USA:"US",CAN:"CA",ARG:"AR",BRA:"BR",CHI:"CL",COL:"CO",MEX:"MX",URU:"UY",PAR:"PY",PER:"PE",VEN:"VE",ECU:"EC",BOL:"BO",POR:"PT",NED:"NL",BEL:"BE",SUI:"CH",AUT:"AT",CZE:"CZ",SVK:"SK",POL:"PL",HUN:"HU",ROU:"RO",BUL:"BG",GRE:"GR",TUR:"TR",UKR:"UA",RUS:"RU",BLR:"BY",LAT:"LV",LTU:"LT",EST:"EE",FIN:"FI",SWE:"SE",NOR:"NO",DEN:"DK",ISL:"IS",IRL:"IE",SLO:"SI",CRO:"HR",SRB:"RS",BIH:"BA",MKD:"MK",ALB:"AL",MDA:"MD",GEO:"GE",ARM:"AM",AZE:"AZ",KAZ:"KZ",UZB:"UZ",ISR:"IL",CYP:"CY",MLT:"MT",LUX:"LU",AND:"AD",MON:"MC",SMR:"SM",LIE:"LI",JPN:"JP",CHN:"CN",KOR:"KR",PRK:"KP",TPE:"TW",HKG:"HK",MAC:"MO",IND:"IN",PAK:"PK",THA:"TH",SGP:"SG",MAS:"MY",INA:"ID",PHI:"PH",VIE:"VN",AUS:"AU",NZL:"NZ",RSA:"ZA",EGY:"EG",MAR:"MA",TUN:"TN",ALG:"DZ",NAM:"NA",KEN:"KE",CRC:"CR",PAN:"PA",GUA:"GT",ESA:"SV",HON:"HN",NCA:"NI",DOM:"DO",PUR:"PR",CUB:"CU",JAM:"JM",TTO:"TT",BER:"BM",IRI:"IR",UAE:"AE",KSA:"SA",QAT:"QA",LBN:"LB",JOR:"JO",MNE:"ME",KOS:"XK"};
// Bandera (imagen, funciona en cualquier sistema) + código en pantallas anchas.
// Acepta código IOC de 3 letras (ESP) o ISO de 2 (ES). Si no es un país ("WS", clubes), muestra el texto.
export function Flag({ code, className = "" }: { code?: string | null; className?: string }) {
  if (!code) return null;
  const iso = /^[A-Z]{3}$/.test(code) ? IOC[code] : /^[A-Z]{2}$/.test(code) && code !== "WS" ? code : undefined;
  if (!iso) return <span className={className}>{code}</span>;
  const lc = iso.toLowerCase();
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${className}`} title={code}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`https://flagcdn.com/w20/${lc}.png`}
        srcSet={`https://flagcdn.com/w40/${lc}.png 2x`}
        width={18}
        height={13}
        alt={code}
        loading="lazy"
        className="inline-block h-[13px] w-[18px] rounded-[2px] object-cover"
      />
      <span className="hidden sm:inline">{code}</span>
    </span>
  );
}

type PersonLite = { id: string; name: string };

export function SkaterLink({ person, partner }: { person: PersonLite; partner?: PersonLite | null }) {
  return (
    <span>
      <Link href={`/scores/p/${person.id}`} className="text-accent hover:underline">
        {person.name}
      </Link>
      {partner && (
        <>
          {" / "}
          <Link href={`/scores/p/${partner.id}`} className="text-accent hover:underline">
            {partner.name}
          </Link>
        </>
      )}
    </span>
  );
}

export function Crumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav className="text-xs text-ice-100/50 flex flex-wrap gap-1.5">
      {items.map((it, i) => (
        <span key={i} className="flex gap-1.5">
          {it.href ? (
            <Link href={it.href} className="hover:text-ice-50 hover:underline">
              {it.label}
            </Link>
          ) : (
            <span className="text-ice-100/80">{it.label}</span>
          )}
          {i < items.length - 1 && <span>/</span>}
        </span>
      ))}
    </nav>
  );
}

export function NotConfigured() {
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm text-amber-100">
      Falta la variable <code>SCORES_DATABASE_URL</code> (la base de datos de Scores).
    </div>
  );
}

export function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toLocaleDateString(intlLocale(getLocale()), { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}
