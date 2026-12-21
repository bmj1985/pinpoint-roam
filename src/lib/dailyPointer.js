/**
 * Set when the card on a finished challenge (NextDailyCard.vue) sends someone
 * Home to find the daily: DailyCard.vue then has an outline, for that visit only.
 */
let pointing = false
export const pointToDaily = () => (pointing = true)
/** Whether this visit Home comes from the card, until DailyCard has taken it. */
export const isPointing = () => pointing
export function takePointer() {
  const was = pointing
  pointing = false
  return was
}
