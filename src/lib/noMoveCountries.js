/**
 * Countries the game adds in No move rounds, by their names in Natural
 * Earth's shapes. Google hasn't driven most of these, but people have posted
 * enough 360° photos there for a round that stays on one spot. Hand-kept from
 * a sample in December 2026: random points in each country, through the same
 * checks as the game, keeping those where at least 40% found a usable photo.
 * Too sparse: North Korea, Libya, Chad, Mali, Niger, Angola, Greenland, both
 * Congos and a few more.
 */
export const NO_MOVE_EXTRAS = {
  // Madagascar, Guernsey and Macao: in No move only, as Google itself has almost nothing there.
  europe: ['Belarus', 'Moldova', 'Cyprus', 'N. Cyprus', 'Guernsey'],
  asia: [
    'Afghanistan', 'Armenia', 'Azerbaijan', 'Bahrain', 'Brunei', 'China', 'Georgia', 'Iran', 'Iraq', 'Kuwait',
    'Macao', 'Maldives', 'Myanmar', 'Pakistan', 'Saudi Arabia', 'Syria', 'Tajikistan', 'Timor-Leste',
    'Turkmenistan', 'Uzbekistan', 'Yemen',
  ],
  africa: [
    'Algeria', 'Benin', 'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cameroon',
    'Comoros', "Côte d'Ivoire", 'Djibouti', 'Egypt',
    'Ethiopia', 'Gabon', 'Gambia', 'Guinea', 'Liberia', 'Madagascar', 'Malawi', 'Mauritania',
    'Mauritius', 'Morocco', 'Mozambique', 'Seychelles', 'Sierra Leone',
    'Somaliland', 'Sudan', 'São Tomé and Principe', 'Togo', 'Zambia', 'Zimbabwe',
  ],
  /** Only in World: the Americas, Oceania and remote islands. */
  elsewhere: [
    'Anguilla', 'Antigua and Barb.', 'Aruba', 'Bahamas', 'Belize', 'British Virgin Is.', 'Cayman Is.',
    'Cook Is.', 'Costa Rica', 'Cuba', 'Dominica', 'El Salvador', 'Fiji', 'Fr. Polynesia',
    'Grenada', 'Guyana', 'Haiti', 'Honduras', 'Jamaica', 'Marshall Is.', 'Micronesia',
    'Montserrat', 'Nauru', 'New Caledonia', 'Nicaragua', 'Niue', 'Norfolk Island', 'Palau', 'Panama',
    'Papua New Guinea', 'Paraguay', 'Pitcairn Is.', 'Saint Helena', 'Saint Lucia', 'Samoa', 'Sint Maarten',
    'Solomon Is.', 'St-Barthélemy', 'St-Martin', 'St. Kitts and Nevis', 'St. Pierre and Miquelon',
    'St. Vin. and Gren.', 'Suriname', 'Tonga', 'Trinidad and Tobago', 'Turks and Caicos Is.', 'Vanuatu',
    'Venezuela',
  ],
}
