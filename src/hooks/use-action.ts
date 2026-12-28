import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

/** Runs a server action, then refreshes the lists it touches. Shows a message when it fails. */
export function useAction<TData, TResult>(
  fn: (opts: { data: TData }) => Promise<TResult>,
  keys: QueryKey[],
) {
  const call = useServerFn(fn as never) as unknown as (opts: { data: TData }) => Promise<TResult>;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: TData) => call({ data }),
    onSuccess: async () => {
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: (err) => {
      toast.error(err instanceof Error && err.message ? err.message : "Noe gikk galt. Prøv igjen.");
    },
  });
}

export function useSimpleAction<TResult>(fn: () => Promise<TResult>, keys: QueryKey[] = []) {
  const call = useServerFn(fn as never) as unknown as () => Promise<TResult>;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => call(),
    onSuccess: async () => {
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    onError: () => {
      toast.error("Noe gikk galt. Prøv igjen.");
    },
  });
}
