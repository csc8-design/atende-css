// Indicador de espera da lista de conversas.
// Mesmas faixas da tela de SLA: ≤10min ok, ≤1h atenção, >1h crítico.
// Aqui o tempo é corrido (relógio), não horário comercial.

export type WaitLevel = "ok" | "warning" | "critical";

export interface WaitInfo {
  /**
   * "waiting" = última mensagem é do cliente; "answered" = última é da equipe/bot;
   * "standby" = atendente colocou o cliente em stand-by (espera não conta)
   */
  state: "waiting" | "answered" | "standby";
  level: WaitLevel;
  minutes: number;
  label: string;
}

interface WaitInput {
  status: string;
  last_message?: { sender_type: string; created_at: string; metadata?: Record<string, unknown> | null } | null;
}

/** Marcação de stand-by: mensagem de sistema com metadata.standby = true. */
export function isStandbyMessage(m: { sender_type: string; metadata?: Record<string, unknown> | null } | null | undefined): boolean {
  return !!m && m.sender_type === "system" && m.metadata?.standby === true;
}

const CLOSED = new Set(["resolved", "closed"]);

export function formatWait(minutes: number): string {
  if (minutes < 1) return "agora";
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h}h ${m}min` : `${h}h`;
  }
  const d = Math.floor(minutes / (24 * 60));
  return d === 1 ? "1 dia" : `${d} dias`;
}

export function waitLevel(minutes: number): WaitLevel {
  if (minutes <= 10) return "ok";
  if (minutes <= 60) return "warning";
  return "critical";
}

export function getConversationWait(conv: WaitInput, now: number = Date.now()): WaitInfo | null {
  if (CLOSED.has(conv.status)) return null;
  const lm = conv.last_message;
  if (!lm?.created_at) return null;

  if (isStandbyMessage(lm)) {
    return { state: "standby", level: "ok", minutes: 0, label: "Stand-by" };
  }

  if (lm.sender_type !== "contact") {
    return { state: "answered", level: "ok", minutes: 0, label: "Respondido" };
  }

  const minutes = Math.max(0, Math.floor((now - new Date(lm.created_at).getTime()) / 60000));
  return {
    state: "waiting",
    level: waitLevel(minutes),
    minutes,
    label: `Esperando ${formatWait(minutes)}`,
  };
}
