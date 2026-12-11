import { z } from "zod";

// Names, not hex values, so the palette can be retuned without migrating data (ADR 0017).
export const SPACE_COLOURS = [
  "sage",
  "sand",
  "mist",
  "heather",
  "clay",
  "straw",
] as const;

export const SpaceColourSchema = z.enum(SPACE_COLOURS);

export const SPACE_COLOUR_LABEL: Record<
  (typeof SPACE_COLOURS)[number],
  string
> = {
  sage: "Sage",
  sand: "Sand",
  mist: "Mist",
  heather: "Heather",
  clay: "Clay",
  straw: "Straw",
};

export const SpaceNameSchema = z
  .string()
  .trim()
  // Matches the spaces.name check in the database migration (ADR 0015).
  .min(1, "Give the space a name")
  .max(60, "Keep the name to 60 characters or fewer");

export const NewSpaceSchema = z.object({
  name: SpaceNameSchema,
  colour: SpaceColourSchema,
});

export const SpaceSchema = NewSpaceSchema.extend({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  // Shared spaces are designed later on the canvas; until then this only groups the lists.
  shared: z.boolean().optional(),
  // The viewer's role, as in space_members.role (ADR 0015). Only an owner renames or deletes.
  role: z.enum(["owner", "member"]).optional(),
});

export type SpaceColour = z.infer<typeof SpaceColourSchema>;
export type NewSpace = z.infer<typeof NewSpaceSchema>;
export type Space = z.infer<typeof SpaceSchema>;
