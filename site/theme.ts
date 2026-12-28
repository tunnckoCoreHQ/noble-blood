/** Every color of the site that Blume has a setting for. `theme.css` derives the rest from them. */
export const colors = {
  accent: { light: "#a50f1f", dark: "#f04848" },
  action: "#9b1022",
  background: { light: "#fffbfa", dark: "#140708" },
};

export const ogPalette = {
  accent: "#ffffff",
  background: colors.action,
  foreground: "#ffffff",
  muted: "#ffd5d1",
  border: "#c04452",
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
    text: "#2b1517",
    comment: "#7a6163",
    keyword: "#a50f1f",
    name: "#5c1a33",
    type: "#8a3d00",
    string: "#6b5200",
    number: "#6b5200",
  }),
  dark: codeTheme("dark", {
    text: "#f3e4e2",
    comment: "#a68f8f",
    keyword: "#ff6b66",
    name: "#ffc2ba",
    type: "#f0a070",
    string: "#e2c26a",
    number: "#e2c26a",
  }),
};
