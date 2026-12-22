import { afterEach, describe, expect, it, vi } from "vitest";
import { buildTicketPage, createTicket, type NotionPages } from "./notion";

const INPUT = {
  title: "Trier les séances",
  userStory: "En tant que sportif, je veux trier mes séances afin de retrouver la dernière.",
  description: "Ce serait pratique.",
  page: "workouts",
  category: "ux",
};

afterEach(() => vi.unstubAllEnvs());

describe("buildTicketPage", () => {
  it("fills Nom, État, Page and Catégorie with the French labels, nothing else", () => {
    const page = buildTicketPage("ds-1", INPUT);
    expect(page.parent).toEqual({ type: "data_source_id", data_source_id: "ds-1" });
    expect(page.properties).toEqual({
      Nom: { title: [{ type: "text", text: { content: INPUT.title } }] },
      "État": { status: { name: "Pas commencé" } },
      Page: { select: { name: "Séances" } },
      "Catégorie": { select: { name: "Design / ergonomie" } },
    });
  });

  it("puts the story first, then the user's words as a quote", () => {
    const children = buildTicketPage("ds-1", INPUT).children!;
    expect(children.map((b) => ("type" in b ? b.type : null))).toEqual(["paragraph", "quote"]);
    expect(JSON.stringify(children[0])).toContain(INPUT.userStory);
    expect(JSON.stringify(children[1])).toContain(INPUT.description);
  });

  it("caps the story at 2000 characters", () => {
    const page = buildTicketPage("ds-1", { ...INPUT, userStory: "a".repeat(2500) });
    const block = page.children![0] as { paragraph: { rich_text: { text: { content: string } }[] } };
    expect(block.paragraph.rich_text[0].text.content).toHaveLength(2000);
  });

  it("sends no personal data", () => {
    const json = JSON.stringify(buildTicketPage("ds-1", INPUT));
    expect(json).not.toMatch(/@|userId|email/);
  });
});

describe("createTicket", () => {
  const notion = () => ({ pages: { create: vi.fn(async () => ({ id: "p1" })) } });

  it("refuses to run without its configuration", async () => {
    vi.stubEnv("NOTION_TOKEN", "");
    vi.stubEnv("NOTION_TICKETS_DATA_SOURCE_ID", "");
    const fake = notion();
    await expect(createTicket(INPUT, fake as unknown as NotionPages)).rejects.toThrow(/manquant/);
    expect(fake.pages.create).not.toHaveBeenCalled();
  });

  it("creates the page in the configured data source", async () => {
    vi.stubEnv("NOTION_TOKEN", "secret_test");
    vi.stubEnv("NOTION_TICKETS_DATA_SOURCE_ID", "ds-tickets");
    const fake = notion();
    expect(await createTicket(INPUT, fake as unknown as NotionPages)).toBe("p1");
    expect(fake.pages.create).toHaveBeenCalledWith(
      expect.objectContaining({ parent: { type: "data_source_id", data_source_id: "ds-tickets" } })
    );
  });
});
