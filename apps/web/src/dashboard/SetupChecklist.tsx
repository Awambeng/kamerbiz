import { useState } from "react";
import { ArrowRight, Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Feedback, useResource } from "@/network/data";
import type { Language } from "@/lib/language";

type Setup = {
  profileReady: boolean;
  productReady: boolean;
  paymentReady: boolean;
  saleCompleted: boolean;
};

type Section = "profile" | "products" | "payments" | "orders";

export default function SetupChecklist({
  businessId,
  slug,
  language,
  onNavigate,
}: {
  businessId: string;
  slug: string;
  language: Language;
  onNavigate: (section: Section) => void;
}) {
  const [revision, setRevision] = useState(0);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const result = useResource<Setup>("/businesses/" + businessId + "/setup", revision);
  const fr = language === "fr";
  const title = fr ? "Vos premiers pas" : "Your first sale";
  const steps: { key: keyof Setup; label: string; hint: string; section: Section }[] = [
    {
      key: "profileReady",
      label: fr ? "Présentez votre boutique" : "Add your shop details",
      hint: fr
        ? "Ajoutez votre ville et un numéro de téléphone ou WhatsApp."
        : "Add your city and a phone or WhatsApp number.",
      section: "profile",
    },
    {
      key: "productReady",
      label: fr ? "Ajoutez un produit en stock" : "Add an in-stock product",
      hint: fr
        ? "Au moins un produit disponible dans la boutique."
        : "Have at least one product available in your store.",
      section: "products",
    },
    {
      key: "paymentReady",
      label: fr ? "Configurez les paiements" : "Set up payments",
      hint: fr
        ? "Activez un numéro Mobile Money dans les moyens de paiement."
        : "Enable a Mobile Money number under Payment methods.",
      section: "payments",
    },
    {
      key: "saleCompleted",
      label: fr ? "Terminez une commande payée" : "Complete a paid order",
      hint: fr
        ? "Vérifiez le paiement, puis terminez la commande après la livraison ou le retrait."
        : "Verify payment, then complete the order after delivery or pickup.",
      section: "orders",
    },
  ];
  const completed = steps.filter((step) => result?.value?.[step.key]).length;
  const complete = completed === steps.length;
  const path = "/store/" + encodeURIComponent(slug);
  const url = window.location.origin + path;
  async function copy() {
    setCopied(false);
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopyFailed(true);
    }
  }
  return (
    <Card className="p-5 sm:p-6">
      <details open={!complete}>
        <summary className="cursor-pointer text-base font-semibold">
          {title}
          <span className="ml-3 text-sm font-normal text-muted-foreground">
            {result?.value
              ? fr
                ? `${completed} sur 4 étapes terminées`
                : `${completed} of 4 steps complete`
              : ""}
          </span>
        </summary>
        <div className="mt-4">
          <Feedback
            language={language}
            loading={!result}
            status={result?.status}
            retry={() => setRevision((v) => v + 1)}
          />
          {result?.value && (
            <ol className="grid gap-x-6 gap-y-3 md:grid-cols-2">
              {steps.map((step, index) => {
                const done = result.value![step.key];
                return (
                  <li
                    key={step.key}
                    className="flex items-start gap-3 rounded-lg border border-border/60 p-3"
                  >
                    <span
                      className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${done ? "bg-success/10 text-success" : "bg-secondary text-muted-foreground"}`}
                    >
                      {done ? (
                        <>
                          <Check className="size-4" aria-hidden="true" />
                          <span className="sr-only">{fr ? "Terminé" : "Complete"}</span>
                        </>
                      ) : (
                        index + 1
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{step.label}</p>
                      {!done && (
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                          {step.hint}
                        </p>
                      )}
                    </div>
                    {!done && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onNavigate(step.section)}
                        aria-label={step.label}
                      >
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border/70 pt-4">
            <Button variant="secondary" size="sm" onClick={() => void copy()}>
              <Copy className="size-3.5" aria-hidden="true" />
              {fr ? "Copier le lien de la boutique" : "Copy store link"}
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <a href={path} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" aria-hidden="true" />
                {fr ? "Voir la boutique" : "View store"}
              </a>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="sm:ml-auto"
              disabled={!result}
              onClick={() => setRevision((v) => v + 1)}
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              {fr ? "Actualiser" : "Refresh checklist"}
            </Button>
          </div>
          {copied && (
            <p role="status" className="mt-2 text-xs text-success">
              {fr
                ? "Lien copié. Vous pouvez le partager avec vos clients."
                : "Link copied. You can share it with your customers."}
            </p>
          )}
          {copyFailed && (
            <p role="alert" className="mt-2 break-all text-sm">
              {fr ? "Copiez ce lien : " : "Copy this link: "}
              <a className="underline" href={path}>
                {url}
              </a>
            </p>
          )}
        </div>
      </details>
    </Card>
  );
}
