/** Every color of the site that Blume has a setting for. `theme.css` derives the rest from them. */
export const colors = {
  accent: { light: "#dc1f3a", dark: "#f4475f" },
  action: "#dc1f3a",
  background: { light: "#fcf8f6", dark: "#060304" },
};

export const ogPalette = {
  accent: colors.action,
  background: colors.background.dark,
  foreground: "#efe4e0",
  muted: "#cdb5b0",
  border: "#4a1b1d",
};

interface CodeColors {
  text: string;
  comment: string;
  keyword: string;
  name: string;
  type: string;
  string: string;
  number: string;
}

function codeTheme(type: "light" | "dark", code: CodeColors) {
  return {
    name: `noble-blood-${type}`,
    type,
    colors: { "editor.foreground": code.text, "editor.background": colors.background[type] },
    settings: [
      { settings: { foreground: code.text, background: colors.background[type] } },
      { scope: ["comment", "punctuation.definition.comment"], settings: { foreground: code.comment } },
      { scope: ["keyword", "storage", "variable.language"], settings: { foreground: code.keyword } },
      { scope: ["keyword.operator", "punctuation"], settings: { foreground: code.text } },
      { scope: ["entity.name.function", "support.function"], settings: { foreground: code.name } },
      { scope: ["entity.name.type", "support.type", "storage.type.numeric"], settings: { foreground: code.type } },
      { scope: ["string"], settings: { foreground: code.string } },
      { scope: ["constant"], settings: { foreground: code.number } },
    ],
  };
}

export const codeThemes = {
  light: codeTheme("light", {
    text: "#1d0c0e",
    comment: "#7a6163",
    keyword: "#dc1f3a",
    name: "#5c1a33",
    type: "#8a3d00",
    string: "#6b5200",
    number: "#6b5200",
  }),
  dark: codeTheme("dark", {
    text: "#efe4e0",
    comment: "#a88f8b",
    keyword: "#f4475f",
    name: "#ffc2ba",
    type: "#f0a070",
    string: "#e2c26a",
    number: "#e2c26a",
  }),
};
