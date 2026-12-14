import { registerServiceWorker } from "./service-worker";

describe("registerServiceWorker", () => {
  const register = vi.fn(() => Promise.resolve());

  beforeEach(() => {
    register.mockClear();
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("registers /sw.js in a production build", () => {
    registerServiceWorker(true);
    expect(register).toHaveBeenCalledWith("/sw.js");
  });

  it("does nothing in development", () => {
    registerServiceWorker(false);
    expect(register).not.toHaveBeenCalled();
  });

  it("does nothing where service workers are unsupported", () => {
    Reflect.deleteProperty(navigator, "serviceWorker");
    expect(() => registerServiceWorker(true)).not.toThrow();
  });
});
