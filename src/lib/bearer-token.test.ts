import { describe, expect, it } from "vitest";
import { readBearerToken } from "./bearer-token";

function buildRequest(authorization?: string) {
  return new Request("https://applicator.example.test", {
    headers: authorization === undefined ? {} : { authorization },
  });
}

describe("readBearerToken", () => {
  it.each(["Bearer the-token", "bearer  the-token"])("reads the token of %j", (header) => {
    expect(readBearerToken(buildRequest(header))).toBe("the-token");
  });

  it.each([undefined, "the-token", "Basic dXNlcg==", "Bearer", "Bearer two tokens"])(
    "finds none in %j",
    (header) => {
      expect(readBearerToken(buildRequest(header))).toBeNull();
    },
  );
});
