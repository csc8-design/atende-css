import { describe, it, expect } from "vitest";
import { responseSamples, summarize, previousBusinessDayStart, formatDuration, type MsgLite } from "@/lib/teamMetrics";

// Segunda-feira, 7/12/2026 (horário local)
const at = (h: number, m = 0) => new Date(2026, 11, 7, h, m).toISOString();
const msg = (sender_type: string, time: string, extra: Partial<MsgLite> = {}): MsgLite => ({
  conversation_id: "c1",
  sender_type,
  sender_id: sender_type === "agent" ? "a1" : null,
  created_at: time,
  ...extra,
});

describe("tempo de resposta da equipe", () => {
  it("mede do primeiro contato sem resposta até a resposta do atendente", () => {
    const s = responseSamples([
      msg("contact", at(9, 0)),
      msg("contact", at(9, 5)),
      msg("agent", at(9, 12)),
      msg("contact", at(10, 0)),
      msg("agent", at(10, 3)),
    ]);
    expect(s.map((x) => x.seconds)).toEqual([12 * 60, 3 * 60]);
    expect(s[0].agentId).toBe("a1");
    const sum = summarize(s);
    expect(sum.responses).toBe(2);
    expect(sum.withinTarget).toBe(0.5);
  });

  it("aviso automático, robô e stand-by não contam", () => {
    const s = responseSamples([
      msg("contact", at(9, 0)),
      msg("bot", at(9, 1), { metadata: { auto_reply: true } }),
      msg("system", at(9, 2), { metadata: { standby: true } }),
      msg("agent", at(11, 0)),
    ]);
    expect(s).toEqual([]);
  });

  it("fora do horário comercial não conta", () => {
    const s = responseSamples([
      msg("contact", new Date(2026, 11, 4, 20, 0).toISOString()), // sexta 20h
      msg("agent", at(8, 15)), // segunda 8h15
    ]);
    expect(s[0].seconds).toBe(15 * 60);
  });

  it("último dia útil antes de segunda é sexta", () => {
    expect(previousBusinessDayStart(new Date(2026, 11, 7, 10)).getDate()).toBe(4);
    expect(previousBusinessDayStart(new Date(2026, 11, 8, 10)).getDate()).toBe(7);
  });

  it("formata durações", () => {
    expect(formatDuration(30)).toBe("30s");
    expect(formatDuration(600)).toBe("10 min");
    expect(formatDuration(5400)).toBe("1h 30min");
    expect(formatDuration(null)).toBe("—");
  });
});
