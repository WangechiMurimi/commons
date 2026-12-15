import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

/**
 * Puts a link in the save sheet the way people do (CAP-3), in one event.
 * Typing it key by key re-renders the whole sheet about 45 times per link,
 * which is what pushed these tests past Vitest's 5 s limit on a busy machine (#157).
 */
export async function pasteLink(user: UserEvent, link: string) {
  await user.click(await screen.findByLabelText("Link"));
  await user.paste(link);
}

/** Same for the note, once its disclosure is open. */
export async function pasteNote(user: UserEvent, text: string) {
  await user.click(screen.getByLabelText(/^Note/));
  await user.paste(text);
}
