// shared/tax.js — Gross ↔ Net (Azərbaycan). Dərəcələr taxRules/{year} sənədindən gəlir.
import { round2 } from './dates.js';

export const SEED_TAX_RULES = {
  2026: {
    year: 2026, sector: 'private_non_oil', verified: false,
    sourceRef: 'Vergi Məcəlləsi 2026 dəyişiklikləri (gəlir vergisi təsdiqlənib); sosial ödənişlər — mühasibatla yoxlanmalı',
    incomeTax: [{ from: 0, to: 2500, rate: 0.03, fixed: 0 }, { from: 2500, to: 8000, rate: 0.10, fixed: 75 }, { from: 8000, to: null, rate: 0.14, fixed: 625 }],
    employee: {
      dsmf: [{ from: 0, to: 200, rate: 0.03 }, { from: 200, to: null, rate: 0.10 }],
      unemployment: [{ from: 0, to: null, rate: 0.005 }],
      medical: [{ from: 0, to: 2500, rate: 0.02 }, { from: 2500, to: null, rate: 0.005 }],
    },
    employer: {
      dsmf: [{ from: 0, to: 200, rate: 0.22 }, { from: 200, to: null, rate: 0.15 }],
      unemployment: [{ from: 0, to: null, rate: 0.005 }],
      medical: [{ from: 0, to: 2500, rate: 0.02 }, { from: 2500, to: null, rate: 0.005 }],
    },
  },
};

/** Proqressiv (hər hissəyə öz dərəcəsi) */
export function tiered(amount, tiers) {
  let total = 0; const lines = [];
  for (const t of tiers) {
    const hi = t.to == null ? Infinity : t.to;
    if (amount <= t.from) continue;
    const part = Math.min(amount, hi) - t.from; const v = part * t.rate;
    total += v; lines.push({ from: t.from, to: t.to, rate: t.rate, base: round2(part), amount: round2(v) });
  }
  return { total: round2(total), lines };
}

/** Gəlir vergisi: sabit məbləğ + həddən artıq hissəyə dərəcə */
export function incomeTax(gross, brackets) {
  let b = brackets[0];
  for (const x of brackets) if (gross > x.from) b = x;
  const amount = round2(b.fixed + (gross - b.from) * b.rate);
  return { amount: Math.max(0, amount), bracket: b };
}

export function grossToNet(gross, rules) {
  gross = round2(Number(gross) || 0);
  const it = incomeTax(gross, rules.incomeTax);
  const dsmf = tiered(gross, rules.employee.dsmf);
  const unemp = tiered(gross, rules.employee.unemployment);
  const med = tiered(gross, rules.employee.medical);
  const deductions = round2(it.amount + dsmf.total + unemp.total + med.total);
  const er = rules.employer ? {
    dsmf: tiered(gross, rules.employer.dsmf).total, unemployment: tiered(gross, rules.employer.unemployment).total, medical: tiered(gross, rules.employer.medical).total,
  } : null;
  const employerTotal = er ? round2(er.dsmf + er.unemployment + er.medical) : 0;
  return {
    gross, net: round2(gross - deductions), deductions,
    items: [
      { key: 'incomeTax', label: 'Gəlir vergisi', amount: it.amount, note: `${it.bracket.fixed ? it.bracket.fixed + ' AZN + ' : ''}${Math.round(it.bracket.rate * 100)}% (${it.bracket.from}+ AZN hissəyə)` },
      { key: 'dsmf', label: 'DSMF (sosial sığorta)', amount: dsmf.total, lines: dsmf.lines },
      { key: 'unemployment', label: 'İşsizlikdən sığorta', amount: unemp.total, lines: unemp.lines },
      { key: 'medical', label: 'İcbari tibbi sığorta', amount: med.total, lines: med.lines },
    ],
    employer: er, employerTotal, employerCost: round2(gross + employerTotal),
    verified: !!rules.verified,
  };
}

export function netToGross(net, rules) {
  let lo = net, hi = net * 2 + 100;
  for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (grossToNet(mid, rules).net < net) lo = mid; else hi = mid; }
  return grossToNet(round2(hi), rules);
}
