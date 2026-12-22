import { Client, type CreatePageParameters } from "@notionhq/client";
import { USER_STORY_MAX, feedbackCategoryLabel, feedbackPageLabel } from "@/lib/feedback/constants";

/** Notion caps a rich text item at 2000 characters. */
const RICH_TEXT_MAX = 2000;

export type TicketInput = {
  title: string;
  userStory: string;
  /** The user's own words, quoted under the story. */
  description: string;
  page: string;
  category: string;
};

function text(content: string) {
  return [{ type: "text" as const, text: { content: content.slice(0, RICH_TEXT_MAX) } }];
}

/** The description may exceed one rich text item once trimmed lines are kept: split it. */
function chunks(content: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < content.length; i += RICH_TEXT_MAX) out.push(content.slice(i, i + RICH_TEXT_MAX));
  return out.length ? out : [""];
}

/**
 * The ticket created in the "Tickets" data source. Only the request itself
 * goes to Notion: no email, no user id. "Priorité", "branch" and "Prompt"
 * are left for the admin to fill in Notion.
 */
export function buildTicketPage(dataSourceId: string, input: TicketInput): CreatePageParameters {
  return {
    parent: { type: "data_source_id", data_source_id: dataSourceId },
    properties: {
      Nom: { title: text(input.title) },
      "État": { status: { name: "Pas commencé" } },
      Page: { select: { name: feedbackPageLabel(input.page) } },
      "Catégorie": { select: { name: feedbackCategoryLabel(input.category) } },
    },
    children: [
      {
        type: "paragraph",
        paragraph: { rich_text: text(input.userStory.slice(0, USER_STORY_MAX)) },
      },
      {
        type: "quote",
        quote: { rich_text: chunks(input.description).map((c) => text(c)[0]) },
      },
    ],
  };
}

/** The part of the Notion client this app uses; tests pass a fake. */
export type NotionPages = { pages: { create(args: CreatePageParameters): Promise<{ id: string }> } };

let client: NotionPages | null = null;

function notionClient(): NotionPages {
  client ??= new Client({ auth: process.env.NOTION_TOKEN });
  return client;
}

/**
 * Creates the ticket in Notion and returns its page id. Throws on a missing
 * configuration or a Notion error: the caller stores the message.
 */
export async function createTicket(input: TicketInput, notion: NotionPages = notionClient()): Promise<string> {
  const dataSourceId = process.env.NOTION_TICKETS_DATA_SOURCE_ID;
  if (!process.env.NOTION_TOKEN || !dataSourceId) {
    throw new Error("NOTION_TOKEN ou NOTION_TICKETS_DATA_SOURCE_ID manquant.");
  }
  const page = await notion.pages.create(buildTicketPage(dataSourceId, input));
  return page.id;
}
