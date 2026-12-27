import type { BookmarkNode, Pin } from './pin.types';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const BOOKMARK_CREATE_ERROR = 'Could not add the pin. Please try again.';

/**
 * Converts a Chrome bookmark node into the normalized representation used by the pin UI.
 *
 * Folders, unsupported protocols, and malformed URLs are omitted from the visible pin list.
 */
function toPin(node: BookmarkNode): Pin | null {
	if (!node.url) return null;

	try {
		const parsed = new URL(node.url);
		if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null;

		const hostname = parsed.hostname.replace(/^www\./, '');
		const label = node.title.trim() || hostname;

		return {
			id: node.id,
			title: label,
			url: parsed.toString(),
			hostname
		};
	} catch {
		return null;
	}
}

/**
 * Finds the bookmarks-bar folder, accounting for Chromium's default ID and localized folder names.
 *
 * If the tree does not match a known name, the first child of the first root is used as a fallback.
 */
function findBookmarkBar(nodes: BookmarkNode[]): BookmarkNode | null {
	for (const node of nodes) {
		if (node.id === '1' || node.title === 'Bookmarks bar' || node.title === 'Barra de favoritos') {
			return node;
		}
		if (node.children?.length) {
			const found = findBookmarkBar(node.children);
			if (found) return found;
		}
	}

	const firstRoot = nodes[0];
	return firstRoot?.children?.[0] ?? null;
}

/** Returns the subset of the Chrome bookmarks API used by this feature, when available. */
function getChromeBookmarks() {
	return (
		globalThis as {
			chrome?: {
				bookmarks?: {
					getTree: (cb: (tree: BookmarkNode[]) => void) => void;
					create?: (
						details: { parentId: string; title: string; url: string },
						cb: (bookmark: BookmarkNode | undefined) => void
					) => void;
					update?: (
						id: string,
						changes: { title: string; url: string },
						cb: (bookmark: BookmarkNode | undefined) => void
					) => void;
					remove?: (id: string, cb: () => void) => void;
					move?: (
						id: string,
						destination: { parentId: string; index: number },
						cb: (bookmark: BookmarkNode | undefined) => void
					) => void;
					onCreated?: {
						addListener: (cb: () => void) => void;
						removeListener: (cb: () => void) => void;
					};
					onRemoved?: {
						addListener: (cb: () => void) => void;
						removeListener: (cb: () => void) => void;
					};
					onChanged?: {
						addListener: (cb: () => void) => void;
						removeListener: (cb: () => void) => void;
					};
					onMoved?: {
						addListener: (cb: () => void) => void;
						removeListener: (cb: () => void) => void;
					};
				};
			};
		}
	).chrome?.bookmarks;
}

/**
 * Reads Chrome's callback-scoped runtime error, which must be checked inside API callbacks.
 */
function getChromeRuntimeError(): { message?: string } | undefined {
	return (
		globalThis as {
			chrome?: {
				runtime?: {
					lastError?: { message?: string };
				};
			};
		}
	).chrome?.runtime?.lastError;
}

/**
 * Trims and validates a pin URL, defaulting bare hostnames to HTTPS.
 *
 * @throws {Error} When the input is empty, malformed, or uses an unsupported protocol.
 */
function normalizeSiteUrl(input: string): string {
	const trimmedUrl = input.trim();
	if (!trimmedUrl) {
		throw new Error('Enter a valid URL, such as https://example.com.');
	}

	const explicitHttpUrl = /^https?:\/\//i.test(trimmedUrl);
	const explicitUnsupportedProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmedUrl);
	if (explicitUnsupportedProtocol && !explicitHttpUrl) {
		throw new Error('URL must use http:// or https://.');
	}

	let parsedUrl: URL;
	try {
		parsedUrl = new URL(explicitHttpUrl ? trimmedUrl : `https://${trimmedUrl}`);
	} catch {
		throw new Error('Enter a valid URL, such as https://example.com.');
	}

	if (!ALLOWED_PROTOCOLS.has(parsedUrl.protocol)) {
		throw new Error('URL must use http:// or https://.');
	}
	if (!parsedUrl.hostname) {
		throw new Error('Enter a valid URL, such as https://example.com.');
	}

	return parsedUrl.toString();
}

/**
 * Loads the bookmark-bar node and turns Chrome callback errors into a rejected promise.
 *
 * @param api - The available Chrome bookmarks API.
 * @returns The matching bookmark-bar node, or `null` when no node can be identified.
 */
function getBookmarkBar(
	api: NonNullable<ReturnType<typeof getChromeBookmarks>>
): Promise<BookmarkNode | null> {
	return new Promise((resolve, reject) => {
		api.getTree((tree) => {
			if (getChromeRuntimeError()) {
				reject(new Error('Could not find the bookmarks bar. Please try again.'));
				return;
			}

			resolve(findBookmarkBar(tree));
		});
	});
}

/**
 * Resolves the bookmark-bar folder ID, falling back to Chromium's default ID when not found.
 *
 * @param api - The available Chrome bookmarks API.
 * @returns The folder ID used when creating bookmarks.
 */
function getBookmarkBarId(
	api: NonNullable<ReturnType<typeof getChromeBookmarks>>
): Promise<string> {
	return getBookmarkBar(api).then((bookmarkBar) => bookmarkBar?.id ?? '1');
}

/** Checks whether the browser exposes the bookmarks tree API used to load pins. */
export function isBookmarksApiAvailable(): boolean {
	return typeof getChromeBookmarks()?.getTree === 'function';
}

/**
 * Creates a bookmark-bar entry after validating its title and normalizing its URL.
 *
 * @param input - The user-provided pin title and URL.
 * @throws {Error} When the Chrome API is unavailable or bookmark creation fails.
 */
export async function createBookmarkBarSite(input: { title: string; url: string }): Promise<void> {
	const api = getChromeBookmarks();
	if (!api?.getTree || !api.create) {
		throw new Error('The bookmarks API is unavailable.');
	}

	const title = input.title.trim();
	if (!title) {
		throw new Error('Enter a name for this pin.');
	}

	const url = normalizeSiteUrl(input.url);
	const parentId = await getBookmarkBarId(api);

	await new Promise<void>((resolve, reject) => {
		try {
			api.create?.({ parentId, title, url }, (bookmark) => {
				if (getChromeRuntimeError() || !bookmark) {
					reject(new Error(BOOKMARK_CREATE_ERROR));
					return;
				}

				resolve();
			});
		} catch {
			reject(new Error(BOOKMARK_CREATE_ERROR));
		}
	});
}

/**
 * Updates a pin's bookmark title and URL without changing its position in the bar.
 *
 * @param id - The Chrome bookmark ID of the pin.
 * @param input - The replacement title and URL.
 * @throws {Error} When the Chrome API is unavailable or the update fails.
 */
export async function updateBookmarkBarSite(
	id: string,
	input: { title: string; url: string }
): Promise<void> {
	const api = getChromeBookmarks();
	if (!api?.update) {
		throw new Error('The bookmarks API is unavailable.');
	}

	const title = input.title.trim();
	if (!title) {
		throw new Error('Enter a name for this pin.');
	}

	const url = normalizeSiteUrl(input.url);

	await new Promise<void>((resolve, reject) => {
		try {
			api.update?.(id, { title, url }, (bookmark) => {
				if (getChromeRuntimeError() || !bookmark) {
					reject(new Error('Could not update the pin. Please try again.'));
					return;
				}

				resolve();
			});
		} catch {
			reject(new Error('Could not update the pin. Please try again.'));
		}
	});
}

/**
 * Removes a pin bookmark by its Chrome bookmark ID.
 *
 * @param id - The Chrome bookmark ID to remove.
 * @throws {Error} When the Chrome API is unavailable or removal fails.
 */
export async function removeBookmarkBarSite(id: string): Promise<void> {
	const api = getChromeBookmarks();
	if (!api?.remove) {
		throw new Error('The bookmarks API is unavailable.');
	}

	await new Promise<void>((resolve, reject) => {
		try {
			api.remove?.(id, () => {
				if (getChromeRuntimeError()) {
					reject(new Error('Could not delete the pin. Please try again.'));
					return;
				}

				resolve();
			});
		} catch {
			reject(new Error('Could not delete the pin. Please try again.'));
		}
	});
}

/**
 * Moves a pin to a position in the visible pin list and persists that order in Chrome.
 *
 * Bookmark-bar entries that the UI does not display are excluded when resolving the requested
 * visible position, then retained in the tree while the corresponding Chrome index is calculated.
 *
 * @param id - The Chrome bookmark ID of the pin to move.
 * @param targetIndex - The zero-based destination index in the visible pin list.
 * @throws {Error} When the pin cannot be located or Chrome rejects the move.
 */
export async function moveBookmarkBarSite(id: string, targetIndex: number): Promise<void> {
	const api = getChromeBookmarks();
	if (!api?.getTree || !api.move) {
		throw new Error('The bookmarks API is unavailable.');
	}

	const bookmarkBar = await getBookmarkBar(api);
	const parentId = bookmarkBar?.id ?? '1';
	if (!bookmarkBar?.children?.some((bookmark) => bookmark.id === id)) {
		throw new Error('Could not reorder the pin. Please try again.');
	}

	const remainingChildren = (bookmarkBar?.children ?? []).filter((bookmark) => bookmark.id !== id);
	const remainingPins = remainingChildren.filter((bookmark) => toPin(bookmark) !== null);
	const insertionVisibleIndex = Math.max(0, Math.min(targetIndex, remainingPins.length));
	// Translate the UI's filtered pin position into an index among all bookmark-bar children.
	const targetBookmarkIndex =
		insertionVisibleIndex < remainingPins.length
			? remainingChildren.findIndex(
					(bookmark) => bookmark.id === remainingPins[insertionVisibleIndex].id
				)
			: remainingPins.length > 0
				? remainingChildren.findIndex(
						(bookmark) => bookmark.id === remainingPins[remainingPins.length - 1].id
					) + 1
				: Math.min(targetIndex, remainingChildren.length);

	await new Promise<void>((resolve, reject) => {
		try {
			api.move?.(id, { parentId, index: targetBookmarkIndex }, (bookmark) => {
				if (getChromeRuntimeError() || !bookmark) {
					reject(new Error('Could not reorder the pin. Please try again.'));
					return;
				}

				resolve();
			});
		} catch {
			reject(new Error('Could not reorder the pin. Please try again.'));
		}
	});
}

/**
 * Loads bookmark-bar children and returns only valid, displayable website pins in stored order.
 *
 * @returns The pins currently present in the bookmark bar.
 */
export function loadBookmarkBarPins(): Promise<Pin[]> {
	const api = getChromeBookmarks();
	if (!api?.getTree) {
		return Promise.resolve([]);
	}

	return new Promise((resolve) => {
		api.getTree((tree) => {
			const bar = findBookmarkBar(tree);
			const items = (bar?.children ?? []).map(toPin).filter((pin): pin is Pin => pin !== null);
			resolve(items);
		});
	});
}

/**
 * Subscribes to bookmark mutations so the UI can reload after create, edit, delete, or move.
 *
 * @param onChange - Callback invoked when a subscribed bookmark event occurs.
 * @returns A cleanup function that removes the registered listeners.
 */
export function subscribeBookmarkBarChanges(onChange: () => void): () => void {
	const api = getChromeBookmarks();
	if (!api) return () => {};

	const events = [api.onCreated, api.onRemoved, api.onChanged, api.onMoved].filter(
		(ev): ev is NonNullable<typeof ev> => Boolean(ev)
	);

	for (const ev of events) {
		ev.addListener(onChange);
	}

	return () => {
		for (const ev of events) {
			ev.removeListener(onChange);
		}
	};
}
