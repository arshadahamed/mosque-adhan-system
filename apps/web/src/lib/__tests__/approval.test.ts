import { describe, expect, it } from "vitest";
import { addSetupCode, isApproved, isTurnedAway, photosSent, screenPath } from "../approval";

describe("isApproved", () => {
  it("treats a mosque from before approvals as approved", () => {
    expect(isApproved({})).toBe(true);
    expect(isApproved({ approval: "approved" })).toBe(true);
    expect(isApproved({ approval: "pending" })).toBe(false);
    expect(isApproved({ approval: "declined" })).toBe(false);
  });
});

describe("the address of a screen", () => {
  const approved = { slug: "al-noor", approval: "approved" as const };
  const pending = { slug: "al-noor", approval: "pending" as const, setupCode: "01234567" };

  it("is short for an approved mosque", () => {
    expect(screenPath(approved)).toBe("/mosques/al-noor");
    expect(screenPath(approved, "/classic")).toBe("/mosques/al-noor/classic");
    expect(screenPath(approved, "", { simulate: "adhan" })).toBe("/mosques/al-noor?simulate=adhan");
  });

  it("carries the code that opens it while the mosque waits for approval", () => {
    expect(screenPath(pending)).toBe("/mosques/al-noor?setup=01234567");
    expect(screenPath(pending, "/eid")).toBe("/mosques/al-noor/eid?setup=01234567");
    expect(screenPath(pending, "", { simulate: "adhan" })).toBe("/mosques/al-noor?setup=01234567&simulate=adhan");
  });

  it("drops the code once the mosque is approved, even if an old answer still has one", () => {
    expect(screenPath({ ...pending, approval: "approved" })).toBe("/mosques/al-noor");
  });

  it("does not exist while no screen would open", () => {
    expect(screenPath({ slug: "al-noor", approval: "declined" })).toBeUndefined();
    expect(screenPath({ slug: "al-noor", approval: "pending" })).toBeUndefined();
    expect(screenPath(undefined)).toBeUndefined();
  });
});

describe("the codes a device keeps", () => {
  it("starts with one and puts the newest first", () => {
    expect(addSetupCode(undefined, "11111111")).toBe("11111111");
    expect(addSetupCode("11111111", "22222222")).toBe("22222222.11111111");
  });

  it("keeps a code once, however often its address is opened", () => {
    expect(addSetupCode("22222222.11111111", "11111111")).toBe("11111111.22222222");
  });

  it("keeps five, the number the API looks at", () => {
    const five = "55555555.44444444.33333333.22222222.11111111";
    expect(addSetupCode(five, "66666666")).toBe("66666666.55555555.44444444.33333333.22222222");
  });

  it("throws away whatever is not a code", () => {
    expect(addSetupCode("x.123.11111111..; Path=/", "22222222")).toBe("22222222.11111111");
  });
});

describe("a screen the server no longer knows", () => {
  it("was turned away only if its mosque was still waiting for approval", () => {
    expect(isTurnedAway(404, "pending")).toBe(true);
  });

  it("goes on with its saved times when the mosque is approved, or older than approvals", () => {
    expect(isTurnedAway(404, "approved")).toBe(false);
    expect(isTurnedAway(404, undefined)).toBe(false);
  });

  it("goes on with its saved times when the server is only in trouble", () => {
    expect(isTurnedAway(500, "pending")).toBe(false);
    expect(isTurnedAway(429, "pending")).toBe(false);
  });
});

describe("photosSent", () => {
  it("counts the photos that are in", () => {
    expect(photosSent(undefined)).toBe(0);
    expect(photosSent({ outside: null, inside: null, screen: null })).toBe(0);
    expect(photosSent({ outside: "a", inside: null, screen: "c" })).toBe(2);
    expect(photosSent({ outside: "a", inside: "b", screen: "c" })).toBe(3);
  });
});
