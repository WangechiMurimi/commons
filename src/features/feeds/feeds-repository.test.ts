import { createInMemoryFeedsRepository } from "./feeds-repository";
import { describeFeedsRepositoryContract } from "./feeds-repository.contract";

describeFeedsRepositoryContract("in-memory", async () => ({
  repository: createInMemoryFeedsRepository(),
  spaceId: "a0000000-0000-0000-0000-000000000001",
  otherSpaceId: "b0000000-0000-0000-0000-000000000001",
}));
