import { App, FuzzySuggestModal, TFolder } from "obsidian";
import { isInFolders } from "../core/folders";

/** Pick a vault folder, leaving out those the list already covers. */
export class FolderPickerModal extends FuzzySuggestModal<TFolder> {
	constructor(
		app: App,
		private listed: string[],
		private onPick: (folder: TFolder) => void,
	) {
		super(app);
		this.setPlaceholder("Ignore deletions in…");
	}

	getItems(): TFolder[] {
		return this.app.vault
			.getAllFolders(false)
			.filter((folder) => !isInFolders(`${folder.path}/`, this.listed))
			.sort((a, b) => a.path.localeCompare(b.path));
	}

	getItemText(folder: TFolder): string {
		return folder.path;
	}

	onChooseItem(folder: TFolder): void {
		this.onPick(folder);
	}
}
