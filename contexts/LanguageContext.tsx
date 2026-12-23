import { translations } from "./translations";

// Site-ul e doar în engleză din 23 dec 2026 (cererea userului): fără butonul EN/RO și fără limba ținută minte în browser.
// Varianta bilingvă, cu toate textele în română, e în istoricul git, la commit-ul 916313c.
const language = "en";

const t = (key: string): string => translations[language][key] || key;

const value = { language, t } as const;

export function useLanguage() {
  return value;
}
