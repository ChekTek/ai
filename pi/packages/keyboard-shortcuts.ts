import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import { parseColor, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";

const YELLOW = parseColor("#EBCB8B");
const ORANGE = parseColor("#D08770");

/** Formats a token count for the compact footer. */
function formatTokens(count: number): string {
	if (count < 1_000) return count.toString();
	if (count < 10_000) return `${(count / 1_000).toFixed(1)}k`;
	if (count < 1_000_000) return `${Math.round(count / 1_000)}k`;
	return `${(count / 1_000_000).toFixed(1)}M`;
}

function formatThinkingLevel(theme: Theme, level: string): string {
	switch (level) {
		case "minimal":
			return theme.fg("thinkingMinimal", level);
		case "low":
			return theme.fg("thinkingLow", level);
		case "medium":
			return theme.fg("thinkingMedium", level);
		case "high":
			return theme.fg("thinkingHigh", level);
		case "xhigh":
			return theme.fg("thinkingXhigh", level);
		case "max":
			return theme.fg("thinkingMax", level);
		default:
			return theme.fg("thinkingOff", level);
	}
}

function formatContextUsage(theme: Theme, percent: number | null | undefined, windowSize: number): string {
	const tokens = formatTokens(windowSize);
	if (percent == null) return theme.fg("dim", `?/${tokens}`);
	const display = `${percent.toFixed(1)}%/${tokens}`;
	if (percent > 90) return theme.fg("error", display);
	if (percent > 70) return theme.fg("warning", display);
	return theme.fg("text", display);
}

function splitLine(left: string, right: string, width: number, theme: Theme): string {
	const ellipsis = theme.fg("dim", "...");
	if (!right) return truncateToWidth(left, width, ellipsis);
	const rightWidth = visibleWidth(right);
	const availableLeft = Math.max(0, width - rightWidth - 2);
	const visibleLeft = truncateToWidth(left, availableLeft, ellipsis);
	const padding = " ".repeat(Math.max(0, width - visibleWidth(visibleLeft) - rightWidth));
	return truncateToWidth(`${visibleLeft}${padding}${right}`, width, "");
}

async function workingTreeStatus(pi: ExtensionAPI, cwd: string, signal: AbortSignal): Promise<string> {
	try {
		const { stdout, code, truncated } = await pi.exec("git", [
			"--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain", "--untracked-files=normal",
		], { cwd, signal, timeout: 5000, maxBuffer: 64 * 1024 });
		if (truncated && stdout.length > 0) return "dirty";
		if (code !== 0) return "";
		return stdout.length ? "dirty" : "clean";
	} catch {
		return "";
	}
}

/** Shows session and Git status below the Pi editor. */
export default function statusFooterExtension(pi: ExtensionAPI): void {
	let disposeFooter: (() => void) | undefined;
	pi.on("session_shutdown", () => disposeFooter?.());
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;

		ctx.ui.setFooter((tui, theme, footerData) => {
			const controller = new AbortController();
			let timer: ReturnType<typeof setTimeout> | undefined;
			let status = "";
			let statusBranch: string | null = null;
			const refresh = async () => {
				const branch = footerData.getGitBranch();
				if (!branch || controller.signal.aborted) return;
				const next = await workingTreeStatus(pi, ctx.cwd, controller.signal);
				if (controller.signal.aborted) return;
				if (next !== status || branch !== statusBranch) {
					status = next;
					statusBranch = branch;
					tui.requestRender();
				}
				timer = setTimeout(refresh, 5000);
			};
			refresh();
			const unsubscribe = footerData.onBranchChange(() => tui.requestRender());
			disposeFooter = () => {
				controller.abort();
				clearTimeout(timer);
				unsubscribe();
			};
			return {
				dispose: disposeFooter,
				invalidate() {},
				render(width: number): string[] {
					if (width < 1) return [];
					const model = theme.fg("accent", ctx.model?.id ?? "no-model");
					const thinking = ctx.model?.reasoning ? `:${formatThinkingLevel(theme, ctx.thinkingLevel ?? "off")}` : "";
					const context = ctx.getContextUsage();
					const contextWindow = context?.contextWindow ?? ctx.model?.contextWindow ?? 0;
					const usage = formatContextUsage(theme, context?.percent, contextWindow);
					const statuses = footerData.getExtensionStatuses();
					const persona = statuses.get("persona") ?? "";
					const branch = footerData.getGitBranch();
					let git = "";
					if (branch) {
						const dirty = branch === statusBranch && status === "dirty";
						const marker = dirty ? theme.style("*", { fg: ORANGE }) : "";
						const gitWidth = persona ? width - visibleWidth(persona) - 2 : width;
						const label = truncateToWidth(`git:${branch}`, Math.max(0, gitWidth - visibleWidth(marker)), "…");
						git = theme.style(label, { fg: YELLOW }) + marker;
					}
					const lines = [
						splitLine(model + thinking, usage, width, theme),
						splitLine(git, persona, width, theme),
					];
					for (const [key, text] of statuses) {
						if (key !== "persona") lines.push(truncateToWidth(text, width, theme.fg("dim", "...")));
					}
					return lines;
				},
			};
		});
	});
}
