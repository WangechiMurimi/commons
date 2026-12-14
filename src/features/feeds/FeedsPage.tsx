import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SpaceSwatch } from "@/features/spaces/SpaceSwatch";
import type { Space } from "@/features/spaces/space-schema";
import { useSpaces } from "@/features/spaces/use-spaces";
import { usePageTitle } from "@/lib/use-page-title";
import { cn } from "@/lib/utils";
import { NewFeedSchema } from "./feed-schema";
import type { Feed } from "./feed-schema";
import { DuplicateFeedError } from "./feeds-repository";
import { useAddFeed, useFeeds, useRemoveFeed } from "./use-feeds";

const PILL = "h-11 rounded-full px-5 text-sm font-semibold";
const CARD = "bg-card text-card-foreground shadow-card rounded-panel p-5";
const FOCUS =
  "focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2";

const feedName = (feed: Feed) => feed.title || feed.url;

export function FeedsPage() {
  usePageTitle("Feeds");
  const feeds = useFeeds();
  const spaces = useSpaces();
  const [status, setStatus] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  const spaceList = spaces.data ?? [];
  const spaceName = (id: string) =>
    spaceList.find((space) => space.id === id)?.name;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-heading text-title-sm md:text-title font-normal outline-none"
        >
          Feeds
        </h1>
        <p className="text-muted-foreground mt-1">
          Choose the space each feed goes to.
        </p>
      </div>

      <AddFeedForm
        spaces={spaceList}
        loading={spaces.isPending}
        spaceName={spaceName}
        onAdded={(feed) =>
          setStatus(
            `Added ${feedName(feed)} to ${spaceName(feed.spaceId) ?? "the space"}.`,
          )
        }
      />

      <div role="status">
        {status && (
          <p className="bg-frame text-frame-foreground rounded-xl px-4 py-3 break-all">
            {status}
          </p>
        )}
      </div>

      <section aria-labelledby="feeds-heading">
        <h2
          id="feeds-heading"
          className="text-label mb-2.5 font-bold uppercase"
        >
          Your feeds
        </h2>
        {feeds.isPending && <p>Loading feeds…</p>}
        {feeds.isError && (
          <p role="alert" className="text-destructive text-sm">
            Could not load your feeds. Please refresh the page.
          </p>
        )}
        {feeds.data && feeds.data.length === 0 && (
          <p className="text-muted-foreground text-sm">No feeds yet.</p>
        )}
        {feeds.data && feeds.data.length > 0 && (
          <ul
            role="list"
            aria-labelledby="feeds-heading"
            className="flex flex-col gap-2.5"
          >
            {feeds.data.map((feed) => (
              <FeedRow
                key={feed.id}
                feed={feed}
                space={spaceList.find((s) => s.id === feed.spaceId)}
                onRemoved={() => {
                  setStatus(`Removed ${feedName(feed)}.`);
                  headingRef.current?.focus();
                }}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function AddFeedForm({
  spaces,
  loading,
  spaceName,
  onAdded,
}: {
  spaces: Space[];
  loading: boolean;
  spaceName: (id: string) => string | undefined;
  onAdded: (feed: Feed) => void;
}) {
  const addFeed = useAddFeed();
  const [url, setUrl] = useState("");
  // null follows the first space until the user picks one.
  const [picked, setPicked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const urlId = useId();
  const spaceId = useId();
  // A space that was deleted or left since it was picked falls back to the first.
  const spaceValue = spaces.some((space) => space.id === picked)
    ? (picked ?? "")
    : (spaces[0]?.id ?? "");
  const noSpaces = !loading && spaces.length === 0;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = NewFeedSchema.safeParse({ url, spaceId: spaceValue });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the address");
      return;
    }
    setError(null);
    addFeed.mutate(parsed.data, {
      onSuccess: (feed) => {
        setUrl("");
        onAdded(feed);
      },
    });
  }

  const failure = addFeed.error;
  const formError =
    error ??
    (failure instanceof DuplicateFeedError
      ? `This feed already goes to ${spaceName(failure.spaceId) ?? "that space"}`
      : failure
        ? "Could not add the feed. Please try again."
        : null);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-labelledby="new-feed-heading"
      className={cn(CARD, "space-y-4")}
    >
      <h2 id="new-feed-heading" className="font-heading text-xl font-normal">
        Add a feed
      </h2>
      <div className="flex flex-wrap items-end gap-3.5">
        <div className="min-w-60 flex-1 space-y-1.5">
          <Label htmlFor={urlId} className="font-semibold">
            Feed URL
          </Label>
          <Input
            id={urlId}
            type="url"
            value={url}
            placeholder="https://example.com/feed.xml"
            onChange={(e) => {
              setUrl(e.target.value);
              addFeed.reset();
            }}
            aria-invalid={formError !== null}
            aria-describedby={formError ? `${urlId}-error` : undefined}
            className="bg-muted h-11 rounded-xl px-3.5"
          />
        </div>
        <div className="min-w-44 space-y-1.5">
          {noSpaces ? (
            <p className="text-sm leading-none font-semibold">Space</p>
          ) : (
            <Label htmlFor={spaceId} className="font-semibold">
              Space
            </Label>
          )}
          <div className="flex items-center gap-2">
            {!noSpaces ? (
              <select
                id={spaceId}
                value={spaceValue}
                onChange={(e) => {
                  setPicked(e.target.value);
                  addFeed.reset();
                }}
                className={cn(
                  "bg-muted h-11 w-full rounded-xl px-3.5 text-sm",
                  FOCUS,
                )}
              >
                {spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.shared ? `${space.name} (shared)` : space.name}
                  </option>
                ))}
              </select>
            ) : (
              <Link
                to="/spaces"
                className={cn("text-link font-semibold underline", FOCUS)}
              >
                Create a space first
              </Link>
            )}
          </div>
        </div>
        <Button
          type="submit"
          disabled={addFeed.isPending || loading || noSpaces}
          className={PILL}
        >
          Add feed
        </Button>
      </div>
      {formError && (
        <p
          id={`${urlId}-error`}
          role="alert"
          className="text-destructive text-sm"
        >
          {formError}
        </p>
      )}
    </form>
  );
}

function FeedRow({
  feed,
  space,
  onRemoved,
}: {
  feed: Feed;
  space: Space | undefined;
  onRemoved: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const removeRef = useRef<HTMLButtonElement>(null);
  const name = feedName(feed);

  return (
    <li className="bg-card border-line rounded-2xl border px-4 py-3.5">
      <div className="flex min-h-11 flex-wrap items-center gap-3.5">
        {space && (
          <SpaceSwatch colour={space.colour} className="size-7 rounded-lg" />
        )}
        <span className="min-w-40 flex-1">
          <span className="block font-medium break-all">{name}</span>
          <span className="text-muted-foreground text-sm">
            Goes to {space?.name ?? "a space you're no longer in"}
          </span>
        </span>
        <Button
          ref={removeRef}
          variant="outline"
          aria-label={`Remove ${name}`}
          onClick={() => setConfirming(true)}
          className="border-border h-11 rounded-full px-4"
        >
          Remove
        </Button>
      </div>
      {confirming && (
        <RemoveConfirm
          feed={feed}
          onKeep={() => {
            setConfirming(false);
            removeRef.current?.focus();
          }}
          onRemoved={onRemoved}
        />
      )}
    </li>
  );
}

function RemoveConfirm({
  feed,
  onKeep,
  onRemoved,
}: {
  feed: Feed;
  onKeep: () => void;
  onRemoved: () => void;
}) {
  const removeFeed = useRemoveFeed();
  const keepRef = useRef<HTMLButtonElement>(null);
  const messageId = useId();
  const escapeKeeps = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") onKeep();
  };

  // Remove was just pressed, so start on the safe choice.
  useEffect(() => {
    keepRef.current?.focus();
  }, []);

  return (
    <div
      role="group"
      aria-label={`Remove ${feedName(feed)}`}
      aria-describedby={messageId}
      className="bg-warn-wash mt-3 flex flex-wrap items-center gap-2.5 rounded-xl px-3.5 py-3"
    >
      <p id={messageId} className="min-w-60 flex-1 text-sm">
        Posts from this feed stop arriving. Items already saved stay.
      </p>
      {removeFeed.isError && (
        <p role="alert" className="text-destructive w-full text-sm">
          Could not remove the feed. Please try again.
        </p>
      )}
      <Button
        ref={keepRef}
        variant="ghost"
        onClick={onKeep}
        onKeyDown={escapeKeeps}
        className={cn(PILL, "bg-card")}
      >
        Keep
      </Button>
      <Button
        variant="destructive"
        // aria-disabled, not disabled, so focus stays here while it works.
        aria-disabled={removeFeed.isPending}
        onKeyDown={escapeKeeps}
        onClick={() => {
          if (removeFeed.isPending) return;
          removeFeed.mutate(feed.id, {
            onSuccess: onRemoved,
            onError: () => keepRef.current?.focus(),
          });
        }}
        className={PILL}
      >
        {removeFeed.isPending ? "Removing…" : "Yes, remove"}
      </Button>
    </div>
  );
}
