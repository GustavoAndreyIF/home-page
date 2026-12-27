<script lang="ts">
	import ClockWidget from '#lib/features/clock/ClockWidget.svelte';
	import PinWidget from '#lib/features/pin/PinWidget.svelte';
	import SearchWidget from '#lib/features/search/SearchWidget.svelte';
</script>

<div class="mt-24 flex w-screen flex-col gap-12">
	<ClockWidget />
	<SearchWidget />
	<PinWidget />
</div>
