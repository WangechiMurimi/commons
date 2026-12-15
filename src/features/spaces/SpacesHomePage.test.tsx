import { screen, waitFor } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { DEMO_ITEMS, DEMO_SPACES, DEMO_SPACE_IDS } from "@/app/demo-data";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { createInMemoryItemsRepository } from "@/features/items/items-repository";
import { createInMemoryOnboardingRepository } from "@/features/onboarding/onboarding-repository";
import { renderAt, stubDesktop } from "@/test/render-app";
import { createInMemorySpacesRepository } from "./spaces-repository";

const ACCOUNT = { email: "new@example.com", password: "a-long-password-1" };

async function setup({
  spaces = [],
  items = [],
  onboardingRepository = createInMemoryOnboardingRepository(),
}: {
  spaces?: typeof DEMO_SPACES;
  items?: typeof DEMO_ITEMS;
  onboardingRepository?: ReturnType<typeof createInMemoryOnboardingRepository>;
} = {}) {
  const authRepository = createInMemoryAuthRepository({
    accounts: [ACCOUNT],
    signedInAs: ACCOUNT.email,
  });
  const session = await authRepository.getSession();
  const userId = session?.userId ?? "";
  await renderAt("/", {
    authRepository,
    spacesRepository: createInMemorySpacesRepository({ seed: spaces }),
    itemsRepository: createInMemoryItemsRepository({ seed: items }),
    onboardingRepository,
  });
  return { userId, onboardingRepository };
}

describe("SpacesHomePage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists spaces with slots in use on a phone", async () => {
    await renderAt("/");
    expect(
      screen.getByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("23 of 30 slots in use"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Design/ })).toHaveTextContent(
      "6 waiting · 7 in progress",
    );
    expect(screen.getByRole("link", { name: /Our travels/ })).toHaveAttribute(
      "href",
      `/s/${DEMO_SPACE_IDS.travels}`,
    );
    expect(screen.getByRole("link", { name: "+ New space" })).toHaveAttribute(
      "href",
      "/spaces",
    );
  });

  it("opens the first space on desktop", async () => {
    stubDesktop();
    await renderAt("/");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Design" }),
    ).toBeInTheDocument();
  });

  it("greets a brand-new account with the checklist", async () => {
    const { userId, onboardingRepository } = await setup();
    expect(
      await screen.findByRole("heading", { name: "Welcome to Commons" }),
    ).toBeInTheDocument();
    await waitFor(async () =>
      expect((await onboardingRepository.get(userId)).startedAt).not.toBeNull(),
    );
  });

  it("keeps the checklist after a reload with a space", async () => {
    const onboardingRepository = createInMemoryOnboardingRepository();
    const authRepository = createInMemoryAuthRepository({
      accounts: [ACCOUNT],
      signedInAs: ACCOUNT.email,
    });
    const userId = (await authRepository.getSession())?.userId ?? "";
    await onboardingRepository.markStarted(userId);
    await renderAt("/", {
      authRepository,
      spacesRepository: createInMemorySpacesRepository({
        seed: DEMO_SPACES.slice(0, 1),
      }),
      itemsRepository: createInMemoryItemsRepository(),
      onboardingRepository,
    });
    expect(
      await screen.findByRole("heading", { name: "Welcome to Commons" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create your first space, done" }),
    ).toBeInTheDocument();
  });

  it("never shows it to an account with data", async () => {
    const { userId, onboardingRepository } = await setup({
      spaces: DEMO_SPACES,
      items: DEMO_ITEMS,
    });
    expect(await screen.findByText(/slots in use/)).toBeInTheDocument();
    await waitFor(async () =>
      expect(
        (await onboardingRepository.get(userId)).finishedAt,
      ).not.toBeNull(),
    );
    expect(
      screen.queryByRole("heading", { name: "Welcome to Commons" }),
    ).not.toBeInTheDocument();
  });

  it("hides it for good on skip", async () => {
    const { userId, onboardingRepository } = await setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Skip for now" }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Welcome to Commons" }),
      ).not.toBeInTheDocument(),
    );
    expect((await onboardingRepository.get(userId)).finishedAt).not.toBeNull();
  });

  it("hides it once all three steps are done", async () => {
    const onboardingRepository = createInMemoryOnboardingRepository();
    const authRepository = createInMemoryAuthRepository({
      accounts: [ACCOUNT],
      signedInAs: ACCOUNT.email,
    });
    const userId = (await authRepository.getSession())?.userId ?? "";
    await onboardingRepository.markStarted(userId);
    await onboardingRepository.markDeckTried(userId);
    await renderAt("/", {
      authRepository,
      spacesRepository: createInMemorySpacesRepository({
        seed: DEMO_SPACES.slice(0, 1),
      }),
      itemsRepository: createInMemoryItemsRepository({
        seed: DEMO_ITEMS.slice(0, 1),
      }),
      onboardingRepository,
    });
    expect(await screen.findByText(/slots in use/)).toBeInTheDocument();
    await waitFor(async () =>
      expect(
        (await onboardingRepository.get(userId)).finishedAt,
      ).not.toBeNull(),
    );
    expect(
      screen.queryByRole("heading", { name: "Welcome to Commons" }),
    ).not.toBeInTheDocument();
  });

  it("stays on the checklist on desktop while it shows", async () => {
    stubDesktop();
    await setup();
    expect(
      await screen.findByRole("heading", { name: "Welcome to Commons" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Design" }),
    ).not.toBeInTheDocument();
  });

  it("waits for the onboarding state before redirecting", async () => {
    stubDesktop();
    const onboardingRepository = {
      ...createInMemoryOnboardingRepository(),
      get: () => new Promise<never>(() => {}),
    };
    await renderAt("/", { onboardingRepository });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      screen.queryByRole("heading", { name: "Welcome to Commons" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Design" }),
    ).not.toBeInTheDocument();
  });

  it("shows the page on a phone without waiting for items once finished", async () => {
    const onboardingRepository = createInMemoryOnboardingRepository();
    const authRepository = createInMemoryAuthRepository({
      accounts: [ACCOUNT],
      signedInAs: ACCOUNT.email,
    });
    const userId = (await authRepository.getSession())?.userId ?? "";
    await onboardingRepository.markFinished(userId);
    const itemsRepository = {
      ...createInMemoryItemsRepository(),
      list: () => new Promise<never>(() => {}),
    };
    await renderAt("/", {
      authRepository,
      itemsRepository,
      onboardingRepository,
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeInTheDocument();
  });

  it("does not leave the page blank when the onboarding write fails", async () => {
    const base = createInMemoryOnboardingRepository();
    const onboardingRepository = {
      ...base,
      markStarted: () => Promise.reject(new Error("offline")),
      markFinished: () => Promise.reject(new Error("offline")),
    };
    await renderAt("/", {
      spacesRepository: createInMemorySpacesRepository(),
      itemsRepository: createInMemoryItemsRepository(),
      onboardingRepository,
    });
    expect(await screen.findByText("No spaces yet.")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeInTheDocument();
  });

  it("still redirects on desktop when the finishing write fails", async () => {
    stubDesktop();
    const onboardingRepository = {
      ...createInMemoryOnboardingRepository(),
      markFinished: () => Promise.reject(new Error("offline")),
    };
    await renderAt("/", { onboardingRepository });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Design" }),
    ).toBeInTheDocument();
  });

  it("renders the page on desktop when spaces fail to load", async () => {
    stubDesktop();
    const spacesRepository = {
      ...createInMemorySpacesRepository(),
      list: () => Promise.reject(new Error("offline")),
    };
    // The default client retries a failed read; skip that so the failure settles at once.
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    await renderAt("/", { spacesRepository, queryClient });
    expect(
      await screen.findByRole("heading", { level: 1, name: "My spaces" }),
    ).toBeInTheDocument();
  });
});
