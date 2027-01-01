interface Node {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
}

/**
 * Prepares the code blocks of the docs to wrap on a phone, for the rule in `theme.css`. A long path breaks after a dot
 * or a bracket, not inside a name or after its root, and each line carries its own indentation. A `<wbr>` is no text, so
 * a copy of the code does not change.
 */
export const codeWrap = {
  name: "noble-blood-code-wrap",
  span(token: Node) {
    token.children = token.children?.flatMap((child): Node[] => {
      if (child.value === undefined) {
        return [child];
      }
      const parts = child.value.split(/(?<=[.(</])(?<!\b(?:std|noble_blood)\.)(?=\w)/);
      // The name after a dot is often the next token.
      if (/(?<!\b(?:std|noble_blood))[.<]$/.test(child.value)) {
        parts.push("");
      }
      const wbr: Node = { type: "element", tagName: "wbr", properties: {}, children: [] };
      return parts.flatMap((value, i) => (i === 0 ? [{ type: "text", value }] : [wbr, { type: "text", value }]));
    });
  },
  line(line: Node) {
    const indent = textOf(line).search(/\S/);
    if (indent > 0) {
      line.properties = { ...line.properties, style: `--indent:${indent}ch` };
    }
  },
};

function textOf(node: Node): string {
  return node.value ?? (node.children ?? []).map(textOf).join("");
}
