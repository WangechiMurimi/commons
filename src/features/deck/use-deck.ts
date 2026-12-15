import { useReducer } from "react";
import type { Item } from "@/features/items/item-schema";
import { byUrgency } from "@/features/items/rules";

type Undo = {
  id: string;
  index: number;
  title: string;
  /** Set when the item was released from the in-progress shelf; Undo shelves it again here. */
  stop?: string;
};

type DeckState = {
  /** The session's card order. Ids that stop waiting drop out when the deck is arranged. */
  order: string[];
  /** Ids this session took out of the deck, so a refetch doesn't deal them back in. */
  dismissed: string[];
  /** Ids put off with Later this pass; the pass ends once every card left is among them. */
  putOff: string[];
  /** Cards set back from the shelf: dealt in by urgency, but never ahead of the top card. */
  setBack: string[];
  undo: Undo | null;
};

type DeckAction =
  | { type: "later"; ids: string[] }
  | {
      type: "release";
      ids: string[];
      id: string;
      title: string;
      stop?: string;
    }
  | { type: "undo"; ids: string[] }
  | { type: "take"; ids: string[]; id: string }
  | { type: "putBack"; ids: string[]; id: string }
  | { type: "forget"; id: string }
  | { type: "settle"; ids: string[] }
  | { type: "goRound" }
  | { type: "clearUndo" };

const INITIAL: DeckState = {
  order: [],
  dismissed: [],
  putOff: [],
  setBack: [],
  undo: null,
};

const without = (ids: string[], id: string) => ids.filter((x) => x !== id);

function reducer(state: DeckState, action: DeckAction): DeckState {
  switch (action.type) {
    case "later": {
      const [top, ...rest] = action.ids;
      if (top === undefined) return state;
      return {
        ...state,
        order: [...rest, top],
        putOff: [...without(state.putOff, top), top],
        undo: null,
      };
    }
    case "release": {
      // A shelf item was never in the deck. Dismissing it keeps it from being dealt in
      // while Undo restores it and then shelves it again.
      if (action.stop !== undefined)
        return {
          ...state,
          dismissed: [...without(state.dismissed, action.id), action.id],
          undo: {
            id: action.id,
            index: 0,
            title: action.title,
            stop: action.stop,
          },
        };
      const found = action.ids.indexOf(action.id);
      // An open item was taken out of the deck, so it is only known as dismissed;
      // undoing its release puts it back on top.
      if (found < 0 && !state.dismissed.includes(action.id)) return state;
      return {
        ...state,
        order: without(action.ids, action.id),
        dismissed: [...without(state.dismissed, action.id), action.id],
        undo: { id: action.id, index: Math.max(found, 0), title: action.title },
      };
    }
    case "undo": {
      const { undo } = state;
      if (!undo) return state;
      if (undo.stop !== undefined) return { ...state, undo: null };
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
      return {
        ...state,
        dismissed: without(state.dismissed, action.id),
        setBack: [...without(state.setBack, action.id), action.id],
      };
    case "settle": {
      // Ids still in the order but not waiting right now stay, so Undo's card
      // keeps its place until the refetch brings it back. A new id goes where
      // the deck was arranged to put it, after the card before it.
      const order = [...state.order];
      action.ids.forEach((id, n) => {
        if (order.includes(id)) return;
        const before = action.ids[n - 1];
        const after = before === undefined ? -1 : order.indexOf(before);
        order.splice(after + 1, 0, id);
      });
      return { ...state, order };
    }
    case "goRound":
      return { ...state, putOff: [], undo: null };
    case "clearUndo":
      return { ...state, undo: null };
  }
}

/**
 * Keeps the session order, then deals in waiting items it hasn't placed yet by
 * urgency: through the deck on the first load, and behind it once the deck has
 * been dealt, so a card another member adds (ADR 0012) never takes the top
 * from the one in front of the reader. A card set back from the shelf is the
 * exception: it goes in by urgency among the cards behind the top one, never ahead of it.
 */
export function arrangeDeck(
  order: string[],
  dismissed: string[],
  waiting: Item[],
  setBack: string[] = [],
): Item[] {
  const byId = new Map(waiting.map((item) => [item.id, item]));
  const deck = order.flatMap((id) => byId.get(id) ?? []);
  const placed = new Set([...order, ...dismissed]);
  const unplaced = byUrgency(waiting.filter((i) => !placed.has(i.id)));
  if (order.length === 0) return unplaced;

  const [top, ...behind] = deck;
  const back = unplaced.filter((i) => !setBack.includes(i.id));
  for (const item of unplaced.filter((i) => setBack.includes(i.id))) {
    const at = behind.findIndex(
      (card) => Date.parse(card.expiresAt) > Date.parse(item.expiresAt),
    );
    behind.splice(at < 0 ? behind.length : at, 0, item);
  }
  return [...(top ? [top] : []), ...behind, ...back];
}

export type DeckEnd = "done" | "saved";

/** Session state for one space's deck: order, the pass, and release undo. */
export function useDeck(waiting: Item[]) {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const deck = arrangeDeck(
    state.order,
    state.dismissed,
    waiting,
    state.setBack,
  );
  const ids = deck.map((item) => item.id);
  // Remember the dealt order, so what arrives later queues behind it.
  if (ids.some((id) => !state.order.includes(id)))
    dispatch({ type: "settle", ids });
  // A space with nothing waiting counts as done, so it shares the end card.
  const end: DeckEnd | null =
    deck.length === 0
      ? "done"
      : ids.every((id) => state.putOff.includes(id))
        ? "saved"
        : null;

  return {
    deck,
    end,
    undo: state.undo,
    later: () => dispatch({ type: "later", ids }),
    release: (item: Item) =>
      dispatch({
        type: "release",
        ids,
        id: item.id,
        title: item.title,
        stop: item.status === "in-progress" ? (item.stop ?? "") : undefined,
      }),
    undoRelease: () => dispatch({ type: "undo", ids }),
    take: (id: string) => dispatch({ type: "take", ids, id }),
    putBack: (id: string) => dispatch({ type: "putBack", ids, id }),
    forget: (id: string) => dispatch({ type: "forget", id }),
    goRound: () => dispatch({ type: "goRound" }),
    clearUndo: () => dispatch({ type: "clearUndo" }),
  };
}
