import { useId, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button";
import { Bookmarklet } from "@/features/capture/Bookmarklet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  LET_GO_RETENTION_DAYS,
  ITEM_TIMER_DAYS,
  PERSONAL_CAPACITY,
  SHELF_SIZE,
  SWAP_BONUS_DAYS,
} from "@/features/items/rules";
import {
  SAME_EMAIL_ERROR,
  UPDATE_EMAIL_ERROR,
} from "@/features/auth/auth-repository";
import { EmailSchema } from "@/features/auth/auth-schema";
import { useSignOut, useUpdateEmail } from "@/features/auth/use-auth";
import { useSession } from "@/features/auth/use-session";
import { useFeedsEnabled } from "@/features/feeds/feeds-enabled";
import { useItems } from "@/features/items/use-items";
import { ProfileNameSchema } from "@/features/profile/profile-schema";
import { useProfile, useUpdateName } from "@/features/profile/use-profile";
import { personalSlotsUsed } from "@/features/spaces/space-counts";
import { useSpaces } from "@/features/spaces/use-spaces";
import { ThemeSchema, useTheme } from "@/features/shell/theme";
import type { Theme } from "@/features/shell/theme";
import { usePageTitle } from "@/lib/use-page-title";
import { cn } from "@/lib/utils";
import { FEED_CAP, FeedUrlSchema, feedName } from "./feeds";
import type { Feed } from "./feeds";
import { NOT_AVAILABLE, PILL } from "./shared";
import { Switch } from "./Switch";

const THEME_LABELS: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

const SECTIONS = [
  ["personal", "Personal information"],
  ["appearance", "Appearance"],
  ["send", "Send to Commons setup"],
  ["notif", "Notifications"],
  ["rss", "RSS subscriptions"],
  ["capacity", "Capacity and retention"],
  ["privacy", "Privacy and account"],
] as const;

type SectionId = (typeof SECTIONS)[number][0];

const NOTIFICATIONS = [
  {
    id: "expiring",
    label: "Items expiring soon",
    hint: "A nudge a few days before something leaves a space",
  },
  {
    id: "shelf",
    label: "Waiting in progress",
    hint: "When something has sat half-finished for a while",
  },
  {
    id: "letgo",
    label: "Leaving Let go",
    hint: "Before an item is gone for good",
  },
] as const;

type NotificationId = (typeof NOTIFICATIONS)[number]["id"];

// Full class names so Tailwind can find them; the canvas lets people cycle through a few.
const COVERS = [
  "from-border to-progress",
  "from-space-sand to-space-clay",
  "from-space-mist to-space-sage",
];
const PHOTOS = [
  "bg-space-clay",
  "bg-space-mist",
  "bg-space-heather",
  "bg-space-sand",
];

const PILL_OUTLINE =
  "border-border bg-card h-11 rounded-full border px-4 text-sm font-semibold";
const FIELD = "bg-muted h-11 rounded-xl px-3.5";
const FOCUS =
  "focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2";
// The auth repository's own messages; anything else it throws is shown as the generic one.
const EMAIL_MESSAGES = new Set([SAME_EMAIL_ERROR, UPDATE_EMAIL_ERROR]);

export function SettingsPage() {
  usePageTitle("Profile and settings");
  const feedsEnabled = useFeedsEnabled();
  const sections = SECTIONS.filter(([id]) => feedsEnabled || id !== "rss");
  const [section, setSection] = useState<SectionId>("personal");
  const [coverIndex, setCoverIndex] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0);
  const sectionTitle =
    sections.find(([id]) => id === section)?.[1] ?? SECTIONS[0][1];

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-title-sm md:text-title font-normal">
        Profile and settings
      </h1>
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex min-w-0 flex-1 basis-72 flex-col gap-4 md:max-w-sm">
          <ProfileCard
            cover={COVERS[coverIndex % COVERS.length] ?? ""}
            photo={PHOTOS[photoIndex % PHOTOS.length] ?? ""}
          />
          <nav
            aria-label="Settings"
            className="bg-card shadow-card rounded-panel p-2"
          >
            {sections.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-current={id === section ? "page" : undefined}
                onClick={() => setSection(id)}
                className={cn(
                  "flex min-h-11.5 w-full items-center justify-between rounded-xl px-3.5 py-3 text-left",
                  id === section && "bg-accent",
                  FOCUS,
                )}
              >
                <span>{label}</span>
                <span aria-hidden="true">›</span>
              </button>
            ))}
          </nav>
        </div>

        <section
          aria-labelledby="section-title"
          className="bg-card shadow-card rounded-panel min-w-0 flex-[999_1_28rem] p-5 md:p-7"
        >
          <h2
            id="section-title"
            className="font-heading mb-4 text-3xl leading-tight font-normal"
          >
            {sectionTitle}
          </h2>
          {section === "personal" && (
            <PersonalSection
              onCover={() => setCoverIndex((i) => i + 1)}
              onPhoto={() => setPhotoIndex((i) => i + 1)}
            />
          )}
          {section === "appearance" && <AppearanceSection />}
          {section === "send" && <SendSection />}
          {section === "notif" && <NotificationsSection />}
          {section === "rss" && <RssSection />}
          {section === "capacity" && <CapacitySection />}
          {section === "privacy" && <PrivacySection />}
        </section>
      </div>
    </div>
  );
}

function ProfileCard({ cover, photo }: { cover: string; photo: string }) {
  const profile = useProfile();
  const name = profile.data?.name ?? "";
  const spaces = useSpaces();
  const items = useItems();
  const personal = (spaces.data ?? []).filter((space) => !space.shared);
  const used = personalSlotsUsed(items.data ?? [], personal);
  const stats = [
    [personal.length, "spaces"],
    [used, "saved"],
    [Math.max(0, PERSONAL_CAPACITY - used), "slots free"],
  ] as const;

  return (
    <section
      aria-label="Profile"
      className="bg-card shadow-card rounded-panel px-3.5 pt-3.5 pb-5 text-center"
    >
      <div
        aria-hidden="true"
        className={cn("h-28 rounded-2xl bg-linear-to-br", cover)}
      />
      <div
        aria-hidden="true"
        className={cn(
          "font-heading border-card relative mx-auto -mt-9 grid size-17.5 place-items-center rounded-full border-4 text-2xl",
          photo,
        )}
      >
        {name.trim().charAt(0).toUpperCase()}
      </div>
      <p className="font-heading mt-2 min-h-8 text-2xl leading-tight">
        {/* A new account has no name until the user saves one. */}
        {name || (profile.isSuccess ? "No name yet" : "")}
      </p>
      <p className="text-muted-foreground text-sm">Your personal commons</p>
      <dl className="mt-3.5 grid grid-cols-3 gap-1.5">
        {stats.map(([value, label]) => (
          <div
            key={label}
            className="bg-muted flex flex-col rounded-xl px-1 py-2.5"
          >
            <dd className="font-heading order-first text-2xl">{value}</dd>
            <dt className="text-muted-foreground text-xs">{label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PersonalSection({
  onCover,
  onPhoto,
}: {
  onCover: () => void;
  onPhoto: () => void;
}) {
  const [note, setNote] = useState("");

  return (
    <div className="flex max-w-md flex-col gap-3.5">
      {/* Each form keeps its own status, so saving a name can't hide the steps
          for a pending email change. */}
      <NameForm />
      <EmailForm />
      <div className="flex flex-wrap gap-2.5">
        <Button
          type="button"
          variant="outline"
          className={PILL_OUTLINE}
          onClick={() => {
            onCover();
            setNote("Cover changed.");
          }}
        >
          Change cover
        </Button>
        <Button
          type="button"
          variant="outline"
          className={PILL_OUTLINE}
          onClick={() => {
            onPhoto();
            setNote("Photo changed.");
          }}
        >
          Change photo
        </Button>
      </div>
      <p role="status" className="text-muted-foreground min-h-5 text-sm">
        {note}
      </p>
      <p className="text-muted-foreground text-sm">
        Photo and cover stay on this device for now.
      </p>
    </div>
  );
}

function FormStatus({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-muted-foreground min-h-5 text-sm">
      {children}
    </p>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="text-destructive text-sm">
      {message}
    </p>
  );
}

function NameForm() {
  const id = useId();
  const profile = useProfile();
  const updateName = useUpdateName();
  // null until the user types, so the field follows the saved name until then.
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const value = draft ?? profile.data?.name ?? "";
  const ready = profile.isSuccess;
  const error =
    invalid ??
    (updateName.isError ? "Couldn't save your name. Try again." : null);

  function save() {
    const parsed = ProfileNameSchema.safeParse(value);
    if (!parsed.success) {
      setInvalid(parsed.error.issues[0]?.message ?? "Check the name");
      return;
    }
    setInvalid(null);
    setSaved(false);
    updateName.mutate(parsed.data, {
      onSuccess: () => {
        setDraft(null);
        setSaved(true);
      },
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      noValidate
      className="space-y-1.5"
    >
      <Label htmlFor={id} className="font-semibold">
        Name
      </Label>
      <div className="flex flex-wrap gap-2.5">
        <Input
          id={id}
          value={value}
          disabled={!ready}
          placeholder={profile.isPending ? "Loading…" : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setInvalid(null);
            setSaved(false);
            updateName.reset();
          }}
          // Invalid for a failed save too, since the alert describes this field.
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="name"
          className={cn(FIELD, "min-w-48 flex-1")}
        />
        <Button
          type="submit"
          disabled={!ready || updateName.isPending}
          className={PILL}
        >
          {updateName.isPending ? "Saving…" : "Save name"}
        </Button>
      </div>
      {profile.isError && (
        <div className="flex flex-wrap items-center gap-2.5">
          <p role="alert" className="text-destructive text-sm">
            Couldn&apos;t load your name.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void profile.refetch()}
            className={PILL_OUTLINE}
          >
            Try again
          </Button>
        </div>
      )}
      {error && <FieldError id={`${id}-error`} message={error} />}
      <FormStatus>{saved && "Name saved."}</FormStatus>
    </form>
  );
}

function EmailForm() {
  const id = useId();
  const { session } = useSession();
  const updateEmail = useUpdateEmail();
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);
  const [requested, setRequested] = useState<{
    next: string;
    current: string;
  } | null>(null);
  const current = session?.email ?? "";
  const value = draft ?? current;
  const failure = updateEmail.error
    ? EMAIL_MESSAGES.has(updateEmail.error.message)
      ? updateEmail.error.message
      : UPDATE_EMAIL_ERROR
    : null;
  const error = invalid ?? failure;

  function requestChange() {
    const parsed = EmailSchema.safeParse(value);
    if (!parsed.success) {
      setInvalid(parsed.error.issues[0]?.message ?? "Check the email");
      return;
    }
    setInvalid(null);
    updateEmail.mutate(parsed.data, {
      // Secure email change mails both addresses, and the address changes only
      // once both links are followed, so the field goes back to the one the
      // user still signs in with.
      onSuccess: () => {
        setDraft(null);
        setRequested({ next: parsed.data, current });
      },
      // A failed request leaves an earlier one pending, so its steps stay.
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        requestChange();
      }}
      noValidate
      className="space-y-1.5"
    >
      <Label htmlFor={id} className="font-semibold">
        Email
      </Label>
      <div className="flex flex-wrap gap-2.5">
        <Input
          id={id}
          type="email"
          value={value}
          disabled={!session}
          onChange={(e) => {
            setDraft(e.target.value);
            setInvalid(null);
            updateEmail.reset();
          }}
          // Invalid for a failed request too, since the alert describes this field.
          aria-invalid={error !== null}
          aria-describedby={error ? `${id}-error` : undefined}
          autoComplete="email"
          className={cn(FIELD, "min-w-48 flex-1")}
        />
        <Button
          type="submit"
          disabled={!session || updateEmail.isPending}
          className={PILL}
        >
          {updateEmail.isPending ? "Sending…" : "Change email"}
        </Button>
      </div>
      {error && <FieldError id={`${id}-error`} message={error} />}
      {/* The same words whether or not the address is taken, so the answer
          can't reveal that an account exists. */}
      <FormStatus>
        {requested &&
          `We sent confirmation links to ${requested.current} and ${requested.next}. Your email changes once you follow both. Until then, sign in with ${requested.current}.`}
      </FormStatus>
    </form>
  );
}

function AppearanceSection() {
  const [theme, setTheme] = useTheme();
  const name = useId();

  return (
    <div>
      <fieldset>
        <legend className="mb-2 font-semibold">Theme</legend>
        <div className="bg-accent inline-flex rounded-full p-1">
          {ThemeSchema.options.map((option) => (
            <label
              key={option}
              className="has-checked:bg-card has-focus-visible:outline-ring flex min-h-11 cursor-pointer items-center rounded-full px-5 has-focus-visible:outline-2"
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={theme === option}
                onChange={() => setTheme(option)}
                className="sr-only"
              />
              {THEME_LABELS[option]}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-muted-foreground mt-3.5">
        Dark mode uses warm charcoal rather than black.
      </p>
    </div>
  );
}

function SetupCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="bg-muted flex flex-col items-start rounded-2xl p-4">
      <h3 className="font-semibold">{title}</h3>
      {children}
    </li>
  );
}

function SendSection() {
  return (
    <ul role="list" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <SetupCard title="Android">
        <p className="text-muted-foreground mt-1.5 mb-3">
          Install Commons from your browser menu. It then appears in your share
          sheet.
        </p>
        <NotYet id="install-note" label="Install app" />
      </SetupCard>
      <SetupCard title="iPhone and iPad">
        <p className="text-muted-foreground mt-1.5 mb-3">
          The Send to Commons shortcut will take under a minute to set up.
        </p>
        <Link
          to="/settings/shortcut"
          aria-describedby="shortcut-note"
          className={cn(
            buttonVariants(),
            PILL,
            "inline-flex items-center",
            FOCUS,
          )}
        >
          Set up the shortcut
        </Link>
        <span id="shortcut-note" className="text-muted-foreground mt-2 text-sm">
          {NOT_AVAILABLE}
        </span>
      </SetupCard>
      <SetupCard title="Desktop">
        <p id="bookmarklet-note" className="text-muted-foreground mt-1.5 mb-3">
          Drag this to your bookmarks bar, or paste links into Save.
        </p>
        <Bookmarklet describedBy="bookmarklet-note" />
      </SetupCard>
    </ul>
  );
}

function NotYet({ id, label }: { id: string; label: string }) {
  return (
    <>
      <Button type="button" disabled aria-describedby={id} className={PILL}>
        {label}
      </Button>
      <span id={id} className="text-muted-foreground mt-2 text-sm">
        {NOT_AVAILABLE}
      </span>
    </>
  );
}

function NotificationsSection() {
  const [allowed, setAllowed] = useState(false);
  const [on, setOn] = useState<Record<NotificationId, boolean>>({
    expiring: true,
    shelf: false,
    letgo: false,
  });

  return (
    <div>
      <Button
        type="button"
        variant={allowed ? "secondary" : "default"}
        onClick={() => setAllowed(true)}
        className={PILL}
      >
        {allowed
          ? "Notifications allowed on this device"
          : "Allow notifications on this device"}
      </Button>
      <ul role="list" className="mt-4 max-w-xl">
        {NOTIFICATIONS.map(({ id, label, hint }) => (
          <li
            key={id}
            className="border-line flex items-center justify-between gap-3.5 border-b py-3"
          >
            <span>
              <span className="block font-semibold">{label}</span>
              <span id={`hint-${id}`} className="text-muted-foreground text-sm">
                {hint}
              </span>
            </span>
            <Switch
              label={label}
              describedBy={`hint-${id}`}
              checked={on[id]}
              onCheckedChange={(checked) =>
                setOn((current) => ({ ...current, [id]: checked }))
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function RssSection() {
  const spaces = useSpaces();
  const urlId = useId();
  const spaceId = useId();
  const [feeds, setFeeds] = useState<Feed[]>([
    {
      id: "smashing",
      name: "Smashing Magazine",
      space: "Design",
      cap: FEED_CAP,
    },
    { id: "aeon", name: "Aeon Essays", space: "Things to read", cap: 3 },
  ]);
  const [url, setUrl] = useState("");
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const spaceNames = (spaces.data ?? [])
    .filter((space) => !space.shared)
    .map((space) => space.name);
  const chosen = target ?? spaceNames[0] ?? "";

  function handleAdd(event: FormEvent) {
    event.preventDefault();
    const parsed = FeedUrlSchema.safeParse(url.trim());
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the feed address");
      return;
    }
    if (!chosen) {
      setError("Create a space first, then route the feed to it");
      return;
    }
    setError(null);
    setFeeds((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        name: feedName(parsed.data),
        space: chosen,
        cap: FEED_CAP,
      },
    ]);
    setUrl("");
  }

  return (
    <div className="max-w-2xl">
      <form
        onSubmit={handleAdd}
        noValidate
        aria-label="Add a feed"
        className="flex flex-wrap items-end gap-2.5"
      >
        <div className="min-w-60 flex-1 space-y-1.5">
          <Label htmlFor={urlId} className="font-semibold">
            Feed address
          </Label>
          <Input
            id={urlId}
            value={url}
            placeholder="https://example.com/feed.xml"
            onChange={(e) => setUrl(e.target.value)}
            aria-invalid={error !== null}
            aria-describedby={error ? `${urlId}-error` : undefined}
            className={FIELD}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={spaceId} className="font-semibold">
            Goes to
          </Label>
          <select
            id={spaceId}
            value={chosen}
            onChange={(e) => setTarget(e.target.value)}
            className="bg-muted border-input focus-visible:outline-ring h-11 rounded-xl border px-3 focus-visible:outline-2"
          >
            {spaceNames.map((spaceName) => (
              <option key={spaceName}>{spaceName}</option>
            ))}
          </select>
        </div>
        <Button type="submit" className={PILL}>
          Add feed
        </Button>
        {error && (
          <p
            id={`${urlId}-error`}
            role="alert"
            className="text-destructive w-full text-sm"
          >
            {error}
          </p>
        )}
      </form>
      <ul role="list" className="mt-4 flex flex-col gap-2">
        {feeds.map((feed) => (
          <li
            key={feed.id}
            className="bg-muted flex flex-wrap items-center gap-3 rounded-2xl px-3.5 py-3"
          >
            <span className="min-w-52 flex-1">
              <span className="block font-semibold">{feed.name}</span>
              <span className="text-muted-foreground text-sm">
                → {feed.space} · up to {feed.cap} posts at a time
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              aria-label={`Remove ${feed.name}`}
              onClick={() =>
                setFeeds((current) => current.filter((f) => f.id !== feed.id))
              }
              className={PILL_OUTLINE}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      {feeds.length === 0 && (
        <p className="text-muted-foreground mt-4 text-sm">
          No feeds yet. Posts from a feed arrive in the space you choose.
        </p>
      )}
    </div>
  );
}

function CapacitySection() {
  const spaces = useSpaces();
  const items = useItems();
  const used = personalSlotsUsed(
    items.data ?? [],
    (spaces.data ?? []).filter((space) => !space.shared),
  );
  const rules = [
    [
      "Personal spaces share",
      `${PERSONAL_CAPACITY} slots`,
      `${used} in use. Finishing or releasing frees a slot.`,
    ],
    [
      "Each item stays unopened for",
      `${ITEM_TIMER_DAYS} days`,
      "Later doesn’t pause the timer.",
    ],
    [
      "In progress, per space",
      `${SHELF_SIZE} slots`,
      `Swapping one out gives it ${SWAP_BONUS_DAYS} more days, once.`,
    ],
    [
      "Let go keeps items for",
      `${LET_GO_RETENTION_DAYS} days`,
      "Restore any time before then.",
    ],
  ] as const;

  return (
    <dl className="grid max-w-2xl gap-3 sm:grid-cols-2">
      {rules.map(([label, value, hint]) => (
        <div key={label} className="bg-muted rounded-2xl p-4">
          <dt className="text-muted-foreground text-sm">{label}</dt>
          <dd className="font-heading text-3xl">{value}</dd>
          <dd className="text-muted-foreground mt-1.5">{hint}</dd>
        </div>
      ))}
    </dl>
  );
}

function PrivacySection() {
  const navigate = useNavigate();
  const signOut = useSignOut();

  return (
    <div>
      <p className="mb-4 max-w-xl">
        Commons keeps your links, their titles and thumbnails, and your notes.
        It never stores the content itself.
      </p>
      <div className="flex flex-col items-start gap-2.5">
        <Button
          type="button"
          variant="outline"
          disabled
          aria-describedby="privacy-note"
          className={cn(PILL_OUTLINE, "px-4.5")}
        >
          Download my data
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={signOut.isPending}
          onClick={() =>
            signOut.mutate(undefined, {
              onSuccess: () => void navigate("/login"),
            })
          }
          className={cn(PILL_OUTLINE, "px-4.5")}
        >
          {signOut.isPending ? "Signing out…" : "Sign out"}
        </Button>
        {signOut.isError && (
          <p role="alert" className="text-destructive text-sm">
            Couldn&apos;t sign out. Please try again.
          </p>
        )}
        <Button
          type="button"
          variant="destructive"
          disabled
          aria-describedby="privacy-note"
          className={PILL}
        >
          Delete account and all data
        </Button>
        <p id="privacy-note" className="text-muted-foreground text-sm">
          {NOT_AVAILABLE}. Downloading your data and deleting your account
          arrive with accounts.
        </p>
      </div>
    </div>
  );
}
