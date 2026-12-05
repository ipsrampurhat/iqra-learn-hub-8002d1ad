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

/** Signed link to the uploaded authorised signature, plus signer details. */
export function useOrgSignature() {
  const settings = useQuery({ ...settingsQuery(), retry: false });
  const ref = settings.data?.signature_url ?? null;
  const url = useQuery({
    queryKey: ["org_signature_url", ref],
    enabled: !!ref,
    staleTime: 50 * 60_000,
    queryFn: () => signedUrl(ref, 3600),
  });
  return {
    url: url.data ?? null,
    name: settings.data?.signatory_name ?? null,
    designation: settings.data?.signatory_designation ?? null,
  };
}
