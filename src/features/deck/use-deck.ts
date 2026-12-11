import { useReducer } from "react";
import type { Item } from "@/features/items/item-schema";
import { byUrgency } from "@/features/items/rules";

type Undo = { id: string; index: number; title: string };

type DeckState = {
  /** The session's card order. Ids that stop waiting drop out when the deck is arranged. */
  order: string[];
  /** Ids this session took out of the deck, so a refetch doesn't deal them back in. */
  dismissed: string[];
  laterSeen: string[];
  looped: boolean;
  undo: Undo | null;
};

type DeckAction =
  | { type: "later"; ids: string[] }
  | { type: "release"; ids: string[]; id: string; title: string }
  | { type: "undo"; ids: string[] }
  | { type: "take"; ids: string[]; id: string }
  | { type: "putBack"; ids: string[]; id: string }
  | { type: "forget"; id: string }
  | { type: "clearUndo" };

const INITIAL: DeckState = {
  order: [],
  dismissed: [],
  laterSeen: [],
  looped: false,
  undo: null,
};

const without = (ids: string[], id: string) => ids.filter((x) => x !== id);

function reducer(state: DeckState, action: DeckAction): DeckState {
  switch (action.type) {
    case "later": {
      const [top, ...rest] = action.ids;
      if (top === undefined) return state;
      const order = [...rest, top];
      const laterSeen = [...state.laterSeen, top];
      const next = order[0];
      return {
        ...state,
        order,
        laterSeen,
        looped:
          state.looped || (next !== undefined && laterSeen.includes(next)),
        undo: null,
      };
    }
    case "release": {
      const index = action.ids.indexOf(action.id);
      if (index < 0) return state;
      return {
        ...state,
        order: without(action.ids, action.id),
        dismissed: [...state.dismissed, action.id],
        undo: { id: action.id, index, title: action.title },
      };
    }
    case "undo": {
      const { undo } = state;
      if (!undo) return state;
      const order = without(action.ids, undo.id);
      order.splice(undo.index, 0, undo.id);
      return {
        ...state,
        order,
        dismissed: without(state.dismissed, undo.id),
        undo: null,
      };
    }
    case "take":
      return {
        ...state,
        order: without(action.ids, action.id),
        dismissed: [...state.dismissed, action.id],
        undo: null,
      };
    case "putBack":
      return {
        ...state,
        order: [action.id, ...without(action.ids, action.id)],
        dismissed: without(state.dismissed, action.id),
      };
    case "forget":
      return { ...state, dismissed: without(state.dismissed, action.id) };
    case "clearUndo":
      return { ...state, undo: null };
  }
}

/**
 * Keeps the session order, then deals in waiting items it hasn't placed yet
 * (first load, a card set back from the shelf) by urgency.
 */
export function arrangeDeck(
  order: string[],
  dismissed: string[],
  waiting: Item[],
): Item[] {
  const byId = new Map(waiting.map((item) => [item.id, item]));
  const deck = order.flatMap((id) => byId.get(id) ?? []);
  const placed = new Set([...order, ...dismissed]);
  for (const item of byUrgency(waiting.filter((i) => !placed.has(i.id)))) {
    const at = deck.findIndex((d) => d.daysLeft > item.daysLeft);
    deck.splice(at < 0 ? deck.length : at, 0, item);
  }
  return deck;
}

/** Session state for one space's deck: order, the loop marker and release undo. */
export function useDeck(waiting: Item[]) {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const deck = arrangeDeck(state.order, state.dismissed, waiting);
  const ids = deck.map((item) => item.id);

  return {
    deck,
    looped: state.looped,
    undo: state.undo,
    later: () => dispatch({ type: "later", ids }),
    release: (item: Item) =>
      dispatch({ type: "release", ids, id: item.id, title: item.title }),
    undoRelease: () => dispatch({ type: "undo", ids }),
    take: (id: string) => dispatch({ type: "take", ids, id }),
    putBack: (id: string) => dispatch({ type: "putBack", ids, id }),
    forget: (id: string) => dispatch({ type: "forget", id }),
    clearUndo: () => dispatch({ type: "clearUndo" }),
  };
}
