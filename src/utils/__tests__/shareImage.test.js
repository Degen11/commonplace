import { describe, it, expect } from "vitest";
import localDb from "../../data/localQuotes";
import { attributionLines, authorNames } from "../shareImage";

const names = authorNames(localDb);
const lines = (source, category) => attributionLines({ source, category }, names);

describe("attributionLines", () => {
  it("puts the author above the work for books and songs", () => {
    expect(lines("Hamlet - William Shakespeare", "Book")).toEqual({ top: "William Shakespeare", under: "Hamlet" });
    expect(lines("Endgame (1957) - Samuel Beckett", "Book")).toEqual({ top: "Samuel Beckett", under: "Endgame (1957)" });
    expect(lines("Imagine - John Lennon", "Music")).toEqual({ top: "John Lennon", under: "Imagine" });
  });

  it("leaves a source that already starts with the author", () => {
    expect(lines("Jane Austen - Emma", "Book")).toEqual({ top: "Jane Austen", under: "Emma" });
    expect(lines("J.R.R. Tolkien, The Hobbit", "Book")).toEqual({ top: "J.R.R. Tolkien", under: "The Hobbit" });
  });

  it("keeps the title on top for films, TV and games, where the second name is a character", () => {
    for (const category of ["Film", "TV", "Game"]) {
      expect(lines("The Dark Knight (2008) - The Joker", category)).toEqual({ top: "The Dark Knight (2008)", under: "The Joker" });
    }
  });

  it("copes with a single name, no source, and no author list", () => {
    expect(lines("Socrates", "Book")).toEqual({ top: "Socrates", under: "" });
    expect(lines(undefined, "Book")).toEqual({ top: "", under: "" });
    expect(attributionLines({ source: "Hamlet - William Shakespeare", category: "Book" }, new Set())).toEqual({ top: "William Shakespeare", under: "Hamlet" });
  });

  it("gets every built-in book and song right", () => {
    const authorFirst = new Set();
    for (const { s, c } of localDb) {
      if ((c === "Book" || c === "Music") && s.includes(" - ") && lines(s, c).top === s.split(" - ")[0]) authorFirst.add(s);
    }
    expect([...authorFirst].sort()).toEqual([
      "Alexander Griboyedov - Woe from Wit", "Alexander Pushkin - Eugene Onegin",
      "Fyodor Dostoevsky - Crime and Punishment", "Fyodor Dostoevsky - The Idiot",
      "Leo Tolstoy - Anna Karenina", "Maxim Gorky - The Lower Depths",
      "Mikhail Bulgakov - The Master and Margarita", "Robert Frost - The Road Not Taken",
      "T.S. Eliot - The Hollow Men", "Vladimir Mayakovsky - poem “Послушайте!”",
    ]);
  });
});
