import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePageTitle } from "@/lib/use-page-title";
import { cn } from "@/lib/utils";
import { SpaceSwatch } from "./SpaceSwatch";
import {
  NewSpaceSchema,
  SPACE_COLOUR_LABEL,
  SPACE_COLOURS,
  SpaceNameSchema,
} from "./space-schema";
import type { Space, SpaceColour } from "./space-schema";
import {
  useCreateSpace,
  useDeleteSpace,
  useRenameSpace,
  useSpaces,
} from "./use-spaces";

const PILL = "h-11 rounded-full px-5 text-sm font-semibold";
const CARD = "bg-card text-card-foreground shadow-card rounded-2xl p-5 md:p-6";

function firstUnusedColour(spaces: Space[]): SpaceColour {
  const used = new Set(spaces.map((s) => s.colour));
  return SPACE_COLOURS.find((c) => !used.has(c)) ?? "sage";
}

export function ManageSpacesPage() {
  usePageTitle("Manage spaces");
  const spaces = useSpaces();
  const [status, setStatus] = useState("");

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="font-heading text-title-sm md:text-title font-normal">
        Your spaces
      </h1>
      {/* TODO(LIFE-5): personal capacity bar once items exist and the limit is decided. */}

      <NewSpaceForm
        defaultColour={firstUnusedColour(spaces.data ?? [])}
        onCreated={(space) => setStatus(`${space.name} created.`)}
      />

      <p role="status" className="text-muted-foreground min-h-5 text-sm">
        {status}
      </p>

      <section aria-labelledby="personal-heading" className={CARD}>
        <h2
          id="personal-heading"
          className="text-label mb-3 font-bold uppercase"
        >
          Personal
        </h2>
        {spaces.isPending && <p>Loading spaces…</p>}
        {spaces.isError && (
          <p role="alert" className="text-destructive text-sm">
            Could not load your spaces. Please refresh the page.
          </p>
        )}
        {spaces.data?.length === 0 && (
          <p className="text-muted-foreground text-sm">No spaces yet.</p>
        )}
        {spaces.data && spaces.data.length > 0 && (
          <ul
            role="list"
            aria-labelledby="personal-heading"
            className="divide-line divide-y"
          >
            {spaces.data.map((space) => (
              <SpaceRow
                key={space.id}
                space={space}
                onDeleted={() => setStatus(`${space.name} deleted.`)}
              />
            ))}
          </ul>
        )}
      </section>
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
  const [error, setError] = useState<string | null>(null);
  const colour = picked ?? defaultColour;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = NewSpaceSchema.safeParse({ name, colour });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the name");
      return;
    }
    setError(null);
    createSpace.mutate(parsed.data, {
      onSuccess: (space) => {
        setName("");
        setPicked(null);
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
        <Label htmlFor="new-space-name">Name</Label>
        <Input
          id="new-space-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={formError !== null}
          aria-describedby={formError ? "new-space-error" : undefined}
          className="bg-background h-11 rounded-xl px-3.5"
        />
        {formError && (
          <p
            id="new-space-error"
            role="alert"
            className="text-destructive text-sm"
          >
            {formError}
          </p>
        )}
      </div>
      <ColourPicker value={colour} onChange={setPicked} />
      <Button type="submit" disabled={createSpace.isPending} className={PILL}>
        Create
      </Button>
    </form>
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
      <legend className="mb-1.5 text-sm font-medium">Colour</legend>
      <div className="flex flex-wrap gap-2.5">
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
  onDeleted,
}: {
  space: Space;
  onDeleted: () => void;
}) {
  const [mode, setMode] = useState<RowMode>("viewing");

  return (
    <li className="py-3">
      <div className="flex min-h-11 items-center gap-3">
        <SpaceSwatch colour={space.colour} className="size-7 rounded-lg" />
        {mode === "renaming" ? (
          <RenameForm space={space} onDone={() => setMode("viewing")} />
        ) : (
          <>
            {/* TODO(LIFE-5): "N waiting · N in progress" once items exist. */}
            <span className="flex-1 font-medium">{space.name}</span>
            <RowButton
              label={`Rename ${space.name}`}
              onClick={() => setMode("renaming")}
            >
              Rename
            </RowButton>
            <RowButton
              label={`Delete ${space.name}`}
              onClick={() => setMode("confirming")}
            >
              Delete
            </RowButton>
          </>
        )}
      </div>
      {mode === "confirming" && (
        <DeleteConfirm
          space={space}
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
  onClick,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      aria-label={label}
      onClick={onClick}
      className="h-11 rounded-full px-4"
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
        className="bg-background h-11 min-w-40 flex-1 rounded-xl px-3.5"
      />
      <Button type="submit" disabled={renameSpace.isPending} className={PILL}>
        Save
      </Button>
      <Button type="button" variant="ghost" onClick={onDone} className={PILL}>
        Cancel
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
  onCancel,
  onDeleted,
}: {
  space: Space;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  const deleteSpace = useDeleteSpace();
  return (
    <div className="bg-warn-wash border-warn mt-2 space-y-3 rounded-xl border-2 p-4">
      {/* TODO(SPC-1, LIFE-4): "Its N items move to Let go…" once items exist. */}
      <p className="text-sm">This space is empty.</p>
      {deleteSpace.isError && (
        <p role="alert" className="text-destructive text-sm">
          Could not delete the space. Please try again.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="destructive"
          disabled={deleteSpace.isPending}
          onClick={() => deleteSpace.mutate(space.id, { onSuccess: onDeleted })}
          className={PILL}
        >
          Delete space
        </Button>
        <Button variant="ghost" onClick={onCancel} className={PILL}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
