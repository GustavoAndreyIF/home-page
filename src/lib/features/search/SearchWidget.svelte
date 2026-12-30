<script lang="ts">
	import { SearchIcon } from '@lucide/svelte/icons';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Kbd } from '#lib/components/ui/kbd/index.js';

	let query = $state('');
	let inputEl = $state<HTMLInputElement | null>(null); // used to create focus shortcut

	/**
	 * Navigate to Google search results from the current query.
	 */
	function navigateToSearch() {
		const trimmed = query.trim();
		if (!trimmed) return;

		const url = `https://www.google.com/search?q=${encodeURIComponent(trimmed)}`;
		window.location.assign(url);
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			event.stopPropagation();
			navigateToSearch();
		}
	}

	$effect(() => {
		/**
		 * Focus the input field when ctrl + k is pressed.
		 * @param event
		 */
		function onKeyDown(event: KeyboardEvent) {
			if (event.ctrlKey && event.key.toLowerCase() === 'k') {
				event.preventDefault();
				inputEl?.focus();
			}
		}

		window.addEventListener('keydown', onKeyDown);
		return () => window.removeEventListener('keydown', onKeyDown); // clearup the event listener
	});
</script>

<section class="w-full min-w-0">
	<InputGroup.Root class="h-10 w-full min-w-0">
		<InputGroup.Addon class="shrink-0">
			<SearchIcon class="size-4" aria-hidden="true" />
		</InputGroup.Addon>
		<InputGroup.Input
			bind:ref={inputEl}
			bind:value={query}
			type="text"
			autocomplete="off"
			autocorrect="off"
			autocapitalize="off"
			spellcheck={false}
			onkeydown={handleKeyDown}
			placeholder="Search..."
			class="min-w-0"
		/>
		<InputGroup.Addon align="inline-end" class="shrink-0">
			<Kbd class="hidden sm:inline-flex">ctrl + K</Kbd>
		</InputGroup.Addon>
	</InputGroup.Root>
</section>
