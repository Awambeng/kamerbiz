import { request } from "../network/request.mjs";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import type { Language } from "@/lib/language";
export function PublicVerificationBadge({ slug, language }: { slug: string; language: Language }) {
  const [verified, setVerified] = useState(false);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setVerified(false);
    void request("/api/v1/public/stores/" + encodeURIComponent(slug) + "/verification", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (response.ok) {
          const value = await response.json();
          if (active) setVerified(value.verified === true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.abort();
    };
  }, [slug]);
  if (!verified) return null;
  const fr = language === "fr";
  return (
    <details className="mt-2 text-sm">
      <summary className="flex w-fit cursor-pointer items-center gap-1.5 font-medium text-primary">
        <ShieldCheck className="size-4" aria-hidden="true" />
        {fr ? "Propriétaire et boutique vérifiés" : "Owner and shop verified"}
      </summary>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
        {fr
          ? "KamerBiz a examiné l’identité du propriétaire et son lien avec la boutique. Cela ne garantit pas les produits, les paiements ni la livraison."
          : "KamerBiz reviewed the owner's identity and connection to the shop. This does not guarantee products, payments or delivery."}
      </p>
    </details>
  );
}
