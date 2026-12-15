import { ZodError } from "zod";
import { DEFAULT_NOTIFICATION_PREFS } from "./notification-schema";
import type { NotificationsRepository } from "./notifications-repository";

export type ContractSubject = { repository: NotificationsRepository };

// Every NotificationsRepository implementation runs this suite (AGENTS.md, Testing).
export function describeNotificationsRepositoryContract(
  name: string,
  setup: () => Promise<ContractSubject>,
) {
  describe(`${name} (NotificationsRepository contract)`, () => {
    let repository: NotificationsRepository;

    beforeEach(async () => {
      ({ repository } = await setup());
    });

    it("starts with only expiring-soon notifications on", async () => {
      expect(await repository.get()).toEqual(DEFAULT_NOTIFICATION_PREFS);
      expect(DEFAULT_NOTIFICATION_PREFS).toEqual({
        expiring: true,
        shelf: false,
        letGo: false,
      });
    });

    it("changes one switch and leaves the others alone", async () => {
      const saved = await repository.update({ shelf: true });
      expect(saved).toEqual({ expiring: true, shelf: true, letGo: false });
      expect(await repository.get()).toEqual(saved);
    });

    it("turns a switch back off", async () => {
      await repository.update({ expiring: false });
      expect((await repository.get()).expiring).toBe(false);
    });

    it("rejects a value that isn't a boolean", async () => {
      await expect(
        repository.update({ shelf: "yes" } as never),
      ).rejects.toBeInstanceOf(ZodError);
    });
  });
}
