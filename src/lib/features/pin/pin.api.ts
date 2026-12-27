import type { BookmarkNode, Pin } from './pin.types';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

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

function getChromeBookmarks() {
	return (
		globalThis as {
			chrome?: {
				bookmarks?: {
					getTree: (cb: (tree: BookmarkNode[]) => void) => void;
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

export function isBookmarksApiAvailable(): boolean {
	return typeof getChromeBookmarks()?.getTree === 'function';
}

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
