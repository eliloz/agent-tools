/**
 * autocomplete-above — show the input's autocomplete list above the input box,
 * so the input does not jump up when suggestions open.
 *
 * Works with whatever custom editor another extension installs (pi-powerline-footer
 * here): every factory passed to ctx.ui.setEditorComponent is wrapped, and the
 * wrapper moves the autocomplete rows out of the editor's render into a floating,
 * non-capturing overlay drawn directly above the editor's top row.
 *
 * The overlay's row is found at composite time: the editor's first line carries an
 * invisible APC marker, and a wrapper around the TUI's compositeOverlays locates
 * and strips it. That keeps the position right whatever sits below the editor
 * (footer, widgets, powerline placement) and in both fullscreen and regular modes.
 *
 * Relies on pi internals (Editor.autocompleteState, Editor.renderedAutocompleteHeight,
 * TUI.compositeOverlays, overlay options read per frame). Recheck after upgrading pi.
 * While the list is open, Ctrl+P / Ctrl+N move the selection (Ctrl+P cycles models otherwise).
 * Known gap: mouse clicks on the list do not select items; use the keyboard.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { matchesKey, truncateToWidth } from "@earendil-works/pi-tui";

const MARK = "\x1b_pi:acabove\x07";
const TUI_STATE = Symbol.for("autocomplete-above.tui");
const UI_PATCH = Symbol.for("autocomplete-above.ui");
const WRAPPED = Symbol.for("autocomplete-above.wrapped");

type Lines = string[];
type Factory = (tui: any, theme: any, keybindings: any) => any;

class MenuOverlay {
	lines: Lines = [];
	render(width: number): Lines {
		return this.lines.map((line) => truncateToWidth(line, width, ""));
	}
	invalidate(): void {}
}

/** One overlay per TUI, owned by whichever editor rendered the menu last. */
class Controller {
	readonly overlay = new MenuOverlay();
	readonly options: Record<string, unknown> = { row: 0, col: 0, width: "100%", nonCapturing: true };
	handle?: { setHidden(h: boolean): void; isHidden(): boolean; hide(): void };
	owner?: object;

	constructor(private readonly tui: any) {}

	show(owner: object, lines: Lines): void {
		this.owner = owner;
		this.overlay.lines = lines;
		if (!this.handle) this.handle = this.tui.showOverlay(this.overlay, this.options);
		else if (this.handle.isHidden()) this.handle.setHidden(false);
	}

	hide(owner: object): void {
		if (this.owner !== owner) return;
		if (this.handle && !this.handle.isHidden()) this.handle.setHidden(true);
	}

	/** Runs right before the TUI composites overlays onto the frame. */
	position(lines: Lines, termHeight: number): Lines {
		let idx = -1;
		for (let i = lines.length - 1; i >= 0; i--) {
			if (lines[i]?.includes(MARK)) {
				idx = i;
				break;
			}
		}
		if (idx === -1) return lines;

		const out = lines.slice();
		out[idx] = out[idx]!.replaceAll(MARK, "");

		if (this.handle && !this.handle.isHidden()) {
			const viewportStart = Math.max(0, Math.max(out.length, termHeight) - termHeight);
			const editorRow = idx - viewportStart;
			const height = this.overlay.lines.length;
			// Not enough room above (tiny terminal): fall back to just below the editor's top row.
			this.options.row = editorRow >= height ? editorRow - height : editorRow + 1;
		}
		return out;
	}

	dispose(): void {
		this.handle?.hide();
		this.handle = undefined;
		this.owner = undefined;
	}
}

const seenTuis = new Set<any>();

function controllerFor(tui: any): Controller {
	seenTuis.add(tui);
	let state = tui[TUI_STATE] as { controller: Controller } | undefined;
	if (!state) {
		state = { controller: new Controller(tui) };
		tui[TUI_STATE] = state;
		const original = tui.compositeOverlays.bind(tui);
		tui.compositeOverlays = (lines: Lines, width: number, height: number) =>
			original(state!.controller.position(lines, height), width, height);
	}
	return state.controller;
}

function wrapEditor(editor: any, tui: any): void {
	if (!editor || typeof editor.render !== "function" || editor[WRAPPED]) return;
	editor[WRAPPED] = true;

	// Vim-style list navigation: while the list is open, Ctrl+P / Ctrl+N act as Up / Down.
	// When it is closed they pass through, so Ctrl+P still cycles models.
	if (typeof editor.handleInput === "function") {
		const innerInput = editor.handleInput.bind(editor);
		editor.handleInput = (data: string) => {
			if (editor.autocompleteState) {
				if (matchesKey(data, "ctrl+p")) return innerInput("\x1b[A");
				if (matchesKey(data, "ctrl+n")) return innerInput("\x1b[B");
			}
			return innerInput(data);
		};
	}

	const inner = editor.render.bind(editor);
	editor.render = (width: number): Lines => {
		const lines: Lines = inner(width);
		const controller = controllerFor(tui);
		const menuHeight = Number(editor.renderedAutocompleteHeight) || 0;
		if (!editor.autocompleteState || menuHeight <= 0 || menuHeight >= lines.length) {
			controller.hide(editor);
			return lines;
		}
		const body = lines.slice(0, lines.length - menuHeight);
		controller.show(editor, lines.slice(lines.length - menuHeight));
		body[0] = MARK + body[0];
		return body;
	};
}

function wrapFactory(factory: Factory | undefined): Factory | undefined {
	if (!factory || (factory as any)[WRAPPED]) return factory;
	const wrapped: Factory = (tui, theme, keybindings) => {
		const editor = factory(tui, theme, keybindings);
		wrapEditor(editor, tui);
		return editor;
	};
	(wrapped as any)[WRAPPED] = true;
	return wrapped;
}

/** Patch the shared extension UI object so every editor factory gets wrapped. */
function patchUi(ui: any): void {
	if (!ui || typeof ui.setEditorComponent !== "function") return;
	if (!ui[UI_PATCH]) {
		const originalSet = ui.setEditorComponent.bind(ui);
		ui[UI_PATCH] = true;
		ui.setEditorComponent = (factory: Factory | undefined) => originalSet(wrapFactory(factory));
	}
	// An editor installed before this extension loaded: re-install it wrapped.
	const current = typeof ui.getEditorComponent === "function" ? ui.getEditorComponent() : undefined;
	if (current && !(current as any)[WRAPPED]) ui.setEditorComponent(current);
}

export default function autocompleteAbove(pi: ExtensionAPI) {
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		patchUi(ctx.ui);
	});

	pi.on("session_shutdown", () => {
		for (const tui of seenTuis) (tui[TUI_STATE] as { controller: Controller } | undefined)?.controller.dispose();
	});
}
