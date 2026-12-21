/**
 * Names a session after its first prompt when that prompt loads a skill, so
 * `/resume` shows `skill-name: request` instead of the expanded skill body.
 * Sessions already named via `/name` or `--name` are left alone.
 */
import type { ExtensionAPI, SessionEntry } from "@earendil-works/pi-coding-agent";

const MAX_TITLE_LENGTH = 120;
const SKILL_BLOCK = /<skill name="([^"]+)" location="[^"]*">[\s\S]*?<\/skill>/g;
const WHITESPACE = /\s+/g;

function titleFromPrompt(prompt: string): string | undefined {
	const skills = [...new Set([...prompt.matchAll(SKILL_BLOCK)].map(([, name]) => name))];
	if (skills.length === 0) return undefined;

	const request = prompt.replace(SKILL_BLOCK, " ").replace(WHITESPACE, " ").trim();
	const title = request ? `${skills.join(", ")}: ${request}` : skills.join(", ");
	return title.length > MAX_TITLE_LENGTH ? `${title.slice(0, MAX_TITLE_LENGTH - 1)}…` : title;
}

function hasUserMessage(entries: SessionEntry[]): boolean {
	return entries.some((entry) => entry.type === "message" && entry.message.role === "user");
}

export default function sessionTitleExtension(pi: ExtensionAPI): void {
	pi.on("before_agent_start", (event, ctx) => {
		if (event.messageType !== "user" || pi.getSessionName()) return;
		if (hasUserMessage(ctx.sessionManager.getEntries())) return;

		const title = titleFromPrompt(event.prompt);
		if (title) pi.setSessionName(title);
	});
}
