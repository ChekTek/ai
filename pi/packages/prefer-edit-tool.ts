import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, resolve } from "node:path";
import { promisify } from "node:util";
import { isToolCallEventType, type ExtensionAPI } from "@earendil-works/pi-coding-agent";

const run = promisify(execFile);

/** Paths that bash may always write: devices and temporary folders. */
const SAFE_PREFIXES = ["/dev/", "/tmp/", "/private/tmp/", "/var/folders/", `${tmpdir()}/`];

/**
 * Matches a heredoc and its body, so that file content is not parsed as shell.
 * Group 2 is the delimiter word. The body ends at a line with only that word.
 */
const HEREDOC = /<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g;

/** Matches a single- or double-quoted string, so that quoted text is not parsed as shell. */
const QUOTED = /'[^']*'|"(?:[^"\\]|\\.)*"/g;

/** Splits a command into steps that run one after another: `&&`, `||`, `;`, and new lines. */
const STEP_SEPARATOR = /&&|\|\||;|\n/;

/** Matches `cd <folder>` as a whole step. Group 1 is the folder. */
const CD = /^\s*cd\s+(\S+)\s*$/;

/** Matches `sed` with an in-place flag: `-i`, `-i ''`, `-Ei`, or `--in-place`. */
const SED_IN_PLACE = /\bsed\b[^|]*?\s(?:-[a-zA-Z]*i[a-zA-Z]*|--in-place)(?=[\s=.]|$)/;

/** Matches `perl` with an in-place flag, for example `perl -pi -e` or `perl -i.bak`. */
const PERL_IN_PLACE = /\bperl\b[^|]*?\s-[a-zA-Z]*i/;

/**
 * Matches an output redirect (`>`, `>>`, `&>`, `>|`, `2>`) and its target in group 1.
 * Targets that start with `&` (for example `2>&1`) or `(` (process substitution) do not match.
 */
const REDIRECT = /(?:^|[^<>&0-9-])(?:[0-9]|&)?>>?\|?\s*([^\s<>|;&()]+)/g;

/** Matches a `tee` command and its first file target in group 1. */
const TEE = /\btee\s+(?:-[a-z]+\s+)*([^\s<>|;&()]+)/g;

/** Matches a Python interpreter call. */
const PYTHON = /\bpython3?\b/;

/** Matches Python file writes: `open(...)` in a write mode, `.write_text(`, or `.write_bytes(`. */
const PYTHON_WRITE = /\bopen\([^)]*,\s*['"][wax]b?\+?['"]|\.write_(?:text|bytes)\(/g;

/** Matches `open('<literal path>', '<write mode>')`. Group 2 is the path. */
const PYTHON_LITERAL_WRITE = /\bopen\(\s*(['"])([^'"]+)\1\s*,\s*['"][wax]b?\+?['"]/g;

/** Matches a shell word, for finding the files that `sed -i` or `perl -i` change. */
const WORD = /\S+/g;

const REASON =
	"Blocked: this bash command changes project files in place ({rule}). " +
	"Use the edit tool to change an existing file and the write tool to create a file, " +
	"so that the user can review each change. " +
	"Bash may only write to files that git ignores, to temporary folders, or outside git work trees.";

/**
 * Blocks bash commands that change files in a git work tree, so that the agent
 * uses the edit and write tools and every change shows as a reviewable diff.
 */
export default function preferEditToolExtension(pi: ExtensionAPI): void {
	pi.on("tool_call", async (event, ctx) => {
		if (!isToolCallEventType("bash", event)) return undefined;

		const rule = await findInPlaceEdit(event.input.command, ctx.cwd);
		return rule === undefined ? undefined : { block: true, reason: REASON.replace("{rule}", rule) };
	});
}

/** Returns a description of the first in-place edit in the command, or undefined. */
async function findInPlaceEdit(command: string, cwd: string): Promise<string | undefined> {
	const shell = command.replaceAll(HEREDOC, "<<$2").replaceAll(QUOTED, "''");
	let dir = cwd;

	for (const step of shell.split(STEP_SEPARATOR)) {
		const cd = CD.exec(step);
		if (cd) {
			if (cd[1] !== "''") dir = resolvePath(cd[1], dir);
			continue;
		}

		const rule = await checkStep(step, command, dir);
		if (rule !== undefined) return rule;
	}

	return undefined;
}

/** Returns a description of the in-place edit in one step, or undefined. */
async function checkStep(step: string, command: string, dir: string): Promise<string | undefined> {
	if (SED_IN_PLACE.test(step) && (await touchesWorkTree(step, dir))) return "sed -i";
	if (PERL_IN_PLACE.test(step) && (await touchesWorkTree(step, dir))) return "perl -i";
	if (PYTHON.test(step)) {
		const rule = await checkPython(command, dir);
		if (rule !== undefined) return rule;
	}

	const targets = [...step.matchAll(REDIRECT), ...step.matchAll(TEE)].map((match) => match[1]);
	for (const target of targets) {
		if (target === "''" || target === "-") continue;
		if (!(await isWritable(target, dir))) return `a write to ${target}`;
	}

	return undefined;
}

/** Blocks Python that writes files, unless every write goes to a literal path that bash may write. */
async function checkPython(command: string, dir: string): Promise<string | undefined> {
	const writes = [...command.matchAll(PYTHON_WRITE)];
	if (writes.length === 0) return undefined;

	const literals = [...command.matchAll(PYTHON_LITERAL_WRITE)].map((match) => match[2]);
	if (literals.length < writes.length) {
		return (await isInWorkTree(dir)) ? "a Python file write" : undefined;
	}

	for (const target of literals) {
		if (!(await isWritable(target, dir))) return `a Python write to ${target}`;
	}
	return undefined;
}

/** True when the step runs in a work tree or names a path in one. */
async function touchesWorkTree(step: string, dir: string): Promise<boolean> {
	if (await isInWorkTree(dir)) return true;

	for (const [word] of step.matchAll(WORD)) {
		if (word.startsWith("-") || word === "''" || !word.includes("/")) continue;
		if (await isInWorkTree(existingFolderOf(resolvePath(word, dir)))) return true;
	}
	return false;
}

/** True when bash may write the target: a temporary path, a path outside a work tree, or a file that git ignores. */
async function isWritable(target: string, dir: string): Promise<boolean> {
	const path = resolvePath(target, dir);
	if (SAFE_PREFIXES.some((prefix) => path.startsWith(prefix))) return true;

	const folder = existingFolderOf(path);
	if (!(await isInWorkTree(folder))) return true;

	try {
		await run("git", ["-C", folder, "check-ignore", "-q", path]);
		return true;
	} catch {
		return false;
	}
}

/** True when the folder is inside a git work tree. */
async function isInWorkTree(folder: string): Promise<boolean> {
	try {
		const { stdout } = await run("git", ["-C", folder, "rev-parse", "--is-inside-work-tree"]);
		return stdout.trim() === "true";
	} catch {
		return false;
	}
}

/** Returns the nearest folder of the path that exists. */
function existingFolderOf(path: string): string {
	let folder = dirname(path);
	while (!existsSync(folder) && folder !== dirname(folder)) folder = dirname(folder);
	return folder;
}

/** Resolves a shell path, with `~` for the home folder, against a folder. */
function resolvePath(path: string, dir: string): string {
	const home = process.env.HOME ?? "";
	const expanded = path === "~" || path.startsWith("~/") ? home + path.slice(1) : path;
	return isAbsolute(expanded) ? expanded : resolve(dir, expanded);
}
