/**
 * ADALYGN Play — listar / cargar perfiles Solo terminados para el Back Room (dyad).
 * GET ?list=1&idioma=EN|ES&q=&limit= → lista (nombre + código PRO-ADPLAY)
 * GET ?codigo=PRO-ADPLAY-… → perfil sellado (profileCode + campos BD)
 *
 * No pide pegar AD2; el cliente carga por código de evaluación o elige de la lista.
 */
"use strict";

const { sql } = require("@vercel/postgres");

function asObject(raw) {
  let value = raw;
  for (let i = 0; i < 2 && typeof value === "string"; i++) {
    try {
      value = JSON.parse(value);
    } catch (e) {
      return null;
    }
  }
  if (!value || typeof value !== "object") return null;
  return value;
}

function isPlayCodigo(codigo) {
  return String(codigo || "").toUpperCase().includes("ADPLAY");
}

function codeLang(codigo) {
  const parts = String(codigo || "")
    .toUpperCase()
    .split("-")
    .filter(Boolean);
  // PRO-ADPLAY-EN-XXXX → EN
  if (parts[1] === "ADPLAY" && parts[2]) return parts[2];
  return "";
}

function displayName(attempt, resultados) {
  const r = resultados || {};
  const pila = String(r.nombre_pila || "").trim();
  const ape = String(r.apellido || "").trim();
  if (ape && pila) return `${ape}, ${pila}`.trim();
  if (ape) return ape;
  if (pila) return pila;
  // Intentos viejos: attempts.nombre a veces trae "NOMBRE APELLIDO" en una línea
  const one = String(attempt.nombre || "").trim();
  if (one) {
    const parts = one.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const last = parts[parts.length - 1];
      const first = parts.slice(0, -1).join(" ");
      return `${last}, ${first}`;
    }
    return one;
  }
  return attempt.codigo || "—";
}

function sortKeyApellido(nombreDisplay, resultados, attempt) {
  const r = resultados || {};
  const ape = String(r.apellido || "").trim();
  if (ape) return ape.toUpperCase();
  const fromDisplay = String(nombreDisplay || "").split(",")[0].trim();
  if (fromDisplay) return fromDisplay.toUpperCase();
  return String(attempt.nombre || attempt.codigo || "").toUpperCase();
}

function hasPlayProfile(resultados) {
  const r = resultados || {};
  if (r.profileCode) return true;
  if (r.styleName) return true;
  if (Array.isArray(r.gauges) && r.gauges.length) return true;
  if (r.econometrics && (r.econometrics.lambda != null || r.econometrics.rho != null)) return true;
  return false;
}

function rowToListItem(row) {
  const res = asObject(row.resultados) || {};
  const nombre = displayName(row, res);
  return {
    codigo: row.codigo,
    nombre,
    apellido: String(res.apellido || "").trim() || null,
    nombre_pila: String(res.nombre_pila || "").trim() || null,
    sortKey: sortKeyApellido(nombre, res, row),
    institucion: row.institucion || null,
    fecha: row.created_at || null,
    idioma: String(res.idioma || codeLang(row.codigo) || "").toUpperCase() || null,
    styleName: res.styleName || null,
    role: res.role || null,
  };
}

async function listPlayProfiles(limit, idioma, q) {
  const lim = Math.min(Math.max(Number(limit) || 80, 1), 200);
  const lang = String(idioma || "").trim().toUpperCase();
  const query = String(q || "").trim().toUpperCase();

  const r = await sql`
    SELECT DISTINCT ON (UPPER(codigo))
      codigo, nombre, institucion, resultados, created_at
    FROM attempts
    WHERE UPPER(codigo) LIKE '%ADPLAY%'
    ORDER BY UPPER(codigo), created_at DESC
    LIMIT ${lim}
  `;

  let rows = (r.rows || []).filter((row) => hasPlayProfile(asObject(row.resultados) || {}));

  if (lang === "EN" || lang === "ES") {
    rows = rows.filter((row) => {
      const res = asObject(row.resultados) || {};
      const id = String(res.idioma || codeLang(row.codigo) || "").toUpperCase();
      return id === lang;
    });
  }

  if (query) {
    rows = rows.filter((row) => {
      const item = rowToListItem(row);
      const hay = `${item.codigo} ${item.nombre} ${item.institucion || ""}`.toUpperCase();
      return hay.includes(query);
    });
  }

  // Orden alfabético por apellido (luego nombre / código)
  const items = rows.map(rowToListItem);
  items.sort((a, b) => {
    const ka = String(a.sortKey || a.nombre || "").toUpperCase();
    const kb = String(b.sortKey || b.nombre || "").toUpperCase();
    if (ka < kb) return -1;
    if (ka > kb) return 1;
    const na = String(a.nombre || "").toUpperCase();
    const nb = String(b.nombre || "").toUpperCase();
    if (na < nb) return -1;
    if (na > nb) return 1;
    return String(a.codigo || "").localeCompare(String(b.codigo || ""));
  });

  return items;
}

async function latestPlayAttempt(codigo) {
  const c = String(codigo || "").trim().toUpperCase();
  if (!c || !isPlayCodigo(c)) return null;
  const r = await sql`
    SELECT *
    FROM attempts
    WHERE UPPER(codigo) = UPPER(${c})
    ORDER BY created_at DESC
    LIMIT 1
  `;
  return r.rows[0] || null;
}

function profilePayload(attempt) {
  const resultados = asObject(attempt.resultados) || {};
  if (!hasPlayProfile(resultados)) {
    return { ok: false, error: "Este código aún no tiene un perfil Play terminado." };
  }
  return {
    ok: true,
    codigo: attempt.codigo,
    nombre: displayName(attempt, resultados),
    institucion: attempt.institucion || null,
    fecha: attempt.created_at || null,
    idioma: String(resultados.idioma || codeLang(attempt.codigo) || "").toUpperCase() || null,
    profileCode: resultados.profileCode || null,
    styleId: resultados.styleId || null,
    styleName: resultados.styleName || null,
    role: resultados.role || null,
    skin: resultados.skin || null,
    execProfile: resultados.execProfile || null,
    econometrics: resultados.econometrics || null,
    styleSummary: resultados.styleSummary || null,
    gauges: Array.isArray(resultados.gauges) ? resultados.gauges : null,
  };
}

module.exports = async function handler(req, res) {
  try {
    if (req.method !== "GET") {
      return res.status(405).json({ error: "Solo GET" });
    }

    if (String(req.query.list || "") === "1") {
      const profiles = await listPlayProfiles(req.query.limit, req.query.idioma, req.query.q);
      return res.status(200).json({ ok: true, profiles });
    }

    const codigo = String(req.query.codigo || "").trim().toUpperCase();
    if (!codigo) {
      return res.status(400).json({ error: "Indica codigo o list=1" });
    }
    if (!isPlayCodigo(codigo)) {
      return res.status(400).json({ error: "El código no es ADPLAY." });
    }

    const attempt = await latestPlayAttempt(codigo);
    if (!attempt) {
      return res.status(404).json({ error: "No hay intento Play para ese código." });
    }

    const payload = profilePayload(attempt);
    if (!payload.ok) {
      return res.status(400).json({ error: payload.error });
    }

    const wantLang = String(req.query.idioma || "").trim().toUpperCase();
    if ((wantLang === "EN" || wantLang === "ES") && payload.idioma && payload.idioma !== wantLang) {
      return res.status(400).json({
        error: "El idioma del perfil no coincide con esta sala bilateral.",
      });
    }

    return res.status(200).json(payload);
  } catch (err) {
    console.error("pair-play", err);
    return res.status(500).json({
      error: "No se pudo cargar perfiles Play.",
      detail: err.message,
    });
  }
};
