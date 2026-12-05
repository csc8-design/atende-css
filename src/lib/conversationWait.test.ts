import { describe, expect, it } from "vitest";
import { formatWait, getConversationWait, waitLevel } from "./conversationWait";

const NOW = new Date("2026-12-05T12:00:00Z").getTime();
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

describe("conversation wait indicator", () => {
  it("marks up to 10 minutes as ok, up to 60 as warning and longer as critical", () => {
    expect(waitLevel(10)).toBe("ok");
    expect(waitLevel(11)).toBe("warning");
    expect(waitLevel(60)).toBe("warning");
    expect(waitLevel(61)).toBe("critical");
  });

  it("pauses the wait when the latest message enables stand-by", () => {
    expect(getConversationWait({
      status: "open",
      last_message: {
        sender_type: "system",
        created_at: minutesAgo(90),
        metadata: { standby: true },
      },
    }, NOW)?.state).toBe("standby");
  });

  it("does not show waiting time for closed conversations", () => {
    expect(getConversationWait({
      status: "resolved",
      last_message: { sender_type: "contact", created_at: minutesAgo(90) },
    }, NOW)).toBeNull();
  });

  it("formats hours and remaining minutes", () => {
    expect(formatWait(90)).toBe("1h 30min");
  });
});
