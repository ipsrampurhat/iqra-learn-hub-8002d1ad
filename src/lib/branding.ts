import { useQuery } from "@tanstack/react-query";
import { settingsQuery } from "@/lib/queries";
import { signedUrl } from "@/lib/storage";

/** Signed link to the uploaded school logo, or null to use the built-in emblem. */
export function useOrgLogo() {
  const settings = useQuery({ ...settingsQuery(), retry: false });
  const ref = settings.data?.logo_url ?? null;
  const url = useQuery({
    queryKey: ["org_logo_url", ref],
    enabled: !!ref,
    staleTime: 50 * 60_000,
    queryFn: () => signedUrl(ref, 3600),
  });
  return url.data ?? null;
}
