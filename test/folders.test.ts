import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanFolderList, isInFolders, renameInFolders } from "../src/core/folders.ts";

describe("cleanFolderList", () => {
	it("trims whitespace and slashes, and drops blanks", () => {
		assert.deepEqual(cleanFolderList([" /Inbox/ ", "", "/", "a/b"]), ["Inbox", "a/b"]);
	});

	it("drops repeats whatever their case", () => {
		assert.deepEqual(cleanFolderList(["Inbox", "inbox/"]), ["Inbox"]);
	});
});

describe("isInFolders", () => {
	it("matches files at any depth, ignoring case", () => {
		assert.equal(isInFolders("Inbox/a.md", ["inbox"]), true);
		assert.equal(isInFolders("Inbox/sub/a.png", ["Inbox"]), true);
	});

	it("does not match a folder that only shares a prefix", () => {
		assert.equal(isInFolders("Inbox old/a.md", ["Inbox"]), false);
		assert.equal(isInFolders("x/Inbox/a.md", ["Inbox"]), false);
	});

	it("matches nothing for an empty or blank list", () => {
		assert.equal(isInFolders("a.md", []), false);
		assert.equal(isInFolders("a/b.md", ["", "/"]), false);
	});
});

describe("renameInFolders", () => {
	it("follows the folder itself and listed folders inside it", () => {
		assert.deepEqual(renameInFolders(["Inbox", "Inbox/sub", "Other"], "Inbox", "x/In"), [
			"x/In",
			"x/In/sub",
			"Other",
		]);
	});

	it("returns null when nothing is affected", () => {
		assert.equal(renameInFolders(["Inbox old"], "Inbox", "In"), null);
	});

	it("merges entries that end up the same", () => {
		assert.deepEqual(renameInFolders(["a", "b"], "a", "b"), ["b"]);
	});
});
