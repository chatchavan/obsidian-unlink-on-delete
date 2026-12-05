import { App, ButtonComponent, Modal, Platform, Setting, TFile } from "obsidian";
import type { CachedMetadata } from "obsidian";
import type { CleanupDecision, ReferencingNote, RepointChoices } from "../types";
import { UnlinkOnDeleteSettings, fixedMode } from "../settings";
import { suggestReplacements } from "../core/suggest";
import { NotePickerModal } from "./note-picker";

/** How many notes to list before collapsing the rest into a summary line. */
const MAX_LISTED = 40;

/**
 * Ask before touching anyone's notes.
 *
 * Beyond confirming, this is where a deleted file's links can be pointed at a
 * different note instead of being unlinked, one deleted file at a time.
 */
export class ConfirmCleanupModal extends Modal {
	private resolve: ((decision: CleanupDecision) => void) | null = null;
	private confirmed = false;
	private chosenMode: "unlink" | "strike" = fixedMode(this.settings);
	private repoints: RepointChoices = new Map();

	constructor(
		app: App,
		private deleted: TFile[],
		private notes: ReferencingNote[],
		private settings: UnlinkOnDeleteSettings,
		private caches: Map<string, CachedMetadata | null>,
		/** True when the file is still on disk and this dialog decides its fate. */
		private pendingDelete = false,
	) {
		super(app);
	}

	openAndAwait(): Promise<CleanupDecision> {
		return new Promise((resolve) => {
			this.resolve = resolve;
			this.open();
		});
	}

	onOpen(): void {
		const only = this.deleted.length === 1 ? this.deleted[0] : undefined;
		const what = only ? `"${only.basename}"` : `${this.deleted.length} files`;
		this.setTitle(this.pendingDelete ? `Delete ${what}?` : `${what} deleted`);
		this.render();
	}

	private render(): void {
		const { contentEl } = this;
		contentEl.empty();

		const total = this.notes.reduce((sum, note) => sum + note.references.length, 0);
		const where = `${countLabel(total, "link", "links")} in ${countLabel(
			this.notes.length,
			"note",
			"notes",
		)}`;
		contentEl.createEl("p", {
			text: this.pendingDelete
				? `${where} point at it:`
				: `${where} now point nowhere:`,
		});

		const list = contentEl.createEl("ul", { cls: "unlink-on-delete-list" });
		for (const note of this.notes.slice(0, MAX_LISTED)) {
			const item = list.createEl("li");
			const link = item.createEl("a", {
				cls: "unlink-on-delete-path unlink-on-delete-open",
				text: note.file.path,
				attr: { href: "#", title: "Open in a new window" },
			});
			link.addEventListener("click", (event) => {
				event.preventDefault();
				this.openNote(note.file);
			});
			item.createSpan({
				cls: "unlink-on-delete-count",
				text: ` (${note.references.length})`,
			});
		}
		if (this.notes.length > MAX_LISTED) {
			list.createEl("li", { text: `and ${this.notes.length - MAX_LISTED} more…` });
		}

		if (this.settings.offerRepoint) this.renderRepointRows(contentEl);

		contentEl.createEl("p", { cls: "unlink-on-delete-hint", text: this.hintText() });

		const buttons = contentEl.createDiv({ cls: "modal-button-container" });
		const confirm = (mode: "unlink" | "strike"): void => {
			this.chosenMode = mode;
			this.confirmed = true;
			this.close();
		};
		if (this.settings.mode === "ask") {
			buttons.addClass("unlink-on-delete-buttons-split");
			const choices = buttons.createDiv({ cls: "unlink-on-delete-choices" });
			new ButtonComponent(choices)
				.setButtonText(this.confirmLabel("strike"))
				.setCta()
				.onClick(() => confirm("strike"));
			new ButtonComponent(choices)
				.setButtonText(this.confirmLabel("unlink"))
				.setCta()
				.onClick(() => confirm("unlink"));
		} else {
			new ButtonComponent(buttons)
				.setButtonText(this.confirmLabel(this.chosenMode))
				.setCta()
				.onClick(() => confirm(this.chosenMode));
		}
		new ButtonComponent(buttons)
			.setButtonText(this.pendingDelete ? "Cancel" : "Leave them")
			.onClick(() => this.close());
	}

	/**
	 * The modal's backdrop hides the main workspace, so a tab opened there would
	 * be invisible until the dialog closes. A popout window stays visible beside
	 * it. Mobile has no windows, so it gets a tab.
	 */
	private openNote(file: TFile): void {
		const leaf = this.app.workspace.getLeaf(Platform.isDesktopApp ? "window" : "tab");
		void leaf.openFile(file);
	}

	private renderRepointRows(contentEl: HTMLElement): void {
		new Setting(contentEl).setName("Point the links somewhere else instead").setHeading();

		for (const file of this.deleted) {
			const chosen = this.repoints.get(file.path);
			const setting = new Setting(contentEl)
				.setName(file.basename)
				.setDesc(chosen ? `Links will point at ${chosen.path}` : "Links will be cleaned up");

			setting.addButton((button) =>
				button.setButtonText(chosen ? "Change…" : "Repoint to…").onClick(() => {
					new NotePickerModal(this.app, file.basename, suggestReplacements(this.app, file, this.caches.get(file.path) ?? null), (picked) => {
						this.repoints.set(file.path, picked);
						this.render();
					}).open();
				}),
			);

			if (chosen) {
				setting.addExtraButton((button) =>
					button
						.setIcon("x")
						.setTooltip("Clean up instead")
						.onClick(() => {
							this.repoints.delete(file.path);
							this.render();
						}),
				);
			}
		}
	}

	private confirmLabel(mode: "unlink" | "strike"): string {
		const verb = mode === "strike" ? "strike them through" : "unlink them";
		if (this.pendingDelete) {
			return this.settings.mode === "ask" ? `Delete and ${verb}` : "Delete and clean up";
		}
		if (this.settings.mode !== "ask" && this.repoints.size > 0) return "Apply";
		return mode === "strike" ? "Strike them through" : "Unlink them";
	}

	private hintText(): string {
		const tail = this.pendingDelete
			? " Nothing is deleted or edited unless you confirm, and the edits cannot be undone with Ctrl+Z."
			: " This edits your notes and cannot be undone with Ctrl+Z.";
		if (this.repoints.size > 0) {
			return `Links to the notes above are repointed, the rest are cleaned up.${tail}`;
		}
		if (this.settings.mode === "ask") {
			return `Strike through: each link becomes struck-through text with today's date. Unlink: each link becomes plain text, keeping what it displayed.${tail}`;
		}
		return this.chosenMode === "strike"
			? `Each link becomes struck-through text with today's date.${tail}`
			: `Each link becomes plain text, keeping what it displayed.${tail}`;
	}

	onClose(): void {
		this.contentEl.empty();
		const repoints: RepointChoices = this.confirmed ? this.repoints : new Map<string, TFile>();
		this.resolve?.({ confirmed: this.confirmed, mode: this.chosenMode, repoints });
		this.resolve = null;
	}
}

function countLabel(count: number, singular: string, plural: string): string {
	return `${count} ${count === 1 ? singular : plural}`;
}
