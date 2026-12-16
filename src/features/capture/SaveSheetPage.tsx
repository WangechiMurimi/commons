import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TitleSchema, NewItemSchema } from "@/features/items/item-schema";
import { DuplicateItemError } from "@/features/items/items-repository";
import {
  ITEM_TIMER_DAYS,
  PERSONAL_CAPACITY,
  slotsUsed,
} from "@/features/items/rules";
import { useItems, useSaveItem } from "@/features/items/use-items";
import { noteFailureReason } from "@/features/space-notes/note-failure";
import { useNoteAuthor } from "@/features/space-notes/use-note-author";
import { useAppendSpaceNote } from "@/features/space-notes/use-space-note";
import { SpaceSwatch } from "@/features/spaces/SpaceSwatch";
import { personalSlotsUsed } from "@/features/spaces/space-counts";
import type { Space } from "@/features/spaces/space-schema";
import { useSpaces } from "@/features/spaces/use-spaces";
import { usePageTitle } from "@/lib/use-page-title";
import { cn } from "@/lib/utils";
import { Bookmarklet } from "./Bookmarklet";
import { previewFromUrl } from "./link-preview";
import type { LinkPreview } from "./link-preview";
import { linkFromShareParams, titleFromShareParams } from "./share-params";

// TODO(LIFE-5): shared spaces get their own limit; reuse the personal number until it is decided.
const SHARED_CAPACITY = PERSONAL_CAPACITY;

const PILL = "h-11 rounded-full px-5 text-sm font-semibold";
const FIELD =
  "border-border bg-muted rounded-xl border px-3.5 text-base md:text-sm";

export function SaveSheetPage() {
  usePageTitle("Save a link");
  const [params] = useSearchParams();
  const spaces = useSpaces();
  const items = useItems();

  if (spaces.isPending || items.isPending)
    return <PageFrame>Loading…</PageFrame>;
  if (spaces.isError || items.isError || !spaces.data || !items.data)
    return (
      <PageFrame>
        <p role="alert" className="text-destructive text-sm">
          Could not load your spaces. Please refresh the page.
        </p>
      </PageFrame>
    );

  return (
    <PageFrame>
      <SaveForm
        spaces={spaces.data}
        items={items.data}
        defaultLink={linkFromShareParams(params)}
        sharedTitle={titleFromShareParams(params)}
      />
    </PageFrame>
  );
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-155">
      <section className="bg-card text-card-foreground shadow-card rounded-panel p-5 md:p-7">
        <h1 className="font-heading text-title-sm font-normal">Save a link</h1>
        {children}
      </section>
    </div>
  );
}

type Items = NonNullable<ReturnType<typeof useItems>["data"]>;

interface Slots {
  left: number;
  full: boolean;
}

function slotsFor(space: Space, items: Items, spaces: Space[]): Slots {
  const used = space.shared
    ? slotsUsed(items, [space.id])
    : personalSlotsUsed(items, spaces);
  const capacity = space.shared ? SHARED_CAPACITY : PERSONAL_CAPACITY;
  const left = Math.max(capacity - used, 0);
  return { left, full: left === 0 };
}

interface KeptNote {
  text: string;
  reason: string | null;
}

function SaveForm({
  spaces,
  items,
  defaultLink,
  sharedTitle,
}: {
  spaces: Space[];
  items: Items;
  defaultLink: string;
  sharedTitle: string | null;
}) {
  const saveItem = useSaveItem();
  const appendNote = useAppendSpaceNote();
  const radioName = useId();
  const noteId = useId();
  const noteField = useRef<HTMLTextAreaElement>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const titleErrorId = useId();
  const [link, setLink] = useState(defaultLink);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The person's own title, kept only for the link it was typed against.
  const [titleEdit, setTitleEdit] = useState<{
    url: string;
    text: string;
  } | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Space | null>(null);
  // The note's text when the link saved but the note couldn't be added, so it can be copied.
  const [keptNote, setKeptNote] = useState<KeptNote | null>(null);

  // Opening the note replaces nothing, but focus goes where the person is about to type.
  useEffect(() => {
    if (noteOpen) noteField.current?.focus();
  }, [noteOpen]);

  const slots = new Map(spaces.map((s) => [s.id, slotsFor(s, items, spaces)]));
  const isFull = (s: Space) => slots.get(s.id)?.full ?? true;
  const personalLeft = Math.max(
    PERSONAL_CAPACITY - personalSlotsUsed(items, spaces),
    0,
  );

  const current =
    spaces.find((s) => s.id === picked) ??
    spaces.find((s) => !isFull(s)) ??
    spaces[0];
  const author = useNoteAuthor(current);
  const guessed = previewFromUrl(link);
  // The shared title describes the shared link only, not one typed over it.
  const preview =
    guessed && sharedTitle && guessed.url === previewFromUrl(defaultLink)?.url
      ? { ...guessed, title: sharedTitle }
      : guessed;
  const title =
    titleEdit && preview?.url === titleEdit.url
      ? titleEdit.text
      : (preview?.title ?? "");
  const isDuplicate =
    !!preview &&
    !!current &&
    items.some(
      (i) =>
        i.spaceId === current.id &&
        i.url === preview.url &&
        i.status !== "let-go",
    );
  const duplicateMessage = current
    ? `This link is already in ${current.name}.`
    : null;
  const blocked = !current || isFull(current);
  const cantSave = !preview || blocked || isDuplicate;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!preview || !current || cantSave) return;
    const checkedTitle = TitleSchema.safeParse(title);
    if (!checkedTitle.success) {
      setTitleError(checkedTitle.error.issues[0]?.message ?? "Check the title");
      titleField.current?.focus();
      return;
    }
    const parsed = NewItemSchema.safeParse({
      spaceId: current.id,
      url: preview.url,
      title: checkedTitle.data,
      source: preview.source,
      kind: preview.kind,
      meta: "",
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the link");
      return;
    }
    setError(null);
    let item;
    try {
      item = await saveItem.mutateAsync(parsed.data);
    } catch (e) {
      setError(
        e instanceof DuplicateItemError
          ? (duplicateMessage ?? "This link is already saved.")
          : "Could not save the link. Please try again.",
      );
      return;
    }
    // The note goes into the space note under the saved item's title and link (CAP-4). If that
    // fails the link is still saved, and the text is kept on the confirmation.
    // A collapsed note is out of sight, so it is not sent; the text stays for reopening.
    const text = noteOpen ? note.trim() : "";
    setKeptNote(null);
    if (text) {
      try {
        await appendNote.mutateAsync({
          spaceId: current.id,
          entry: { text, title: item.title, url: item.url, ...author },
        });
      } catch (failure) {
        setKeptNote({ text, reason: noteFailureReason(failure) });
      }
    }
    setSaved(current);
  }

  if (saved) {
    return (
      <SavedPanel
        space={saved}
        keptNote={keptNote}
        onAgain={() => {
          setSaved(null);
          setLink("");
          setNote("");
          setNoteOpen(false);
          setKeptNote(null);
          setError(null);
          setTitleEdit(null);
          setTitleError(null);
        }}
      />
    );
  }

  const message = isDuplicate ? duplicateMessage : error;

  return (
    <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="save-link" className="font-semibold">
          Link
        </Label>
        <Input
          id="save-link"
          type="url"
          inputMode="url"
          value={link}
          onChange={(e) => {
            setLink(e.target.value);
            // A new link brings a new guessed title, so an error about the old one is stale.
            setTitleError(null);
          }}
          placeholder="Paste a link from any platform"
          className={cn(FIELD, "h-11")}
        />
        {preview && <PreviewCard preview={{ ...preview, title }} />}
      </div>

      {preview && (
        <div className="space-y-1.5">
          <Label htmlFor={titleId} className="font-semibold">
            Title
          </Label>
          <Input
            ref={titleField}
            id={titleId}
            value={title}
            onChange={(e) => {
              setTitleEdit({ url: preview.url, text: e.target.value });
              setTitleError(null);
            }}
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? titleErrorId : undefined}
            className={cn(FIELD, "h-11")}
          />
          {titleError && (
            <p
              id={titleErrorId}
              role="alert"
              className="bg-accent mt-2.5 rounded-xl px-3.5 py-2.5 text-sm"
            >
              {titleError}
            </p>
          )}
        </div>
      )}

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Space</legend>
        <p className="text-muted-foreground mb-2 text-sm">
          {personalLeft} of {PERSONAL_CAPACITY} personal slots free
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {spaces.map((space) => {
            const full = isFull(space);
            const left = slots.get(space.id)?.left ?? 0;
            const checked = current?.id === space.id;
            return (
              <label
                key={space.id}
                className={cn(
                  "has-focus-visible:outline-ring flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                  checked
                    ? "bg-accent border-primary border-2"
                    : "bg-card border-border",
                  full && !checked && "opacity-60",
                )}
              >
                <input
                  type="radio"
                  name={radioName}
                  value={space.id}
                  checked={checked}
                  onChange={() => setPicked(space.id)}
                  className="sr-only"
                />
                <span className="flex min-w-0 items-center gap-2.5">
                  <SpaceSwatch colour={space.colour} />
                  <span>{space.name}</span>
                </span>
                <small className="text-muted-foreground text-xs whitespace-nowrap">
                  {space.shared
                    ? `${left} free · shared`
                    : full
                      ? "Full"
                      : "Personal pool"}
                </small>
              </label>
            );
          })}
        </div>
        {/* The region stays mounted so the full-space message is announced when it appears. */}
        <div role="status">
          {blocked && current && (
            <div className="bg-warn-wash text-warn mt-2.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5">
              <span>{current.name} is full. Review it to make room.</span>
              <Link
                to={`/s/${current.id}`}
                className="focus-visible:outline-ring inline-flex min-h-11 items-center font-semibold underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Review {current.name} →
              </Link>
            </div>
          )}
        </div>
        {message && (
          <p
            role="alert"
            className="bg-accent mt-2.5 rounded-xl px-3.5 py-2.5 text-sm"
          >
            {message}
          </p>
        )}
      </fieldset>

      <div className="space-y-1.5">
        <Button
          type="button"
          variant="outline"
          aria-expanded={noteOpen}
          aria-controls={noteOpen ? noteId : undefined}
          onClick={() => setNoteOpen((open) => !open)}
          className={cn(PILL, "font-normal")}
        >
          Add a note
        </Button>
        {noteOpen && (
          <>
            <Label htmlFor={noteId} className="mt-2 block font-semibold">
              Note
              <span className="text-muted-foreground font-normal">
                {" "}
                · added to the space note
              </span>
            </Label>
            <textarea
              ref={noteField}
              id={noteId}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why are you saving this?"
              className={cn(
                FIELD,
                "focus-visible:outline-ring w-full resize-y py-3 focus-visible:outline-2 focus-visible:outline-offset-2",
              )}
            />
          </>
        )}
      </div>

      <div className="flex justify-end gap-2.5">
        <Button asChild variant="secondary" className={cn(PILL)}>
          <Link to="/">Cancel</Link>
        </Button>
        <Button
          type="submit"
          disabled={cantSave || saveItem.isPending}
          className={cn(PILL, "px-6")}
        >
          Save
        </Button>
      </div>

      <BookmarkletChip />
    </form>
  );
}

function PreviewCard({ preview }: { preview: LinkPreview }) {
  return (
    <div className="border-line mt-3 flex items-center gap-3.5 rounded-xl border p-3">
      <div
        aria-hidden="true"
        className="bg-accent size-14 w-18 shrink-0 rounded-lg"
      />
      <div className="min-w-0">
        <b className="block truncate">{preview.title}</b>
        <small className="text-muted-foreground text-sm">
          {preview.source} · {preview.kindLabel}
        </small>
      </div>
    </div>
  );
}

function SavedPanel({
  space,
  keptNote,
  onAgain,
}: {
  space: Space;
  keptNote: KeptNote | null;
  onAgain: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="px-0 py-6 text-center">
      <span
        aria-hidden="true"
        className="bg-accent text-primary inline-grid size-14 place-items-center rounded-full"
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M5 12l5 5 9-10" />
        </svg>
      </span>
      <h2
        ref={heading}
        tabIndex={-1}
        className="font-heading text-title-sm mt-3.5 mb-1.5 font-normal outline-none"
      >
        Saved to {space.name}
      </h2>
      <p className="text-muted-foreground mb-5">
        You have {ITEM_TIMER_DAYS} days to get to it.
      </p>
      {keptNote && (
        <div
          role="alert"
          className="bg-accent mx-auto mb-5 max-w-md rounded-xl px-3.5 py-3 text-left text-sm"
        >
          <p className="mb-2">
            The link was saved, but your note wasn&rsquo;t added to the{" "}
            {space.name} note.
            {keptNote.reason ? ` ${keptNote.reason}.` : ""} Your text is here so
            you can copy it.
          </p>
          <textarea
            readOnly
            aria-label="Your note"
            rows={3}
            value={keptNote.text}
            className={cn(
              FIELD,
              "focus-visible:outline-ring w-full resize-y py-3 focus-visible:outline-2",
            )}
          />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2.5">
        <Button
          type="button"
          variant="secondary"
          onClick={onAgain}
          className={cn(PILL)}
        >
          Save another
        </Button>
        <Button asChild className={PILL}>
          <Link to={`/s/${space.id}`}>Go to {space.name}</Link>
        </Button>
      </div>
    </div>
  );
}

function BookmarkletChip() {
  const hint = useId();
  return (
    <div className="border-line flex flex-wrap items-center gap-3 border-t pt-4">
      <Bookmarklet describedBy={hint} />
      <small
        id={hint}
        className="text-muted-foreground min-w-55 flex-1 text-sm"
      >
        Drag this to your bookmarks bar to save any page you’re on.
      </small>
    </div>
  );
}
