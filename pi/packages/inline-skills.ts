import { readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { CustomEditor, type ExtensionAPI, stripFrontmatter } from "@earendil-works/pi-coding-agent";
import { type AutocompleteItem, type AutocompleteProvider, fuzzyFilter } from "@earendil-works/pi-tui";

const COMMAND_PREFIX = "skill:";

// Matches `/skill:name` at the start of the prompt or after whitespace. The name
// stops before trailing punctuation so "use /skill:tldr." still resolves `tldr`.
const SKILL_TOKEN = /(?<=^|\s)\/skill:([\w-]+)/g;

/** Returns the mid-prompt `/word` token that ends at the cursor, if any. */
function findSkillToken(lines: string[], cursorLine: number, cursorCol: number): string | undefined {
	const first = lines[0] ?? "";
	if (first.startsWith("/") && !first.startsWith(`/${COMMAND_PREFIX}`)) return undefined;

	const before = (lines[cursorLine] ?? "").slice(0, cursorCol);
	const start = Math.max(before.lastIndexOf(" "), before.lastIndexOf("\t")) + 1;
	const token = before.slice(start);
	if (!token.startsWith("/") || token.slice(1).includes("/")) return undefined;
	if (cursorLine === 0 && before.slice(0, start).trim() === "") return undefined;
	return token;
}

/** Ranks skills like Pi's own menu: bare-name matches first, then `skill:name` matches. */
function matchSkills(skills: SkillInfo[], query: string): SkillInfo[] {
	if (query.startsWith(COMMAND_PREFIX)) {
		return fuzzyFilter(skills, query.slice(COMMAND_PREFIX.length), ({ name }) => name);
	}

	const bare = fuzzyFilter(skills, query, ({ name }) => name);
	const seen = new Set(bare);
	const rest = skills.filter((skill) => !seen.has(skill));
	return [...bare, ...fuzzyFilter(rest, query, ({ name }) => `${COMMAND_PREFIX}${name}`)];
}

/** Lists loaded skills keyed by name. */
function loadedSkills(pi: ExtensionAPI): Map<string, SkillInfo> {
	const skills = new Map<string, SkillInfo>();
	for (const command of pi.getCommands()) {
		if (command.source !== "skill") continue;
		const name = command.name.slice(COMMAND_PREFIX.length);
		skills.set(name, { name, description: command.description, filePath: command.sourceInfo.path });
	}
	return skills;
}

/** Builds the same skill block Pi uses for a leading `/skill:name` command. */
async function renderSkillBlock(skill: SkillInfo): Promise<string> {
	const body = stripFrontmatter(await readFile(skill.filePath, "utf-8")).trim();
	return `<skill name="${skill.name}" location="${skill.filePath}">\nReferences are relative to ${dirname(skill.filePath)}.\n\n${body}\n</skill>`;
}

function createSkillAutocomplete(pi: ExtensionAPI, current: AutocompleteProvider): AutocompleteProvider {
	return {
		triggerCharacters: current.triggerCharacters,

		async getSuggestions(lines, cursorLine, cursorCol, options) {
			const token = findSkillToken(lines, cursorLine, cursorCol);
			if (!token) return current.getSuggestions(lines, cursorLine, cursorCol, options);

			const matches = matchSkills([...loadedSkills(pi).values()], token.slice(1));
			if (matches.length === 0) {
				return options.force ? current.getSuggestions(lines, cursorLine, cursorCol, options) : null;
			}

			const items: AutocompleteItem[] = matches.map(({ name, description }) => ({
				value: `/${COMMAND_PREFIX}${name}`,
				label: `${COMMAND_PREFIX}${name}`,
				...(description && { description }),
			}));
			return { items, prefix: token };
		},

		applyCompletion(lines, cursorLine, cursorCol, item, prefix) {
			if (!prefix.startsWith("/") || !item.value.startsWith(`/${COMMAND_PREFIX}`)) {
				return current.applyCompletion(lines, cursorLine, cursorCol, item, prefix);
			}

			const line = lines[cursorLine] ?? "";
			const start = cursorCol - prefix.length;
			const after = line.slice(cursorCol);
			const inserted = after.startsWith(" ") ? item.value : `${item.value} `;
			const next = [...lines];
			next[cursorLine] = line.slice(0, start) + inserted + after;
			return { lines: next, cursorLine, cursorCol: start + item.value.length + 1 };
		},

		shouldTriggerFileCompletion(lines, cursorLine, cursorCol) {
			if (findSkillToken(lines, cursorLine, cursorCol)) return true;
			return current.shouldTriggerFileCompletion?.(lines, cursorLine, cursorCol) ?? true;
		},
	};
}

/**
 * Opens the autocomplete menu when a mid-prompt `/word` matches a skill.
 * Pi's editor only auto-opens for `/` at the start of a message and rejects `/`
 * as a provider trigger character, so this calls its private trigger. When that
 * method is unavailable, Tab still opens the menu.
 */
function enableAutoOpen<T extends object>(editor: T): T {
	const trigger: unknown = Reflect.get(editor, "tryTriggerAutocomplete");
	if (typeof trigger !== "function" || !isAutocompleteEditor(editor)) return editor;

	const handleInput = editor.handleInput.bind(editor);
	editor.handleInput = (data: string) => {
		const previous = editor.getText();
		handleInput(data);
		if (editor.isShowingAutocomplete() || editor.getText() === previous) return;

		const { line, col } = editor.getCursor();
		if (findSkillToken(editor.getLines(), line, col)) trigger.call(editor);
	};
	return editor;
}

function isAutocompleteEditor(value: object): value is AutocompleteEditor {
	return ["handleInput", "getText", "getLines", "getCursor", "isShowingAutocomplete"].every(
		(method) => typeof Reflect.get(value, method) === "function",
	);
}

/** Lets `/skill:name` be completed and expanded anywhere in the prompt, not only at the start. */
export default function inlineSkillsExtension(pi: ExtensionAPI): void {
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;

		ctx.ui.addAutocompleteProvider((current) => createSkillAutocomplete(pi, current));

		const previous = ctx.ui.getEditorComponent();
		ctx.ui.setEditorComponent((tui, theme, keybindings) =>
			enableAutoOpen(previous?.(tui, theme, keybindings) ?? new CustomEditor(tui, theme, keybindings)),
		);
	});

	pi.on("input", async (event, ctx) => {
		if (event.source === "extension") return { action: "continue" };

		const { text } = event;
		if (text.startsWith("/") && !text.startsWith(`/${COMMAND_PREFIX}`)) return { action: "continue" };

		const skills = loadedSkills(pi);
		const tokens = [...text.matchAll(SKILL_TOKEN)].filter(([, name]) => skills.has(name));
		if (!tokens.some(({ index }) => (index ?? 0) > 0)) return { action: "continue" };

		const leading = tokens[0]?.index === 0 ? tokens[0][0] : undefined;
		const request = leading ? text.slice(leading.length).trim() : text;

		const blocks: string[] = [];
		for (const name of new Set(tokens.map(([, name]) => name))) {
			const skill = skills.get(name);
			if (!skill) continue;
			try {
				blocks.push(await renderSkillBlock(skill));
			} catch (error) {
				const reason = error instanceof Error ? error.message : String(error);
				ctx.ui.notify(`inline-skills: could not load ${name}: ${reason}`, "warning");
			}
		}

		if (blocks.length === 0) return { action: "continue" };
		return { action: "transform", text: [...blocks, request].filter(Boolean).join("\n\n") };
	});
}

interface SkillInfo {
	name: string;
	description?: string;
	filePath: string;
}

interface AutocompleteEditor {
	handleInput(data: string): void;
	getText(): string;
	getLines(): string[];
	getCursor(): { line: number; col: number };
	isShowingAutocomplete(): boolean;
}
