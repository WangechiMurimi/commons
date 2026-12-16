import { act, fireEvent, render, screen } from "@testing-library/react";
import { CommonsWordmark } from "./CommonsWordmark";

function preferReducedMotion() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

// Just enough of a 2D context for the path layout: one ink box for every glyph.
function stubGlyphMetrics() {
  const metrics = {
    actualBoundingBoxLeft: 1,
    actualBoundingBoxRight: 20,
    actualBoundingBoxAscent: 22,
    actualBoundingBoxDescent: 1,
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    font: "",
    measureText: () => metrics,
  } as unknown as CanvasRenderingContext2D);
}

// Measuring waits only on a resolved promise, so one flush of the microtask
// queue settles it. Polling instead leans on waitFor's 1 s budget, which a busy
// machine uses up before the first check (#176).
const settle = () => act(async () => {});

function wordmark() {
  return screen.getByRole("img", { name: "Commons" });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CommonsWordmark", () => {
  it("reads as Commons to assistive tech", () => {
    render(<CommonsWordmark />);
    expect(wordmark()).toHaveTextContent(/^commons$/);
  });

  it("shows the finished word at once when motion is reduced", () => {
    preferReducedMotion();
    render(<CommonsWordmark />);
    expect(wordmark()).toHaveAttribute("data-state", "done");
  });

  it("shows the finished word where offset-path isn't supported", async () => {
    stubGlyphMetrics();
    vi.spyOn(CSS, "supports").mockReturnValue(false);
    render(<CommonsWordmark />);
    await settle();
    expect(wordmark()).toHaveAttribute("data-state", "done");
  });

  it("shows the finished word where glyphs can't be measured", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    render(<CommonsWordmark />);
    await settle();
    expect(wordmark()).toHaveAttribute("data-state", "done");
  });

  it("plays, then rests on the finished word", async () => {
    stubGlyphMetrics();
    render(<CommonsWordmark />);
    await settle();
    expect(wordmark()).toHaveAttribute("data-state", "playing");
    fireEvent.animationEnd(screen.getByText("s"));
    expect(wordmark()).toHaveAttribute("data-state", "done");
  });
});
