import { FunctionsHttpError } from "@supabase/supabase-js";
import {
  SaveItemErrorBodySchema,
  SaveItemRequestSchema,
  SaveItemResultSchema,
} from "../../../supabase/functions/_shared/save-item-schema.ts";
import { SaveItemError } from "./capture-repository";
import type { CaptureRepository } from "./capture-repository";

/** The part of a SupabaseClient this repository uses. */
export type FunctionsInvoker = {
  functions: {
    invoke(
      functionName: string,
      options: { body: Record<string, unknown> },
    ): Promise<{ data: unknown; error: unknown }>;
  };
};

async function toSaveItemError(error: unknown): Promise<SaveItemError> {
  if (
    error instanceof FunctionsHttpError &&
    error.context instanceof Response
  ) {
    const body = SaveItemErrorBodySchema.safeParse(
      await error.context.json().catch(() => null),
    );
    if (body.success)
      return new SaveItemError(body.data.error, body.data.message);
    // An expired token is refused by the gateway, which writes its own body.
    if (error.context.status === 401) return new SaveItemError("unauthorized");
  }
  return new SaveItemError("server_error");
}

export function createSupabaseCaptureRepository(
  client: FunctionsInvoker,
): CaptureRepository {
  return {
    async saveItem(input) {
      const body = SaveItemRequestSchema.parse(input);
      const { data, error } = await client.functions.invoke("save-item", {
        body,
      });
      if (error) throw await toSaveItemError(error);

      const result = SaveItemResultSchema.safeParse(data);
      if (!result.success) throw new SaveItemError("server_error");
      return result.data;
    },
  };
}
