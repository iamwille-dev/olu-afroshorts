export const prompts = {
  "ig-NG": { label: "Igbo", field: "ig" },
  "en-NG": { label: "Nigerian English", field: "en" },
} as const;
export type SpokenLanguage = keyof typeof prompts;
export const languages = Object.keys(prompts) as SpokenLanguage[];
