// The page as a learner has it: its texts and controls, one per line, with no word about classes or the library that drew
// it. The same page drawn by another library reads the same here.

const SKIPPED = new Set(["SCRIPT", "STYLE", "SVG", "TEMPLATE", "NOSCRIPT", "OPTION", "SOURCE", "TRACK", "CANVAS"]);
const INLINE = new Set([
  "SPAN",
  "B",
  "I",
  "EM",
  "STRONG",
  "SMALL",
  "MARK",
  "SUP",
  "SUB",
  "BR",
  "CODE",
  "BDI",
  "TIME",
  "U",
]);
const SHOWN_ROLES = new Set([
  "alert",
  "checkbox",
  "dialog",
  "alertdialog",
  "img",
  "menu",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "progressbar",
  "radio",
  "status",
  "switch",
  "tab",
  "slider",
  "combobox",
  "listbox",
  "tooltip",
]);
const CONTROL_ROLES = new Set([
  "button",
  "checkbox",
  "combobox",
  "link",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
  "radio",
  "slider",
  "switch",
  "tab",
]);
const TAG_ROLES: Record<string, string> = {
  A: "link",
  BUTTON: "button",
  SUMMARY: "button",
  TEXTAREA: "input",
  SELECT: "select",
  IMG: "img",
};
const STATES = ["checked", "current", "disabled", "expanded", "invalid", "pressed", "selected", "busy", "valuenow"];

const clean = (text: string): string => text.replace(/\s+/g, " ").trim();

function isHidden(element: Element): boolean {
  if (SKIPPED.has(element.tagName.toUpperCase()) || element.getAttribute("aria-hidden") === "true") return true;
  return (element as HTMLElement).hidden || (element as HTMLElement).style?.display === "none";
}

function roleOf(element: Element): string | null {
  const role = element.getAttribute("role");
  if (role) return role;
  if (element.tagName === "INPUT") {
    const type = element.getAttribute("type");
    return type === "checkbox" || type === "radio" || type === "range" || type === "file" ? type : "input";
  }
  return TAG_ROLES[element.tagName] ?? null;
}

function textOf(node: Node): string {
  if (node.nodeType === 3) return node.textContent ?? "";
  if (node.nodeType !== 1 || isHidden(node as Element)) return "";
  const inner = [...node.childNodes].map(textOf).join("");
  return INLINE.has((node as Element).tagName) ? inner : ` ${inner} `;
}

/** What a screen reader calls it. */
export function nameOf(element: Element): string {
  const label = element.getAttribute("aria-label");
  if (label) return clean(label);
  const by = element.getAttribute("aria-labelledby");
  if (by)
    return clean(
      by
        .split(" ")
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" "),
    );
  const own = clean(textOf(element));
  if (own && element.tagName !== "TEXTAREA" && element.tagName !== "SELECT") return own;
  const labels = (element as HTMLInputElement).labels;
  const outer = labels?.length ? clean([...labels].map((one) => textOf(one)).join(" ")) : "";
  return (
    outer ||
    clean(element.getAttribute("alt") ?? element.getAttribute("placeholder") ?? element.getAttribute("title") ?? "")
  );
}

function statesOf(element: Element): string {
  const field = element as HTMLInputElement;
  const found: string[] = [];
  const type = element.getAttribute("type");
  if (field.disabled) found.push("disabled");
  if (type === "checkbox" || type === "radio") found.push(field.checked ? "checked" : "unchecked");
  else if (["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName) && type !== "file")
    found.push(`value=${JSON.stringify(field.value)}`);
  for (const state of STATES) {
    const value = element.getAttribute(`aria-${state}`);
    if (value !== null && !(state === "disabled" && field.disabled)) found.push(`${state}=${value}`);
  }
  const href = element.getAttribute("href");
  if (href) found.push(href);
  return found.length ? ` [${found.join(" ")}]` : "";
}

export const isControl = (element: Element): boolean =>
  CONTROL_ROLES.has(element.getAttribute("role") ?? "") ||
  ["A", "BUTTON", "INPUT", "TEXTAREA", "SELECT", "SUMMARY"].includes(element.tagName);

export function visible(element: Element): boolean {
  for (let at: Element | null = element; at; at = at.parentElement) if (isHidden(at)) return false;
  return true;
}

export function outline(root: Element): string[] {
  const lines: string[] = [];
  let run = "";
  const flush = () => {
    const text = clean(run);
    if (text) lines.push(text);
    run = "";
  };
  function walk(node: Node): void {
    if (node.nodeType === 3) {
      run += node.textContent ?? "";
      return;
    }
    if (node.nodeType !== 1 || isHidden(node as Element)) return;
    const element = node as Element;
    const role = roleOf(element);
    if (isControl(element)) {
      flush();
      lines.push(`${role} "${nameOf(element)}"${statesOf(element)}`);
      return;
    }
    if (INLINE.has(element.tagName) && !(role && SHOWN_ROLES.has(role))) {
      element.childNodes.forEach(walk);
      return;
    }
    flush();
    if (role && SHOWN_ROLES.has(role)) {
      const label = element.getAttribute("aria-label") ?? element.getAttribute("alt") ?? "";
      if (role !== "status" && (role !== "img" || label)) lines.push(`${role} "${clean(label)}"${statesOf(element)}`);
    }
    if (/^H[1-6]$/.test(element.tagName)) run += `${"#".repeat(Number(element.tagName[1]))} `;
    element.childNodes.forEach(walk);
    flush();
  }
  walk(root);
  flush();
  return lines;
}

/** Only what changed, as a diff shows it. */
export function changes(before: readonly string[], after: readonly string[]): string[] {
  const longest = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
  const at = (i: number, j: number): number => longest[i]?.[j] ?? 0;
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      const row = longest[i];
      if (row) row[j] = before[i] === after[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const found: string[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      i++;
      j++;
    } else if (i < before.length && (j >= after.length || at(i + 1, j) >= at(i, j + 1))) found.push(`- ${before[i++]}`);
    else found.push(`+ ${after[j++]}`);
  }
  return found;
}
