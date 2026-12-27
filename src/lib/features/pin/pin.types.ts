/** Normalized bookmark-bar website data consumed by the pinned-sites UI. */
export interface Pin {
	/** Chrome bookmark ID used for subsequent bookmark API operations. */
	id: string;
	/** Display label, falling back to the hostname when the bookmark has no title. */
	title: string;
	/** Validated, absolute HTTP(S) URL used by the pin link. */
	url: string;
	/** Hostname displayed or used when resolving the website favicon. */
	hostname: string;
}

/** Minimal recursive shape of a node returned by `chrome.bookmarks.getTree`. */
export interface BookmarkNode {
	/** Stable Chrome bookmark identifier. */
	id: string;
	/** User-visible name of a bookmark or folder. */
	title: string;
	/** Present for website bookmarks; absent for folders. */
	url?: string;
	/** Child bookmark nodes, present for folders. */
	children?: BookmarkNode[];
}
