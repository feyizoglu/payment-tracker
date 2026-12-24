import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = path.resolve(__dirname, "..");
const files = ["app/games", "components/games"].flatMap((dir) =>
  readdirSync(path.join(src, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => path.join(dir, name))
);

// The classes that carry the app font; see tailwind.config.js. A class that only applies on
// one side of a condition does not count.
const CARRIER = /(^|[\s"`])(font-(normal|medium|semibold|bold)|text-(xs|sm|base|lg|\d?xl|gray-\d+|(blue|red|green|emerald)-700|red-600|amber-[78]00))(?=[\s"`]|$)/;

function carriesFont(tag: string): boolean {
  if (/fontFamily: "Geist-(Regular|Medium|SemiBold|Bold)"/.test(tag)) return true;
  const choice = /className=\{([^`{}]*)\}/.exec(tag);
  if (choice) return (choice[1].match(/"[^"]*"/g) ?? []).every((side) => CARRIER.test(side));
  return CARRIER.test(tag.replace(/\$\{[^}]*\}/g, ""));
}

function textsWithoutFont(source: string): string[] {
  const missing: string[] = [];
  let depth = 0;
  for (let i = 0; i < source.length; i++) {
    if (source.startsWith("</Text>", i)) depth--;
    if (!/^<Text[\s>]/.test(source.slice(i, i + 6))) continue;
    let braces = 0;
    let end = i;
    while (source[end] !== ">" || braces > 0) {
      if (source[end] === "{") braces++;
      if (source[end] === "}") braces--;
      end++;
    }
    const tag = source.slice(i, end + 1);
    if (depth === 0 && !carriesFont(tag)) missing.push(tag.replace(/\s+/g, " "));
    if (!tag.endsWith("/>")) depth++;
  }
  return missing;
}

describe("the font of the game texts", () => {
  it("finds a text with no font, but not one nested in a text that has it", () => {
    expect(textsWithoutFont('<Text className="text-[15px]">a</Text>')).toHaveLength(1);
    expect(textsWithoutFont('<Text className={`text-[15px] ${on ? "" : "text-gray-500"}`}>a</Text>')).toHaveLength(1);
    expect(textsWithoutFont('<Text className={on ? "text-[15px]" : "text-sm"}>a</Text>')).toHaveLength(1);
    expect(textsWithoutFont('<Text style={{ fontFamily: "Geist-Heavy" }}>a</Text>')).toHaveLength(1);
    expect(textsWithoutFont('<Text className="text-lg"><Text style={{ color }}>a</Text></Text>')).toEqual([]);
  });

  it.each(files)("%s uses the app font for every text", (file) => {
    expect(textsWithoutFont(readFileSync(path.join(src, file), "utf8"))).toEqual([]);
  });
});
