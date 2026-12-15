import { act, renderHook } from "@testing-library/react";
import { testItem } from "@/features/items/test-item";
import type { Item } from "@/features/items/item-schema";
import { useDeck } from "./use-deck";

const soon = (id: string, days: number): Item =>
  testItem(id, {
    expiresAt: new Date(Date.UTC(2099, 0, 1 + days)).toISOString(),
  });

const titles = (deck: Item[]) => deck.map((item) => item.id);

describe("useDeck when items arrive after the deck was dealt", () => {
  it("queues a more urgent newcomer at the back, so the top card stays", () => {
    const { result, rerender } = renderHook(({ waiting }) => useDeck(waiting), {
      initialProps: { waiting: [soon("a", 5), soon("b", 9)] },
    });
    expect(titles(result.current.deck)).toEqual(["a", "b"]);

    rerender({ waiting: [soon("a", 5), soon("b", 9), soon("new", 1)] });
    expect(titles(result.current.deck)).toEqual(["a", "b", "new"]);
  });

  it("keeps the order a pass of Later left, with newcomers last", () => {
    const { result, rerender } = renderHook(({ waiting }) => useDeck(waiting), {
      initialProps: { waiting: [soon("a", 5), soon("b", 9)] },
    });
    act(() => result.current.later());
    expect(titles(result.current.deck)).toEqual(["b", "a"]);

    rerender({ waiting: [soon("a", 5), soon("b", 9), soon("new", 1)] });
    expect(titles(result.current.deck)).toEqual(["b", "a", "new"]);
  });

  describe("a card set back from the shelf", () => {
    const dealt = () =>
      renderHook(({ waiting }) => useDeck(waiting), {
        initialProps: { waiting: [soon("a", 3), soon("b", 9), soon("c", 12)] },
      });

    it("lands by urgency among the cards behind the top one", () => {
      const { result, rerender } = dealt();
      act(() => result.current.forget("s"));
      rerender({
        waiting: [soon("a", 3), soon("b", 9), soon("c", 12), soon("s", 10)],
      });
      expect(titles(result.current.deck)).toEqual(["a", "b", "s", "c"]);
    });

    it("lands second, not first, when it is more urgent than the top card", () => {
      const { result, rerender } = dealt();
      act(() => result.current.forget("s"));
      rerender({
        waiting: [soon("a", 3), soon("b", 9), soon("c", 12), soon("s", 1)],
      });
      expect(titles(result.current.deck)).toEqual(["a", "s", "b", "c"]);
    });

    it("still leaves a newcomer from polling at the back", () => {
      const { result, rerender } = dealt();
      act(() => result.current.forget("s"));
      rerender({
        waiting: [
          soon("a", 3),
          soon("b", 9),
          soon("c", 12),
          soon("s", 10),
          soon("new", 1),
        ],
      });
      expect(titles(result.current.deck)).toEqual(["a", "b", "s", "c", "new"]);
    });
  });

  it("deals the first load by urgency", () => {
    const { result } = renderHook(() => useDeck([soon("b", 9), soon("a", 5)]));
    expect(titles(result.current.deck)).toEqual(["a", "b"]);
  });

  it("leaves a released card out when the list refreshes, and Undo still restores it", () => {
    const waiting = [soon("a", 5), soon("b", 9)];
    const { result, rerender } = renderHook(({ w }) => useDeck(w), {
      initialProps: { w: waiting },
    });
    const top = result.current.deck[0];
    if (!top) throw new Error("no top card");
    act(() => result.current.release(top));
    rerender({ w: waiting });
    expect(titles(result.current.deck)).toEqual(["b"]);
    act(() => result.current.undoRelease());
    expect(titles(result.current.deck)).toEqual(["a", "b"]);
  });
});
