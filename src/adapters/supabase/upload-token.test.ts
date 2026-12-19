import { describe, expect, it } from "vitest";
import { createUploadToken, hashUploadToken, openText, sealText } from "./upload-token";

describe("createUploadToken", () => {
  it("is different every time", () => {
    expect(createUploadToken()).not.toBe(createUploadToken());
  });
});

describe("sealText", () => {
  it("hides the text from everyone but the token's holder", () => {
    const token = createUploadToken();
    const sealed = sealText("access-token", token);

    expect(Buffer.from(sealed, "base64").toString("latin1")).not.toContain("access-token");
    expect(openText(sealed, token)).toBe("access-token");
    expect(() => openText(sealed, createUploadToken())).toThrow();
  });

  it("cannot be opened with the stored hash", () => {
    const token = createUploadToken();

    expect(() => openText(sealText("access-token", token), hashUploadToken(token))).toThrow();
  });
});
