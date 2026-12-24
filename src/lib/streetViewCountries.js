/**
 * Countries with official Google Street View coverage, by their names in
 * Natural Earth's country shapes (as shipped in the world-atlas package).
 * Approximate and hand-kept: coverage changes over time. Togo, Mauritania
 * and Mozambique are left out: Google has only a little near their borders,
 * so Move around rounds there mostly missed (No move rounds still use them).
 * Madagascar and Guernsey are left out too (December 2026): a 2,000-round
 * test never landed in either. Google has almost nothing in Madagascar, and
 * Guernsey's Street View is all community-made drives, not Google's own.
 * So is Tanzania: Google covers so little of it that a 25,000-round test lost
 * a fifth of its turns, and the rest kept landing in the same few areas.
 */
export const STREET_VIEW_COUNTRIES = new Set([
  // Americas
  'United States of America', 'Canada', 'Mexico', 'Guatemala', 'Costa Rica', 'Panama', 'Puerto Rico', 'Dominican Rep.',
  'Colombia', 'Ecuador', 'Peru', 'Bolivia', 'Chile', 'Argentina', 'Paraguay', 'Uruguay', 'Brazil',
  // Europe
  'United Kingdom', 'Ireland', 'Iceland', 'Norway', 'Sweden', 'Finland', 'Denmark', 'Estonia', 'Latvia',
  'Lithuania', 'Poland', 'Germany', 'Netherlands', 'Belgium', 'Luxembourg', 'France', 'Spain', 'Portugal',
  'Italy', 'Switzerland', 'Austria', 'Czechia', 'Slovakia', 'Hungary', 'Slovenia', 'Croatia',
  'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Macedonia', 'Albania', 'Greece', 'Bulgaria', 'Romania',
  'Ukraine', 'Russia', 'Kosovo', 'Cyprus',
  // Asia and the Middle East
  'Turkey', 'Georgia', 'Israel', 'Palestine', 'Jordan', 'Lebanon', 'United Arab Emirates', 'Qatar', 'Oman',
  'Kazakhstan', 'Kyrgyzstan', 'Mongolia', 'India', 'Sri Lanka', 'Bangladesh', 'Bhutan', 'Nepal',
  'Thailand', 'Cambodia', 'Laos', 'Vietnam', 'Malaysia', 'Indonesia', 'Philippines',
  'Japan', 'South Korea', 'Taiwan',
  // Africa
  'South Africa', 'Lesotho', 'eSwatini', 'Botswana', 'Namibia', 'Kenya', 'Uganda', 'Rwanda',
  'Ghana', 'Nigeria', 'Senegal', 'Tunisia', 'São Tomé and Principe',
  // Oceania
  'Australia', 'New Zealand',
  // Small places only in the finer 1:50m outlines the game picks spots from
  'Malta', 'Andorra', 'Monaco', 'San Marino', 'Liechtenstein', 'Faeroe Is.', 'Isle of Man', 'Jersey',
  'Åland', 'Singapore', 'Hong Kong', 'Macao', 'U.S. Virgin Is.', 'Guam', 'N. Mariana Is.',
  'American Samoa', 'Curaçao', 'Bermuda',
])
