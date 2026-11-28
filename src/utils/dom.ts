export const $ = <T extends HTMLElement = HTMLElement>(s: string, r?: ParentNode): T =>
  (r || document).querySelector(s) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(s: string, r?: ParentNode): T[] =>
  Array.from((r || document).querySelectorAll(s)) as T[];
