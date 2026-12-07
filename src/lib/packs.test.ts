import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  COLORS,
  CUSTOM_PACK_ID,
  addWord,
  clearImage,
  normalizeWord,
  ownerOf,
  removeWord,
  setEmoji,
  setImage,
  validWord,
  wordsFor,
  type Pack,
} from "./packs.js";

/** The built-in packs live beside the app, in the directory they are served from. */
const DIR = join(import.meta.dir, "..", "..", "static", "lists");

/** The built-in packs exactly as they ship, read from their own files. */
async function shipped(): Promise<{ ids: string[]; packs: Pack[] }> {
  const ids = (await Bun.file(join(DIR, "index.json")).json()) as string[];
  const packs = (await Promise.all(
    ids.map((id) => Bun.file(join(DIR, `${id}.json`)).json()),
  )) as Pack[];
  return { ids, packs };
}

const { ids, packs } = await shipped();

/** The one language the app ships, and the parent's own pack. */
const ENGLISH = "english";

const wordIn = (of: Pack[], packId: string, word: string) =>
  of
    .find((pack) => pack.id === packId)
    ?.words.find((entry) => entry.word === word);

describe("the built-in packs", () => {
  test("have a file each, and the index names none that is missing", () => {
    const files = readdirSync(DIR)
      .filter((name) => name.endsWith(".json") && name !== "index.json")
      .map((name) => name.slice(0, -".json".length));
    expect(new Set(files)).toEqual(new Set(ids));
  });

  test("are named once each, in the order the index gives", () => {
    expect(new Set(packs.map((pack) => pack.id)).size).toBe(packs.length);
    expect(packs.map((pack) => pack.id)).toEqual(ids);
  });

  test("ship one language, English, and the parent's own pack", () => {
    expect(ids).toEqual([ENGLISH, CUSTOM_PACK_ID]);
    expect(packs.find((pack) => pack.id === ENGLISH)?.name).toBe("English");
  });

  test("hold single lower-case words only", () => {
    /**
     * The tokenizer matches one letter run at a time, so an entry with a space
     * or a capital could never be found in the text.
     */
    for (const pack of packs) {
      for (const entry of pack.words) expect(entry.word).toMatch(/^[a-z]+$/);
    }
  });

  test("never put one word in two packs", () => {
    /**
     * Two packs would give it two colours, and which one won would depend on
     * the order they were read in.
     */
    const seen = new Set<string>();
    for (const pack of packs) {
      for (const entry of pack.words) {
        expect(seen.has(entry.word)).toBe(false);
        seen.add(entry.word);
      }
    }
  });

  test("give every word a known colour, or none", () => {
    for (const pack of packs) {
      for (const entry of pack.words) {
        expect(entry.color === undefined || COLORS.includes(entry.color)).toBe(
          true,
        );
      }
    }
  });

  test("stay clean of the words a two-year-old reaches by accident", () => {
    const unsafe = ["ass", "cum", "fag", "gay", "pee", "poo", "sex", "tit"];
    for (const pack of packs) {
      for (const entry of pack.words) expect(unsafe).not.toContain(entry.word);
    }
  });

  test("ship the parent's own pack, with nothing on it", () => {
    expect(packs.find((pack) => pack.id === CUSTOM_PACK_ID)?.words).toEqual([]);
  });

  test("carry a picture only from a file that ships with the app", () => {
    /**
     * A shipped picture is a path under `static/`, drawn without a request
     * leaving the device. A picture off the parent's device is a data URL and
     * belongs to My words only; a built-in pack holds neither a data URL nor a
     * path the build does not hold.
     */
    for (const pack of packs) {
      for (const entry of pack.words) {
        if (entry.image === undefined) continue;
        expect(entry.image.startsWith("data:")).toBe(false);
        expect(existsSync(join(DIR, "..", entry.image))).toBe(true);
      }
    }
  });

  test("draw the words the nine lists used to hold", () => {
    /**
     * Every word the older seed shipped is on English, drawn as it was: the
     * colour its list gave it is written onto the word by the merge.
     */
    expect(wordIn(packs, ENGLISH, "cat")).toEqual({ word: "cat", emoji: "🐱" });
    expect(wordIn(packs, ENGLISH, "apple")).toEqual({
      word: "apple",
      emoji: "🍎",
    });
    expect(wordIn(packs, ENGLISH, "mama")).toEqual({
      word: "mama",
      emoji: "👩",
      color: "violet",
    });
    expect(wordIn(packs, ENGLISH, "play")).toEqual({ word: "play" });
  });
});

describe("wordsFor", () => {
  test("gives the chosen language's words, with their emoji, colour and no picture", () => {
    const words = wordsFor(ENGLISH, packs);
    expect(words.get("cat")).toEqual({
      emoji: "🐱",
      color: "amber",
      image: undefined,
    });
    expect(words.get("apple")).toEqual({
      emoji: "🍎",
      color: "red",
      image: undefined,
    });
  });

  test("takes a word's own colour, else its emoji's, else none", () => {
    /**
     * The word's own colour wins; then what its emoji says; a skin-tone emoji
     * says nothing, so the word's colour decides; a word with neither is left
     * to the ink.
     */
    expect(wordsFor(ENGLISH, packs).get("butterfly")?.color).toBe("sky");
    expect(wordsFor(ENGLISH, packs).get("frog")?.color).toBe("green");
    expect(wordsFor(ENGLISH, packs).get("mama")?.color).toBe("violet");
    expect(wordsFor(ENGLISH, packs).get("play")?.color).toBeUndefined();
  });

  test("marks the parent's own words whatever the language", () => {
    const withMine = addWord(packs, CUSTOM_PACK_ID, "doggy").packs;
    expect(wordsFor(ENGLISH, withMine).has("doggy")).toBe(true);
    expect(wordsFor("", withMine).has("doggy")).toBe(true);
    expect(wordsFor("", withMine).has("cat")).toBe(false);
  });

  test("marks nothing from a language the app does not ship", () => {
    expect(wordsFor("klingon", packs).size).toBe(0);
  });

  test("carries a word's picture through to the screen", () => {
    const sent = setImage(packs, ENGLISH, "hair", "data:image/png;base64,AAAA");
    expect(wordsFor(ENGLISH, sent).get("hair")?.image).toBe(
      "data:image/png;base64,AAAA",
    );
  });

  test("gives nothing for no pack at all", () => {
    expect(wordsFor(ENGLISH, []).size).toBe(0);
  });
});

describe("the shape of a word", () => {
  test("is one run of lower-case letters", () => {
    expect(validWord("cat")).toBe(true);
    for (const word of ["", "two words", "Cat", "cat1", "cat!", "dog's"])
      expect(validWord(word)).toBe(false);
  });

  test("is trimmed and lower-cased when the parent types it", () => {
    expect(normalizeWord("  Doggy ")).toBe("doggy");
  });

  test("is owned by the one pack that holds it", () => {
    expect(ownerOf(packs, "cat")).toBe(ENGLISH);
    expect(ownerOf(packs, "CAT")).toBe(ENGLISH);
    expect(ownerOf(packs, "doggy")).toBeNull();
  });
});

describe("adding a word", () => {
  test("puts it on the pack the parent chose", () => {
    const result = addWord(packs, CUSTOM_PACK_ID, "  Doggy ");
    expect(result.error).toBeNull();
    expect(wordIn(result.packs, CUSTOM_PACK_ID, "doggy")).toEqual({
      word: "doggy",
    });
  });

  test("refuses anything but one run of letters, and changes nothing", () => {
    for (const typed of ["", "  ", "two words", "123", "dog!", "Dog-gy"]) {
      const result = addWord(packs, CUSTOM_PACK_ID, typed);
      expect(result.error).toBe("A word is letters only.");
      expect(result.packs).toBe(packs);
    }
  });

  test("refuses a word another pack already holds, and names that pack", () => {
    expect(addWord(packs, CUSTOM_PACK_ID, "cat").error).toBe(
      "Already in English.",
    );
    expect(addWord(packs, CUSTOM_PACK_ID, "CAT").error).toBe(
      "Already in English.",
    );
    expect(addWord(packs, ENGLISH, "cat").error).toBe("Already in English.");
  });

  test("gives a word that names a palette colour that colour", () => {
    for (const word of ["amber", "teal", "sky", "indigo", "violet", "slate"]) {
      const added = addWord(packs, CUSTOM_PACK_ID, word).packs;
      expect(wordIn(added, CUSTOM_PACK_ID, word)).toEqual({
        word,
        color: word,
      });
      expect(wordsFor("", added).get(word)?.color).toBe(word);
    }
  });

  test("gives a word that names no palette colour no colour", () => {
    const added = addWord(packs, CUSTOM_PACK_ID, "digger").packs;
    expect(wordIn(added, CUSTOM_PACK_ID, "digger")).toEqual({ word: "digger" });
    expect(wordsFor("", added).get("digger")?.color).toBeUndefined();
  });
});

describe("editing a word", () => {
  test("sets its emoji", () => {
    expect(
      wordIn(setEmoji(packs, ENGLISH, "hair", "💇"), ENGLISH, "hair")?.emoji,
    ).toBe("💇");
  });

  test("takes an emoji away when the field is left empty", () => {
    expect(
      wordIn(setEmoji(packs, ENGLISH, "cat", "   "), ENGLISH, "cat"),
    ).toEqual({ word: "cat" });
  });

  test("keeps the colour a word already carries when it gains an emoji", () => {
    const added = addWord(packs, CUSTOM_PACK_ID, "amber").packs;
    const drawn = wordsFor("", setEmoji(added, CUSTOM_PACK_ID, "amber", "🟥"));
    expect(drawn.get("amber")).toEqual({ emoji: "🟥", color: "amber" });
  });

  test("gives it a picture, and takes it away again", () => {
    const sent = setImage(packs, ENGLISH, "hair", "data:image/png;base64,AAAA");
    expect(wordIn(sent, ENGLISH, "hair")?.image).toBe(
      "data:image/png;base64,AAAA",
    );
    expect(
      wordIn(clearImage(sent, ENGLISH, "hair"), ENGLISH, "hair")?.image,
    ).toBeUndefined();
  });

  test("removes it from its pack", () => {
    const next = removeWord(packs, ENGLISH, "cat");
    expect(ownerOf(next, "cat")).toBeNull();
    expect(next.find((pack) => pack.id === ENGLISH)?.words.length).toBe(
      (packs.find((pack) => pack.id === ENGLISH)?.words.length ?? 0) - 1,
    );
  });
});

describe("every mutator", () => {
  test("handles every other pack the same object, so only one is written back", () => {
    // The rule is every exported mutator's, not addWord's alone: the page writes
    // back each pack whose object changed (`applyPacks` compares
    // `before.get(pack.id) === pack` at Keysmash.svelte:124), so a mutator that
    // copies every pack rewrites the 18,862-byte English pack on every
    // keystroke and every answer still passes.
    const start = addWord(packs, CUSTOM_PACK_ID, "doggy").packs;
    const mutations: [string, readonly Pack[]][] = [
      ["addWord", addWord(start, CUSTOM_PACK_ID, "digger").packs],
      ["removeWord", removeWord(start, CUSTOM_PACK_ID, "doggy")],
      ["setEmoji", setEmoji(start, CUSTOM_PACK_ID, "doggy", "🐕")],
      ["setImage", setImage(start, CUSTOM_PACK_ID, "doggy", "dog.png")],
      ["clearImage", clearImage(start, CUSTOM_PACK_ID, "doggy")],
    ];
    for (const [name, result] of mutations) {
      for (const pack of result) {
        const kept = start.find((candidate) => candidate.id === pack.id);
        expect(kept).toBeDefined();
        if (pack.id === CUSTOM_PACK_ID) {
          expect(kept).not.toBe(pack);
          continue;
        }
        // The name rides in the assertion so a failure says which mutator broke it.
        expect({ name, same: kept === pack }).toEqual({ name, same: true });
      }
    }
  });
});
