<script lang="ts">
	import { GlobeIcon } from '@lucide/svelte/icons';
	import { Button } from '#lib/components/ui/button/index.js';
	import { onMount } from 'svelte';
	import type { Pin } from './pin.types';
	import {
		isBookmarksApiAvailable,
		loadBookmarkBarPins,
		subscribeBookmarkBarChanges
	} from './pin.api';

	let pins = $state<Pin[]>([]);
	let failedIcons = $state<Record<string, boolean>>({});
	let apiUnavailable = $state(false);

	async function refreshPins() {
		apiUnavailable = !isBookmarksApiAvailable();
		pins = apiUnavailable ? [] : await loadBookmarkBarPins();
	}

	function getFaviconUrl(hostname: string): string {
		return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
	}

	onMount(() => {
		void refreshPins();
		return subscribeBookmarkBarChanges(() => void refreshPins());
	});
</script>

<section class="mx-auto flex w-full max-w-3xl justify-center" aria-label="fixed website">
	{#if apiUnavailable}
		<p class="text-center text-xs text-muted-foreground">
			API <code>chrome.bookmarks</code> indisponível.
		</p>
	{:else}
		<ul class="grid w-full max-w-2xl grid-cols-3 gap-3 sm:grid-cols-5 md:grid-cols-7">
			{#each pins as pin (pin.id)}
				<li>
					<Button
						href={pin.url}
						variant="outline"
						title={pin.title}
						aria-label={pin.title}
						class="group flex aspect-square h-auto w-full flex-col items-center justify-center gap-1.5 overflow-hidden p-2"
					>
						<span class="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted/60">
							{#if failedIcons[pin.id]}
								<GlobeIcon class="size-4 text-muted-foreground" />
							{:else}
								<img
									src={getFaviconUrl(pin.hostname)}
									alt=""
									width="24"
									height="24"
									loading="lazy"
									class="size-6 rounded-sm object-contain"
									onerror={() => {
										failedIcons[pin.id] = true;
									}}
								/>
							{/if}
						</span>

						<span class="w-full min-w-0 truncate text-center text-xs leading-tight font-medium">
							{pin.title}
						</span>
					</Button>
				</li>
			{/each}
		</ul>
	{/if}
</section>
