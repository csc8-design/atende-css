// Horários de logout forçado diário, no horário de Brasília (UTC-3, sem horário de verão).
const CUTOFFS_BRT = [
  { h: 0, m: 0 },
  { h: 12, m: 30 },
];
const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Último horário de corte (00:00 ou 12:30 de Brasília) até `now`, em ms UTC. */
export function lastCutoff(now: number): number {
  const brt = new Date(now - BRT_OFFSET_MS);
  const y = brt.getUTCFullYear(), mo = brt.getUTCMonth(), d = brt.getUTCDate();
  let best = -Infinity;
  for (const day of [d, d - 1]) {
    for (const c of CUTOFFS_BRT) {
      const t = Date.UTC(y, mo, day, c.h, c.m) + BRT_OFFSET_MS;
      if (t <= now && t > best) best = t;
    }
  }
  return best;
}

/** Sessão iniciada antes do último corte deve ser encerrada. */
export function shouldForceLogout(sessionStart: number, now: number): boolean {
  return sessionStart < lastCutoff(now);
}
