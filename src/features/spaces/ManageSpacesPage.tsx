import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Item } from "@/features/items/item-schema";
import {
  itemsIn,
  LET_GO_RETENTION_DAYS,
  PERSONAL_CAPACITY,
} from "@/features/items/rules";
import { useItems, useReleaseItem } from "@/features/items/use-items";
import { usePageTitle } from "@/lib/use-page-title";
import { cn } from "@/lib/utils";
import { countLabel, personalSlotsUsed, spaceCounts } from "./space-counts";
import { SpaceSwatch } from "./SpaceSwatch";
import {
  NewSpaceSchema,
  SPACE_COLOUR_LABEL,
  SPACE_COLOURS,
  SpaceNameSchema,
} from "./space-schema";
import type { Space, SpaceColour, SpaceKind } from "./space-schema";
import {
  useCreateSpace,
  useDeleteSpace,
  useRenameSpace,
  useSpaces,
} from "./use-spaces";

const PILL = "h-11 rounded-full px-5 text-sm font-semibold";
const CARD = "bg-card text-card-foreground shadow-card rounded-panel p-5";
const FOCUS =
  "focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2";

function firstUnusedColour(spaces: Space[]): SpaceColour {
  const used = new Set(spaces.map((s) => s.colour));
  return SPACE_COLOURS.find((c) => !used.has(c)) ?? "sage";
}

// Rename and delete belong to a shared space's owner (ADR 0015); a space with no role on record stays read-only.
const canManage = (space: Space) => !space.shared || space.role === "owner";

export function ManageSpacesPage() {
  usePageTitle("Manage spaces");
  const spaces = useSpaces();
  const items = useItems();
  const [status, setStatus] = useState("");
  const announceDeleted = (space: Space) => (moved: number) =>
    setStatus(
      `${space.name} deleted.${moved > 0 ? " Its items are in Let go." : ""}`,
    );
  const itemList = items.data ?? [];
  const personal = (spaces.data ?? []).filter((space) => !space.shared);
  const shared = (spaces.data ?? []).filter((space) => space.shared);
  const used = personalSlotsUsed(itemList, personal);
  const percent = Math.min(100, Math.round((used / PERSONAL_CAPACITY) * 100));

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-heading text-title-sm md:text-title font-normal">
          Your spaces
        </h1>
        <p className="text-muted-foreground mt-1">
          {used} of {PERSONAL_CAPACITY} personal slots used, shared across these
          spaces
        </p>
        <div
          role="progressbar"
          aria-label="Personal capacity"
          aria-valuemin={0}
          aria-valuemax={PERSONAL_CAPACITY}
          aria-valuenow={used}
          className="bg-accent mt-2 h-2 max-w-sm overflow-hidden rounded-full"
        >
          <div
            className="bg-progress h-full rounded-full"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <NewSpaceForm
        defaultColour={firstUnusedColour(spaces.data ?? [])}
        onCreated={(space) => setStatus(`${space.name} created.`)}
      />

      <div role="status">
        {status && (
          <p className="bg-frame text-frame-foreground rounded-xl px-4 py-3">
            {status}
          </p>
        )}
      </div>

      <section aria-labelledby="personal-heading">
        <h2
          id="personal-heading"
          className="text-label mb-2.5 font-bold uppercase"
        >
          Personal
        </h2>
        {spaces.isPending && <p>Loading spaces…</p>}
        {spaces.isError && (
          <p role="alert" className="text-destructive text-sm">
            Could not load your spaces. Please refresh the page.
          </p>
        )}
        {spaces.data && personal.length === 0 && (
          <p className="text-muted-foreground text-sm">No spaces yet.</p>
        )}
        {personal.length > 0 && (
          <ul
            role="list"
            aria-labelledby="personal-heading"
            className="flex flex-col gap-2.5"
          >
            {personal.map((space) => (
              <SpaceRow
                key={space.id}
                space={space}
                items={itemList}
                onDeleted={announceDeleted(space)}
              />
            ))}
          </ul>
        )}
      </section>

      {shared.length > 0 && (
        <section aria-labelledby="shared-heading">
          <h2
            id="shared-heading"
            className="text-label mb-2.5 font-bold uppercase"
          >
            Shared
          </h2>
          <ul
            role="list"
            aria-labelledby="shared-heading"
            className="flex flex-col gap-2.5"
          >
            {shared.map((space) => (
              <SpaceRow
                key={space.id}
                space={space}
                items={itemList}
                readOnly={!canManage(space)}
                onDeleted={announceDeleted(space)}
              />
            ))}
          </ul>
        </section>
      )}

      {/* On a phone this is the way to Let go; the tab bar has no link to it. */}
      <Link
        to="/let-go"
        className={cn(
          "text-link inline-flex min-h-11 items-center font-semibold underline",
          FOCUS,
        )}
      >
        Open Let go →
      </Link>
    </div>
  );
}

function NewSpaceForm({
  defaultColour,
  onCreated,
}: {
  defaultColour: SpaceColour;
  onCreated: (space: Space) => void;
}) {
  const createSpace = useCreateSpace();
  const [name, setName] = useState("");
  // null follows the suggested colour until the user picks one.
  const [picked, setPicked] = useState<SpaceColour | null>(null);
  const [kind, setKind] = useState<SpaceKind>("personal");
  const [error, setError] = useState<string | null>(null);
  const colour = picked ?? defaultColour;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = NewSpaceSchema.safeParse({ name, colour, kind });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the name");
      return;
    }
    setError(null);
    createSpace.mutate(parsed.data, {
      onSuccess: (space) => {
        setName("");
        setPicked(null);
        setKind("personal");
        onCreated(space);
      },
    });
  }

  const formError =
    error ??
    (createSpace.isError
      ? "Could not create the space. Please try again."
      : null);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="new-space-heading"
      className={cn(CARD, "space-y-4")}
    >
      <h2 id="new-space-heading" className="font-heading text-xl font-normal">
        New space
      </h2>
      <div className="space-y-1.5">
        <Label htmlFor="new-space-name" className="font-semibold">
          Name
        </Label>
        <Input
          id="new-space-name"
          value={name}
          placeholder="e.g. Recipes to try"
          onChange={(e) => setName(e.target.value)}
          aria-invalid={formError !== null}
          aria-describedby={formError ? "new-space-error" : undefined}
          className="bg-muted h-11 rounded-xl px-3.5"
        />
      </div>
      {/* Before Create in the DOM, so keyboard and screen-reader users meet it first. */}
      <KindPicker value={kind} onChange={setKind} />
      <div className="flex flex-wrap items-end gap-3.5">
        <ColourPicker value={colour} onChange={setPicked} />
        <Button type="submit" disabled={createSpace.isPending} className={PILL}>
          Create
        </Button>
      </div>
      {formError && (
        <p
          id="new-space-error"
          role="alert"
          className="text-destructive text-sm"
        >
          {formError}
        </p>
      )}
    </form>
  );
}

const KINDS: { value: SpaceKind; label: string; description: string }[] = [
  {
    value: "personal",
    label: "Personal",
    description: "Counts towards your personal limit.",
  },
  {
    value: "shared",
    label: "Shared",
    description: "Has its own limit and is shared by invite.",
  },
];

function KindPicker({
  value,
  onChange,
}: {
  value: SpaceKind;
  onChange: (kind: SpaceKind) => void;
}) {
  const name = useId();
  const labelId = (kind: SpaceKind) => `${name}-${kind}-label`;
  const descriptionId = (kind: SpaceKind) => `${name}-${kind}-description`;
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">Kind of space</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {KINDS.map(({ value: kind, label, description }) => {
          const checked = value === kind;
          return (
            <label
              key={kind}
              className={cn(
                "has-focus-visible:outline-ring flex min-h-12 cursor-pointer flex-col justify-center rounded-xl border px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
                checked
                  ? "bg-accent border-primary border-2"
                  : "bg-card border-border",
              )}
            >
              <input
                type="radio"
                name={name}
                value={kind}
                checked={checked}
                onChange={() => onChange(kind)}
                // The name alone: the description sits inside the label too, so
                // without this it would be read as part of the name and again as the description.
                aria-labelledby={labelId(kind)}
                aria-describedby={descriptionId(kind)}
                className="sr-only"
              />
              <span id={labelId(kind)} className="font-semibold">
                {label}
              </span>
              <small
                id={descriptionId(kind)}
                className="text-muted-foreground text-xs"
              >
                {description}
              </small>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function ColourPicker({
  value,
  onChange,
}: {
  value: SpaceColour;
  onChange: (colour: SpaceColour) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold">Colour</legend>
      <div className="flex flex-wrap gap-1.5">
        {SPACE_COLOURS.map((colour) => (
          <label key={colour} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={colour}
              checked={value === colour}
              onChange={() => onChange(colour)}
              className="peer sr-only"
            />
            <SpaceSwatch
              colour={colour}
              className="border-border peer-checked:border-foreground peer-focus-visible:outline-ring block size-11 rounded-xl border peer-checked:border-3 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2"
            />
            <span className="sr-only">{SPACE_COLOUR_LABEL[colour]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type RowMode = "viewing" | "renaming" | "confirming";

function SpaceRow({
  space,
  items,
  readOnly = false,
  onDeleted,
}: {
  space: Space;
  items: Item[];
  readOnly?: boolean;
  onDeleted: (moved: number) => void;
}) {
  const [mode, setMode] = useState<RowMode>("viewing");
  const hintId = useId();

  return (
    <li className="bg-card border-line rounded-2xl border px-4 py-3.5">
      <div className="flex min-h-11 flex-wrap items-center gap-3.5">
        <SpaceSwatch colour={space.colour} className="size-7 rounded-lg" />
        {mode === "renaming" ? (
          <RenameForm space={space} onDone={() => setMode("viewing")} />
        ) : (
          <>
            <span className="min-w-40 flex-1">
              <span className="font-heading block text-xl">{space.name}</span>
              <span className="text-muted-foreground text-sm">
                {countLabel(spaceCounts(items, space.id))}
              </span>
            </span>
            <Link
              to={`/s/${space.id}`}
              aria-label={`Open ${space.name}`}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full px-2 underline",
                FOCUS,
              )}
            >
              Open
            </Link>
            <RowButton
              label={`Rename ${space.name}`}
              disabled={readOnly}
              describedBy={readOnly ? hintId : undefined}
              onClick={() => setMode("renaming")}
            >
              Rename
            </RowButton>
            <Button
              variant="ghost"
              aria-label={`Delete ${space.name}`}
              disabled={readOnly}
              aria-describedby={readOnly ? hintId : undefined}
              onClick={() => setMode("confirming")}
              className="bg-muted size-11 rounded-full"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
              </svg>
            </Button>
          </>
        )}
      </div>
      {readOnly && (
        <p id={hintId} className="text-muted-foreground mt-1.5 text-sm">
          Only the owner can change this
        </p>
      )}
      {mode === "confirming" && (
        <DeleteConfirm
          space={space}
          items={items}
          onCancel={() => setMode("viewing")}
          onDeleted={onDeleted}
        />
      )}
    </li>
  );
}

/** The label starts with the visible verb and adds the space name, so each button is unique. */
function RowButton({
  children,
  label,
  disabled,
  describedBy,
  onClick,
}: {
  children: ReactNode;
  label: string;
  disabled?: boolean;
  describedBy?: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="outline"
      aria-label={label}
      disabled={disabled}
      aria-describedby={describedBy}
      onClick={onClick}
      className="border-border h-11 rounded-full px-4"
    >
      {children}
    </Button>
  );
}

function RenameForm({ space, onDone }: { space: Space; onDone: () => void }) {
  const renameSpace = useRenameSpace();
  const [draft, setDraft] = useState(space.name);
  const [error, setError] = useState<string | null>(null);
  const fieldId = useId();
  const fieldRef = useRef<HTMLInputElement>(null);

  // Rename was just pressed, so move focus into the field it revealed.
  useEffect(() => {
    fieldRef.current?.focus();
  }, []);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = SpaceNameSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the name");
      return;
    }
    renameSpace.mutate(
      { id: space.id, name: parsed.data },
      { onSuccess: onDone },
    );
  }

  const formError =
    error ??
    (renameSpace.isError
      ? "Could not rename the space. Please try again."
      : null);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-1 flex-wrap items-center gap-2"
    >
      <Label htmlFor={fieldId} className="sr-only">
        New name
      </Label>
      <Input
        id={fieldId}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-invalid={formError !== null}
        aria-describedby={formError ? `${fieldId}-error` : undefined}
        ref={fieldRef}
        className="bg-muted font-heading h-11 min-w-40 flex-1 rounded-xl px-3.5 text-lg"
      />
      <Button
        type="button"
        variant="ghost"
        onClick={onDone}
        className={cn(PILL, "bg-accent")}
      >
        Cancel
      </Button>
      <Button type="submit" disabled={renameSpace.isPending} className={PILL}>
        Save
      </Button>
      {formError && (
        <p
          id={`${fieldId}-error`}
          role="alert"
          className="text-destructive w-full text-sm"
        >
          {formError}
        </p>
      )}
    </form>
  );
}

function DeleteConfirm({
  space,
  items,
  onCancel,
  onDeleted,
}: {
  space: Space;
  items: Item[];
  onCancel: () => void;
  onDeleted: (moved: number) => void;
}) {
  const deleteSpace = useDeleteSpace();
  const releaseItem = useReleaseItem();
  const [failed, setFailed] = useState(false);
  const { waiting, inProgress } = itemsIn(items, space.id);
  const live = [...waiting, ...inProgress];
  const busy = releaseItem.isPending || deleteSpace.isPending;

  // Items are released before the space goes, so a failure never strands them without a space.
  async function handleDelete() {
    setFailed(false);
    try {
      for (const item of live) await releaseItem.mutateAsync(item.id);
      await deleteSpace.mutateAsync(space.id);
      onDeleted(live.length);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div
      role="alertdialog"
      aria-label={`Delete ${space.name}`}
      className="bg-warn-wash mt-3 flex flex-wrap items-center gap-2.5 rounded-xl px-3.5 py-3"
    >
      <p className="min-w-60 flex-1 text-sm">
        {live.length > 0
          ? `Its ${live.length} items move to Let go, where you can restore them for ${LET_GO_RETENTION_DAYS} days.`
          : "This space is empty."}
      </p>
      {failed && (
        <p role="alert" className="text-destructive w-full text-sm">
          Could not delete the space. Please try again.
        </p>
      )}
      <Button
        variant="ghost"
        onClick={onCancel}
        className={cn(PILL, "bg-card")}
      >
        Keep it
      </Button>
      <Button
        variant="destructive"
        disabled={busy}
        onClick={() => void handleDelete()}
        className={PILL}
      >
        Delete space
      </Button>
    </div>
  );
}
