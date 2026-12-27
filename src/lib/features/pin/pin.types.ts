export interface Pin {
	id: string;
	title: string;
	url: string;
	hostname: string;
}

export interface BookmarkNode {
	id: string;
	title: string;
	url?: string;
	children?: BookmarkNode[];
}
