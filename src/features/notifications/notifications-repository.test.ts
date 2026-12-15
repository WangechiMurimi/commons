import { createInMemoryNotificationsRepository } from "./notifications-repository";
import { describeNotificationsRepositoryContract } from "./notifications-repository.contract";

describeNotificationsRepositoryContract("in-memory", async () => ({
  repository: createInMemoryNotificationsRepository(),
}));
