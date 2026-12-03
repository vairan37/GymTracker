import { describe, expect, it } from "vitest";
import { isPhoneUserAgent } from "./device";

describe("isPhoneUserAgent — skip the hidden desktop tree's data on phones", () => {
  it("is true for an iPhone and an Android phone", () => {
    expect(
      isPhoneUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
      )
    ).toBe(true);
    expect(
      isPhoneUserAgent(
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"
      )
    ).toBe(true);
  });
  it("is false for a desktop browser, a tablet and an unknown agent", () => {
    expect(
      isPhoneUserAgent("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36")
    ).toBe(false);
    expect(
      isPhoneUserAgent("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
    ).toBe(false);
    expect(isPhoneUserAgent(null)).toBe(false);
  });
});
