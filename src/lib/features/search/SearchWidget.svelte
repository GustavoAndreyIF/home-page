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

<div class="flex justify-center">
	<InputGroup.Root class="h-10 max-w-3xl">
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
		/>
		<InputGroup.Addon>
			<SearchIcon />
		</InputGroup.Addon>
		<InputGroup.Addon align="inline-end">
			<Kbd>ctrl + K</Kbd>
		</InputGroup.Addon>
	</InputGroup.Root>
</div>