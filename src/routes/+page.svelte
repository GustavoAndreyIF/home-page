<script lang="ts">
	import ClockWidget from '#lib/features/clock/ClockWidget.svelte';
	import PinWidget from '#lib/features/pin/PinWidget.svelte';
	import SearchWidget from '#lib/features/search/SearchWidget.svelte';
	import WeatherWidget from '#lib/features/weather/WeatherWidget.svelte';
</script>

<main
	class="flex min-h-dvh w-full flex-col items-center overflow-x-hidden pt-8 py-4 sm:px-6 md:pt-36"
>
	<div class="flex w-full max-w-5xl flex-col gap-6 md:gap-8">
		<section
			class="flex w-full min-w-0 flex-col items-stretch gap-4 md:flex-row md:items-stretch md:justify-between md:gap-6"
		>
			<div class="shrink-0 self-stretch">
				<ClockWidget />
			</div>
			<div class="min-w-0 flex-1">
				<WeatherWidget />
			</div>
		</section>

		<section class="w-full min-w-0">
			<SearchWidget />
		</section>

		<section class="w-full min-w-0">
			<PinWidget />
		</section>
	</div>
</main>
