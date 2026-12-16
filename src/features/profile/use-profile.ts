import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { ProfileRepository } from "./profile-repository";
import type { Profile } from "./profile-schema";

export const PROFILE_KEY = ["profile"];

export const ProfileRepositoryContext = createContext<ProfileRepository | null>(
  null,
);

function useProfileRepository(hook: string): ProfileRepository {
  const repository = useContext(ProfileRepositoryContext);
  if (!repository)
    throw new Error(`${hook} must be used inside <AppProviders>`);
  return repository;
}

export function useProfile() {
  const repository = useProfileRepository("useProfile");
  return useQuery({ queryKey: PROFILE_KEY, queryFn: () => repository.get() });
}

export function useUpdateName() {
  const repository = useProfileRepository("useUpdateName");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => repository.updateName(name),
    // The saved profile comes back, so it needs no refetch. Member lists show
    // the user's own name, so they are refetched, without making "Name saved."
    // wait. Items need nothing: "added by" names only other members. Note
    // headers keep the name they were written with.
    onSuccess: (profile: Profile) => {
      queryClient.setQueryData(PROFILE_KEY, profile);
      void queryClient.invalidateQueries({ queryKey: ["members"] });
    },
  });
}
