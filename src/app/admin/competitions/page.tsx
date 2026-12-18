"use client";

import { useState, useEffect } from "react";
import AdminNav from "../AdminNav";
import { COMMON_TIMEZONES } from "@/lib/timezone";
import { CIRCUITS, MODALITIES, DATE_STATUSES, circuitLabel, modalityLabel } from "@/lib/competitionMeta";

export default function AdminCompetitionsPage() {
  const [competitions, setCompetitions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Formulario
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timezone, setTimezone] = useState("America/Asuncion");
  const [season, setSeason] = useState("2027");
  const [website, setWebsite] = useState("");
  const [circuit, setCircuit] = useState("");
  const [modalities, setModalities] = useState<string[]>([]);
  const [dateStatus, setDateStatus] = useState("");

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setLocation("");
    setWebsite("");
    setStartDate("");
    setEndDate("");
    setTimezone("America/Asuncion");
    setSeason("2027");
    setCircuit("");
    setModalities([]);
    setDateStatus("");
  };

  const toggleModality = (m: string) =>
    setModalities((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));

  const loadCompetitions = async () => {
    setLoading(true);
    const res = await fetch("/api/admin/competitions");
    const data = await res.json();
    if (Array.isArray(data)) setCompetitions(data);
    setLoading(false);
  };

  useEffect(() => {
    loadCompetitions();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = editingId ? "PUT" : "POST";
    const fields = { name, location, website, startDate, endDate, timezone, season, circuit, modalities, dateStatus };
    const body = editingId ? { id: editingId, ...fields } : fields;

    const res = await fetch("/api/admin/competitions", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      resetForm();
      loadCompetitions();
    }
  };

  const handleEdit = (comp: any) => {
    setEditingId(comp.id);
    setName(comp.name);
    setLocation(comp.location || "");
    setStartDate(comp.startDate ? comp.startDate.substring(0, 10) : "");
    setEndDate(comp.endDate ? comp.endDate.substring(0, 10) : "");
    setTimezone(comp.timezone || "America/Asuncion");
    setSeason(comp.season || "2027");
    setWebsite(comp.website || "");
    setCircuit(comp.circuit || "");
    setModalities(Array.isArray(comp.modalities) ? comp.modalities : []);
    setDateStatus(comp.dateStatus || "");
  };

  const handleDelete = async (id: string, compName: string) => {
    if (!confirm(`¿Eliminar la competición "${compName}" y todos sus eventos asociados?`)) return;
    const res = await fetch(`/api/admin/competitions?id=${id}`, { method: "DELETE" });
    if (res.ok) loadCompetitions();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-black text-slate-50">🏆 Gestión de Competiciones</h1>
          <p className="text-xs text-slate-400 mt-1">Crea nuevos campeonatos, modifica sedes/fechas o elimínalos.</p>
        </div>

        <AdminNav />

        {/* Formulario */}
        <form onSubmit={handleSave} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-indigo-400">
            {editingId ? "✏️ Editar Competición" : "➕ Crear Competición"}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <input
              type="text"
              placeholder="Nombre del Campeonato (ej: Artistic Skating European Championship)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-100 md:col-span-2"
              required
            />
            <input
              type="text"
              placeholder="Sede / Ciudad (ej: Ponte di Legno)"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-100 md:col-span-2"
            />
            <input
              type="url"
              placeholder="Web oficial o streaming (opcional, ej: https://...)"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-100 md:col-span-2"
            />
            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Circuito</label>
              <select
                value={circuit}
                onChange={(e) => setCircuit(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-100"
              >
                <option value="">— Sin circuito —</option>
                {CIRCUITS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Modalidades (marca todas las que tenga)</label>
              <div className="flex flex-wrap gap-1.5">
                {MODALITIES.map((m) => {
                  const on = modalities.includes(m.value);
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => toggleModality(m.value)}
                      aria-pressed={on}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] transition ${
                        on
                          ? "bg-indigo-600 border-indigo-400 text-white font-semibold"
                          : "bg-slate-950 border-slate-700 text-slate-400 hover:border-slate-500"
                      }`}
                    >
                      {on ? "✓ " : ""}
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Zona horaria de la sede (las horas de los eventos se escriben en esta zona)</label>
              <input
                type="text"
                list="tz-list"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Europe/Madrid"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-100"
                required
              />
              <datalist id="tz-list">
                {COMMON_TIMEZONES.map((z: any) => {
                  const v = typeof z === "string" ? z : z.value ?? z.id;
                  return <option key={v} value={v} />;
                })}
              </datalist>
            </div>
            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Temporada</label>
              <input
                type="text"
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                placeholder="2027"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-100"
                required
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="text-slate-400 text-[11px]">Estado de las fechas</label>
              <select
                value={dateStatus}
                onChange={(e) => setDateStatus(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-slate-100"
              >
                <option value="">Fechas confirmadas</option>
                {DATE_STATUSES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
              {dateStatus === "TBD" && (
                <p className="text-[11px] text-slate-500">Las fechas son opcionales: si las dejas vacías, la competición sale en "Fecha por determinar" de su año.</p>
              )}
            </div>
            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Fecha de Inicio</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-100"
                required={dateStatus !== "TBD"}
              />
            </div>
            <div className="space-y-1">
              <label className="text-slate-400 text-[11px]">Fecha de Fin</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-slate-100"
                required={dateStatus !== "TBD"}
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-4 py-2 rounded-xl text-xs transition"
            >
              {editingId ? "Guardar Cambios" : "Crear Campeonato"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="bg-slate-800 text-slate-300 px-3 py-2 rounded-xl text-xs"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        {/* Lista */}
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Campeonatos Registrados ({competitions.length})
          </h2>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden divide-y divide-slate-800">
            {loading ? (
              <div className="p-4 text-xs text-center text-slate-400">Cargando competiciones...</div>
            ) : competitions.length === 0 ? (
              <div className="p-4 text-xs text-center text-slate-400">No hay competiciones creadas todavía.</div>
            ) : (
              competitions.map((c) => (
                <div key={c.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div>
                    <h3 className="font-bold text-slate-100 text-sm">{c.name}</h3>
                    <p className="text-slate-400 text-[11px] mt-0.5">
                      📍 {c.location || "Sin sede"} • {c._count?.events || 0} pruebas vinculadas
                    </p>
                    <p className="text-slate-500 text-[11px] mt-0.5">
                      {c.season} • {c.dateStatus === "TBD" ? "Fecha por determinar" : c.dateStatus === "PROVISIONAL" ? "Fechas provisionales" : "Fechas confirmadas"} •{" "}
                      {c.circuit ? circuitLabel(c.circuit) : "Sin circuito"} •{" "}
                      {Array.isArray(c.modalities) && c.modalities.length
                        ? c.modalities.map((m: string) => modalityLabel(m)).join(", ")
                        : "Sin modalidades"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleEdit(c)}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[11px]"
                    >
                      Editar
                    </button>
                    <button
                      onClick={() => handleDelete(c.id, c.name)}
                      className="px-2.5 py-1 bg-red-600/20 hover:bg-red-600/40 text-red-300 rounded text-[11px]"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}