/**
 * Countries with official Google Street View coverage, by their names in
 * Natural Earth's country shapes (as shipped in the world-atlas package).
 * Approximate and hand-kept: coverage changes over time.
 */
export const STREET_VIEW_COUNTRIES = new Set([
  // Americas
  'United States of America', 'Canada', 'Mexico', 'Guatemala', 'Puerto Rico', 'Dominican Rep.',
  'Colombia', 'Ecuador', 'Peru', 'Bolivia', 'Chile', 'Argentina', 'Uruguay', 'Brazil',
  // Europe
  'United Kingdom', 'Ireland', 'Iceland', 'Norway', 'Sweden', 'Finland', 'Denmark', 'Estonia', 'Latvia',
  'Lithuania', 'Poland', 'Germany', 'Netherlands', 'Belgium', 'Luxembourg', 'France', 'Spain', 'Portugal',
  'Italy', 'Switzerland', 'Austria', 'Czechia', 'Slovakia', 'Hungary', 'Slovenia', 'Croatia',
  'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Macedonia', 'Albania', 'Greece', 'Bulgaria', 'Romania',
  'Ukraine', 'Russia', 'Kosovo',
  // Asia and the Middle East
  'Turkey', 'Israel', 'Palestine', 'Jordan', 'Lebanon', 'United Arab Emirates', 'Qatar', 'Oman',
  'Kazakhstan', 'Kyrgyzstan', 'Mongolia', 'India', 'Sri Lanka', 'Bangladesh', 'Bhutan', 'Nepal',
  'Thailand', 'Cambodia', 'Laos', 'Vietnam', 'Malaysia', 'Indonesia', 'Philippines',
  'Japan', 'South Korea', 'Taiwan',
  // Africa
  'South Africa', 'Lesotho', 'eSwatini', 'Botswana', 'Namibia', 'Kenya', 'Uganda', 'Rwanda', 'Tanzania',
  'Ghana', 'Nigeria', 'Senegal', 'Tunisia', 'Madagascar',
  // Some coverage near borders, though the game no longer picks spots there
  'Togo', 'Mauritania', 'Mozambique',
  // Oceania
  'Australia', 'New Zealand',
  // Small places only in the finer 1:50m outlines the game picks spots from
  'Malta', 'Andorra', 'Monaco', 'San Marino', 'Liechtenstein', 'Faeroe Is.', 'Isle of Man', 'Jersey',
  'Guernsey', 'Åland', 'Singapore', 'Hong Kong', 'Macao', 'U.S. Virgin Is.', 'Guam', 'N. Mariana Is.',
  'American Samoa', 'Curaçao', 'Bermuda',
])
