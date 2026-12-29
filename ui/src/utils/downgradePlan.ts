/** Copy for the downgrade notice. The server decides which case applies. */
export function downgradeWarningBody(
  choosing: boolean,
  graceStarted: boolean,
  editingKeepers = false
): string {
  const keptLimit = graceStarted
    ? 'Groups you keep are limited to 1 GB now. New uploads stop once a group is over 1 GB, and older files over that limit are removed on this date.'
    : 'On this date, groups you keep are trimmed to 1 GB, oldest files first.';
  if (choosing && !editingKeepers) {
    return `You can keep up to two groups you own. The others are permanently removed, including their files. ${keptLimit} You can still download, delete files, or transfer a group.`;
  }
  if (choosing) {
    return `Check up to two groups to keep. Every unchecked group is permanently removed, including its files. ${keptLimit} You can still download, delete files, or transfer a group.`;
  }
  if (graceStarted) {
    return 'Groups you own are limited to 1 GB now. New uploads stop once a group is over 1 GB. Older files over that limit are removed on this date. You can still download, delete files, or transfer a group.';
  }
  return 'Groups you own become Small (1 GB). Files over that limit are removed, oldest first.';
}
