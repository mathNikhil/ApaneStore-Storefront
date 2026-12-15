// Plain-words rules shown to customers: when the clock starts, who pays for delivery, and how late fees work.
export function handoverNotes(settings = {}) {
  const mode = settings.handoverMode || 'walkin';
  const grace = Number(settings.graceHours) || 0;
  const late = Number(settings.lateFeePercent) > 0;
  const lines = [];
  if (mode === 'walkin') {
    lines.push('Collect the item from the store and bring it back there.');
    lines.push('Your rental time starts when the store hands it to you, not on the start time you pick.');
  } else if (mode === 'company_delivery') {
    lines.push('We deliver it to you and collect it afterwards at no extra charge.');
    lines.push('Your rental time starts when the item is delivered to you, not on the start time you pick.');
  } else {
    lines.push('We deliver it to you and collect it afterwards. Delivery and pickup charges are paid by you and agreed with the store.');
    lines.push('Your rental time starts when the item is delivered to you, not on the start time you pick.');
  }
  if (late) {
    lines.push(grace > 0
      ? `Hand it back within ${grace} hours after your rental ends and there is no late fee. After that the late fee starts, for every started day.`
      : 'A late fee applies for every started day after your rental ends.');
  }
  return lines;
}
