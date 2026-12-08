/**
 * Creates and returns a configured McpServer with all Argo tools registered.
 * Shared between stdio and HTTP modes.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ArgoApiError } from "./client.js";
import { VERSION } from "./version.js";
import {
  addCoGm,
  addCoGmInputSchema,
  campaignOutputSchema,
  campaignSummaryOutputSchema,
  coGmOutputSchema,
  createCampaign,
  createCampaignInputSchema,
  getCampaign,
  getCampaignInputSchema,
  listCampaigns,
  listCampaignsInputSchema,
  listCoGms,
  listCoGmsInputSchema,
  removeCoGm,
  removeCoGmInputSchema,
  updateCampaign,
  updateCampaignInputSchema,
  type Campaign,
  type CampaignSummary,
  type CoGm,
} from "./tools/campaign.js";
import {
  createArchiveMnemons,
  createArchiveMnemonsInputSchema,
  createCustomMnemons,
  createCustomMnemonsInputSchema,
  createFactionMnemons,
  createFactionMnemonsInputSchema,
  createJournalMnemons,
  createJournalMnemonsInputSchema,
  createLocationMnemons,
  createLocationMnemonsInputSchema,
  createLoreMnemons,
  createLoreMnemonsInputSchema,
  createMnemonRelationship,
  createMnemonRelationshipInputSchema,
  createNpcMnemons,
  createNpcMnemonsInputSchema,
  createQuestMnemons,
  createQuestMnemonsInputSchema,
  createSessionSummaryMnemons,
  createSessionSummaryMnemonsInputSchema,
  deleteMnemon,
  deleteMnemonInputSchema,
  deleteMnemonRelationship,
  deleteMnemonRelationshipInputSchema,
  describeMnemonTypes,
  describeMnemonTypesInputSchema,
  describeMnemonTypesOutputSchema,
  getMnemon,
  getMnemonInputSchema,
  linkedEntryOutputSchema,
  listMnemons,
  listMnemonsInputSchema,
  listMnemonRelationships,
  listMnemonRelationshipsInputSchema,
  mnemonBulkResponseOutputSchema,
  mnemonEntryOutputSchema,
  mnemonSearchHitOutputSchema,
  mnemonSummaryOutputSchema,
  relationshipOutputSchema,
  relationshipsResponseOutputSchema,
  searchMnemons,
  searchMnemonsInputSchema,
  setQuestObjectiveState,
  setQuestObjectiveStateInputSchema,
  updateArchiveMnemons,
  updateArchiveMnemonsInputSchema,
  updateCustomMnemons,
  updateCustomMnemonsInputSchema,
  updateFactionMnemons,
  updateFactionMnemonsInputSchema,
  updateJournalMnemons,
  updateJournalMnemonsInputSchema,
  updateLocationMnemons,
  updateLocationMnemonsInputSchema,
  updateLoreMnemons,
  updateLoreMnemonsInputSchema,
  updateMnemonsContent,
  updateMnemonsContentInputSchema,
  updateNpcMnemons,
  updateNpcMnemonsInputSchema,
  updatePartyMnemons,
  updatePartyMnemonsInputSchema,
  updatePlayerMnemons,
  updatePlayerMnemonsInputSchema,
  updateQuestMnemons,
  updateQuestMnemonsInputSchema,
  updateSessionSummaryMnemons,
  updateSessionSummaryMnemonsInputSchema,
  type MnemonBulkResponse,
  type MnemonEntry,
  type MnemonListPage,
  type MnemonSearchResponse,
  type MnemonSummary,
  type Relationship,
  type RelationshipsResponse,
} from "./tools/mnemon.js";
// Disabled for the Anthropic MCP directory review (2026-08): the email-invite
// tool sent sign-up mail to arbitrary addresses with no campaign/guild context.
// Kept commented rather than deleted — re-enable only once recipients are
// restricted to an existing campaign/guild and the server requires an explicit
// user confirmation before dispatch. See src/tools/invite.ts.
// import {
//   inviteUserByEmail,
//   inviteUserByEmailInputSchema,
//   sendInvitesResponseOutputSchema,
// } from "./tools/invite.js";
import {
  forumCreateTopic,
  forumCreateTopicInputSchema,
  forumCategoriesOutputSchema,
  forumGetLatestTopics,
  forumGetLatestTopicsInputSchema,
  forumNotificationsOutputSchema,
  forumPostResponseOutputSchema,
  forumSearchOutputSchema,
  forumTopicDetailOutputSchema,
  forumTopicListOutputSchema,
  forumGetNotifications,
  forumGetNotificationsInputSchema,
  forumGetUserPosts,
  forumGetUserPostsInputSchema,
  forumListCategories,
  forumListCategoriesInputSchema,
  forumListTopics,
  forumListTopicsInputSchema,
  forumReadTopic,
  forumReadTopicInputSchema,
  forumReply,
  forumReplyInputSchema,
  forumSearch,
  forumSearchInputSchema,
} from "./tools/forum.js";
import {
  acceptFriendRequest,
  acceptFriendRequestInputSchema,
  cancelFriendRequest,
  cancelFriendRequestInputSchema,
  friendRequestRecordOutputSchema,
  listFriends,
  listFriendsInputSchema,
  listReceivedFriendRequests,
  listReceivedFriendRequestsInputSchema,
  listSentFriendRequests,
  listSentFriendRequestsInputSchema,
  rejectFriendRequest,
  rejectFriendRequestInputSchema,
  sendFriendRequest,
  sendFriendRequestInputSchema,
  userDetailOutputSchema,
} from "./tools/friends.js";
import {
  addCampaignToGuild,
  addCampaignToGuildInputSchema,
  addGuildCalendarEvent,
  addGuildCalendarEventInputSchema,
  createdEventResponseOutputSchema,
  getGuild,
  getGuildInputSchema,
  guildDetailOutputSchema,
  guildMemberOutputSchema,
  guildSummaryOutputSchema,
  inviteGuildMember,
  inviteGuildMemberInputSchema,
  listGuildMembers,
  listGuildMembersInputSchema,
  listGuilds,
  listGuildsInputSchema,
  type GuildSummary,
  removeGuildMember,
  removeGuildMemberInputSchema,
  setGuildMemberRole,
  setGuildMemberRoleInputSchema,
} from "./tools/guild.js";
import {
  campaignSessionOutputSchema,
  createSession,
  createSessionInputSchema,
  getSession,
  getSessionInputSchema,
  listSessions,
  listSessionsInputSchema,
  updateSession,
  updateSessionInputSchema,
  type CampaignSession,
} from "./tools/calendar.js";
import {
  uploadCampaignAsset,
  uploadCampaignAssetInputSchema,
  uploadCampaignAssetOutputSchema,
  type UploadCampaignAssetResult,
} from "./tools/asset.js";

type ToolTextContent = Array<{ type: "text"; text: string }>;
type ToolStructuredContent = Record<string, unknown>;
type ToolResult = { content: ToolTextContent; structuredContent?: ToolStructuredContent; isError?: boolean };

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const WRITE_SAFE = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};

// Field-setting updates: repeating the same call converges on the same state.
const WRITE_IDEMPOTENT = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

const WRITE_DESTRUCTIVE = {
  readOnlyHint: false,
  destructiveHint: true,
  openWorldHint: false,
};

// Every tool advertises a human-readable display name, which clients show in
// place of the snake_case tool id. It goes in two places from a single string:
// `title` is where the current MCP spec puts it and where clients look first,
// `annotations.title` is the older location clients fall back to. The behaviour
// hints above are shared constants, so the title is grafted on per tool rather
// than duplicating each hint set.
type Annotations = { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean; idempotentHint?: boolean };
const named = <A extends Annotations>(title: string, annotations: A): { title: string; annotations: A & { title: string } } => ({
  title,
  annotations: { ...annotations, title },
});

const READ_META = { securitySchemes: [{ type: "oauth2", scopes: ["campaign.read"] }] };
const WRITE_META = { securitySchemes: [{ type: "oauth2", scopes: ["campaign.write"] }] };
const CREATE_META = { securitySchemes: [{ type: "oauth2", scopes: ["campaign.create"] }] };
const GUILD_READ_META = { securitySchemes: [{ type: "oauth2", scopes: ["guild.read"] }] };
const GUILD_WRITE_META = { securitySchemes: [{ type: "oauth2", scopes: ["guild.write"] }] };
const GUILD_ADMIN_META = { securitySchemes: [{ type: "oauth2", scopes: ["guild.admin"] }] };
const FRIENDS_READ_META = { securitySchemes: [{ type: "oauth2", scopes: ["friends.read"] }] };
const FRIENDS_WRITE_META = { securitySchemes: [{ type: "oauth2", scopes: ["friends.write"] }] };
// Disabled alongside invite_user_by_email — see the commented import above.
// const INVITE_WRITE_META = { securitySchemes: [{ type: "oauth2", scopes: ["invite.write"] }] };
const FORUM_READ_META  = { securitySchemes: [{ type: "oauth2", scopes: ["forum.read"]  }] };
const FORUM_WRITE_META = { securitySchemes: [{ type: "oauth2", scopes: ["forum.write"] }] };
const NO_META = { securitySchemes: [] as Array<{ type: string; scopes: string[] }> };

function toUserMessage(err: unknown): string {
  if (err instanceof ArgoApiError) {
    switch (err.status) {
      case 401: return err.message;
      case 403: {
        const upstream = err.message?.trim();
        if (upstream && !/^forbidden$/i.test(upstream)) return upstream;
        return "Access denied — your grant does not cover this campaign, or the grant has been revoked. Visit https://app.argo.games/oauth2/mcp-connect to reconnect.";
      }
      case 404: return "Not found — check that the campaign ID or entry ID is correct.";
      case 429: return "Rate limited — please wait a moment and try again.";
      default:
        if (err.status >= 500) return `Argo server error (${err.status}) — try again in a moment.`;
        return err.message;
    }
  }
  if (err instanceof Error) return err.message;
  return "An unexpected error occurred.";
}

// Anthropic Connector requirement: tool results must not exceed 25,000 tokens.
// We approximate tokens as ceil(byteLength / 4) over the serialized payload —
// generous enough that real model tokenisation will stay under the bar, cheap
// enough to compute on every call. The cap is enforced centrally here so a new
// tool can never forget it; the offending tools today are the *_list / *_search
// surfaces that can fan out over a large guild archive.
const RESULT_TOKEN_CAP = 25_000;
const APPROX_CHARS_PER_TOKEN = 4;
const RESULT_CHAR_CAP = RESULT_TOKEN_CAP * APPROX_CHARS_PER_TOKEN;

function capToolResult(result: ToolResult): ToolResult {
  const textLen = result.content.reduce((n, c) => n + c.text.length, 0);
  const structLen = result.structuredContent
    ? JSON.stringify(result.structuredContent).length
    : 0;
  if (textLen + structLen <= RESULT_CHAR_CAP) return result;

  // Keep as much of the text payload as fits instead of discarding the whole
  // result — a clipped list still lets the model act (and tells it how to get
  // the rest). structuredContent is dropped: it duplicates the text and
  // cannot be partially valid against the tool's output schema.
  const notice =
    "\n\n[Result truncated: the full result exceeds the 25,000-token connector limit. " +
    "Narrow the query — add filters, or use limit/offset where the tool supports them " +
    "(e.g. list_mnemons).]";
  const fullText = result.content.map((c) => c.text).join("\n");
  const budget = Math.max(0, RESULT_CHAR_CAP - notice.length);
  return {
    content: [{ type: "text", text: fullText.slice(0, budget) + notice }],
    structuredContent: { truncated: true, reason: "result_exceeds_25k_tokens" },
    isError: true,
  };
}

async function runTool<T>(fn: () => Promise<T>, format: (result: T) => ToolResult): Promise<ToolResult> {
  try {
    return capToolResult(format(await fn()));
  } catch (err) {
    return { content: [{ type: "text", text: toUserMessage(err) }], isError: true };
  }
}

// Compact on purpose: the text payload is read by the model, not a human, and
// 2-space indentation inflates every response's token count for no benefit.
const json = (v: unknown) => JSON.stringify(v);

// idMap keys are display names, which are not guaranteed unique. Suffix
// duplicates ("Name (2)", …) instead of silently dropping entries — the
// inline [id: …] in the text payload remains the authoritative mapping.
function buildIdMap(pairs: Array<[string, string]>): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [name, id] of pairs) {
    let key = name;
    for (let n = 2; key in map; n++) key = `${name} (${n})`;
    map[key] = id;
  }
  return map;
}
const textContent = (text: string): ToolTextContent => [{ type: "text", text }];
const withStructuredContent = <T extends object>(text: string, structuredContent: T): ToolResult => ({
  content: textContent(text),
  structuredContent: structuredContent as ToolStructuredContent,
});

const successOutputSchema = z.object({
  success: z.literal(true),
});

const campaignListOutputSchema = z.object({
  campaigns: z.array(campaignSummaryOutputSchema),
  idMap: z.record(z.string()),
});

const guildListOutputSchema = z.object({
  guilds: z.array(guildSummaryOutputSchema),
  idMap: z.record(z.string()),
});

const mnemonListOutputSchema = z.object({
  entries: z.array(mnemonSummaryOutputSchema),
  idMap: z.record(z.string()),
  hasMore: z.boolean(),
  nextOffset: z.number().optional(),
});

const mnemonSearchOutputSchema = z.object({
  results: z.array(mnemonSearchHitOutputSchema),
  idMap: z.record(z.string()),
  hasMore: z.boolean(),
});

const coGmListOutputSchema = z.object({
  items: z.array(coGmOutputSchema),
});

const sessionListOutputSchema = z.object({
  items: z.array(campaignSessionOutputSchema),
});

const guildMemberListOutputSchema = z.object({
  items: z.array(guildMemberOutputSchema),
});

const friendListOutputSchema = z.object({
  items: z.array(userDetailOutputSchema),
});

const friendRequestListOutputSchema = z.object({
  items: z.array(friendRequestRecordOutputSchema),
});

const removeCoGmOutputSchema = successOutputSchema.extend({
  campaignId: z.string(),
  userId: z.string(),
});

const deleteRelationshipOutputSchema = successOutputSchema.extend({
  campaignId: z.string(),
  relationshipId: z.string(),
});

const deleteMnemonOutputSchema = successOutputSchema.extend({
  campaignId: z.string(),
  entryId: z.string(),
});

const guildMutationOutputSchema = successOutputSchema.extend({
  guildId: z.string(),
});

const guildMemberMutationOutputSchema = guildMutationOutputSchema.extend({
  userId: z.string(),
});

const guildRoleMutationOutputSchema = guildMemberMutationOutputSchema.extend({
  role: z.enum(["Owner", "Admin", "Member"]),
});

// Format list responses. IDs are included in the text payload so clients that
// do not surface structuredContent (e.g. Claude.ai chat) can still see them;
// the model is expected to use IDs for tool calls but not echo them to the user.

function fmtCampaigns(campaigns: CampaignSummary[]): string {
  const lines = campaigns.map(
    (c) => `• ${c.campaignName}${c.ruleSystem ? ` (${c.ruleSystem})` : ""} — ${c.accessLevel ?? "read"}  [id: ${c.id}]`
  );
  return `${campaigns.length} campaign(s):\n${lines.join("\n")}`;
}

function fmtGuilds(guilds: GuildSummary[]): string {
  const lines = guilds.map(
    (g) => `• ${g.name} — ${g.role} (${g.memberCount} member${g.memberCount === 1 ? "" : "s"}, ${g.campaignCount} campaign${g.campaignCount === 1 ? "" : "s"})  [id: ${g.guildId}]`
  );
  return `${guilds.length} guild(s):\n${lines.join("\n")}`;
}

function fmtBulkResponse(resp: MnemonBulkResponse, verb: string): ToolResult {
  const ok = resp.results.filter((r) => r.success);
  const fail = resp.results.filter((r) => !r.success);
  const parts = [`${verb}: ${ok.length} succeeded, ${fail.length} failed.`];
  if (ok.length) {
    parts.push(
      ok
        .map((r) => {
          const label = r.title ? `"${r.title}"` : `item ${r.index}`;
          const warns = r.warnings && r.warnings.length > 0 ? ` (${r.warnings.length} warning${r.warnings.length === 1 ? "" : "s"})` : "";
          return `• ${label}${warns}`;
        })
        .join("\n")
    );
  }
  if (fail.length) {
    parts.push(
      `Failed:\n${fail
        .map((r) => {
          const opIdx = r.failedOpIndex !== undefined ? ` [op ${r.failedOpIndex}]` : "";
          return `• item ${r.index}${opIdx}: ${r.error ?? "unknown error"}`;
        })
        .join("\n")}`
    );
  }
  // Surface first few warnings inline for visibility; LLM can call get_mnemon for the rest.
  const warningLines = ok.flatMap((r) => (r.warnings ?? []).map((w) => `• [${r.title ?? `item ${r.index}`}] ${w}`));
  if (warningLines.length > 0) {
    const shown = warningLines.slice(0, 10);
    const more = warningLines.length - shown.length;
    parts.push(`Warnings:\n${shown.join("\n")}${more > 0 ? `\n• …and ${more} more` : ""}`);
  }
  return withStructuredContent(parts.join("\n\n"), resp);
}

function fmtMnemons(entries: MnemonSummary[]): string {
  const lines = entries.map((e) => `• ${e.title} [${e.type}]  [id: ${e.entryId}]`);
  return `${entries.length} entry(ies):\n${lines.join("\n")}`;
}

function fmtSearchHits(resp: MnemonSearchResponse): string {
  const lines = resp.results.map((hit) => {
    const head = `• ${hit.title} [${hit.type}] — matched ${hit.matchedIn.join(", ")}  [id: ${hit.entryId}]`;
    const snippets = hit.snippets.map(
      (s) => `    ↳ ${s.blockId ? `[block: ${s.blockId}] ` : ""}${s.text}`
    );
    return [head, ...snippets].join("\n");
  });
  const more = resp.hasMore
    ? "\nMore matches exist — narrow the query or raise the limit."
    : "";
  return `${resp.results.length} result(s):\n${lines.join("\n")}${more}`;
}

export function createServer(): McpServer {
  const server = new McpServer(
    { name: "argo-mcp", version: VERSION },
    {
      instructions:
        "ID handling: every list_* tool includes an `[id: …]` suffix on each entry " +
        "in its text response (and the same IDs in structuredContent.idMap). You MUST " +
        "use those IDs verbatim when calling any tool that takes a guildId, campaignId, " +
        "entryId, relationshipId, userId, or sessionId — do not ask the user for an ID " +
        "you can resolve from a list_* call. " +
        "Display policy: in your prose to the user, refer to resources by name/title " +
        "(campaignName, guild name, mnemon title) rather than printing the raw ID. " +
        "Only show an ID if the user explicitly asks for it. " +
        "Ambiguity: if two resources share the same name, distinguish by campaign, " +
        "type, date, or description — never by showing raw IDs.",
    }
  );

  // Helpers used by the per-type mnemon create/update tool registrations below.
  // Defined inside createServer so they close over `server` and stay tidy at the
  // call sites (just name + description + schema + fn).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function registerCreateMnemonsTool<S extends z.ZodObject<any>>(
    name: string,
    title: string,
    description: string,
    schema: S,
    fn: (input: z.infer<S>) => Promise<MnemonBulkResponse>
  ): void {
    server.registerTool(
      name,
      {
        description,
        inputSchema: schema.shape,
        outputSchema: mnemonBulkResponseOutputSchema,
        ...named(title, WRITE_SAFE),
        _meta: WRITE_META,
      },
      (input: z.infer<S>) =>
        runTool(
          () => fn(input),
          (resp: MnemonBulkResponse) => fmtBulkResponse(resp, "Create")
        )
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function registerUpdateMnemonsTool<S extends z.ZodObject<any>>(
    name: string,
    title: string,
    description: string,
    schema: S,
    fn: (input: z.infer<S>) => Promise<MnemonBulkResponse>
  ): void {
    server.registerTool(
      name,
      {
        description,
        inputSchema: schema.shape,
        outputSchema: mnemonBulkResponseOutputSchema,
        ...named(title, WRITE_IDEMPOTENT),
        _meta: WRITE_META,
      },
      (input: z.infer<S>) =>
        runTool(
          () => fn(input),
          (resp: MnemonBulkResponse) => fmtBulkResponse(resp, "Update")
        )
    );
  }

  // -------------------------------------------------------------------------
  // Campaign — read
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_campaigns",
    {
      description:
        "List all Argo campaigns the current grant token has access to, including the access level " +
        "(\"read\" or \"read+write\") for each. Call this first when the user has not provided a " +
        "campaign ID. Each entry includes both `campaignName` and `id` (shown inline as `[id: …]` " +
        "and also in structuredContent.idMap). Use the `id` verbatim for any subsequent tool call " +
        "that takes a `campaignId`. In prose to the user, refer to campaigns by `campaignName`; " +
        "do not print the raw `id` unless asked.",
      inputSchema: listCampaignsInputSchema.shape,
      outputSchema: campaignListOutputSchema,
      ...named("List campaigns", READ_ONLY),
      _meta: READ_META,
    },
    () =>
      runTool(
        () => listCampaigns(),
        (campaigns: CampaignSummary[]) => withStructuredContent(
          campaigns.length === 0
            ? "No campaigns found in the current grant. The token may not cover any campaigns."
            : fmtCampaigns(campaigns),
          {
            campaigns,
            idMap: buildIdMap(campaigns.map((c) => [c.campaignName, c.id])),
          }
        )
      )
  );

  server.registerTool(
    "get_campaign",
    {
      description:
        "Retrieve details of an Argo campaign (name, description, rule system, co-GMs).",
      inputSchema: getCampaignInputSchema.shape,
      outputSchema: campaignOutputSchema,
      ...named("Get campaign", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => getCampaign(input),
        (campaign) => withStructuredContent(json(campaign), campaign)
      )
  );

  // -------------------------------------------------------------------------
  // Campaign — create (campaign.create scope)
  // -------------------------------------------------------------------------

  server.registerTool(
    "create_campaign",
    {
      description:
        "Create a new Argo campaign. The current user becomes GM and the calling token gains " +
        "read+write access to the new campaign immediately (no re-consent needed). " +
        "Requires the campaign.create OAuth scope, granted at consent time.",
      inputSchema: createCampaignInputSchema.shape,
      outputSchema: campaignSummaryOutputSchema,
      ...named("Create campaign", WRITE_SAFE),
      _meta: CREATE_META,
    },
    (input) =>
      runTool(
        () => createCampaign(input),
        (campaign) => withStructuredContent(
          `Created campaign: "${campaign.campaignName}".\n\n${json(campaign)}`,
          campaign
        )
      )
  );

  // -------------------------------------------------------------------------
  // Campaign — update (campaign.write)
  // -------------------------------------------------------------------------

  server.registerTool(
    "update_campaign",
    {
      description:
        "Update a campaign's display name and/or description. Both fields optional — only " +
        "supplied fields are changed; pass an empty string to clear the description. " +
        "GMs and co-GMs can call this; rule-system swaps remain WebApp-only.",
      inputSchema: updateCampaignInputSchema.shape,
      outputSchema: campaignOutputSchema,
      ...named("Update campaign", WRITE_IDEMPOTENT),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => updateCampaign(input),
        (campaign) => withStructuredContent(
          `Updated campaign "${campaign.campaignName}".\n\n${json(campaign)}`,
          campaign
        )
      )
  );

  // -------------------------------------------------------------------------
  // Co-GM management
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_co_gms",
    {
      description: "List the assistant GMs (co-GMs) of a campaign.",
      inputSchema: listCoGmsInputSchema.shape,
      outputSchema: coGmListOutputSchema,
      ...named("List co-GMs", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => listCoGms(input),
        (cogms: CoGm[]) => withStructuredContent(
          cogms.length === 0 ? "No co-GMs on this campaign." : json(cogms),
          { items: cogms }
        )
      )
  );

  server.registerTool(
    "add_co_gm",
    {
      description:
        "Send a user an assistant GM (co-GM) offer for a campaign. This does NOT add them " +
        "immediately: the target must accept the offer before they become an assistant GM. " +
        "Owner-only — the calling user must be the campaign's primary GM. Maximum 5 co-GMs " +
        "per campaign.",
      inputSchema: addCoGmInputSchema.shape,
      outputSchema: campaignOutputSchema,
      ...named("Add co-GM", WRITE_SAFE),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => addCoGm(input),
        (campaign: Campaign) => withStructuredContent(
          `Co-GM offer sent — the user becomes an assistant GM once they accept. ` +
            `Current co-GMs: ${json(campaign.coGameMasterIds ?? [])}`,
          campaign
        )
      )
  );

  server.registerTool(
    "remove_co_gm",
    {
      description:
        "Remove a co-GM from a campaign. Owner-only or self-removal.",
      inputSchema: removeCoGmInputSchema.shape,
      outputSchema: removeCoGmOutputSchema,
      ...named("Remove co-GM", WRITE_DESTRUCTIVE),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => removeCoGm(input),
        () => withStructuredContent("Removed co-GM.", {
          success: true as const,
          campaignId: input.campaignId,
          userId: input.userId,
        })
      )
  );

  // -------------------------------------------------------------------------
  // Mnemon — read
  // -------------------------------------------------------------------------

  server.registerTool(
    "describe_mnemon_types",
    {
      description:
        "Returns a catalog of all mnemon types, their type-specific fields, and the " +
        "full valid relationship matrix (sourceType → label → targetType). " +
        "Call this before create_mnemon or create_mnemon_relationship when you are " +
        "unsure which type or label to use. A person is an NPC and a faction is a Faction; " +
        "Player and PlayerParty are made only by the server and cannot be created.",
      inputSchema: describeMnemonTypesInputSchema.shape,
      outputSchema: describeMnemonTypesOutputSchema,
      ...named("Describe mnemon types", READ_ONLY),
      _meta: NO_META,
    },
    () =>
      runTool(
        () => Promise.resolve(describeMnemonTypes()),
        (catalog) => withStructuredContent(json(catalog), catalog)
      )
  );

  server.registerTool(
    "list_mnemons",
    {
      description:
        "List mnemon (lore/memory) entries for an Argo campaign. " +
        "Optional filters: `title` (case-insensitive substring on entry title only) and " +
        "`type` (e.g. NPC, Location, Quest). To find entries by what they CONTAIN, use " +
        "search_mnemons instead. Returns up to `limit` entries (default 100); " +
        "when `hasMore` is true, call again with `offset` = the returned `nextOffset` to " +
        "fetch the next page. " +
        "Each entry includes both `title` and `entryId` (shown inline as `[id: …]` and in " +
        "structuredContent.idMap). Use the `entryId` verbatim for any tool that takes one; " +
        "refer to entries by `title` in prose to the user.",
      inputSchema: listMnemonsInputSchema.shape,
      outputSchema: mnemonListOutputSchema,
      ...named("List mnemons", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => listMnemons(input),
        (page: MnemonListPage) => withStructuredContent(
          page.entries.length === 0
            ? "No mnemon entries found."
            : fmtMnemons(page.entries) +
              (page.hasMore
                ? `\nMore entries available — call list_mnemons again with offset=${page.nextOffset}.`
                : ""),
          {
            entries: page.entries,
            idMap: buildIdMap(page.entries.map((e) => [`${e.title}|${e.type}`, e.entryId])),
            hasMore: page.hasMore,
            ...(page.nextOffset !== undefined ? { nextOffset: page.nextOffset } : {}),
          }
        )
      )
  );

  server.registerTool(
    "search_mnemons",
    {
      description:
        "Full-text search across mnemon titles, tags, and body content (case-insensitive " +
        "substring). Prefer this over list_mnemons when looking for entries by what they " +
        "contain — e.g. \"what do we know about the Red Oracle?\". Each hit reports which " +
        "fields matched (title/tags/content) and up to 3 body snippets; a snippet's blockId " +
        "is the same block id get_mnemon returns, so you can target the matched block " +
        "directly in update_mnemons_content. Only content visible to the current user is " +
        "searched. Returns at most `limit` hits (default 20, max 50) plus `hasMore`.",
      inputSchema: searchMnemonsInputSchema.shape,
      outputSchema: mnemonSearchOutputSchema,
      ...named("Search mnemons", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => searchMnemons(input),
        (resp: MnemonSearchResponse) => withStructuredContent(
          resp.results.length === 0
            ? `No mnemons match ${JSON.stringify(input.query)}.`
            : fmtSearchHits(resp),
          {
            results: resp.results,
            idMap: buildIdMap(resp.results.map((h) => [`${h.title}|${h.type}`, h.entryId])),
            hasMore: resp.hasMore,
          }
        )
      )
  );

  server.registerTool(
    "get_mnemon",
    {
      description:
        "Get the full details of a specific mnemon entry (title, blocks, type properties). " +
        "For a quest, `quest` holds its status, kind, playersCanTick, objectives and reward chips (with their ids), " +
        "progress and reward totals, as the current user may see them — read objectives and rewards there, not from blocks.",
      inputSchema: getMnemonInputSchema.shape,
      outputSchema: mnemonEntryOutputSchema,
      ...named("Get mnemon", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => getMnemon(input),
        (entry) => withStructuredContent(json(entry), entry)
      )
  );

  server.registerTool(
    "list_mnemon_relationships",
    {
      description:
        "List the relationships of a mnemon entry, split into outgoing edges, incoming edges, " +
        "and a flat list of linked entries (entryId/title/type/relationshipTypes). " +
        "Use this to find members of a faction, allies/enemies of an NPC, etc.",
      inputSchema: listMnemonRelationshipsInputSchema.shape,
      outputSchema: relationshipsResponseOutputSchema,
      ...named("List mnemon relationships", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => listMnemonRelationships(input),
        (resp: RelationshipsResponse) => withStructuredContent(json(resp), resp)
      )
  );

  // -------------------------------------------------------------------------
  // Mnemon — write
  // -------------------------------------------------------------------------

  // Per-type create tools. Each takes items[] (1-50). Use the per-type tool —
  // the schemas only expose fields that apply to that type. For mixed-type
  // seeding, call multiple of these tools in one turn. Each item's `markdown`
  // is the body content — see describe_mnemon_types.markdownFormat.
  registerCreateMnemonsTool(
    "create_npc_mnemons",
    "Create NPC mnemons",
    "Create NPC mnemons (individual people). role is an optional free-text role or occupation. Use affiliationEntryIds to name the factions each NPC belongs to; the server projects them into MEMBER relationships. For a faction, guild or cult use create_faction_mnemons. Players may not call this — GM/co-GM only.",
    createNpcMnemonsInputSchema,
    createNpcMnemons
  );
  registerCreateMnemonsTool(
    "create_faction_mnemons",
    "Create faction mnemons",
    "Create Faction mnemons (factions, guilds, cults, companies). Use memberNpcEntryIds to name each faction's NPC members; the server projects them into MEMBER relationships. Players may not call this — GM/co-GM only.",
    createFactionMnemonsInputSchema,
    createFactionMnemons
  );
  registerCreateMnemonsTool(
    "create_location_mnemons",
    "Create location mnemons",
    "Create Location mnemons (places — cities, dungeons, taverns). Use create_mnemon_relationship with PARENT_OF to nest larger places under one another after creation. Players may not call this — GM/co-GM only.",
    createLocationMnemonsInputSchema,
    createLocationMnemons
  );
  registerCreateMnemonsTool(
    "create_quest_mnemons",
    "Create quest mnemons",
    "Create Quest mnemons: a header (status, kind, playersCanTick, hook, and giverId / locationId / parentQuestId links) " +
      "and a body of objectives (with sub-objectives), reward chips, a Markdown background and GM-only gmNotes. " +
      "The server builds the quest the Argo app shows from these. Do not write objectives or rewards as Markdown; " +
      "markdown alone becomes the Background. The retired quest board fields (steps, reward rows, issuer*, questStatus) " +
      "are for quests the migration has not converted — see describe_mnemon_types.questBody. Players may not call this — GM/co-GM only.",
    createQuestMnemonsInputSchema,
    createQuestMnemons
  );
  registerCreateMnemonsTool(
    "create_lore_mnemons",
    "Create lore mnemons",
    "Create Lore mnemons (world background, factions' beliefs, history). Players may not call this — GM/co-GM only.",
    createLoreMnemonsInputSchema,
    createLoreMnemons
  );
  registerCreateMnemonsTool(
    "create_archive_mnemons",
    "Create archive mnemons",
    "Create Archive mnemons (archived lore that is no longer current). Players may not call this — GM/co-GM only.",
    createArchiveMnemonsInputSchema,
    createArchiveMnemons
  );
  registerCreateMnemonsTool(
    "create_journal_mnemons",
    "Create journal mnemons",
    "Create Journal mnemons (log of in-world events). Players may not call this — GM/co-GM only.",
    createJournalMnemonsInputSchema,
    createJournalMnemons
  );
  registerCreateMnemonsTool(
    "create_session_summary_mnemons",
    "Create session summary mnemons",
    "Create SessionSummary mnemons (the memory of one played session): the story as the Markdown body, " +
      "plus a short recap shown as \"Previously on\". Players may not call this — GM/co-GM only.",
    createSessionSummaryMnemonsInputSchema,
    createSessionSummaryMnemons
  );
  // No create tool for Player or PlayerParty: the server's party roster sync
  // makes them, and the WebAPI rejects any other create with a 400.
  registerCreateMnemonsTool(
    "create_custom_mnemons",
    "Create custom mnemons",
    "Create custom-typed mnemons (any free-form entry that doesn't fit the other types). Players may not call this — GM/co-GM only.",
    createCustomMnemonsInputSchema,
    createCustomMnemons
  );

  // Per-type update tools — typed/meta fields ONLY (title, visibility, tags,
  // type-specific fields). Block-level edits go through update_mnemons_content.
  // All fields except entryId are optional; unset fields are preserved.
  // Each route updates only its own type: an entry of another type fails its
  // item, so a faction goes through update_faction_mnemons, not the NPC tool.
  registerUpdateMnemonsTool(
    "update_npc_mnemons",
    "Update NPC mnemons",
    "Update typed/meta fields of NPC mnemons (visibility, tags, role, faction membership, etc.). An entry that is not an NPC fails its item; use update_faction_mnemons for a faction. Does NOT modify content blocks — use update_mnemons_content for that. Set visibility=PUBLIC on multiple NPCs in a single call by listing them in items[].",
    updateNpcMnemonsInputSchema,
    updateNpcMnemons
  );
  registerUpdateMnemonsTool(
    "update_faction_mnemons",
    "Update faction mnemons",
    "Update typed/meta fields of Faction mnemons (visibility, tags, members). An entry that is not a Faction fails its item. Does NOT modify content blocks — use update_mnemons_content for that.",
    updateFactionMnemonsInputSchema,
    updateFactionMnemons
  );
  registerUpdateMnemonsTool(
    "update_location_mnemons",
    "Update location mnemons",
    "Update typed/meta fields of Location mnemons.",
    updateLocationMnemonsInputSchema,
    updateLocationMnemons
  );
  registerUpdateMnemonsTool(
    "update_quest_mnemons",
    "Update quest mnemons",
    "Update Quest mnemons. A field left out is left as it is: status, kind, playersCanTick, hook, the giverId / locationId / " +
      "parentQuestId links (an empty string removes one), and objectives, rewards, background or gmNotes, each of which " +
      "replaces its part of the quest and keeps the rest. Name existing objectives and chips by the ids get_mnemon's `quest` " +
      "returns so they keep what the GM wrote under them. To tick one objective, use set_quest_objective_state.",
    updateQuestMnemonsInputSchema,
    updateQuestMnemons
  );
  registerUpdateMnemonsTool(
    "update_lore_mnemons",
    "Update lore mnemons",
    "Update typed/meta fields of Lore mnemons.",
    updateLoreMnemonsInputSchema,
    updateLoreMnemons
  );
  registerUpdateMnemonsTool(
    "update_archive_mnemons",
    "Update archive mnemons",
    "Update typed/meta fields of Archive mnemons.",
    updateArchiveMnemonsInputSchema,
    updateArchiveMnemons
  );
  registerUpdateMnemonsTool(
    "update_journal_mnemons",
    "Update journal mnemons",
    "Update typed/meta fields of Journal mnemons.",
    updateJournalMnemonsInputSchema,
    updateJournalMnemons
  );
  registerUpdateMnemonsTool(
    "update_session_summary_mnemons",
    "Update session summary mnemons",
    "Update the recap, date, number and meta fields of SessionSummary mnemons. To change the story, use update_mnemons_content.",
    updateSessionSummaryMnemonsInputSchema,
    updateSessionSummaryMnemons
  );
  registerUpdateMnemonsTool(
    "update_player_mnemons",
    "Update player mnemons",
    "Update typed/meta fields of Player mnemons — one per character in a party. Player mnemons cannot be created: the server makes one for each character that joins a party. Who may edit an entry is decided by its own permissions.",
    updatePlayerMnemonsInputSchema,
    updatePlayerMnemons
  );
  registerUpdateMnemonsTool(
    "update_party_mnemons",
    "Update party mnemons",
    "Update typed/meta fields of PlayerParty mnemons — one per party in the campaign. PlayerParty mnemons cannot be created: the server makes one for each party. Who may edit an entry is decided by its own permissions.",
    updatePartyMnemonsInputSchema,
    updatePartyMnemons
  );
  registerUpdateMnemonsTool(
    "update_custom_mnemons",
    "Update custom mnemons",
    "Update typed/meta fields of Custom-typed mnemons.",
    updateCustomMnemonsInputSchema,
    updateCustomMnemons
  );

  // Ticks one objective by id, so an agent never rewrites a quest's objective
  // list (and races the GM's edits) just to mark progress.
  server.registerTool(
    "set_quest_objective_state",
    {
      description:
        "Tick, fail or reopen one objective of a quest by its id (get_mnemon's quest.objectives[].id), at any depth, " +
        "without rewriting the quest. A GM sets any state. A player may only tick an objective they can see done, or " +
        "undo that, and only while the quest's playersCanTick is on. Returns the quest as get_mnemon shows it, its " +
        "progress recounted.",
      inputSchema: setQuestObjectiveStateInputSchema.shape,
      outputSchema: mnemonEntryOutputSchema,
      ...named("Set quest objective state", WRITE_IDEMPOTENT),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => setQuestObjectiveState(input),
        (entry: MnemonEntry) => {
          const progress = entry.quest?.progress;
          const line = progress ? ` ${progress.done} of ${progress.total} required objectives done.` : "";
          return withStructuredContent(`Objective set to ${input.state}.${line}\n\n${json(entry)}`, entry);
        }
      )
  );

  // Content-edit tool — block-level append/insertAfter/replace/remove ops,
  // shared across all mnemon types. Block ids come from get_mnemon. Atomic
  // per entry; multiple entries in one call run independently.
  server.registerTool(
    "update_mnemons_content",
    {
      description:
        "Edit the body content of one or more mnemon entries. Each item carries an entryId and an ordered list of ops (append, insertAfter, replace, remove) applied atomically per entry. " +
        "Op content is authored as Markdown (headings, lists, quotes, code fences, bold/italic, links) — do NOT send HTML. " +
        "Mentions: @[label](mnemon:<entryId>). Images: ![caption](asset:<assetId>@<campaignId>) — upload it first with upload_campaign_asset; inline base64 / data: URLs are not accepted. " +
        "Node addressing: get body-node ids from get_mnemon, then target them in replace/remove/insertAfter. A single op's Markdown may produce several nodes; new nodes get fresh server-generated ids (replace keeps the original id on the first new node). " +
        "On a bad op (missing blockId, unknown op, etc.) the whole entry's batch is rejected with the failedOpIndex; no partial mutation per entry. See describe_mnemon_types.blockOps for the full vocabulary.",
      inputSchema: updateMnemonsContentInputSchema.shape,
      outputSchema: mnemonBulkResponseOutputSchema,
      ...named("Update mnemon content", WRITE_SAFE),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => updateMnemonsContent(input),
        (resp: MnemonBulkResponse) => fmtBulkResponse(resp, "Content update")
      )
  );

  // Asset upload — the only way to get a picture into a campaign so a mnemon
  // body can embed it. openWorldHint: it downloads from a caller-given URL.
  server.registerTool(
    "upload_campaign_asset",
    {
      description:
        "Upload an image (PNG, JPEG, WebP or GIF, at most 10 MB) to a campaign's asset library, from a public https URL " +
        "(the server downloads it) or as base64 for a small local file. Returns the assetId and a ready Markdown snippet " +
        "![caption](asset:<assetId>@<campaignId>) to put in a mnemon body with update_mnemons_content (or the markdown of a create_* tool). " +
        "Link the image file itself, not a page about it. Upload each image once and reuse its assetId wherever it appears.",
      inputSchema: uploadCampaignAssetInputSchema.shape,
      outputSchema: uploadCampaignAssetOutputSchema,
      ...named("Upload campaign image", { ...WRITE_SAFE, openWorldHint: true }),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => uploadCampaignAsset(input),
        (asset: UploadCampaignAssetResult) =>
          withStructuredContent(
            `Uploaded ${asset.filename} (${asset.contentType}, ${asset.sizeBytes} bytes). Embed it with: ${asset.markdown}`,
            asset
          )
      )
  );

  server.registerTool(
    "create_mnemon_relationship",
    {
      description:
        "Create a relationship between two mnemon entries. The label decides everything: " +
        "its kind (containment or association) and how it reads (one_way or mutual) belong " +
        "to the word itself — never send a per-edge override. " +
        "All 16 labels: MEMBER (NPC ∈ Faction, mutual), ALLY (mutual), " +
        "ENEMY (one-way), RIVAL (one-way), " +
        "PARENT_OF (Location hierarchy — sourceEntryId is the outer/larger place, " +
        "e.g. Region → City → District → Tavern), " +
        "CONTAINS (Location → NPC present there), LOCATED_IN (NPC → Location; inverse of CONTAINS), " +
        "HAS_SUBQUEST (Quest → subquest Quest), QUEST_GIVER (Quest → the NPC who gives it), " +
        "QUEST_LOCATION (Quest → the Location where it is given or set), QUEST_RELATED_NPC (Quest → NPC), " +
        "QUEST_RELATED_LOCATION (Quest → Location), " +
        "SESSION_ATTENDEE_CHARACTER (SessionSummary → a character's Player), " +
        "SESSION_ATTENDEE_NPC (SessionSummary → NPC), " +
        "SESSION_FEATURED_QUEST (SessionSummary → Quest), " +
        "SESSION_FEATURED_LOCATION (SessionSummary → Location). " +
        "sourceEntryId is the 'from' side; targetEntryId is the 'to' side — which end is which matters. " +
        "Call describe_mnemon_types for the full valid (sourceType, label, targetType) matrix. " +
        "For faction membership prefer memberNpcEntryIds on the faction or affiliationEntryIds on the NPC; " +
        "for a quest's giver, location and parent prefer giverId / locationId / parentQuestId on the quest, " +
        "which keep each to one link. " +
        "Session-summary links have no array equivalent — the SESSION_* labels are the only way to set them.",
      inputSchema: createMnemonRelationshipInputSchema.shape,
      outputSchema: relationshipOutputSchema,
      ...named("Create mnemon relationship", WRITE_SAFE),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => createMnemonRelationship(input),
        (rel: Relationship) => withStructuredContent(`Created ${rel.label} relationship.`, rel)
      )
  );

  server.registerTool(
    "delete_mnemon_relationship",
    {
      description: "Delete a relationship by id.",
      inputSchema: deleteMnemonRelationshipInputSchema.shape,
      outputSchema: deleteRelationshipOutputSchema,
      ...named("Delete mnemon relationship", WRITE_DESTRUCTIVE),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => deleteMnemonRelationship(input),
        () => withStructuredContent("Deleted relationship.", {
          success: true as const,
          campaignId: input.campaignId,
          relationshipId: input.relationshipId,
        })
      )
  );

  server.registerTool(
    "delete_mnemon",
    {
      description:
        "Permanently delete a mnemon entry and every relationship that touches it. " +
        "GM-only on the backend. This cannot be undone — confirm with the user before " +
        "calling. entryId accepts a hex id or an exact title.",
      inputSchema: deleteMnemonInputSchema.shape,
      outputSchema: deleteMnemonOutputSchema,
      ...named("Delete mnemon", WRITE_DESTRUCTIVE),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => deleteMnemon(input),
        (hexId: string) => withStructuredContent("Deleted mnemon entry.", {
          success: true as const,
          campaignId: input.campaignId,
          entryId: hexId,
        })
      )
  );

  // -------------------------------------------------------------------------
  // Calendar
  // -------------------------------------------------------------------------

  server.registerTool(
    "create_session",
    {
      description:
        "Schedule a campaign session. Provide an ISO-8601 startAt; endAt is optional. " +
        "Useful for laying out planned arcs or recurring play nights.",
      inputSchema: createSessionInputSchema.shape,
      outputSchema: campaignSessionOutputSchema,
      ...named("Schedule session", WRITE_SAFE),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => createSession(input),
        (s: CampaignSession) => withStructuredContent(`Scheduled "${s.title}" @ ${s.startAt}.`, s)
      )
  );

  server.registerTool(
    "list_sessions",
    {
      description:
        "List campaign sessions for a given month (defaults to the current month).",
      inputSchema: listSessionsInputSchema.shape,
      outputSchema: sessionListOutputSchema,
      ...named("List sessions", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => listSessions(input),
        (sessions: CampaignSession[]) => withStructuredContent(
          sessions.length === 0 ? "No sessions scheduled in this window." : json(sessions),
          { items: sessions }
        )
      )
  );

  server.registerTool(
    "get_session",
    {
      description: "Get details of a single campaign session.",
      inputSchema: getSessionInputSchema.shape,
      outputSchema: campaignSessionOutputSchema,
      ...named("Get session", READ_ONLY),
      _meta: READ_META,
    },
    (input) =>
      runTool(
        () => getSession(input),
        (s: CampaignSession) => withStructuredContent(json(s), s)
      )
  );

  server.registerTool(
    "update_session",
    {
      description:
        "Reschedule a campaign session or edit its title/description. All fields optional. " +
        "Owner-only on the backend.",
      inputSchema: updateSessionInputSchema.shape,
      outputSchema: campaignSessionOutputSchema,
      ...named("Update session", WRITE_IDEMPOTENT),
      _meta: WRITE_META,
    },
    (input) =>
      runTool(
        () => updateSession(input),
        (s: CampaignSession) => withStructuredContent(`Updated session "${s.title}".`, s)
      )
  );

  // -------------------------------------------------------------------------
  // Guild — read (guild.read)
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_guilds",
    {
      description:
        "List the guilds the current user belongs to, with role (Owner/Admin/Member), " +
        "member count, and campaign count. Requires the guild.read scope. " +
        "Each entry includes both `name` and `guildId` (shown inline as `[id: …]` and in " +
        "structuredContent.idMap). Use the `guildId` verbatim for any tool that takes one; " +
        "refer to guilds by `name` in prose to the user.",
      inputSchema: listGuildsInputSchema.shape,
      outputSchema: guildListOutputSchema,
      ...named("List guilds", READ_ONLY),
      _meta: GUILD_READ_META,
    },
    () =>
      runTool(
        () => listGuilds(),
        (guilds) => withStructuredContent(
          guilds.length === 0
            ? "You are not a member of any guilds."
            : fmtGuilds(guilds),
          {
            guilds,
            idMap: buildIdMap(guilds.map((g) => [g.name, g.guildId])),
          }
        )
      )
  );

  server.registerTool(
    "get_guild",
    {
      description: "Retrieve full details of a guild (members, campaigns, calendar metadata).",
      inputSchema: getGuildInputSchema.shape,
      outputSchema: guildDetailOutputSchema,
      ...named("Get guild", READ_ONLY),
      _meta: GUILD_READ_META,
    },
    (input) =>
      runTool(
        () => getGuild(input),
        (guild) => withStructuredContent(json(guild), guild)
      )
  );

  server.registerTool(
    "list_guild_members",
    {
      description: "List the members of a guild (id, role, status, invitedAt, joinedAt).",
      inputSchema: listGuildMembersInputSchema.shape,
      outputSchema: guildMemberListOutputSchema,
      ...named("List guild members", READ_ONLY),
      _meta: GUILD_READ_META,
    },
    (input) =>
      runTool(
        () => listGuildMembers(input),
        (members) => withStructuredContent(
          members.length === 0 ? "Guild has no members." : json(members),
          { items: members }
        )
      )
  );

  // -------------------------------------------------------------------------
  // Guild — member-level write (guild.write)
  // -------------------------------------------------------------------------

  server.registerTool(
    "add_campaign_to_guild",
    {
      description:
        "Add a campaign to a guild. Any active member of the guild can do this; " +
        "the calling user must be the campaign's GM (enforced server-side).",
      inputSchema: addCampaignToGuildInputSchema.shape,
      outputSchema: guildMutationOutputSchema.extend({
        campaignId: z.string(),
      }),
      ...named("Add campaign to guild", WRITE_SAFE),
      _meta: GUILD_WRITE_META,
    },
    (input) =>
      runTool(
        () => addCampaignToGuild(input),
        () => withStructuredContent("Added campaign to guild.", {
          success: true as const,
          guildId: input.guildId,
          campaignId: input.campaignId,
        })
      )
  );

  // -------------------------------------------------------------------------
  // Guild — admin (guild.admin)
  // -------------------------------------------------------------------------

  server.registerTool(
    "invite_guild_member",
    {
      description: "Invite a user to join the guild. Owner/Admin only.",
      inputSchema: inviteGuildMemberInputSchema.shape,
      outputSchema: guildMemberMutationOutputSchema,
      ...named("Invite guild member", WRITE_SAFE),
      _meta: GUILD_ADMIN_META,
    },
    (input) =>
      runTool(
        () => inviteGuildMember(input),
        () => withStructuredContent("Invited user to guild.", {
          success: true as const,
          guildId: input.guildId,
          userId: input.userId,
        })
      )
  );

  server.registerTool(
    "remove_guild_member",
    {
      description: "Remove a member from the guild. Owner/Admin only.",
      inputSchema: removeGuildMemberInputSchema.shape,
      outputSchema: guildMemberMutationOutputSchema,
      ...named("Remove guild member", WRITE_DESTRUCTIVE),
      _meta: GUILD_ADMIN_META,
    },
    (input) =>
      runTool(
        () => removeGuildMember(input),
        () => withStructuredContent("Removed member from guild.", {
          success: true as const,
          guildId: input.guildId,
          userId: input.userId,
        })
      )
  );

  server.registerTool(
    "set_guild_member_role",
    {
      description:
        "Change a guild member's role to Owner, Admin, or Member. Owner/Admin only. " +
        "Note that promoting another user to Owner transfers the guild — confirm with the user first.",
      inputSchema: setGuildMemberRoleInputSchema.shape,
      outputSchema: guildRoleMutationOutputSchema,
      ...named("Set guild member role", WRITE_IDEMPOTENT),
      _meta: GUILD_ADMIN_META,
    },
    (input) =>
      runTool(
        () => setGuildMemberRole(input),
        () => withStructuredContent(`Set role to ${input.role}.`, {
          success: true as const,
          guildId: input.guildId,
          userId: input.userId,
          role: input.role,
        })
      )
  );

  server.registerTool(
    "add_guild_calendar_event",
    {
      description:
        "Add a new event to the guild's shared calendar. Owner/Admin only. " +
        "startDateTime / endDateTime are ISO-8601 (e.g. 2026-06-12T19:00:00).",
      inputSchema: addGuildCalendarEventInputSchema.shape,
      outputSchema: createdEventResponseOutputSchema,
      ...named("Add guild calendar event", WRITE_SAFE),
      _meta: GUILD_ADMIN_META,
    },
    (input) =>
      runTool(
        () => addGuildCalendarEvent(input),
        (resp) => withStructuredContent("Created calendar event.", resp)
      )
  );

  // -------------------------------------------------------------------------
  // Friends (friends.read / friends.write)
  // -------------------------------------------------------------------------

  server.registerTool(
    "list_friends",
    {
      description: "List the current user's accepted friends.",
      inputSchema: listFriendsInputSchema.shape,
      outputSchema: friendListOutputSchema,
      ...named("List friends", READ_ONLY),
      _meta: FRIENDS_READ_META,
    },
    () =>
      runTool(
        () => listFriends(),
        (friends) => withStructuredContent(
          friends.length === 0 ? "You have no friends yet." : json(friends),
          { items: friends }
        )
      )
  );

  server.registerTool(
    "list_sent_friend_requests",
    {
      description: "List outgoing friend requests that are still pending.",
      inputSchema: listSentFriendRequestsInputSchema.shape,
      outputSchema: friendRequestListOutputSchema,
      ...named("List sent friend requests", READ_ONLY),
      _meta: FRIENDS_READ_META,
    },
    () =>
      runTool(
        () => listSentFriendRequests(),
        (reqs) => withStructuredContent(
          reqs.length === 0 ? "No pending sent requests." : json(reqs),
          { items: reqs }
        )
      )
  );

  server.registerTool(
    "list_received_friend_requests",
    {
      description: "List incoming friend requests awaiting your response.",
      inputSchema: listReceivedFriendRequestsInputSchema.shape,
      outputSchema: friendRequestListOutputSchema,
      ...named("List received friend requests", READ_ONLY),
      _meta: FRIENDS_READ_META,
    },
    () =>
      runTool(
        () => listReceivedFriendRequests(),
        (reqs) => withStructuredContent(
          reqs.length === 0 ? "No pending received requests." : json(reqs),
          { items: reqs }
        )
      )
  );

  server.registerTool(
    "send_friend_request",
    {
      description: "Send a friend request to another Argo user.",
      inputSchema: sendFriendRequestInputSchema.shape,
      outputSchema: friendRequestRecordOutputSchema,
      ...named("Send friend request", WRITE_SAFE),
      _meta: FRIENDS_WRITE_META,
    },
    (input) =>
      runTool(
        () => sendFriendRequest(input),
        (request) => withStructuredContent("Friend request sent.", request)
      )
  );

  server.registerTool(
    "accept_friend_request",
    {
      description: "Accept an incoming friend request from the given user.",
      inputSchema: acceptFriendRequestInputSchema.shape,
      outputSchema: friendRequestRecordOutputSchema,
      ...named("Accept friend request", WRITE_SAFE),
      _meta: FRIENDS_WRITE_META,
    },
    (input) =>
      runTool(
        () => acceptFriendRequest(input),
        (request) => withStructuredContent("Friend request accepted.", request)
      )
  );

  server.registerTool(
    "reject_friend_request",
    {
      description: "Reject an incoming friend request from the given user.",
      inputSchema: rejectFriendRequestInputSchema.shape,
      outputSchema: friendRequestRecordOutputSchema,
      ...named("Reject friend request", WRITE_DESTRUCTIVE),
      _meta: FRIENDS_WRITE_META,
    },
    (input) =>
      runTool(
        () => rejectFriendRequest(input),
        (request) => withStructuredContent("Friend request rejected.", request)
      )
  );

  server.registerTool(
    "cancel_friend_request",
    {
      description: "Cancel a friend request you previously sent.",
      inputSchema: cancelFriendRequestInputSchema.shape,
      outputSchema: friendRequestRecordOutputSchema,
      ...named("Cancel friend request", WRITE_DESTRUCTIVE),
      _meta: FRIENDS_WRITE_META,
    },
    (input) =>
      runTool(
        () => cancelFriendRequest(input),
        (request) => withStructuredContent("Friend request cancelled.", request)
      )
  );

  // -------------------------------------------------------------------------
  // Invites (invite.write) — DISABLED
  //
  // invite_user_by_email is not registered: it dispatched sign-up email to up
  // to 20 arbitrary addresses with no campaign or guild context, which the
  // Anthropic MCP directory review (2026-08) asked us to remove or gate. The
  // in-platform paths (invite_guild_member, the friend-request tools) cover the
  // same intent without outbound mail to strangers and remain registered.
  //
  // To re-enable, the tool must first (a) restrict recipients to an existing
  // campaign or guild the caller belongs to and (b) require an explicit user
  // confirmation server-side before dispatch, both reflected in the schema and
  // description. Un-comment the import, INVITE_WRITE_META, and the block below,
  // plus the invite.write scope in src/discovery.ts and src/http.ts.
  //
  // server.registerTool(
  //   "invite_user_by_email",
  //   {
  //     description:
  //       "Send Argo email invitations to up to 20 addresses on behalf of the current user. " +
  //       "Recipients receive a sign-up link. No campaign or guild context is required.",
  //     inputSchema: inviteUserByEmailInputSchema.shape,
  //     outputSchema: sendInvitesResponseOutputSchema,
  //     annotations: {
  //       readOnlyHint: false,
  //       destructiveHint: true,
  //       openWorldHint: true,
  //     },
  //     _meta: INVITE_WRITE_META,
  //   },
  //   (input) =>
  //     runTool(
  //       () => inviteUserByEmail(input),
  //       (resp) => withStructuredContent(`Invite results:\n${json(resp.results)}`, resp)
  //     )
  // );

  // -------------------------------------------------------------------------
  // Forum — read (forum.read)
  // -------------------------------------------------------------------------

  server.registerTool(
    "forum_list_categories",
    {
      description:
        "List all Discourse forum categories at community.argo.games. " +
        "Call this first when the user wants to post a bug report or feature request — " +
        "you need the categoryId to create a topic.",
      inputSchema: forumListCategoriesInputSchema.shape,
      outputSchema: forumCategoriesOutputSchema,
      ...named("List forum categories", READ_ONLY),
      _meta: FORUM_READ_META,
    },
    () =>
      runTool(
        () => forumListCategories(),
        (result) => withStructuredContent(json(result), result)
      )
  );

  server.registerTool(
    "forum_list_topics",
    {
      description:
        "List topics in a specific forum category. Provide categorySlug and/or categoryId — " +
        "given only one, the other is resolved from the category list automatically. " +
        "Use forum_list_categories to discover categories.",
      inputSchema: forumListTopicsInputSchema.shape,
      outputSchema: forumTopicListOutputSchema,
      ...named("List forum topics", READ_ONLY),
      _meta: FORUM_READ_META,
    },
    (input) =>
      runTool(
        () => forumListTopics(input),
        (result) => withStructuredContent(json(result), result)
      )
  );

  server.registerTool(
    "forum_get_latest_topics",
    {
      description: "Get the latest active topics across all forum categories.",
      inputSchema: forumGetLatestTopicsInputSchema.shape,
      outputSchema: forumTopicListOutputSchema,
      ...named("Get latest forum topics", READ_ONLY),
      _meta: FORUM_READ_META,
    },
    () =>
      runTool(
        () => forumGetLatestTopics(),
        (result) => withStructuredContent(json(result), result)
      )
  );

  server.registerTool(
    "forum_read_topic",
    {
      description:
        "Read the full content of a forum topic including all posts and replies. " +
        "Post bodies are returned as plain text (HTML markup is stripped).",
      inputSchema: forumReadTopicInputSchema.shape,
      outputSchema: forumTopicDetailOutputSchema,
      ...named("Read forum topic", READ_ONLY),
      _meta: FORUM_READ_META,
    },
    (input) =>
      runTool(
        () => forumReadTopic(input),
        (result) => withStructuredContent(json(result), result)
      )
  );

  server.registerTool(
    "forum_search",
    {
      description:
        "Search forum topics and posts. Supports Discourse search syntax: " +
        "#category-slug to filter by category, @username to filter by author. " +
        "Always search before creating a bug report or feature request to avoid duplicates.",
      inputSchema: forumSearchInputSchema.shape,
      outputSchema: forumSearchOutputSchema,
      ...named("Search forum", READ_ONLY),
      _meta: FORUM_READ_META,
    },
    (input) =>
      runTool(
        () => forumSearch(input),
        (result) => withStructuredContent(json(result), result)
      )
  );

  server.registerTool(
    "forum_get_user_posts",
    {
      description: "List topics created by the current user on the forum.",
      inputSchema: forumGetUserPostsInputSchema.shape,
      outputSchema: forumTopicListOutputSchema,
      ...named("List my forum topics", READ_ONLY),
      _meta: FORUM_READ_META,
    },
    () =>
      runTool(
        () => forumGetUserPosts(),
        (result) => withStructuredContent(json(result), result)
      )
  );

  server.registerTool(
    "forum_get_notifications",
    {
      description: "Get the current user's forum notifications (replies, mentions, likes).",
      inputSchema: forumGetNotificationsInputSchema.shape,
      outputSchema: forumNotificationsOutputSchema,
      ...named("Get forum notifications", READ_ONLY),
      _meta: FORUM_READ_META,
    },
    () =>
      runTool(
        () => forumGetNotifications(),
        (result) => withStructuredContent(json(result), result)
      )
  );

  // -------------------------------------------------------------------------
  // Forum — write (forum.write)
  // -------------------------------------------------------------------------

  server.registerTool(
    "forum_create_topic",
    {
      description:
        "Create a new forum topic (bug report, feature request, or general discussion). " +
        "Always call forum_search first to check for duplicates. " +
        "Call forum_list_categories to get the correct categoryId.",
      inputSchema: forumCreateTopicInputSchema.shape,
      outputSchema: forumPostResponseOutputSchema,
      ...named("Create forum topic", {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      }),
      _meta: FORUM_WRITE_META,
    },
    (input) =>
      runTool(
        () => forumCreateTopic(input),
        (result) => withStructuredContent(`Topic created.\n\n${json(result)}`, result)
      )
  );

  server.registerTool(
    "forum_reply",
    {
      description: "Reply to an existing forum topic.",
      inputSchema: forumReplyInputSchema.shape,
      outputSchema: forumPostResponseOutputSchema,
      ...named("Reply to forum topic", {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: true,
      }),
      _meta: FORUM_WRITE_META,
    },
    (input) =>
      runTool(
        () => forumReply(input),
        (result) => withStructuredContent(`Reply posted.\n\n${json(result)}`, result)
      )
  );

  return server;
}
