import { useEffect, useState } from "react";

export type Language = "en" | "fr";

export function useLanguage() {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      return localStorage.getItem("kamerbiz-language") === "fr" ? "fr" : "en";
    } catch {
      return "en";
    }
  });
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem("kamerbiz-language", language);
    } catch {
      // Keep the current page usable in browsers that block storage.
    }
  }, [language]);
  return [language, setLanguage] as const;
}
