/** Trim whitespace and surrounding slashes, so paths compare the way Obsidian writes them. */
export function cleanFolderPath(path: string): string {
	return path.trim().replace(/^\/+|\/+$/g, "");
}

/** Clean every path, dropping blanks and repeats. The first spelling of a repeat wins. */
export function cleanFolderList(paths: string[]): string[] {
	const seen = new Set<string>();
	return paths.map(cleanFolderPath).filter((path) => {
		const key = path.toLowerCase();
		if (key.length === 0 || seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/** True when a file sits in one of the folders, at any depth. */
export function isInFolders(path: string, folders: string[]): boolean {
	const lower = path.toLowerCase();
	return folders.some((folder) => {
		const cleaned = cleanFolderPath(folder).toLowerCase();
		return cleaned.length > 0 && lower.startsWith(`${cleaned}/`);
	});
}

/**
 * Follow a folder that was renamed or moved, including listed folders inside it.
 * Returns null when nothing in the list was affected.
 */
export function renameInFolders(
	folders: string[],
	oldPath: string,
	newPath: string,
): string[] | null {
	const old = oldPath.toLowerCase();
	let changed = false;
	const renamed = folders.map((folder) => {
		const lower = folder.toLowerCase();
		if (lower !== old && !lower.startsWith(`${old}/`)) return folder;
		changed = true;
		return newPath + folder.slice(oldPath.length);
	});
	return changed ? cleanFolderList(renamed) : null;
}
