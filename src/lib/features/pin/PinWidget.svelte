<script lang="ts">
	import { Ellipsis, GlobeIcon, Pencil, PlusIcon, Trash } from '@lucide/svelte/icons';
	import { Button, buttonVariants } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { cn } from '#lib/utils.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { onMount } from 'svelte';
	import type { Pin } from './pin.types';
	import {
		createBookmarkBarSite,
		isBookmarksApiAvailable,
		loadBookmarkBarPins,
		moveBookmarkBarSite,
		removeBookmarkBarSite,
		subscribeBookmarkBarChanges,
		updateBookmarkBarSite
	} from './pin.api';

	let pins = $state<Pin[]>([]); // used to store the list of pins
	let draggingId = $state<string | null>(null); // used to track the id of the pin being dragged
	let dropTargetId = $state<string | null>(null); // used to track the id of the pin being dropped onto
	let didDrag = $state(false); // used to track whether the pin is being dragged
	let isReordering = $state(false); // used to track whether the pin is being reordered
	let reorderError = $state(''); // used to track whether there is an error during pin reorder
	let failedIcons = $state<Record<string, boolean>>({}); // used to track whether there is an error during pin creation
	let deleteErrors = $state<Record<string, string>>({}); // used to track whether there is an error during pin deletion
	let apiUnavailable = $state(false); // used to track whether the bookmarks API is unavailable
	let isPinDialogOpen = $state(false); // used to track whether the pin dialog is open
	let dialogMode = $state<'create' | 'edit'>('create'); // used to track the mode of the pin dialog
	let editingPinId = $state<string | null>(null); // used to track the id of the pin being edited
	let siteName = $state(''); // used to track the site name of the pin being edited
	let siteUrl = $state(''); // used to track the site URL of the pin being edited
	let nameError = $state(''); // used to track the name error of the pin being edited
	let urlError = $state(''); // used to track the URL error of the pin being edited
	let formError = $state(''); // used to track the form error of the pin being edited
	let isSubmitting = $state(false); // used to track whether the pin form is being submitted

	/** Load the bookmark pins, or clear them when the bookmarks API is unavailable. */
	async function refreshPins() {
		apiUnavailable = !isBookmarksApiAvailable();
		pins = apiUnavailable ? [] : await loadBookmarkBarPins();
	}

	/** Clear form values and validation state, restoring create mode. */
	function resetPinForm() {
		siteName = '';
		siteUrl = '';
		nameError = '';
		urlError = '';
		formError = '';
		isSubmitting = false;
		dialogMode = 'create';
		editingPinId = null;
	}

	/** Reset the form and open the dialog for creating a pin. */
	function openCreateDialog() {
		resetPinForm();
		isPinDialogOpen = true;
	}

	/**
	 * Populate the form with an existing pin and open it for editing.
	 * @param pin - Pin whose title and URL should be edited.
	 */
	function openEditDialog(pin: Pin) {
		dialogMode = 'edit';
		editingPinId = pin.id;
		siteName = pin.title;
		siteUrl = pin.url;
		nameError = '';
		urlError = '';
		formError = '';
		isPinDialogOpen = true;
	}

	/**
	 * Reset the form when the dialog closes.
	 * @param open - Whether the dialog remains open.
	 */
	function handleDialogOpenChange(open: boolean) {
		if (!open) resetPinForm();
	}

	/**
	 * Validate and persist the form, reporting failures in the appropriate field or form state.
	 * @param event - Submit event whose default navigation is prevented.
	 */
	async function handleSubmitPin(event: SubmitEvent) {
		event.preventDefault();
		nameError = siteName.trim() ? '' : 'Enter a name for this pin.';
		urlError = siteUrl.trim() ? '' : 'Enter a valid URL, such as https://example.com.';
		formError = '';

		if (nameError || urlError || isSubmitting) return;

		// Check if the pin is being edited and if the ID is provided.
		if (dialogMode === 'edit' && !editingPinId) {
			formError = 'Could not update the pin. Please try again.';
			return;
		}

		isSubmitting = true;

		try {
			const input = { title: siteName, url: siteUrl };
			if (dialogMode === 'edit' && editingPinId) {
				await updateBookmarkBarSite(editingPinId, input);
			} else {
				await createBookmarkBarSite(input);
			}
			resetPinForm();
			isPinDialogOpen = false;
		} catch (error) {
			const message =
				error instanceof Error
					? error.message
					: dialogMode === 'edit'
						? 'Could not update the pin. Please try again.'
						: 'Could not add the pin. Please try again.';
			if (message.startsWith('Enter a valid URL') || message.startsWith('URL must')) {
				urlError = message;
			} else if (message.startsWith('Enter a name')) {
				nameError = message;
			} else {
				formError = message;
			}
		} finally {
			isSubmitting = false;
		}
	}

	/**
	 * Delete a pin and retain a user-facing error if the bookmarks API rejects the request.
	 * @param pin - Pin to remove.
	 */
	async function handleDeletePin(pin: Pin) {
		deleteErrors[pin.id] = '';
		try {
			await removeBookmarkBarSite(pin.id);
			delete deleteErrors[pin.id];
		} catch {
			deleteErrors[pin.id] = 'Could not delete the pin. Please try again.';
		}
	}

	/**
	 * Start dragging a pin unless a reorder is already in progress.
	 * @param event - Native drag-start event; canceled while reordering.
	 * @param pinId - ID written to the drag data transfer.
	 */
	function handleDragStart(event: DragEvent, pinId: string) {
		if (isReordering) {
			event.preventDefault();
			return;
		}

		draggingId = pinId;
		dropTargetId = null;
		didDrag = false;
		reorderError = '';
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', pinId);
		}
	}

	/**
	 * Allow a drop and update the current visual drop target.
	 * @param event - Native drag-over event.
	 * @param pinId - ID of the pin currently under the pointer.
	 */
	function handleDragOver(event: DragEvent, pinId: string) {
		event.preventDefault();
		dropTargetId = draggingId && draggingId !== pinId ? pinId : null;
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
	}

	/**
	 * Optimistically move a pin, persist its new index, and restore the prior order on failure.
	 * @param event - Native drop event whose default behavior is prevented.
	 * @param targetId - ID of the destination pin.
	 */
	async function handleDrop(event: DragEvent, targetId: string) {
		event.preventDefault();
		const sourceId = draggingId;
		if (!sourceId || sourceId === targetId || isReordering) {
			dropTargetId = null;
			return;
		}

		const sourceIndex = pins.findIndex(
			/** Find the pin being dragged by its ID. */
			(pin) => pin.id === sourceId
		);
		const targetIndex = pins.findIndex(
			/** Find the destination pin by its ID. */
			(pin) => pin.id === targetId
		);
		if (sourceIndex < 0 || targetIndex < 0) {
			dropTargetId = null;
			return;
		}

		const previousOrder = [...pins];
		const reorderedPins = [...pins];
		const [movingPin] = reorderedPins.splice(sourceIndex, 1);
		const destinationIndex = targetIndex;
		reorderedPins.splice(destinationIndex, 0, movingPin);

		// Apply the visual reorder before awaiting the bookmarks API; restore it if persistence fails.
		pins = reorderedPins;
		reorderError = '';
		isReordering = true;
		try {
			await moveBookmarkBarSite(sourceId, destinationIndex);
		} catch {
			pins = previousOrder;
			reorderError = 'Could not reorder the pin. Please try again.';
		} finally {
			isReordering = false;
			draggingId = null;
			dropTargetId = null;
		}
	}

	/** Clear drag state and briefly suppress the click that browsers may dispatch after dragging. */
	function handleDragEnd() {
		if (draggingId) {
			didDrag = true;
			window.setTimeout(
				/**
				 * Clear the drag-click suppression after the browser's post-drag click event.
				 */
				() => {
					didDrag = false;
				},
				0
			);
		}
		draggingId = null;
		dropTargetId = null;
	}

	/**
	 * Prevent navigation when a click is part of an active or just-completed drag.
	 * @param event - Click event on the pin link.
	 */
	function handleCardClick(event: MouseEvent) {
		if (!draggingId && !didDrag) return;
		event.preventDefault();
		didDrag = false;
	}

	/**
	 * Clear a drop highlight only when the pointer leaves the entire pin card.
	 * @param event - Native drag-leave event.
	 * @param pinId - ID of the card being left.
	 */
	function handleDragLeave(event: DragEvent, pinId: string) {
		const currentTarget = event.currentTarget;
		const relatedTarget = event.relatedTarget;
		if (
			currentTarget instanceof HTMLElement &&
			relatedTarget instanceof Node &&
			currentTarget.contains(relatedTarget)
		) {
			return;
		}
		if (dropTargetId === pinId) dropTargetId = null;
	}

	/**
	 * Build the Google favicon service URL for a hostname.
	 * @param hostname - Host whose favicon should be requested.
	 * @returns Encoded favicon URL.
	 */
	function getFaviconUrl(hostname: string): string {
		return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
	}

	onMount(
		/**
		 * Load pins on mount and subscribe to bookmark changes for subsequent refreshes.
		 * @returns Cleanup function provided by the bookmark-change subscription.
		 */
		() => {
			void refreshPins();
			return subscribeBookmarkBarChanges(
				/** Refresh the displayed pins when the bookmarks bar changes. */
				() => void refreshPins()
			);
		}
	);
</script>

<section class="w-full min-w-0">
	<Dialog.Root bind:open={isPinDialogOpen} onOpenChange={handleDialogOpenChange}>
		<section class="mx-auto flex w-full min-w-0 flex-col items-center" aria-label="Pinned sites">
			{#if apiUnavailable}
				<p class="text-center text-xs text-muted-foreground">
					The <code>chrome.bookmarks</code> API is unavailable.
				</p>
			{:else}
				<ul
					class="grid w-full grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3 md:grid-cols-7 lg:grid-cols-9"
				>
					{#each pins as pin (pin.id)}
						<li
							class="min-w-0"
							ondragover={/**
- Forward drag-over events with this card's ID as the potential destination.
- @param event - Native drag-over event.
							 */
							(event) => handleDragOver(event, pin.id)}
							ondragleave={/**
- Forward drag-leave events with this card's ID for highlight cleanup.
- @param event - Native drag-leave event.
							 */
							(event) => handleDragLeave(event, pin.id)}
							ondrop={/**
- Forward drops to the reorder handler without returning its promise.
- @param event - Native drop event.
							 */
							(event) => void handleDrop(event, pin.id)}
						>
							<div class="relative min-w-0">
								<Button
									href={pin.url}
									variant="outline"
									title={pin.title}
									aria-label={`${pin.title}. Drag to reorder.`}
									draggable={!isReordering}
									ondragstart={/**
- Start dragging this card while preserving its ID for reorder handling.
- @param event - Native drag-start event.
									 */
									(event: DragEvent) => handleDragStart(event, pin.id)}
									ondragend={handleDragEnd}
									onclick={handleCardClick}
									class={cn(
										'group flex aspect-square h-auto w-full min-w-0 flex-col items-center justify-center gap-1.5 overflow-hidden p-2 transition-[opacity,box-shadow,border-color]',
										draggingId === pin.id && 'opacity-50 ring-2 ring-primary',
										dropTargetId === pin.id && 'border-primary bg-accent ring-2 ring-primary'
									)}
								>
									<span
										class="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted/60"
									>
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
												onerror={/**
- Record an unavailable favicon so the globe fallback is shown.
												 */
												() => {
													failedIcons[pin.id] = true;
												}}
											/>
										{/if}
									</span>

									<span
										class="w-full min-w-0 truncate text-center text-xs leading-tight font-medium"
									>
										{pin.title}
									</span>
								</Button>

								<DropdownMenu.Root>
									<DropdownMenu.Trigger
										type="button"
										class={cn(
											buttonVariants({ variant: 'ghost', size: 'icon' }),
											'absolute top-1 right-1 z-10 size-7'
										)}
										aria-label="Pin options"
										draggable={false}
										ondragstart={/**
- Cancel dragging and bubbling from the options control to the card.
- @param event - Native drag-start event.
										 */
										(event: DragEvent) => {
											event.preventDefault();
											event.stopPropagation();
										}}
										onclick={/**
- Keep the options trigger click from activating the pin link.
- @param event - Click event on the options trigger.
										 */
										(event: MouseEvent) => event.stopPropagation()}
									>
										<Ellipsis aria-hidden="true" />
									</DropdownMenu.Trigger>
									<DropdownMenu.Content
										align="end"
										sideOffset={4}
										class="z-50 min-w-32 rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
										onclick={/**
- Keep menu clicks from activating the underlying pin link.
- @param event - Click event inside the menu.
										 */
										(event: MouseEvent) => event.stopPropagation()}
									>
										<DropdownMenu.Group>
											<DropdownMenu.Item
												class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent hover:text-accent-foreground"
												onSelect={/** Open the editor with this menu item's pin. */
												() => openEditDialog(pin)}
											>
												<Pencil aria-hidden="true" />
												Edit
											</DropdownMenu.Item>
											<DropdownMenu.Item
												class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-destructive outline-none hover:bg-accent"
												onSelect={/** Delete this menu item's pin without returning the promise. */
												() => void handleDeletePin(pin)}
											>
												<Trash aria-hidden="true" />
												Delete
											</DropdownMenu.Item>
										</DropdownMenu.Group>
									</DropdownMenu.Content>
								</DropdownMenu.Root>
							</div>
							{#if deleteErrors[pin.id]}
								<p class="mt-1 text-center text-xs break-words text-destructive" role="alert">
									{deleteErrors[pin.id]}
								</p>
							{/if}
						</li>
					{/each}
					<li class="min-w-0">
						<Dialog.Trigger
							type="button"
							title="Add new pin"
							aria-label="Add new pin"
							class={cn(
								buttonVariants({ variant: 'outline' }),
								'group flex aspect-square h-auto w-full min-w-0 flex-col items-center justify-center gap-1.5 overflow-hidden p-2'
							)}
							onclick={openCreateDialog}
						>
							<PlusIcon class="size-5 shrink-0" aria-hidden="true" />
							<span class="w-full min-w-0 truncate text-center text-xs font-medium">
								Add new pin
							</span>
						</Dialog.Trigger>
					</li>
				</ul>
				{#if reorderError}
					<p class="mt-3 text-center text-sm text-destructive" role="alert">{reorderError}</p>
				{/if}
			{/if}
		</section>

		<Dialog.Content class="max-w-[calc(100vw-2rem)] sm:max-w-md">
			<Dialog.Header>
				<Dialog.Title>{dialogMode === 'edit' ? 'Edit pin' : 'Add new pin'}</Dialog.Title>
				<Dialog.Description>
					{dialogMode === 'edit'
						? 'Update this website in your bookmarks bar.'
						: 'Add a website to your bookmarks bar.'}
				</Dialog.Description>
			</Dialog.Header>

			<form class="grid gap-5" onsubmit={handleSubmitPin}>
				<div class="grid gap-4">
					<div class="grid gap-2">
						<label for="pin-name" class="text-sm font-medium">Name</label>
						<Input
							id="pin-name"
							bind:value={siteName}
							placeholder="e.g. GitHub"
							autocomplete="off"
							aria-invalid={Boolean(nameError)}
							aria-describedby={nameError ? 'pin-name-error' : undefined}
						/>
						{#if nameError}
							<p id="pin-name-error" class="text-sm text-destructive" role="alert">{nameError}</p>
						{/if}
					</div>

					<div class="grid gap-2">
						<label for="pin-url" class="text-sm font-medium">URL</label>
						<Input
							id="pin-url"
							bind:value={siteUrl}
							type="text"
							inputmode="url"
							placeholder="https://example.com"
							autocomplete="url"
							aria-invalid={Boolean(urlError)}
							aria-describedby={urlError ? 'pin-url-error' : undefined}
						/>
						{#if urlError}
							<p id="pin-url-error" class="text-sm text-destructive" role="alert">{urlError}</p>
						{/if}
					</div>

					{#if formError}
						<p class="text-sm text-destructive" role="alert">{formError}</p>
					{/if}
				</div>

				<Dialog.Footer>
					<Dialog.Close
						type="button"
						class={buttonVariants({ variant: 'outline' })}
						disabled={isSubmitting}
					>
						Cancel
					</Dialog.Close>
					<Button type="submit" variant="default" disabled={isSubmitting}>
						{dialogMode === 'edit' ? 'Save changes' : 'Add pin'}
					</Button>
				</Dialog.Footer>
			</form>
		</Dialog.Content>
	</Dialog.Root>
</section>
