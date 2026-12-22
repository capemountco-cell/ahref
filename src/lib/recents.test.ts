import { describe, expect, it } from "vitest";

import { addRecent, type Recent } from "./recents";

describe("addRecent", () => {
  it("puts the newest first, de-duplicates and caps at 8", () => {
    let list: Recent[] = [];
    for (let i = 0; i < 10; i++)
      list = addRecent(list, { kind: "site", query: `s${i}.com`, loc: 2840 }, i);
    expect(list).toHaveLength(8);
    expect(list[0]?.query).toBe("s9.com");
    list = addRecent(list, { kind: "site", query: "s5.com", loc: 2840 }, 99);
    expect(list[0]).toEqual({ kind: "site", query: "s5.com", loc: 2840, at: 99 });
    expect(list.filter((r) => r.query === "s5.com")).toHaveLength(1);
  });

  it("treats a different country or kind as a separate entry", () => {
    let list = addRecent([], { kind: "keyword", query: "seo", loc: 2840 }, 1);
    list = addRecent(list, { kind: "keyword", query: "seo", loc: 2826 }, 2);
    list = addRecent(list, { kind: "site", query: "seo", loc: 2840 }, 3);
    expect(list).toHaveLength(3);
  });
});
