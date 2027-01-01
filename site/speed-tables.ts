/**
 * Marks the tables of docs/guide/speed.md, so that `theme.css` can color them. A table with a factor such as "38x" gets
 * the class `speed`. Blume has no setting for a Markdown plugin, and Astro gives its list of plugins to an integration.
 */
interface Node {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: Node[];
}

interface Setup {
  config: { markdown: { processor?: { options: { hastPlugins?: unknown[] } } } };
}

const factor = /^(\d+(?:\.\d)?)x$/;

// On a phone the cells are in a grid, and a browser then forgets that they are a table. The roles keep it one.
const roles: Record<string, string> = { table: "table", thead: "rowgroup", tbody: "rowgroup", tr: "row", th: "columnheader", td: "cell" };

const textOf = (node: Node): string => node.value ?? (node.children ?? []).map(textOf).join("");

function cellsOf(node: Node): Node[] {
  return node.tagName === "th" || node.tagName === "td" ? [node] : (node.children ?? []).flatMap(cellsOf);
}

function mark(node: Node): Node {
  const properties = { ...node.properties };
  if (node.tagName && roles[node.tagName]) {
    properties.role = roles[node.tagName];
  }

  const times = node.tagName === "td" ? textOf(node).match(factor)?.[1] : undefined;
  if (times) {
    properties.className = Number(times) < 1 ? ["factor", "slower"] : ["factor"];
    properties.style = `--times: ${times}`;
  }

  return { ...node, properties, children: node.children?.map((child) => mark(child)) };
}

const plugin = {
  name: "noble-blood:speed-tables",
  element: {
    filter: ["table"],
    visit(table: Node) {
      if (!cellsOf(table).some((cell) => factor.test(textOf(cell)))) {
        return undefined;
      }

      const marked = mark(table);
      return { ...marked, properties: { ...marked.properties, className: ["speed"] } };
    },
  },
};

export const speedTables = {
  name: plugin.name,
  hooks: {
    "astro:config:setup"({ config }: Setup) {
      const plugins = config.markdown.processor?.options.hastPlugins;
      if (!plugins) {
        throw new Error("The Markdown processor of Blume takes no plugins, so the tables of the speed page would lose their colors");
      }
      plugins.push(plugin);
    },
  },
};
