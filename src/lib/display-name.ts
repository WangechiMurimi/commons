import { z } from "zod";

// profiles.display_name is `not null default ''`, so a person without a name is
// normal. Read by sharing (co-members' names) and profile (the user's own).
export const DisplayNameSchema = z.string().max(80);
