<script lang="ts">
	import { Root } from '#lib/components/ui/button/index.ts';
	import * as Card from '../../components/ui/card';

	/**
	 * State to hold the current date and time
	 */
	let now = $state(new Date());

	$effect(() => {
		const id = setInterval(() => {
			now = new Date();
		}, 1000);

		return () => clearInterval(id);
	});

	/**
	 * Formated time string
	 */
	const formattedTime = $derived(
		new Intl.DateTimeFormat('en-US', {
			hour: 'numeric',
			minute: '2-digit',
			hour12: true
		}).format(now)
	);

	/**
	 * Formated date string
	 */
	const formattedDate = $derived(
		new Intl.DateTimeFormat('en-US', {
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		}).format(now)
	);
</script>

<section class="h-full w-full min-w-0">
	<Card.Root class="h-full w-full min-w-0">
		<Card.Content class="flex h-full min-w-0 items-center justify-center">
			<div class="flex w-full flex-col items-center justify-center gap-1">
				<time class="text-center text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
					{formattedTime}
				</time>
				<time class="text-center text-sm font-medium text-muted-foreground sm:text-base">
					{formattedDate}
				</time>
			</div>
		</Card.Content>
	</Card.Root>
</section>
