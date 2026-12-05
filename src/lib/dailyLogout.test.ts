import { describe, it, expect } from "vitest";
import { shouldForceLogout } from "./dailyLogout";
const brt = (s: string) => new Date(s + "-03:00").getTime();
describe("logout diário 00h e 12h30 (Brasília)", () => {
  it("desloga quem entrou antes das 12h30 e passou do horário", () => {
    expect(shouldForceLogout(brt("2026-12-05T08:00:00"), brt("2026-12-05T12:31:00"))).toBe(true);
  });
  it("mantém quem entrou depois das 12h30", () => {
    expect(shouldForceLogout(brt("2026-12-05T12:35:00"), brt("2026-12-05T23:59:00"))).toBe(false);
  });
  it("desloga à meia-noite", () => {
    expect(shouldForceLogout(brt("2026-12-05T20:00:00"), brt("2026-12-06T00:01:00"))).toBe(true);
  });
  it("mantém quem entrou depois da meia-noite, antes das 12h30", () => {
    expect(shouldForceLogout(brt("2026-12-06T00:05:00"), brt("2026-12-06T12:29:00"))).toBe(false);
  });
});
