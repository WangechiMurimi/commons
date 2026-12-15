import { getPushPermission, requestPushPermission } from "./push-permission";

function stubPush(permission: NotificationPermission, onRequest?: () => void) {
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", {
    permission,
    requestPermission: vi.fn(async () => {
      onRequest?.();
      return "granted" as const;
    }),
  });
}

describe("push permission", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("is unsupported where the browser has no push", () => {
    expect(getPushPermission()).toBe("unsupported");
  });

  it("is unsupported when only Notification exists, as on iOS outside a home-screen install", () => {
    vi.stubGlobal("Notification", { permission: "default" });
    expect(getPushPermission()).toBe("unsupported");
  });

  it("reports the browser's permission", () => {
    stubPush("denied");
    expect(getPushPermission()).toBe("denied");
  });

  it("asks the browser and returns the answer", async () => {
    stubPush("default");
    expect(await requestPushPermission()).toBe("granted");
  });

  it("doesn't ask where push is unsupported", async () => {
    expect(await requestPushPermission()).toBe("unsupported");
  });
});
