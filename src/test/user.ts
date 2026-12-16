import userEvent from "@testing-library/user-event";

/**
 * The user-event setup for component tests. user-event waits a macrotask
 * between every key and pointer action by default; on a busy machine those
 * waits add up past Vitest's 5 s limit (#157, #176). Tests that rely on real
 * timing (debounce, autosave, fake timers) keep their own setup and say why.
 */
export function setupUser() {
  return userEvent.setup({ delay: null });
}

/**
 * Puts text in a field in one event, the way people paste into forms. Use it
 * wherever typing isn't the behaviour under test: typing key by key re-renders
 * the page once per character.
 */
export async function fillIn(
  user: ReturnType<typeof setupUser>,
  field: HTMLElement,
  text: string,
) {
  await user.click(field);
  await user.paste(text);
}
