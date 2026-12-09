const { sql } = require("@vercel/postgres");
const {
  validateCodigoEval,
  validateCodigoIdioma,
  mismatchErrorMessage,
  idiomaMismatchMessage,
  parseIdiomaFromCodigo,
  resolveIdioma,
} = require("./eval-codigo");
const bankEs = require("./data/play-bank.json");
const bankEn = require("./data/play-bank-en.json");

function uiFrom(codigo, row) {
  if (row) return resolveIdioma(codigo, row) === "EN" ? "EN" : "ES";
  return parseIdiomaFromCodigo(codigo) === "EN" ? "EN" : "ES";
}

function say(lang, es, en) {
  return lang === "EN" ? en : es;
}

function stripExecScenarios(execMap) {
  const out = {};
  for (const [k, sc] of Object.entries(execMap || {})) {
    out[k] = {
      id: sc.id,
      clipKey: sc.clipKey,
      badge: sc.badge,
      timerSec: sc.timerSec,
      title: sc.title,
      prompt: sc.prompt,
      options: (sc.options || []).map((o) => ({
        id: o.id,
        code: o.code,
        label: o.label,
        desc: o.desc,
      })),
    };
  }
  return out;
}

module.exports = async function handler(req, res) {
  const codigo = String((req.query && req.query.codigo) || "").trim().toUpperCase();
  const hint = codigo ? uiFrom(codigo, null) : "ES";

  if (req.method !== "GET") {
    return res.status(405).json({ error: say(hint, "Solo se permite GET", "Only GET is allowed") });
  }
  if (!codigo) {
    return res.status(400).json({ error: say(hint, "Falta el código", "The code is missing") });
  }

  try {
    const pRes = await sql`
      SELECT *
      FROM participants
      WHERE UPPER(codigo) = UPPER(${codigo})
      LIMIT 1
    `;
    if (!pRes.rows.length) {
      return res.status(404).json({ error: say(hint, "Código no encontrado", "Code not found") });
    }

    const participante = pRes.rows[0];
    const lang = uiFrom(codigo, participante);
    const bank = lang === "EN" ? bankEn : bankEs;

    const checkI = validateCodigoIdioma(codigo, lang, participante);
    if (!checkI.ok) {
      return res.status(403).json({
        error: idiomaMismatchMessage(checkI, lang),
        idioma_mismatch: true,
      });
    }
    const check = validateCodigoEval(codigo, "ADPLAY", participante);
    if (!check.ok) {
      return res.status(403).json({
        error: mismatchErrorMessage(check, lang),
        eval_mismatch: true,
      });
    }

    return res.status(200).json({
      ok: true,
      version: bank.version || (lang === "EN" ? "ADPLAY-EN-v1-banco-servidor" : "ADPLAY-ES-v1-banco-servidor"),
      idioma: lang,
      ROLES: bank.ROLES || [],
      INDUSTRY_SKINS: bank.INDUSTRY_SKINS || [],
      EXEC_SCENARIOS: stripExecScenarios(bank.EXEC_SCENARIOS),
      STYLE_QUESTIONS: bank.STYLE_QUESTIONS || [],
      DEAL_BANK: bank.DEAL_BANK || [],
      FRAMING_TRAPS: bank.FRAMING_TRAPS || [],
      WEATHER_MONTHS: bank.WEATHER_MONTHS || [],
    });
  } catch (err) {
    console.error("banco-play", err);
    const lang = uiFrom(codigo, null);
    return res.status(500).json({
      error: say(lang, "No se pudo cargar la evaluación.", "The assessment could not be loaded."),
    });
  }
};
