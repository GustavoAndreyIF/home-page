<script lang="ts">
	import { onMount } from 'svelte';
	import {
		Droplets,
		Eye,
		MapPin,
		RefreshCw,
		Sun,
		Thermometer,
		Wind,
		MoveDown,
		MoveUp
	} from '@lucide/svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';

	import {
		DEFAULT_LOCATION,
		fetchWeather,
		getCachedWeatherSnapshot,
		isWeatherSnapshotStale,
		getWeatherDescription,
		setCachedWeatherSnapshot
	} from './weather.api';
	import type { DailyForecastItem, SavedLocation, WeatherSnapshot } from './weather.types';

	const cachedSnapshot = getCachedWeatherSnapshot();
	const location: SavedLocation = cachedSnapshot?.location ?? DEFAULT_LOCATION;
	const cacheIsStale = !cachedSnapshot || isWeatherSnapshotStale(cachedSnapshot);

	let snapshot = $state.raw<WeatherSnapshot | null>(cachedSnapshot);
	let error = $state<string | null>(null);
	let loading = $state(!cachedSnapshot);
	let refreshing = $state(false);
	let activeController: AbortController | null = null;

	const currentDescription = $derived(
		snapshot ? getWeatherDescription(snapshot.current.weatherCode, snapshot.current.isDay) : null
	);

	function updateWeather(): void {
		activeController?.abort();
		const controller = new AbortController();
		activeController = controller;
		loading = snapshot === null;
		refreshing = true;
		error = null;

		void fetchWeather(location.latitude, location.longitude, controller.signal)
			.then((weather) => {
				const nextSnapshot: WeatherSnapshot = { location, ...weather };
				snapshot = nextSnapshot;
				setCachedWeatherSnapshot(nextSnapshot);
				error = null;
			})
			.catch((cause: unknown) => {
				if (controller.signal.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
					return;
				}
				error = cause instanceof Error ? cause.message : 'Unable to load weather data.';
			})
			.finally(() => {
				if (controller.signal.aborted) return;
				loading = false;
				refreshing = false;
			});
	}

	onMount(() => {
		if (cacheIsStale) updateWeather();
		return () => activeController?.abort();
	});

	function formatTemperature(value: number): string {
		return `${Math.round(value)}°`;
	}

	function formatDayName(item: DailyForecastItem): string {
		return new Intl.DateTimeFormat('en-US', {
			weekday: 'short',
			timeZone: 'UTC'
		})
			.format(new Date(`${item.date}T12:00:00Z`))
			.toUpperCase();
	}

	function refreshWeather(): void {
		updateWeather();
	}

	function capitalizeFirstOnly(str: string): string {
		if (!str) return '';
		return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
	}
</script>

<section class="w-full min-w-0">
	<Card.Root class="w-full min-w-0 overflow-hidden">
		<Card.Content class="flex min-w-0 flex-col gap-4">
			{#if error}
				<p
					class="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
					role="alert"
				>
					{error}
				</p>
			{/if}

			{#if loading && !snapshot}
				<p class="text-center text-sm text-muted-foreground" role="status">Loading weather…</p>
			{:else if snapshot}
				{const CurrentIcon = $derived(currentDescription?.icon ?? Sun)}
				{const today = $derived(snapshot.daily[0])}

				<div class="flex min-w-0 flex-row items-start justify-between gap-3 sm:gap-4">
					<!-- left: -->
					<div class="flex min-w-0 flex-row items-center gap-3 sm:gap-4">
						<CurrentIcon class="size-12 shrink-0 sm:size-16" aria-hidden="true" />
						<div class="flex min-w-0 flex-col gap-1">
							<div class="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
								<MapPin class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
								<span class="truncate">
									{location.name}{#if location.region}, {location.region}{/if}
								</span>
							</div>
							<div class="flex items-baseline gap-1">
								<span class="text-4xl font-medium tracking-tight tabular-nums sm:text-5xl">
									{formatTemperature(snapshot.current.temperatureC)}
								</span>
							</div>
							<p class="truncate text-sm font-medium text-muted-foreground">
								{currentDescription?.label ?? 'Weather'}
							</p>
						</div>
					</div>

					<!-- Right: Refresh -->
					<button
						type="button"
						class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
						onclick={refreshWeather}
						disabled={refreshing}
						aria-label="Refresh weather"
					>
						<RefreshCw class="size-4 {refreshing ? 'animate-spin' : ''}" aria-hidden="true" />
					</button>
				</div>

				<dl class="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								<Badge variant="secondary">
									<MoveUp class="size-4 text-muted-foreground" aria-hidden="true" />
									{today ? formatTemperature(today.tempMaxC) : '—'}
								</Badge>
							</Tooltip.Trigger>
							<Tooltip.Content>
								<p>Max temperature</p>
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>

					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								<Badge variant="secondary">
									<MoveDown class="size-4 text-muted-foreground" aria-hidden="true" />
									{today ? formatTemperature(today.tempMinC) : '—'}
								</Badge>
							</Tooltip.Trigger>
							<Tooltip.Content>
								<p>Min Temperature</p>
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>

					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								<Badge variant="secondary">
									<Thermometer class="size-4 text-muted-foreground" aria-hidden="true" />
									<span class="font-medium tabular-nums">
										{formatTemperature(snapshot.current.apparentTemperatureC)}
									</span>
								</Badge>
							</Tooltip.Trigger>
							<Tooltip.Content>
								<p>Apparent Temperature</p>
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>

					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								<Badge variant="secondary">
									<Droplets class="size-4 text-muted-foreground" aria-hidden="true" />
									<span class="font-medium tabular-nums">
										{Math.round(snapshot.current.humidity)}%
									</span>
								</Badge>
							</Tooltip.Trigger>
							<Tooltip.Content>
								<p>Humidity</p>
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>

					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								<Badge variant="secondary">
									<Wind class="size-4 text-muted-foreground" aria-hidden="true" />
									<span class="font-medium tabular-nums">
										{snapshot.current.windSpeedKmh === null
											? '—'
											: `${Math.round(snapshot.current.windSpeedKmh)} km/h`}
									</span>
								</Badge>
							</Tooltip.Trigger>
							<Tooltip.Content>
								<p>Wind Speed</p>
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>

					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								<Badge variant="secondary">
									<Sun class="size-4 text-muted-foreground" aria-hidden="true" />
									<span class="font-medium tabular-nums">{snapshot.current.uvIndex ?? '—'}</span>
								</Badge>
							</Tooltip.Trigger>
							<Tooltip.Content>
								<p>Uv Index</p>
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>

					<Tooltip.Provider>
						<Tooltip.Root>
							<Tooltip.Trigger>
								<Badge variant="secondary">
									<Eye class="size-4 text-muted-foreground" aria-hidden="true" />
									<span class="font-medium tabular-nums">
										{snapshot.current.visibilityKm === null
											? '—'
											: `${snapshot.current.visibilityKm.toFixed(1)} km`}
									</span>
								</Badge>
							</Tooltip.Trigger>
							<Tooltip.Content>
								<p>visibility</p>
							</Tooltip.Content>
						</Tooltip.Root>
					</Tooltip.Provider>
				</dl>

				<!-- 7-day forecast: 2 rows x 7 columns inside shadcn Table -->
				{#if snapshot.daily.length > 0}
					{const days = $derived(snapshot.daily.slice(0, 7))}
					<div class="w-full overflow-x-auto">
						<Table.Root class="min-w-[420px] table-fixed sm:min-w-0">
							<Table.Header>
								<Table.Row class="border-b border-border/50 hover:bg-transparent">
									{#each days as day (day.date)}
										<Table.Head
											class="h-6 px-1 text-center text-xs font-medium tracking-wider text-muted-foreground sm:px-2"
										>
											{capitalizeFirstOnly(formatDayName(day))}
										</Table.Head>
									{/each}
								</Table.Row>
							</Table.Header>
							<Table.Body>
								<Table.Row class="hover:bg-transparent">
									{#each days as day (day.date)}
										{const condition = $derived(getWeatherDescription(day.weatherCode, true))}
										{const DayIcon = $derived(condition.icon)}
										<Table.Cell class="px-1 text-center align-middle sm:px-2">
											<div class="flex flex-col items-center gap-1.5">
												<DayIcon
													class="size-4 text-foreground/90"
													aria-label={condition.label}
													role="img"
												/>
												<div class="flex items-center gap-1 text-xs tabular-nums">
													<span class="font-semibold text-foreground">
														{formatTemperature(day.tempMaxC)}
													</span>
													<span class="text-muted-foreground">
														{formatTemperature(day.tempMinC)}
													</span>
												</div>
											</div>
										</Table.Cell>
									{/each}
								</Table.Row>
							</Table.Body>
						</Table.Root>
					</div>
				{/if}
			{:else}
				<p class="py-6 text-center text-sm text-muted-foreground">
					Weather data is not available yet.
				</p>
			{/if}
		</Card.Content>
	</Card.Root>
</section>
