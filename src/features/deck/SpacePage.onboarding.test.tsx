import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DEMO_SPACE_IDS } from "@/app/demo-data";
import { createInMemoryAuthRepository } from "@/features/auth/auth-repository";
import { createInMemoryOnboardingRepository } from "@/features/onboarding/onboarding-repository";
import { renderAt } from "@/test/render-app";

const ACCOUNT = { email: "new@example.com", password: "a-long-password-1" };
const main = () => screen.getByRole("main");

async function setup(
  onboardingRepository = createInMemoryOnboardingRepository(),
  { started = true } = {},
) {
  const authRepository = createInMemoryAuthRepository({
    accounts: [ACCOUNT],
    signedInAs: ACCOUNT.email,
  });
  const session = await authRepository.getSession();
  const userId = session?.userId ?? "";
  if (started) await onboardingRepository.markStarted(userId);
  await renderAt(`/s/${DEMO_SPACE_IDS.design}`, {
    authRepository,
    onboardingRepository,
  });
  await screen.findByRole("heading", {
    level: 2,
    name: "Paper prototyping in 60 seconds",
  });
  return { userId, onboardingRepository };
}

async function expectDeckTried(
  repository: ReturnType<typeof createInMemoryOnboardingRepository>,
  userId: string,
) {
  await waitFor(async () =>
    expect((await repository.get(userId)).deckTriedAt).not.toBeNull(),
  );
}

describe("SpacePage first-run checklist", () => {
  it("records the deck as tried on the first release", async () => {
    const { userId, onboardingRepository } = await setup();
    await userEvent.click(
      within(main()).getByRole("button", { name: "Release" }),
    );
    await expectDeckTried(onboardingRepository, userId);
  });

  it("records it on keep for later", async () => {
    const { userId, onboardingRepository } = await setup();
    await userEvent.click(
      within(main()).getByRole("button", { name: "Later" }),
    );
    await expectDeckTried(onboardingRepository, userId);
  });

  it("records it on open", async () => {
    const { userId, onboardingRepository } = await setup();
    await userEvent.click(
      within(main()).getByRole("button", { name: "Open now" }),
    );
    await expectDeckTried(onboardingRepository, userId);
  });

  it("doesn't record it for an account that isn't on the checklist", async () => {
    const { userId, onboardingRepository } = await setup(undefined, {
      started: false,
    });
    await userEvent.click(
      within(main()).getByRole("button", { name: "Release" }),
    );
    await screen.findByText(/Released/);
    expect((await onboardingRepository.get(userId)).deckTriedAt).toBeNull();
  });

  it("doesn't record it once the checklist is finished", async () => {
    const onboardingRepository = createInMemoryOnboardingRepository();
    const markDeckTried = vi.spyOn(onboardingRepository, "markDeckTried");
    const authRepository = createInMemoryAuthRepository({
      accounts: [ACCOUNT],
      signedInAs: ACCOUNT.email,
    });
    const userId = (await authRepository.getSession())?.userId ?? "";
    await onboardingRepository.markStarted(userId);
    await onboardingRepository.markFinished(userId);
    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, {
      authRepository,
      onboardingRepository,
    });
    await screen.findByRole("heading", {
      level: 2,
      name: "Paper prototyping in 60 seconds",
    });
    await userEvent.click(
      within(main()).getByRole("button", { name: "Release" }),
    );
    await screen.findByText(/Released/);
    expect(markDeckTried).not.toHaveBeenCalled();
  });

  it("doesn't overwrite an earlier time", async () => {
    const earlier = new Date("2026-01-02T03:04:05.000Z");
    const onboardingRepository = createInMemoryOnboardingRepository({
      now: () => earlier,
    });
    const markDeckTried = vi.spyOn(onboardingRepository, "markDeckTried");
    const authRepository = createInMemoryAuthRepository({
      accounts: [ACCOUNT],
      signedInAs: ACCOUNT.email,
    });
    const userId = (await authRepository.getSession())?.userId ?? "";
    await onboardingRepository.markStarted(userId);
    await onboardingRepository.markDeckTried(userId);
    markDeckTried.mockClear();
    const before = (await onboardingRepository.get(userId)).deckTriedAt;
    expect(before).not.toBeNull();

    await renderAt(`/s/${DEMO_SPACE_IDS.design}`, {
      authRepository,
      onboardingRepository,
    });
    await screen.findByRole("heading", {
      level: 2,
      name: "Paper prototyping in 60 seconds",
    });
    await userEvent.click(
      within(main()).getByRole("button", { name: "Release" }),
    );
    await screen.findByText(/Released/);
    expect(markDeckTried).not.toHaveBeenCalled();
    expect((await onboardingRepository.get(userId)).deckTriedAt).toEqual(
      before,
    );
  });

  it("still releases when the write fails", async () => {
    const onboardingRepository = createInMemoryOnboardingRepository();
    vi.spyOn(onboardingRepository, "markDeckTried").mockRejectedValue(
      new Error("offline"),
    );
    await setup(onboardingRepository);
    await userEvent.click(
      within(main()).getByRole("button", { name: "Release" }),
    );
    expect(await screen.findByText(/Released/)).toBeInTheDocument();
  });
});
