<script lang="ts">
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

<div class="flex flex-col gap-1">
	<time class="text-center text-5xl font-bold tracking-tight">
		{formattedTime}
	</time>
	<time class="text-center text-base font-medium">
		{formattedDate}
	</time>
</div>
