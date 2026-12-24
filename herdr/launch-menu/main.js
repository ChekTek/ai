import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, closeOverlay, keys, knownAgents, openOverlay, panes, props, readTextFile, run, setShared, shared, spaces, theme, window } from "herdr";

const KNOWN = "launch-menu.agents";
const DEFAULT_EDITOR = ["fresh"];
const DEFAULT_ICON = "icons/shell.svg";
const MODIFIERS = { ctrl: "⌃", alt: "⌥", shift: "⇧", cmd: "⌘" };

const configPath = () => `${appHome()}/mods/launch-menu/launcher.json`;
const isCommand = value => Array.isArray(value) && value.length > 0 && value.every(part => typeof part === "string" && part);

function shortcut(name) {
  const binding = keys().find(key => key.section === "global" && key.action === name)?.keys;
  if (!binding) return "";
  if (window()?.platform !== "macos") return binding;
  return binding.split("-").map(part => MODIFIERS[part] ?? part.toUpperCase()).join("");
}

export default class LaunchMenu extends View {
  init(_props, cx) {
    this.space = spaces().find(space => space.active);
    this.localSpace = this.space && !this.space.machine ? this.space : spaces().find(space => !space.machine);
    const machine = this.space?.machine;
    this.agents = shared(KNOWN)?.[machine ?? ""] ?? [];
    this.config = {};
    this.handle = cx.focus_handle();
    this.handle.focus();
    cx.spawn(async cx => {
      try {
        const config = JSON.parse(await readTextFile(configPath()));
        const invalid = (config.launchers ?? []).find(launcher => !launcher.name || !isCommand(launcher.command));
        if (invalid) throw new Error(`${invalid.name || "a launcher"} needs a name and a command list`);
        if (config.agents !== undefined && !Array.isArray(config.agents)) throw new Error("agents must be a list");
        this.config = config;
      } catch (error) {
        this.error = `launcher.json: ${error?.message ?? error}`;
      }
      cx.notify();
    });
    cx.spawn(async cx => {
      try {
        this.agents = await knownAgents({ on: machine });
        setShared(KNOWN, { ...shared(KNOWN), [machine ?? ""]: this.agents });
      } catch {
        this.failed = true;
      }
      this.checked = true;
      cx.notify();
    });
  }

  choose(action) {
    closeOverlay(props().overlay);
    action();
  }

  start(argv) {
    run("tab.new", { space: this.space?.id, argv });
  }

  customize() {
    const editor = isCommand(this.config.configEditor) ? this.config.configEditor : DEFAULT_EDITOR;
    run("tab.new", { space: this.localSpace.id, argv: [...editor, configPath()] });
  }

  worktree(action, width, height) {
    openOverlay({ mod: "worktree", kind: "dialog", width, height, props: { space: this.space?.id, folder: panes().find(pane => pane.focused)?.cwd, action } });
  }

  row(id, icon, name, action, hint = "", enabled = true) {
    const t = theme();
    return h_flex().id(id).h(31).px(9).gap(10).rounded(7).items_center().flex_none()
      .text_color(enabled ? t.foreground : t.dim).when(enabled, el => el.hover(style => style.bg(t.selected)))
      .on_click(() => { if (enabled) this.choose(action); })
      .child(icon).child(div().flex_1().child(name)).child(div().text_size(11).text_color(t.dim).child(hint));
  }

  note(text) {
    return div().px(9).py(6).text_size(11).text_color(theme().dim).child(text);
  }

  render() {
    const t = theme();
    const glyph = path => svg(path).size(14);
    const separator = () => div().h(1).mx(4).my(5).flex_none().bg(t.border);
    const launchers = (this.config.launchers ?? []).map((launcher, index) => ({
      id: `launcher-${index}`, name: launcher.name, argv: launcher.command, enabled: true,
      icon: glyph(launcher.icon ?? DEFAULT_ICON),
    }));
    const wanted = this.config.agents ?? this.agents.filter(agent => agent.installed).map(agent => agent.key);
    const agents = wanted.map(key => this.agents.find(agent => agent.key === key)).filter(Boolean).map(agent => ({
      id: `agent-${agent.key}`, name: agent.name, argv: agent.run, enabled: agent.installed,
      icon: agent.tint ? glyph(agent.icon).text_color(t.foreground) : image(agent.icon).size(14),
    }));
    const numbered = [...launchers, ...agents].filter(item => item.enabled).slice(0, 9);
    const itemRow = item => {
      const number = numbered.indexOf(item) + 1;
      return this.row(item.id, item.icon, item.name, () => this.start(item.argv), item.enabled ? String(number || "") : "not installed", item.enabled);
    };
    const show = this.config.show ?? {};
    const showNote = this.config.agents?.length !== 0 && (this.failed || (!this.checked && agents.length === 0));

    return v_flex().id("launch-menu").w_full().max_h(500).min_h(0).overflow_y_scrollbar().bg(t.popover).p(5).text_size(12.8)
      .track_focus(this.handle)
      .on_key_down(event => {
        if (event.modifiers.control || event.modifiers.platform || event.modifiers.alt) return;
        const item = numbered[Number(event.key) - 1];
        if (item) this.choose(() => this.start(item.argv));
      })
      .child(this.row("terminal", glyph(DEFAULT_ICON), "Terminal", () => run("tab.new", { space: this.space?.id }), shortcut("tab.new")))
      .children(launchers.map(itemRow))
      .when(agents.length > 0 || showNote, el => el.child(separator()).children(agents.map(itemRow)))
      .when(showNote, el => el.child(this.note(this.failed ? "Could not check installed agents" : "Checking installed agents…")))
      .child(separator())
      .when(show.newSpace !== false, el => el.child(this.row("space", glyph("mods/workspace-chrome/plus.svg"), "New space", () => run("space.new"), shortcut("space.new"))))
      .when(show.worktrees !== false, el => el
        .child(this.row("worktree", glyph("mods/workspace-chrome/branch.svg"), "New worktree…", () => this.worktree("new", 460, 280), "", Boolean(this.space)))
        .child(this.row("worktree-open", glyph("mods/workspace-chrome/branch.svg"), "Open worktree…", () => this.worktree("open", 560, 480), "", Boolean(this.space))))
      .when(Boolean(this.error), el => el.child(this.note(this.error)))
      .child(this.row("customize", glyph("mods/workspace-chrome/settings.svg"), "Customize…", () => this.customize(), "", Boolean(this.localSpace)));
  }
}
