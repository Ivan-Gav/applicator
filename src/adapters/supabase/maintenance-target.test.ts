import { describe, expect, it } from "vitest";
import { readMaintenanceTarget } from "./maintenance-target";

describe("readMaintenanceTarget", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"])(
    "reads %s as the local stack",
    (url) => {
      expect(readMaintenanceTarget(url)).toEqual({ url, isLocal: true });
    },
  );

  it("names a hosted project by its reference", () => {
    const url = "https://uodkodqpwdfnoiiblovl.supabase.co";

    expect(readMaintenanceTarget(url)).toEqual({
      url,
      isLocal: false,
      projectReference: "uodkodqpwdfnoiiblovl",
    });
  });

  it("names a project on another host by the host", () => {
    const url = "https://db.example.com";

    expect(readMaintenanceTarget(url)).toEqual({
      url,
      isLocal: false,
      projectReference: "db.example.com",
    });
  });

  it("does not take a host that only contains a local name for the local stack", () => {
    expect(readMaintenanceTarget("https://localhost.example.com")).toMatchObject({
      isLocal: false,
    });
  });
});
