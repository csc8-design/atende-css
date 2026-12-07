// Métricas de atendimento para o Dashboard: tempo de resposta por atendente,
// contado só no horário comercial (Seg–Sex, 08h–18h), mesma regra da tela de SLA.

import { isStandbyMessage } from "@/lib/conversationWait";

export const BIZ_START_H = 8;
export const BIZ_END_H = 18;
export const SLA_TARGET_SECONDS = 10 * 60;

export interface MsgLite {
  conversation_id: string;
  sender_type: string;
  sender_id: string | null;
  created_at: string;
  metadata?: Record<string, unknown> | null;
}

export interface ResponseSample {
  agentId: string | null;
  conversationId: string;
  seconds: number;
  /** quando o atendente respondeu (ms) */
  at: number;
}

/** Segundos entre start e end contando só Seg–Sex, 08h–18h (horário local). */
export function businessSecondsBetween(startMs: number, endMs: number): number {
  if (endMs <= startMs) return 0;
  let total = 0;
  const cursor = new Date(startMs);
  const end = new Date(endMs);
  while (cursor < end) {
    const day = cursor.getDay();
    const dayStart = new Date(cursor);
    dayStart.setHours(BIZ_START_H, 0, 0, 0);
    const dayEnd = new Date(cursor);
    dayEnd.setHours(BIZ_END_H, 0, 0, 0);
    if (day >= 1 && day <= 5) {
      const segStart = cursor > dayStart ? cursor : dayStart;
      const segEnd = end < dayEnd ? end : dayEnd;
      if (segEnd > segStart) total += (segEnd.getTime() - segStart.getTime()) / 1000;
    }
    const next = new Date(cursor);
    next.setDate(next.getDate() + 1);
    next.setHours(0, 0, 0, 0);
    cursor.setTime(next.getTime());
  }
  return total;
}

/**
 * Cada vez que o cliente manda mensagem e um atendente responde, gera uma amostra
 * com o tempo de espera do cliente. Aviso automático e mensagens do robô não contam
 * como resposta; stand-by zera a espera.
 */
export function responseSamples(messages: MsgLite[]): ResponseSample[] {
  const byConv = new Map<string, MsgLite[]>();
  for (const m of messages) {
    if (m.metadata && (m.metadata as any).auto_reply) continue;
    const list = byConv.get(m.conversation_id);
    if (list) list.push(m);
    else byConv.set(m.conversation_id, [m]);
  }
  const out: ResponseSample[] = [];
  for (const [conversationId, list] of byConv) {
    list.sort((a, b) => a.created_at.localeCompare(b.created_at));
    let waitingSince: number | null = null;
    for (const m of list) {
      const t = new Date(m.created_at).getTime();
      if (isStandbyMessage(m)) waitingSince = null;
      else if (m.sender_type === "contact") {
        if (waitingSince === null) waitingSince = t;
      } else if (m.sender_type === "agent" && waitingSince !== null) {
        out.push({ agentId: m.sender_id, conversationId, seconds: businessSecondsBetween(waitingSince, t), at: t });
        waitingSince = null;
      }
    }
  }
  return out;
}

/** Início do último dia útil antes de `ref` (sexta, se hoje for segunda). */
export function previousBusinessDayStart(ref: Date = new Date()): Date {
  const d = new Date(ref);
  d.setHours(0, 0, 0, 0);
  do d.setDate(d.getDate() - 1);
  while (d.getDay() === 0 || d.getDay() === 6);
  return d;
}

export interface Summary {
  responses: number;
  avgSeconds: number | null;
  withinTarget: number | null; // 0..1
}

export function summarize(samples: ResponseSample[]): Summary {
  if (!samples.length) return { responses: 0, avgSeconds: null, withinTarget: null };
  const total = samples.reduce((s, x) => s + x.seconds, 0);
  const ok = samples.filter((x) => x.seconds <= SLA_TARGET_SECONDS).length;
  return { responses: samples.length, avgSeconds: total / samples.length, withinTarget: ok / samples.length };
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}min` : `${h}h`;
}
