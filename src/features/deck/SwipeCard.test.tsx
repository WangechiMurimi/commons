import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { SwipeCard } from "./SwipeCard";

const WIDTH = 300;

function renderCard() {
  const actions = { onLater: vi.fn(), onRelease: vi.fn(), onOpen: vi.fn() };
  render(
    <SwipeCard {...actions}>
      <article aria-label="Card">
        <h2>A saved link</h2>
        <button type="button">Inside</button>
      </article>
    </SwipeCard>,
  );
  return actions;
}

function drag(target: Element, dx: number, dy = 0) {
  fireEvent.pointerDown(target, {
    pointerId: 1,
    button: 0,
    clientX: 100,
    clientY: 100,
  });
  fireEvent.pointerMove(target, {
    pointerId: 1,
    clientX: 100 + dx / 2,
    clientY: 100 + dy / 2,
  });
  fireEvent.pointerMove(target, {
    pointerId: 1,
    clientX: 100 + dx,
    clientY: 100 + dy,
  });
  fireEvent.pointerUp(target, {
    pointerId: 1,
    clientX: 100 + dx,
    clientY: 100 + dy,
  });
}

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

// jsdom has no visualViewport; scale above 1 means the user has pinch-zoomed.
function stubViewportScale(scale: number) {
  const viewport = Object.assign(new EventTarget(), { scale });
  vi.stubGlobal("visualViewport", viewport);
  return (next: number) => {
    viewport.scale = next;
    act(() => {
      viewport.dispatchEvent(new Event("resize"));
    });
  };
}

const card = () => screen.getByRole("article", { name: "Card" });

beforeEach(() => {
  // jsdom has no layout and no pointer capture.
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(WIDTH);
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SwipeCard", () => {
  it("keeps the card for later on a swipe right", async () => {
    const actions = renderCard();
    drag(screen.getByText("A saved link"), 150);
    await waitFor(() => expect(actions.onLater).toHaveBeenCalledTimes(1));
    expect(actions.onRelease).not.toHaveBeenCalled();
    expect(actions.onOpen).not.toHaveBeenCalled();
  });

  it("releases the card on a swipe left", async () => {
    const actions = renderCard();
    drag(card(), -150);
    await waitFor(() => expect(actions.onRelease).toHaveBeenCalledTimes(1));
    expect(actions.onLater).not.toHaveBeenCalled();
  });

  it("springs back from a short drag without acting", async () => {
    const actions = renderCard();
    drag(card(), 25);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(actions.onLater).not.toHaveBeenCalled();
    expect(actions.onRelease).not.toHaveBeenCalled();
    expect(actions.onOpen).not.toHaveBeenCalled();
  });

  it("opens the item on a tap", () => {
    const actions = renderCard();
    drag(card(), 2, 1);
    expect(actions.onOpen).toHaveBeenCalledTimes(1);
  });

  it("ignores a drag or tap that starts on a control inside the card", async () => {
    const actions = renderCard();
    const inside = screen.getByRole("button", { name: "Inside" });
    drag(inside, -150);
    drag(inside, 0);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(actions.onRelease).not.toHaveBeenCalled();
    expect(actions.onOpen).not.toHaveBeenCalled();
  });

  it("ignores a secondary mouse button", () => {
    const actions = renderCard();
    fireEvent.pointerDown(card(), { pointerId: 1, button: 2, clientX: 0 });
    fireEvent.pointerUp(card(), { pointerId: 1, button: 2, clientX: 0 });
    expect(actions.onOpen).not.toHaveBeenCalled();
  });

  it("shows no hint for a drag that is mostly vertical", () => {
    renderCard();
    fireEvent.pointerDown(card(), {
      pointerId: 1,
      button: 0,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(card(), { pointerId: 1, clientX: 300, clientY: 350 });
    expect(screen.getByText("Read later")).toHaveStyle({ opacity: "0" });
    expect(screen.getByText("Let go")).toHaveStyle({ opacity: "0" });
  });

  it("shows the hint for a sideways drag", () => {
    renderCard();
    fireEvent.pointerDown(card(), {
      pointerId: 1,
      button: 0,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(card(), { pointerId: 1, clientX: 300, clientY: 120 });
    expect(screen.getByText("Read later")).toHaveStyle({ opacity: "1" });
  });

  describe("while pinch-zoomed", () => {
    // Commits are synchronous with reduced motion, so a wrong commit shows at once.
    beforeEach(preferReducedMotion);

    it("doesn't release or keep for later on a sideways drag, which is panning", () => {
      stubViewportScale(2);
      const actions = renderCard();
      drag(card(), -150);
      drag(card(), 150);
      expect(actions.onRelease).not.toHaveBeenCalled();
      expect(actions.onLater).not.toHaveBeenCalled();
      expect(screen.getByText("Let go")).toHaveStyle({ opacity: "0" });
    });

    it("doesn't commit a drag when the user zooms in partway through it", () => {
      const zoomTo = stubViewportScale(1);
      const actions = renderCard();
      fireEvent.pointerDown(card(), { pointerId: 1, button: 0, clientX: 100 });
      fireEvent.pointerMove(card(), { pointerId: 1, clientX: 0 });
      zoomTo(2);
      fireEvent.pointerUp(card(), { pointerId: 1, clientX: -50 });
      expect(actions.onRelease).not.toHaveBeenCalled();
    });

    it("still opens the item on a tap", () => {
      stubViewportScale(2);
      const actions = renderCard();
      drag(card(), 2, 1);
      expect(actions.onOpen).toHaveBeenCalledTimes(1);
    });

    it("hands sideways panning back to the browser, and takes it again after zooming out", () => {
      const zoomTo = stubViewportScale(1);
      renderCard();
      // touch-action is the only way to let the browser pan; it has no accessible name.
      const surface = card().parentElement;
      expect(surface).toHaveClass("touch-pan-y");
      zoomTo(2);
      expect(surface).toHaveClass("touch-auto");
      expect(surface).not.toHaveClass("touch-pan-y");
      zoomTo(1);
      expect(surface).toHaveClass("touch-pan-y");
    });

    it("swipes as usual at normal scale", () => {
      stubViewportScale(1);
      const actions = renderCard();
      drag(card(), -150);
      expect(actions.onRelease).toHaveBeenCalledTimes(1);
    });
  });

  it("follows the first pointer and ignores a second one put down mid-drag", async () => {
    const actions = renderCard();
    fireEvent.pointerDown(card(), { pointerId: 1, button: 0, clientX: 100 });
    fireEvent.pointerMove(card(), { pointerId: 1, clientX: 180 });
    fireEvent.pointerDown(card(), { pointerId: 2, button: 0, clientX: 20 });
    fireEvent.pointerUp(card(), { pointerId: 2, clientX: 20 });
    fireEvent.pointerUp(card(), { pointerId: 1, clientX: 250 });
    await waitFor(() => expect(actions.onLater).toHaveBeenCalledTimes(1));
    expect(actions.onOpen).not.toHaveBeenCalled();
    expect(actions.onRelease).not.toHaveBeenCalled();
  });

  it("springs back when the browser takes the gesture over", async () => {
    const actions = renderCard();
    fireEvent.pointerDown(card(), { pointerId: 1, button: 0, clientX: 100 });
    fireEvent.pointerMove(card(), { pointerId: 1, clientX: 300 });
    fireEvent.pointerCancel(card(), { pointerId: 1 });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(actions.onLater).not.toHaveBeenCalled();
  });

  it("commits at once, with no fly-off, when motion is reduced", () => {
    preferReducedMotion();
    const actions = renderCard();
    drag(card(), 150);
    expect(actions.onLater).toHaveBeenCalledTimes(1);
  });
});
