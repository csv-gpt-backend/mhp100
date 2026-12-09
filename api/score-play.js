// Auto-extracted 100% verbatim from ADALYGN_Solo.jsx / ADALYGN_Solo_ES.jsx
// Server-side scoring for ADPLAY (no formula changes).
const bankEs = require('./data/play-bank.json');
const bankEn = require('./data/play-bank-en.json');

function hydrateExecLogs(execLogs, bank) {
  const out = {};
  const scMap = (bank && bank.EXEC_SCENARIOS) || {};
  for (const [k, v] of Object.entries(execLogs || {})) {
    if (!v || typeof v !== 'object') continue;
    const sc = scMap[k];
    const opts = (sc && sc.options) || [];
    const match = opts.find((o) => o.id === v.id || (v.code && o.code === v.code));
    out[k] = match ? { ...v, ...match } : { ...v };
  }
  return out;
}

function buildEngine(lang) {
  const bank = lang === 'EN' ? bankEn : bankEs;
  const DEAL_BANK = bank.DEAL_BANK;
  const FRAMING_TRAPS = bank.FRAMING_TRAPS;
  const WEATHER_MONTHS = bank.WEATHER_MONTHS;
  if (lang === 'EN') {
    return (function() {
const LAMBDA_GRID = [0.75, 1.15, 1.6, 2.05, 2.55, 3.15];
const RHO_GRID = [0.45, 0.62, 0.78, 0.9, 1.0, 1.12];
const MU_GRID = [1.8, 3.6, 6.5];

const PARAM_GRID = [];
for (let li = 0; li < LAMBDA_GRID.length; li++) {
  for (let ri = 0; ri < RHO_GRID.length; ri++) {
    for (let mi = 0; mi < MU_GRID.length; mi++) {
      PARAM_GRID.push({
        idx: PARAM_GRID.length,
        lambda: LAMBDA_GRID[li],
        rho: RHO_GRID[ri],
        mu: MU_GRID[mi],
      });
    }
  }
}


function ptUtility(x, lambda, rho) {
  const s = x / 50;
  if (s >= 0) return Math.pow(Math.max(s, 1e-6), rho);
  return -lambda * Math.pow(Math.abs(s), rho);
}

function probChooseRisky(deal, param) {
  const uSafe = ptUtility(deal.safe, param.lambda, param.rho);
  const uRisky =
    deal.p * ptUtility(deal.high, param.lambda, param.rho) +
    (1 - deal.p) * ptUtility(deal.low, param.lambda, param.rho);
  const diff = param.mu * (uRisky - uSafe);
  const clamped = Math.max(-20, Math.min(20, diff));
  return 1 / (1 + Math.exp(-clamped));
}

function buildPriorFromStyle(styleAnswers) {
  const riskSum = styleAnswers.reduce((acc, a) => acc + a.risk, 0);
  const calmSum = styleAnswers.reduce((acc, a) => acc + a.calm, 0);
  const targetLambda = Math.max(0.9, Math.min(3.0, 1.9 - riskSum * 0.16 - calmSum * 0.08));
  const targetRho = Math.max(0.5, Math.min(1.08, 0.85 + riskSum * 0.04));

  const weights = PARAM_GRID.map((p) => {
    const dL = (p.lambda - targetLambda) / 0.95;
    const dR = (p.rho - targetRho) / 0.32;
    const priorBump = Math.exp(-0.35 * (dL * dL + dR * dR));
    return 0.3 + 0.7 * priorBump;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}

function posteriorSummary(probs) {
  let meanL = 0,
    meanR = 0,
    meanM = 0;
  for (let i = 0; i < PARAM_GRID.length; i++) {
    meanL += probs[i] * PARAM_GRID[i].lambda;
    meanR += probs[i] * PARAM_GRID[i].rho;
    meanM += probs[i] * PARAM_GRID[i].mu;
  }
  let varL = 0,
    varR = 0;
  for (let i = 0; i < PARAM_GRID.length; i++) {
    varL += probs[i] * Math.pow(PARAM_GRID[i].lambda - meanL, 2);
    varR += probs[i] * Math.pow(PARAM_GRID[i].rho - meanR, 2);
  }
  return {
    lambda: Number(meanL.toFixed(2)),
    rho: Number(meanR.toFixed(2)),
    mu: Number(meanM.toFixed(2)),
    sdLambda: Number(Math.sqrt(varL).toFixed(2)),
    sdRho: Number(Math.sqrt(varR).toFixed(2)),
  };
}

function shannonEntropy(probs) {
  let h = 0;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] > 1e-12) h -= probs[i] * Math.log2(probs[i]);
  }
  return h;
}

function selectBestNextDeal(probs, usedIds) {
  const currentH = shannonEntropy(probs);
  let bestDeal = null;
  let bestMI = -1;

  for (const deal of DEAL_BANK) {
    if (usedIds.has(deal.id)) continue;
    let pRiskyMarginal = 0;
    const likRisky = new Array(PARAM_GRID.length);
    for (let i = 0; i < PARAM_GRID.length; i++) {
      const pr = probChooseRisky(deal, PARAM_GRID[i]);
      likRisky[i] = pr;
      pRiskyMarginal += probs[i] * pr;
    }
    const pSafeMarginal = 1 - pRiskyMarginal;
    if (pRiskyMarginal < 1e-6 || pSafeMarginal < 1e-6) continue;

    const postRisky = new Array(PARAM_GRID.length);
    const postSafe = new Array(PARAM_GRID.length);
    for (let i = 0; i < PARAM_GRID.length; i++) {
      postRisky[i] = (probs[i] * likRisky[i]) / pRiskyMarginal;
      postSafe[i] = (probs[i] * (1 - likRisky[i])) / pSafeMarginal;
    }
    const expectedH =
      pRiskyMarginal * shannonEntropy(postRisky) +
      pSafeMarginal * shannonEntropy(postSafe);
    const mi = Math.max(0, currentH - expectedH);

    if (mi > bestMI) {
      bestMI = mi;
      bestDeal = deal;
    }
  }
  return {
    deal: bestDeal || DEAL_BANK.find((d) => !usedIds.has(d.id)) || DEAL_BANK[0],
    expectedBits: Number(Math.max(0, bestMI).toFixed(3)),
  };
}

function updatePosterior(probs, deal, choseRisky) {
  const unnorm = PARAM_GRID.map((p, i) => {
    const pr = probChooseRisky(deal, p);
    return probs[i] * (choseRisky ? pr : 1 - pr);
  });
  const sum = unnorm.reduce((a, b) => a + b, 0) || 1;
  return unnorm.map((v) => v / sum);
}

// ============================================================================
// STEP 3: 12-MONTH BUSINESS WEATHER SCHEDULE (WITH OPEN-MONTH EXEC TRIGGERS)
// ============================================================================


const SEAL_SEED = [65, 68, 65, 76, 89, 71, 78, 45, 86, 50, 45, 83, 69, 65, 76]; // "ADALYGN-V2-SEAL"

function sealAD2Profile(obj) {
  const jsonStr = JSON.stringify(obj);
  const plain = new TextEncoder().encode(jsonStr);
  const s0 = Math.floor(Math.random() * 256);
  const s1 = Math.floor(Math.random() * 256);

  let chk = 0x5a;
  const packed = new Uint8Array(plain.length + 3);
  packed[0] = s0;
  packed[1] = s1;

  for (let i = 0; i < plain.length; i++) {
    chk = (chk + plain[i] + i * 7) & 0xff;
    const mask =
      (SEAL_SEED[i % SEAL_SEED.length] ^
        ((s0 + i * 31) & 0xff) ^
        ((s1 + i * 17) & 0xff)) &
      0xff;
    packed[i + 3] = plain[i] ^ mask;
  }
  packed[2] = chk;

  let bin = "";
  for (let i = 0; i < packed.length; i++) bin += String.fromCharCode(packed[i]);
  const b64url = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return "AD2:" + b64url;
}

// ============================================================================
// SCORING, ARCHETYPE CLASSIFICATION & AD2 SEALED HANDOFF
// ============================================================================

function computeFullAnalysis({
  name,
  role,
  skin,
  styleAnswers,
  dealLogs,
  finalPost,
  monthLogs,
  complianceShortcutTaken,
  execLogs,
}) {
  const post = posteriorSummary(finalPost);

  // 1. Stated scores
  const statedRiskRaw = styleAnswers.reduce((a, x) => a + x.risk, 0);
  const statedPatienceRaw = styleAnswers.reduce((a, x) => a + x.patience, 0);
  const statedRuleRaw = styleAnswers.reduce((a, x) => a + x.rule, 0);
  const statedRiskNorm = (statedRiskRaw + 6) / 12;

  // 2. Revealed scores (DOSE + Latency + Framing Traps)
  const regularDeals = dealLogs.filter((d) => d.type !== "trap");
  const riskyRate =
    regularDeals.reduce((a, d) => a + (d.choseRisky ? 1 : 0), 0) /
    Math.max(1, regularDeals.length);

  const gainDeals = regularDeals.filter((d) => d.type === "gain");
  const lossDeals = regularDeals.filter((d) => d.type === "loss" || d.type === "mixed");
  const avgGainRt =
    gainDeals.reduce((a, d) => a + d.rtMs, 0) / Math.max(1, gainDeals.length);
  const avgLossRt =
    lossDeals.reduce((a, d) => a + d.rtMs, 0) / Math.max(1, lossDeals.length);
  const latencyAsymRatio = Number((avgLossRt / Math.max(400, avgGainRt)).toFixed(2));

  const trapA = dealLogs.find((d) => d.id === "trap1");
  const trapB = dealLogs.find((d) => d.id === "trap2");
  const framingFlip = Boolean(trapA && trapB && trapA.choseRisky !== trapB.choseRisky);

  // Extract 4 New Executive Decisions + Paradata
  const m3 = execLogs.m3_deadlock || { code: "experiment", govAxis: 2, compAxis: 2, reversals: 0, timedOut: false };
  const m6 = execLogs.m6_effort || { code: "vesting_pause", fairAxis: 1, reversals: 0, timedOut: false };
  const m12a = execLogs.m12_offer_fork || { code: "kpi_secondary", exitAxis: 1, controlAxis: 1, reversals: 0, timedOut: false };
  const m12b = execLogs.m12_private_carveout || { code: "disclose", betrayalRisk: 0, reversals: 0, timedOut: false };

  const totalReversals =
    (m3.reversals || 0) +
    (m6.reversals || 0) +
    (m12a.reversals || 0) +
    (m12b.reversals || 0);
  const totalTimeouts =
    (m3.timedOut ? 1 : 0) +
    (m6.timedOut ? 1 : 0) +
    (m12a.timedOut ? 1 : 0) +
    (m12b.timedOut ? 1 : 0);

  // Synthetic OBV Divergence (incorporates compliance shortcut, betrayal carve-out & reversals)
  const statedVsRevealedGap = Math.abs(statedRiskNorm - riskyRate);
  const complianceHypocrisy = statedRuleRaw >= 1 && complianceShortcutTaken ? 0.28 : 0;
  const betrayalPenalty = m12b.betrayalRisk >= 2 ? 0.22 : m12b.betrayalRisk === 1 ? 0.06 : 0;
  const reversalPenalty = Math.min(0.14, totalReversals * 0.035);
  const latencyPenalty = latencyAsymRatio > 1.45 && statedRiskNorm > 0.55 ? 0.15 : 0;

  const obvDivergence = Number(
    Math.min(
      1,
      statedVsRevealedGap * 0.78 +
        (framingFlip ? 0.15 : 0) +
        complianceHypocrisy +
        betrayalPenalty +
        reversalPenalty +
        latencyPenalty
    ).toFixed(2)
  );
  const honesty = Number(Math.max(0.12, Math.min(0.97, 1 - obvDivergence)).toFixed(2));

  // 3. Weather Dynamics -> GJR-GARCH gamma_0 & 2-State HMM Tilt P_12
  const busyMonths = monthLogs.filter((m) => m.code === "BUSY");
  const stormMonths = monthLogs.filter((m) => m.code === "STORM");
  const avgBusyGrowth =
    busyMonths.reduce((a, m) => a + m.growthPct, 0) / Math.max(1, busyMonths.length);
  const avgStormGrowth =
    stormMonths.reduce((a, m) => a + m.growthPct, 0) / Math.max(1, stormMonths.length);

  const diffs = [];
  for (let i = 1; i < monthLogs.length; i++) {
    diffs.push({
      delta: Math.abs(monthLogs[i].growthPct - monthLogs[i - 1].growthPct),
      postNegative: monthLogs[i - 1].netChange < 0,
    });
  }
  const negVol =
    diffs.filter((d) => d.postNegative).reduce((a, d) => a + d.delta, 0) /
    Math.max(1, diffs.filter((d) => d.postNegative).length);
  const posVol =
    diffs.filter((d) => !d.postNegative).reduce((a, d) => a + d.delta, 0) /
    Math.max(1, diffs.filter((d) => !d.postNegative).length);

  const pullbackSignal = (avgBusyGrowth - avgStormGrowth) / 45;
  const volAsym = (negVol - posVol) / 35;
  const gamma0 = Number(
    Math.max(-0.5, Math.min(1.5, pullbackSignal * 0.65 + volAsym * 0.35)).toFixed(2)
  );

  const bigSwingsInStorm = stormMonths.filter((m, idx) => {
    const prev = idx === 0 ? monthLogs[7] : stormMonths[idx - 1];
    return prev && Math.abs(m.growthPct - prev.growthPct) >= 25;
  }).length;
  const hmmTiltP12 = Number(
    Math.min(
      0.95,
      Math.max(
        0.06,
        0.12 +
          bigSwingsInStorm * 0.2 +
          (complianceShortcutTaken ? 0.2 : 0) +
          (totalTimeouts > 0 ? 0.1 : 0) +
          Math.max(0, Math.abs(gamma0) - 0.5) * 0.2
      )
    ).toFixed(2)
  );

  // Discount factor delta (now calibrated by measured Month 12A exit horizon!)
  const delta = Number(
    Math.max(
      0.48,
      Math.min(
        0.96,
        0.76 +
          statedPatienceRaw * 0.025 +
          (m12a.exitAxis || 0) * 0.045 -
          (complianceShortcutTaken ? 0.12 : 0) -
          (m12b.betrayalRisk >= 2 ? 0.1 : 0) -
          (avgBusyGrowth > 65 ? 0.06 : 0)
      )
    ).toFixed(2)
  );

  // 4. Plain-English Partner Style Classification (maps to Elena Clips 10-14)
  let styleId = "balanced";
  let styleName = "Steady Builder";
  let endingClipKey = "end_balanced";
  let styleSummary =
    "You keep a cool head across Busy Season, Slow Season, and Storms. Your stated instincts match how you actually handle capital, governance, and pressure.";
  let badgeTone = "emerald";

  if (obvDivergence >= 0.48) {
    styleId = "faker";
    styleName = "Smooth Talker";
    endingClipKey = "end_faker";
    styleSummary =
      "Your headline style says one thing, while pressure pulls your actual choices elsewhere. Clear written milestones, dual controls, and open books keep partnerships aligned.";
    badgeTone = "purple";
  } else if (post.lambda >= 2.35 || (gamma0 >= 0.85 && avgStormGrowth <= 15)) {
    styleId = "panic";
    styleName = "Cautious Protector";
    endingClipKey = "end_panic";
    styleSummary =
      "Protecting downside matters deeply to you. When a Storm hits, your instinct is to pull cash off the table fast—great for avoiding ruin, risky if it freezes a needed rescue.";
    badgeTone = "amber";
  } else if (
    (post.rho <= 0.66 && post.lambda <= 1.55) ||
    (avgStormGrowth >= 55 && post.lambda < 1.8)
  ) {
    styleId = "martingale";
    styleName = "Big-Swing Gambler";
    endingClipKey = "end_martingale";
    styleSummary =
      "Losses do not scare you off—when behind, you are tempted to swing harder to win it back. That boldness creates breakthroughs, but needs firm spending caps in downturns.";
    badgeTone = "rose";
  } else if (post.rho >= 0.98 || avgBusyGrowth >= 65) {
    styleId = "hubris";
    styleName = "Boom-Time Accelerator";
    endingClipKey = "end_hubris";
    styleSummary =
      "When business is booming, you love stepping on the gas. You build momentum quickly, though you benefit from automatic cash reserves before the next slowdown arrives.";
    badgeTone = "sky";
  }

  // 5. Four Plain-English Gauges (0 - 100)
  const gauges = [
    {
      id: "lossSensitivity",
      label: "Loss Protection Instinct",
      score: Math.round(Math.min(100, Math.max(8, ((post.lambda - 0.6) / 2.6) * 100))),
      hint: "Higher = stronger urge to guard against capital drawdowns",
    },
    {
      id: "stormCalm",
      label: "Steady Under Storms",
      score: Math.round(Math.min(100, Math.max(10, (1 - hmmTiltP12) * 100))),
      hint: "Higher = calmer, more consistent choices under shocks & clocks",
    },
    {
      id: "patience",
      label: "Long-Term Horizon",
      score: Math.round(Math.min(100, Math.max(10, ((delta - 0.45) / 0.53) * 100))),
      hint: "Higher = willing to compound value rather than exit early",
    },
    {
      id: "walkTheTalk",
      label: "Walk-the-Talk Alignment",
      score: Math.round(Math.min(100, Math.max(10, honesty * 100))),
      hint: "Higher = actions closely match stated principles under pressure",
    },
  ];

  // 6. Plain-English Practical Ground Rules
  const groundRules = [];
  if (styleId === "panic") {
    groundRules.push(
      "Agree in advance on a fixed emergency cash reserve so a bad month never triggers a sudden spending freeze."
    );
    groundRules.push(
      "Set clear decision triggers before a crisis hits—knowing exact downside limits helps you stay committed."
    );
    groundRules.push(
      "Pair well with a calm builder; avoid partnering without strict spending caps with someone who doubles down in losses."
    );
  } else if (styleId === "martingale") {
    groundRules.push(
      "Put a firm ceiling on single bets or pivots during tough months—require two signatures above a set dollar amount."
    );
    groundRules.push(
      "Channel boldness into Boom-Season experiments rather than rescue bets during cash crunches."
    );
    groundRules.push(
      "Review monthly bank numbers together so risk appetite stays transparent to your partner."
    );
  } else if (styleId === "hubris") {
    groundRules.push(
      "Automatically sweep a fixed percentage of Busy Season profits into an untouchable rainy-day account."
    );
    groundRules.push(
      "Require a 48-hour cooling-off pause before signing major new fixed costs (hires, leases, big ad spends)."
    );
    groundRules.push(
      "Balance your growth drive with a partner who tracks monthly cash runway."
    );
  } else if (styleId === "faker") {
    groundRules.push(
      "Rely on clear written milestones and shared bank visibility rather than verbal promises."
    );
    groundRules.push(
      "Check in openly whenever your comfort level shifts—early transparency prevents late governance blowups."
    );
    groundRules.push(
      "Tie ownership vesting to verifiable deliverables so both partners always know where they stand."
    );
  } else {
    groundRules.push(
      "Document decision rules early—your steady pace makes you a strong anchor for higher-intensity co-founders."
    );
    groundRules.push(
      "Confirm exit horizon and control preferences in writing before incorporating so aligned execution stays aligned at exit."
    );
    groundRules.push(
      "Run brief quarterly calibration check-ins to catch subtle risk drift early."
    );
  }

  if (complianceShortcutTaken || m12b.betrayalRisk >= 2) {
    groundRules[2] =
      "Use dual-signature banking, open monthly bookkeeping, and mandatory disclosure covenants on all strategic offers.";
  }

  // 7. Compact Sealed AD2 Profile Code for Back Room (/dyad)
  const handoffObj = {
    v: 2,
    n: (name || "Founder").trim().slice(0, 24),
    r: role,
    s: styleId,
    sn: styleName,
    l: post.lambda,
    rh: post.rho,
    g: gamma0,
    d: delta,
    h: honesty,
    c: complianceShortcutTaken ? 1 : 0,
    // New AD2 Executive Game-Theory Measurements:
    dr: m3.code, // deadlock rule: domain | consensus | experiment | tiebreaker
    ga: m3.govAxis,
    fr: m6.code, // fairness style: relational | vesting_pause | fund_operator | advisor_cap
    fa: m6.fairAxis,
    ex: m12a.code, // exit/control fork: early_cash | scale_rich | kpi_secondary | control_king
    ea: m12a.exitAxis, // -2 to +2
    ca: m12a.controlAxis, // -2 to +2
    bt: m12b.betrayalRisk, // 0..3
    rv: totalReversals,
    to: totalTimeouts,
    rt: latencyAsymRatio,
    gs: gauges.map((g) => g.score),
  };

  const profileCode = sealAD2Profile(handoffObj);

  return {
    name: handoffObj.n,
    role,
    skin,
    styleId,
    styleName,
    endingClipKey,
    styleSummary,
    badgeTone,
    gauges,
    groundRules,
    profileCode,
    execProfile: {
      deadlockRule: m3.code,
      fairnessStyle: m6.code,
      exitFork: m12a.code,
      exitAxis: m12a.exitAxis,
      controlAxis: m12a.controlAxis,
      betrayalRisk: m12b.betrayalRisk,
      totalReversals,
      totalTimeouts,
    },
    econometrics: {
      lambda: post.lambda,
      sdLambda: post.sdLambda,
      rho: post.rho,
      sdRho: post.sdRho,
      mu: post.mu,
      gamma0,
      hmmTiltP12,
      delta,
      obvDivergence,
      honesty,
      latencyAsymRatio,
      framingFlip,
      complianceShortcutTaken,
      betrayalRisk: m12b.betrayalRisk,
      totalReversals,
      totalTimeouts,
      endingCash: monthLogs[monthLogs.length - 1]?.cashAfter || 100000,
    },
  };
}

// ============================================================================
// CINEMA PLAYER + AUTOMATIC TEXT/STORYBOARD FALLBACK (18 HEYGEN CLIPS)
// Zero hurdles: works in pure text today & auto-plays MP4s once added!
// ============================================================================


      return { buildPriorFromStyle, updatePosterior, computeFullAnalysis, sealAD2Profile };
    })();
  }
  return (function() {
const LAMBDA_GRID = [0.75, 1.15, 1.6, 2.05, 2.55, 3.15];
const RHO_GRID = [0.45, 0.62, 0.78, 0.9, 1.0, 1.12];
const MU_GRID = [1.8, 3.6, 6.5];

const PARAM_GRID = [];
for (let li = 0; li < LAMBDA_GRID.length; li++) {
  for (let ri = 0; ri < RHO_GRID.length; ri++) {
    for (let mi = 0; mi < MU_GRID.length; mi++) {
      PARAM_GRID.push({
        idx: PARAM_GRID.length,
        lambda: LAMBDA_GRID[li],
        rho: RHO_GRID[ri],
        mu: MU_GRID[mi],
      });
    }
  }
}


function ptUtility(x, lambda, rho) {
  const s = x / 50;
  if (s >= 0) return Math.pow(Math.max(s, 1e-6), rho);
  return -lambda * Math.pow(Math.abs(s), rho);
}

function probChooseRisky(deal, param) {
  const uSafe = ptUtility(deal.safe, param.lambda, param.rho);
  const uRisky =
    deal.p * ptUtility(deal.high, param.lambda, param.rho) +
    (1 - deal.p) * ptUtility(deal.low, param.lambda, param.rho);
  const diff = param.mu * (uRisky - uSafe);
  const clamped = Math.max(-20, Math.min(20, diff));
  return 1 / (1 + Math.exp(-clamped));
}

function buildPriorFromStyle(styleAnswers) {
  const riskSum = styleAnswers.reduce((acc, a) => acc + a.risk, 0);
  const calmSum = styleAnswers.reduce((acc, a) => acc + a.calm, 0);
  const targetLambda = Math.max(0.9, Math.min(3.0, 1.9 - riskSum * 0.16 - calmSum * 0.08));
  const targetRho = Math.max(0.5, Math.min(1.08, 0.85 + riskSum * 0.04));

  const weights = PARAM_GRID.map((p) => {
    const dL = (p.lambda - targetLambda) / 0.95;
    const dR = (p.rho - targetRho) / 0.32;
    const priorBump = Math.exp(-0.35 * (dL * dL + dR * dR));
    return 0.3 + 0.7 * priorBump;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}

function posteriorSummary(probs) {
  let meanL = 0,
    meanR = 0,
    meanM = 0;
  for (let i = 0; i < PARAM_GRID.length; i++) {
    meanL += probs[i] * PARAM_GRID[i].lambda;
    meanR += probs[i] * PARAM_GRID[i].rho;
    meanM += probs[i] * PARAM_GRID[i].mu;
  }
  let varL = 0,
    varR = 0;
  for (let i = 0; i < PARAM_GRID.length; i++) {
    varL += probs[i] * Math.pow(PARAM_GRID[i].lambda - meanL, 2);
    varR += probs[i] * Math.pow(PARAM_GRID[i].rho - meanR, 2);
  }
  return {
    lambda: Number(meanL.toFixed(2)),
    rho: Number(meanR.toFixed(2)),
    mu: Number(meanM.toFixed(2)),
    sdLambda: Number(Math.sqrt(varL).toFixed(2)),
    sdRho: Number(Math.sqrt(varR).toFixed(2)),
  };
}

function shannonEntropy(probs) {
  let h = 0;
  for (let i = 0; i < probs.length; i++) {
    if (probs[i] > 1e-12) h -= probs[i] * Math.log2(probs[i]);
  }
  return h;
}

function selectBestNextDeal(probs, usedIds) {
  const currentH = shannonEntropy(probs);
  let bestDeal = null;
  let bestMI = -1;

  for (const deal of DEAL_BANK) {
    if (usedIds.has(deal.id)) continue;
    let pRiskyMarginal = 0;
    const likRisky = new Array(PARAM_GRID.length);
    for (let i = 0; i < PARAM_GRID.length; i++) {
      const pr = probChooseRisky(deal, PARAM_GRID[i]);
      likRisky[i] = pr;
      pRiskyMarginal += probs[i] * pr;
    }
    const pSafeMarginal = 1 - pRiskyMarginal;
    if (pRiskyMarginal < 1e-6 || pSafeMarginal < 1e-6) continue;

    const postRisky = new Array(PARAM_GRID.length);
    const postSafe = new Array(PARAM_GRID.length);
    for (let i = 0; i < PARAM_GRID.length; i++) {
      postRisky[i] = (probs[i] * likRisky[i]) / pRiskyMarginal;
      postSafe[i] = (probs[i] * (1 - likRisky[i])) / pSafeMarginal;
    }
    const expectedH =
      pRiskyMarginal * shannonEntropy(postRisky) +
      pSafeMarginal * shannonEntropy(postSafe);
    const mi = Math.max(0, currentH - expectedH);

    if (mi > bestMI) {
      bestMI = mi;
      bestDeal = deal;
    }
  }
  return {
    deal: bestDeal || DEAL_BANK.find((d) => !usedIds.has(d.id)) || DEAL_BANK[0],
    expectedBits: Number(Math.max(0, bestMI).toFixed(3)),
  };
}

function updatePosterior(probs, deal, choseRisky) {
  const unnorm = PARAM_GRID.map((p, i) => {
    const pr = probChooseRisky(deal, p);
    return probs[i] * (choseRisky ? pr : 1 - pr);
  });
  const sum = unnorm.reduce((a, b) => a + b, 0) || 1;
  return unnorm.map((v) => v / sum);
}

// ============================================================================
// PASO 3: CALENDARIO DE CLIMA EMPRESARIAL (12 MESES + 4 DILEMAS EJECUTIVOS)
// ============================================================================


const SEAL_SEED = [65, 68, 65, 76, 89, 71, 78, 45, 86, 50, 45, 83, 69, 65, 76]; // "ADALYGN-V2-SEAL"

function sealAD2Profile(obj) {
  const jsonStr = JSON.stringify(obj);
  const plain = new TextEncoder().encode(jsonStr);
  const s0 = Math.floor(Math.random() * 256);
  const s1 = Math.floor(Math.random() * 256);

  let chk = 0x5a;
  const packed = new Uint8Array(plain.length + 3);
  packed[0] = s0;
  packed[1] = s1;

  for (let i = 0; i < plain.length; i++) {
    chk = (chk + plain[i] + i * 7) & 0xff;
    const mask =
      (SEAL_SEED[i % SEAL_SEED.length] ^
        ((s0 + i * 31) & 0xff) ^
        ((s1 + i * 17) & 0xff)) &
      0xff;
    packed[i + 3] = plain[i] ^ mask;
  }
  packed[2] = chk;

  let bin = "";
  for (let i = 0; i < packed.length; i++) bin += String.fromCharCode(packed[i]);
  const b64url = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return "AD2:" + b64url;
}

// ============================================================================
// CÁLCULO ECONOMÉTRICO, CLASIFICACIÓN DE PERFIL Y CÓDIGO AD2 SELLADO
// ============================================================================

function computeFullAnalysis({
  name,
  role,
  skin,
  styleAnswers,
  dealLogs,
  finalPost,
  monthLogs,
  complianceShortcutTaken,
  execLogs,
}) {
  const post = posteriorSummary(finalPost);

  const statedRiskRaw = styleAnswers.reduce((a, x) => a + x.risk, 0);
  const statedPatienceRaw = styleAnswers.reduce((a, x) => a + x.patience, 0);
  const statedRuleRaw = styleAnswers.reduce((a, x) => a + x.rule, 0);
  const statedRiskNorm = (statedRiskRaw + 6) / 12;

  const regularDeals = dealLogs.filter((d) => d.type !== "trap");
  const riskyRate =
    regularDeals.reduce((a, d) => a + (d.choseRisky ? 1 : 0), 0) /
    Math.max(1, regularDeals.length);

  const gainDeals = regularDeals.filter((d) => d.type === "gain");
  const lossDeals = regularDeals.filter((d) => d.type === "loss" || d.type === "mixed");
  const avgGainRt =
    gainDeals.reduce((a, d) => a + d.rtMs, 0) / Math.max(1, gainDeals.length);
  const avgLossRt =
    lossDeals.reduce((a, d) => a + d.rtMs, 0) / Math.max(1, lossDeals.length);
  const latencyAsymRatio = Number((avgLossRt / Math.max(400, avgGainRt)).toFixed(2));

  const trapA = dealLogs.find((d) => d.id === "trap1");
  const trapB = dealLogs.find((d) => d.id === "trap2");
  const framingFlip = Boolean(trapA && trapB && trapA.choseRisky !== trapB.choseRisky);

  const m3 = execLogs.m3_deadlock || { code: "experiment", govAxis: 2, compAxis: 2, reversals: 0, timedOut: false };
  const m6 = execLogs.m6_effort || { code: "vesting_pause", fairAxis: 1, reversals: 0, timedOut: false };
  const m12a = execLogs.m12_offer_fork || { code: "kpi_secondary", exitAxis: 1, controlAxis: 1, reversals: 0, timedOut: false };
  const m12b = execLogs.m12_private_carveout || { code: "disclose", betrayalRisk: 0, reversals: 0, timedOut: false };

  const totalReversals =
    (m3.reversals || 0) +
    (m6.reversals || 0) +
    (m12a.reversals || 0) +
    (m12b.reversals || 0);
  const totalTimeouts =
    (m3.timedOut ? 1 : 0) +
    (m6.timedOut ? 1 : 0) +
    (m12a.timedOut ? 1 : 0) +
    (m12b.timedOut ? 1 : 0);

  const statedVsRevealedGap = Math.abs(statedRiskNorm - riskyRate);
  const complianceHypocrisy = statedRuleRaw >= 1 && complianceShortcutTaken ? 0.28 : 0;
  const betrayalPenalty = m12b.betrayalRisk >= 2 ? 0.22 : m12b.betrayalRisk === 1 ? 0.06 : 0;
  const reversalPenalty = Math.min(0.14, totalReversals * 0.035);
  const latencyPenalty = latencyAsymRatio > 1.45 && statedRiskNorm > 0.55 ? 0.15 : 0;

  const obvDivergence = Number(
    Math.min(
      1,
      statedVsRevealedGap * 0.78 +
        (framingFlip ? 0.15 : 0) +
        complianceHypocrisy +
        betrayalPenalty +
        reversalPenalty +
        latencyPenalty
    ).toFixed(2)
  );
  const honesty = Number(Math.max(0.12, Math.min(0.97, 1 - obvDivergence)).toFixed(2));

  const busyMonths = monthLogs.filter((m) => m.code === "BUSY");
  const stormMonths = monthLogs.filter((m) => m.code === "STORM");
  const avgBusyGrowth =
    busyMonths.reduce((a, m) => a + m.growthPct, 0) / Math.max(1, busyMonths.length);
  const avgStormGrowth =
    stormMonths.reduce((a, m) => a + m.growthPct, 0) / Math.max(1, stormMonths.length);

  const diffs = [];
  for (let i = 1; i < monthLogs.length; i++) {
    diffs.push({
      delta: Math.abs(monthLogs[i].growthPct - monthLogs[i - 1].growthPct),
      postNegative: monthLogs[i - 1].netChange < 0,
    });
  }
  const negVol =
    diffs.filter((d) => d.postNegative).reduce((a, d) => a + d.delta, 0) /
    Math.max(1, diffs.filter((d) => d.postNegative).length);
  const posVol =
    diffs.filter((d) => !d.postNegative).reduce((a, d) => a + d.delta, 0) /
    Math.max(1, diffs.filter((d) => !d.postNegative).length);

  const pullbackSignal = (avgBusyGrowth - avgStormGrowth) / 45;
  const volAsym = (negVol - posVol) / 35;
  const gamma0 = Number(
    Math.max(-0.5, Math.min(1.5, pullbackSignal * 0.65 + volAsym * 0.35)).toFixed(2)
  );

  const bigSwingsInStorm = stormMonths.filter((m, idx) => {
    const prev = idx === 0 ? monthLogs[7] : stormMonths[idx - 1];
    return prev && Math.abs(m.growthPct - prev.growthPct) >= 25;
  }).length;
  const hmmTiltP12 = Number(
    Math.min(
      0.95,
      Math.max(
        0.06,
        0.12 +
          bigSwingsInStorm * 0.2 +
          (complianceShortcutTaken ? 0.2 : 0) +
          (totalTimeouts > 0 ? 0.1 : 0) +
          Math.max(0, Math.abs(gamma0) - 0.5) * 0.2
      )
    ).toFixed(2)
  );

  const delta = Number(
    Math.max(
      0.48,
      Math.min(
        0.96,
        0.76 +
          statedPatienceRaw * 0.025 +
          (m12a.exitAxis || 0) * 0.045 -
          (complianceShortcutTaken ? 0.12 : 0) -
          (m12b.betrayalRisk >= 2 ? 0.1 : 0) -
          (avgBusyGrowth > 65 ? 0.06 : 0)
      )
    ).toFixed(2)
  );

  let styleId = "balanced";
  let styleName = "Constructor Estable";
  let endingClipKey = "end_balanced";
  let styleSummary =
    "Mantienes la cabeza fría en Temporada Alta, desaceleración y tormentas. Tus principios declarados coinciden con cómo manejas el capital, la gobernanza y la presión.";
  let badgeTone = "emerald";

  if (obvDivergence >= 0.48) {
    styleId = "faker";
    styleName = "Discurso vs. Acción";
    endingClipKey = "end_faker";
    styleSummary =
      "Tu estilo declarado apunta en una dirección, mientras la presión empuja tus decisiones hacia otra. Hitos escritos, controles duales y cuentas abiertas mantienen la sociedad protegida.";
    badgeTone = "purple";
  } else if (post.lambda >= 2.35 || (gamma0 >= 0.85 && avgStormGrowth <= 15)) {
    styleId = "panic";
    styleName = "Protector Cauteloso";
    endingClipKey = "end_panic";
    styleSummary =
      "Resguardar el capital es prioritario para ti. Ante una tormenta tu instinto es retirar riesgo rápido: excelente para evitar quiebras, riesgoso si congela un rescate necesario.";
    badgeTone = "amber";
  } else if (
    (post.rho <= 0.66 && post.lambda <= 1.55) ||
    (avgStormGrowth >= 55 && post.lambda < 1.8)
  ) {
    styleId = "martingale";
    styleName = "Apostador de Alto Impacto";
    endingClipKey = "end_martingale";
    styleSummary =
      "Las pérdidas no te detienen; en desventaja tiendes a redoblar para remontar. Esa audacia genera grandes avances, pero requiere límites firmes de gasto en crisis.";
    badgeTone = "rose";
  } else if (post.rho >= 0.98 || avgBusyGrowth >= 65) {
    styleId = "hubris";
    styleName = "Acelerador de Auge";
    endingClipKey = "end_hubris";
    styleSummary =
      "Cuando el mercado responde, aceleras de inmediato. Construyes tracción rápido, aunque te conviene automatizar reservas de liquidez antes de la siguiente desaceleración.";
    badgeTone = "sky";
  }

  const gauges = [
    {
      id: "lossSensitivity",
      label: "Instinto de Protección ante Pérdidas",
      score: Math.round(Math.min(100, Math.max(8, ((post.lambda - 0.6) / 2.6) * 100))),
      hint: "Más alto = mayor impulso a resguardar la caja ante caídas",
    },
    {
      id: "stormCalm",
      label: "Templanza Bajo Tormenta",
      score: Math.round(Math.min(100, Math.max(10, (1 - hmmTiltP12) * 100))),
      hint: "Más alto = decisiones más estables y consistentes bajo crisis y reloj",
    },
    {
      id: "patience",
      label: "Horizonte de Largo Plazo",
      score: Math.round(Math.min(100, Math.max(10, ((delta - 0.45) / 0.53) * 100))),
      hint: "Más alto = disposición a acumular valor antes que buscar liquidez temprana",
    },
    {
      id: "walkTheTalk",
      label: "Coherencia entre Discurso y Acción",
      score: Math.round(Math.min(100, Math.max(10, honesty * 100))),
      hint: "Más alto = tus decisiones bajo presión respaldan lo que declaras",
    },
  ];

  const groundRules = [];
  if (styleId === "panic") {
    groundRules.push(
      "Acuerda por anticipado una reserva fija de emergencia para que un mal mes nunca detone un congelamiento repentino."
    );
    groundRules.push(
      "Define límites claros de pérdida máxima antes de una crisis: conocer el piso exacto facilita sostener el compromiso."
    );
    groundRules.push(
      "Haces buena mancuerna con un perfil estable; evita asociarte sin topes estrictos con alguien que redobla apuestas en caída."
    );
  } else if (styleId === "martingale") {
    groundRules.push(
      "Establece un techo firme a apuestas o pivotes individuales en meses difíciles, con doble firma arriba de un monto pactado."
    );
    groundRules.push(
      "Canaliza tu audacia hacia experimentos en Temporada Alta y no hacia rescates desesperados sin liquidez."
    );
    groundRules.push(
      "Revisa mensualmente el estado de caja junto a tu socio para mantener transparente el apetito de riesgo."
    );
  } else if (styleId === "hubris") {
    groundRules.push(
      "Transfiere automáticamente un porcentaje fijo de las utilidades de Temporada Alta a una cuenta de reserva intocable."
    );
    groundRules.push(
      "Aplica una pausa obligatoria de 48 horas antes de comprometer nuevos costos fijos altos (nómina, rentas o pauta)."
    );
    groundRules.push(
      "Equilibra tu empuje comercial con un socio enfocado en disciplina de flujo de efectivo."
    );
  } else if (styleId === "faker") {
    groundRules.push(
      "Apóyate en hitos escritos y visibilidad bancaria compartida en lugar de acuerdos verbales."
    );
    groundRules.push(
      "Comunica a tiempo cualquier cambio en tu tolerancia al riesgo para evitar fracturas tardías."
    );
    groundRules.push(
      "Vincula la adquisición de acciones (vesting) a entregables verificables para dar certeza a ambas partes."
    );
  } else {
    groundRules.push(
      "Documenta las reglas de decisión desde el día uno: tu estabilidad sirve de ancla para cofundadores más intensos."
    );
    groundRules.push(
      "Confirma por escrito el horizonte de salida y preferencias de control antes de constituir la sociedad."
    );
    groundRules.push(
      "Realiza revisiones breves cada trimestre para detectar a tiempo cualquier desviación silenciosa de riesgo."
    );
  }

  if (complianceShortcutTaken || m12b.betrayalRisk >= 2) {
    groundRules[2] =
      "Implementa banca con doble firma, contabilidad abierta mensual y obligación expresa de revelar cualquier oferta estratégica privada.";
  }

  const handoffObj = {
    v: 2,
    n: (name || "Fundador").trim().slice(0, 24),
    r: role,
    s: styleId,
    sn: styleName,
    l: post.lambda,
    rh: post.rho,
    g: gamma0,
    d: delta,
    h: honesty,
    c: complianceShortcutTaken ? 1 : 0,
    dr: m3.code,
    ga: m3.govAxis,
    fr: m6.code,
    fa: m6.fairAxis,
    ex: m12a.code,
    ea: m12a.exitAxis,
    ca: m12a.controlAxis,
    bt: m12b.betrayalRisk,
    rv: totalReversals,
    to: totalTimeouts,
    rt: latencyAsymRatio,
    gs: gauges.map((g) => g.score),
  };

  const profileCode = sealAD2Profile(handoffObj);

  return {
    name: handoffObj.n,
    role,
    skin,
    styleId,
    styleName,
    endingClipKey,
    styleSummary,
    badgeTone,
    gauges,
    groundRules,
    profileCode,
    execProfile: {
      deadlockRule: m3.code,
      fairnessStyle: m6.code,
      exitFork: m12a.code,
      exitAxis: m12a.exitAxis,
      controlAxis: m12a.controlAxis,
      betrayalRisk: m12b.betrayalRisk,
      totalReversals,
      totalTimeouts,
    },
    econometrics: {
      lambda: post.lambda,
      sdLambda: post.sdLambda,
      rho: post.rho,
      sdRho: post.sdRho,
      mu: post.mu,
      gamma0,
      hmmTiltP12,
      delta,
      obvDivergence,
      honesty,
      latencyAsymRatio,
      framingFlip,
      complianceShortcutTaken,
      betrayalRisk: m12b.betrayalRisk,
      totalReversals,
      totalTimeouts,
      endingCash: monthLogs[monthLogs.length - 1]?.cashAfter || 100000,
    },
  };
}

// ============================================================================
// REPRODUCTOR CINEMA + RESPALDO AUTOMÁTICO EN TEXTO/STORYBOARD (18 CLIPS)
// ============================================================================


    return { buildPriorFromStyle, updatePosterior, computeFullAnalysis, sealAD2Profile };
  })();
}

const engines = { EN: null, ES: null };
function getEngine(lang) {
  const key = String(lang || 'ES').toUpperCase() === 'EN' ? 'EN' : 'ES';
  if (!engines[key]) engines[key] = buildEngine(key);
  return engines[key];
}

function scorePlay(responses, lang) {
  const key = String(lang || 'ES').toUpperCase() === 'EN' ? 'EN' : 'ES';
  const bank = key === 'EN' ? bankEn : bankEs;
  const eng = getEngine(key);
  const r = responses || {};
  const styleAnswers = Array.isArray(r.styleAnswers) ? r.styleAnswers : [];
  const dealLogs = Array.isArray(r.dealLogs) ? r.dealLogs : [];
  const monthLogs = Array.isArray(r.monthLogs) ? r.monthLogs : [];
  const execLogs = hydrateExecLogs(r.execLogs || {}, bank);
  let post = eng.buildPriorFromStyle(styleAnswers);
  // Client updates the posterior only for non-trap deals, using the full bank deal object.
  // dealLogs only store { id, type, choseRisky, rtMs, ... }, so hydrate the deal from DEAL_BANK by id.
  const bankDeals = Array.isArray(bank.DEAL_BANK) ? bank.DEAL_BANK : [];
  for (const d of dealLogs) {
    if (!d || d.type === 'trap') continue;
    const bankDeal = bankDeals.find((x) => x.id === d.id);
    if (!bankDeal || bankDeal.type === 'trap') continue;
    post = eng.updatePosterior(post, bankDeal, Boolean(d.choseRisky));
  }
  return eng.computeFullAnalysis({
    name: r.partnerName || 'Founder',
    role: r.role || 'product',
    skin: r.skin || 'b2b',
    styleAnswers,
    dealLogs,
    finalPost: post,
    monthLogs,
    complianceShortcutTaken: Boolean(r.complianceShortcutTaken),
    execLogs,
  });
}

module.exports = { scorePlay };
