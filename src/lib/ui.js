// Tailwind class strings shared by several components, so buttons, cards and
// fields look the same everywhere. Tailwind picks these up from this file.

const btnLook = 'rounded-full border-2 font-semibold disabled:cursor-not-allowed disabled:opacity-55'
const btnWhite = `${btnLook} border-ink bg-white text-ink`
const btnPad = 'px-[1.2rem] py-[0.6rem]'

export const ui = {
  btn: `${btnWhite} ${btnPad}`,
  btnPrimary: `${btnLook} ${btnPad} border-brand bg-brand text-white`,
  /** Square Street View control button. */
  svBtn: `${btnWhite} h-11 min-w-11 px-[0.6rem] text-[1.3rem] compact:h-10 compact:min-w-10 compact:text-[1.1rem]`,
  /** Full-screen centred layout for the menu-style screens; scrolls when the card is taller than the window. */
  screen: 'grid min-h-full place-items-center px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]',
  /** Card body; pair it with cardNarrow or cardWide for the width. */
  card: 'relative grid w-full grid-cols-[minmax(0,1fr)] gap-[0.9rem] rounded-[20px] bg-paper p-8 compact:px-5 compact:py-7 shadow-[0_20px_50px_rgb(0_0_0/0.3)]',
  /** Round "i" in a card's top right corner, and the window it opens. */
  infoBtn:
    "absolute top-3 right-3 grid size-8 place-items-center rounded-full border-2 border-brand bg-white font-serif text-[1.05rem] font-bold text-brand italic after:absolute after:content-[''] after:-inset-2",
  /** The gear in the start card's other top corner: no circle, but 44px to tap, centred level with the "i". */
  settingsBtn: 'absolute top-1.5 left-1.5 grid size-11 place-items-center text-brand',
  closeBtn: "relative after:absolute after:content-[''] after:-inset-2 grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-white text-ink",
  dialog:
    'm-auto max-h-[90dvh] w-[min(440px,92vw)] overflow-hidden rounded-[18px] bg-paper text-left text-ink backdrop:bg-black/50',
  /** The windows over the start card are a little narrower than it: dialogHome on tablets, and dialogColumns too when the card has two columns. */
  dialogHome: 'sm:w-[540px]',
  dialogColumns: 'lg:w-[900px] xl:w-[1160px]',
  cardNarrow: 'max-w-[420px]',
  /** Challenge menu: wide enough for its form in two columns, so it fits a laptop screen. */
  cardWide: 'max-w-[600px]',
  /** Added to either on computers: room for two columns, and less space around things in a low window, so the whole start card shows without scrolling. */
  cardColumns: 'lg:max-w-[960px] xl:max-w-[1240px] low:gap-3 low:py-5',
  /** A list that takes as many columns as there's room for, read across. Each row draws a line above it, and the first one's is cut off. */
  listColumns: 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-x-8 [clip-path:inset(0_-0.5rem_-0.5rem)]',
  listItem: '-mt-px border-t border-[#e5e0cf]',
  columns: 'grid min-w-0 gap-[0.9rem] lg:grid-cols-2 lg:gap-x-6',
  /** For small text buttons: a fingertip's height to tap, with the look and the layout unchanged. */
  tapLink: "relative after:absolute after:content-[''] after:-inset-x-1 after:inset-y-[-0.8rem]",
  title: 'text-center text-[2rem] font-bold',
  /** Paragraph with the browser's default spacing above and below. */
  para: 'my-[1em]',
  muted: 'text-[#6b7280]',
  small: 'text-[0.85rem]',
  /** The same inside a card's grid, which has its own spacing. */
  cardError: 'text-urgent',
  errorText: 'my-[1em] text-urgent',
  note: 'rounded-[10px] bg-[#fef3c7] px-[0.9rem] py-[0.7rem]',
  tabs: 'grid grid-cols-2 gap-1 rounded-full bg-[#e5e7eb] p-1',
  tab: 'rounded-full p-[0.45rem] font-semibold text-ink',
  tabOn: 'bg-white shadow-[0_1px_3px_rgb(0_0_0/0.2)]',
  label: 'grid gap-[0.3rem] font-semibold',
  input: 'w-full min-w-0 rounded-lg border border-[#d1d5db] bg-white p-2',
  /** fieldset box on the challenge menu; min-w-0 stops Firefox stretching the card. */
  box: 'grid min-w-0 gap-[0.7rem] rounded-xl border border-[#d1d5db] px-[0.9rem] pt-[0.7rem] pb-[0.9rem]',
  legend: 'px-[0.3rem] font-bold',
  /** Today's daily and Your daily, which stand out on computers: they fill the start card's left column. */
  dailyBox: 'border-brand lg:border-2 lg:bg-white lg:text-center',
  dailyLegend: 'lg:mx-auto lg:text-xl',
  joinRow: 'flex gap-2',
  codeInput: 'flex-1 text-center font-bold tracking-[0.3em] uppercase',

  /** In place of the Guess button until there's a pin: solid, so it can be read over any photo. */
  pinPrompt: `${btnPad} rounded-full border-2 border-ink bg-paper font-semibold text-ink cursor-not-allowed`,

  // Play screen overlays sit above Street View (z-2).
  play: 'relative h-full',
  hud: 'absolute top-3 left-1/2 z-2 flex -translate-x-1/2 gap-[1.2rem] rounded-full bg-paper/92 px-[1.2rem] py-2 font-bold whitespace-nowrap compact:top-[max(0.75rem,env(safe-area-inset-top))] compact:gap-3 compact:px-3 compact:py-1.5 compact:text-[0.85rem]',
  returnBtn: `${btnWhite} ${btnPad} absolute top-3 left-3 z-2 compact:top-[max(0.75rem,env(safe-area-inset-top))] compact:left-[max(0.75rem,env(safe-area-inset-left))] compact:size-9 compact:p-0`,
  exitBtn: `${btnWhite} absolute top-3 right-3 z-2 px-[0.8rem] py-[0.35rem] text-[0.9rem] compact:top-[max(0.75rem,env(safe-area-inset-top))] compact:right-[max(0.75rem,env(safe-area-inset-right))] compact:size-9 compact:p-0`,

  // Result and summary screens.
  result: 'relative h-full',
  resultMap: 'absolute inset-0',
  resultPanel:
    'absolute bottom-6 left-1/2 w-[min(460px,92vw)] -translate-x-1/2 rounded-[18px] bg-paper px-6 py-[1.2rem] text-center shadow-[0_10px_30px_rgb(0_0_0/0.3)] compact:bottom-[max(0.75rem,env(safe-area-inset-bottom))] compact:px-4 compact:py-3',
  big: 'mb-[0.6rem] text-[1.6rem] font-extrabold',
  /** The landmark's name on a Famous places result. */
  landmark: 'mb-1 pr-8 text-lg font-semibold text-brand',
  bar: 'h-2.5 overflow-hidden rounded-full bg-[#e5e7eb]',
  barFill: 'h-full bg-linear-to-r from-accent to-brand',
  table: 'mt-[0.6rem] mb-4 w-full',
  td: 'py-1 text-left',
  tdNum: 'py-1 text-right font-bold',
  row: 'flex justify-center gap-[0.6rem]',
  dot: 'inline-block size-3 rounded-full border-2 border-ink align-middle',

  overlay:
    'fixed inset-0 z-10 grid place-content-center gap-4 bg-brand/85 text-center text-[1.3rem] font-bold text-white',
  overlayError:
    'fixed inset-0 z-10 grid place-content-center gap-4 bg-[rgb(127_29_29/0.9)] text-center text-[1.3rem] font-bold text-white',
}
