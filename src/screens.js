/**
 * Every screen and window past the first one, as one download: main.js asks
 * for it once the start screen is up, through deferred.js, the only file that
 * imports this one.
 */
export { default as BadgesPage } from './components/account/BadgesPage.vue'
export { default as ChallengeGame } from './components/challenge/ChallengeGame.vue'
export { default as GameSummary } from './components/GameSummary.vue'
export { default as HowToPlayRules } from './components/HowToPlayRules.vue'
export { default as PastPage } from './components/challenge/PastPage.vue'
export { default as PlayScreen } from './components/PlayScreen.vue'
export { default as RoundResult } from './components/RoundResult.vue'
export { default as ScoringRules } from './components/ScoringRules.vue'
export { default as SettingsDialog } from './components/account/SettingsDialog.vue'
export { default as YesterdayTop } from './components/challenge/YesterdayTop.vue'
