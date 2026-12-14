# 0019. Item notes live in the space note; no audio

Status: accepted · 2026-12-14 · partly supersedes [0015](0015-data-model.md)

## Context

ADR 0015 keeps an item note in `member_item_state.note`. The note shows on the card as "My note" and the save sheet always shows a note field. When the card is released, finished or expires, its note goes to Recently Deleted with it and is deleted with it 30 days later. Whatever the user wrote about an item is lost unless they type it again into the space note when they finish.

Commons keeps items finite on purpose, so cards leave. The thinking about them should stay, and it belongs with the space, where SPC-2 already collects what the user learns.

Audio recordings in the space note (SPC-3) need a Storage bucket, a recorder, a player and a policy for a deleted member's recordings (ADR 0015, open question 3). They are not needed to work through a space.

## Decision

- An item note is written into its space's note, never onto the card. Each one is added as an entry at the end of the note, headed with the item it came from:

  ```
  From "<item title>" · <item url>
  <the note>
  ```

  In a shared space the header also names who wrote it: `From "<item title>" · <item url> · <writer's name>`. The title, link and name are copied when the entry is written, so the entry still says where it came from after the card is deleted.

- In a shared space, item notes are shared. Every member can read and edit the space note, so a note written there is no longer personal, as it was under ADR 0015. Progress stays per member (SHR-3); only the note is shared.
- Before a space's note is first shown to anyone else, the owner decides. When the owner creates the first invite link for a space whose note has text, Commons asks whether invited members may see that note. If not, the note is copied into the note of a personal space the owner picks (or a new "Notes from <space>" space), and the shared space's note is cleared before the link is made. Later invites don't ask, since members already see the note.
- The writer's side builds the entry, header included: `formatNoteEntry` in the app for "Add a note" and the finish prompt, and `save_item` on the server for a note given at capture, in the same format. `append_space_note` adds the finished text as given.

- Writing a note is optional everywhere: "Add a note" in the save sheet, an "Add a note" action on an open item, and the finish prompt (LIFE-2). All three add an entry the same way.
- Cards show no note, in the deck or the grid. The stop point (LIFE-3) is unchanged and stays on the member's item state.
- Adding an entry is one atomic step on the server, so two members of a shared space adding at once don't overwrite each other. Editing the note body directly keeps its version check (ADR 0012).
- Audio notes are dropped (SPC-3 removed).

## Options considered

- **Keep the note on the card, and copy it to the space note when the card leaves.** Two places to edit one note, and the copy happens at the moment the user is least likely to check it.
- **A list of note entries linked to items.** A cleaner model, but the space note is one continuous text today (SPC-2) and the deadline favours the existing model.
- **Entries appended to the one space note.** Chosen: one place to read and edit, and nothing is lost when a card leaves.

## Consequences

- `SpaceNotesRepository` gains `append(spaceId, { text, title, url, author })`, where `author` is set only in a shared space. The Supabase version calls a new `append_space_note(space_id, text)` function that appends and bumps `version` in one statement, for members only.
- `save_item` appends a capture note through `append_space_note` instead of writing `member_item_state.note`.
- A migration copies each existing `member_item_state.note` into its space's note as an entry, then drops the column. Notes written in a personal space go into that space's note. Notes written in a shared space were private, so they are not shown to the other members: each writer's notes from a shared space go into a personal space of theirs, a new "Notes from <space>" space if needed. Nothing is deleted.
- `space_recordings`, its policies and the `recordings` Storage bucket are dropped. ADR 0015's open question 3 no longer applies.
- The space note can reach its 100,000-character limit sooner. Appending past it fails with the same message as typing past it.
- An entry added from a card must appear in an open space-note panel without being overwritten by that panel's next autosave.
