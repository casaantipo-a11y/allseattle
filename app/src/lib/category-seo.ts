// Directory SEO (01.12.2026): how a business category page is named for search.

/** A category page is indexed (and listed in the sitemap) from this many businesses; below it the
 *  page is `noindex, follow`. The only place the number is written. */
export const MIN_BUSINESSES_TO_INDEX = 3

export const isIndexableCount = (count: number | undefined) => (count ?? 0) >= MIN_BUSINESSES_TO_INDEX

/**
 * Category slug → the phrase an American types into Google. The page title is
 * "<phrase> in Seattle, WA" and the visible h1 "<phrase> in Seattle". Every category of
 * DIRECTORY_TREE (plus the two the team added by hand: pizzeria, kids-swimming-pools), Shopping
 * and Leisure has one. Keep the phrases unique across the site — two pages must not share a title
 * (checked 01.12.2026). A category not listed here keeps its plain name.
 */
export const CATEGORY_PHRASE: Record<string, string> = {
  // --- Directory: the 13 sections
  automotive: 'Automotive Services',
  'real-estate': 'Real Estate Services',
  'restaurants-food': 'Restaurants & Food',
  'beauty-health': 'Beauty & Health Services',
  'home-remodeling': 'Home Remodeling Services',
  'business-services': 'Business Services',
  'shopping-retail': 'Shopping & Retail Stores',
  'kids-family': 'Kids & Family Services',
  'entertainment-leisure': 'Entertainment & Leisure',
  'travel-tourism': 'Travel & Tourism Services',
  'jobs-education': 'Jobs & Education',
  'pets-animals': 'Pet Services',
  'local-services': 'Local Services',

  // --- Automotive
  'car-dealers': 'Car Dealerships',
  'auto-repair-service': 'Auto Repair Shops',
  'auto-parts': 'Auto Parts Stores',
  'tires-tire-shops': 'Tire Shops',
  'car-wash': 'Car Wash',
  'auto-detailing': 'Auto Detailing',
  'body-shops': 'Auto Body Shops',
  'auto-glass': 'Auto Glass Repair',
  towing: 'Towing Services',
  'car-rental': 'Car Rental',

  // --- Real Estate
  'real-estate-agents': 'Real Estate Agents',
  'real-estate-agencies': 'Real Estate Agencies',
  'homes-for-sale': 'Homes for Sale',
  rentals: 'Rental Properties',
  'property-management': 'Property Management Companies',
  'mortgage-loans': 'Mortgage Lenders',
  'home-builders-developers': 'Home Builders',

  // --- Restaurants & Food
  restaurants: 'Restaurants',
  cafes: 'Cafes',
  'coffee-shops': 'Coffee Shops',
  bars: 'Bars',
  bakeries: 'Bakeries',
  'fast-food': 'Fast Food Restaurants',
  'food-delivery': 'Food Delivery',
  catering: 'Catering Services',
  'grocery-stores': 'Grocery Stores',
  pizzeria: 'Pizza Places',

  // --- Beauty & Health
  'beauty-salons': 'Beauty Salons',
  barbershops: 'Barbershops',
  'nail-salons': 'Nail Salons',
  spas: 'Spas',
  'dental-clinics': 'Dentists',
  'medical-clinics': 'Medical Clinics',
  opticians: 'Opticians',
  'fitness-gyms': 'Gyms & Fitness Centers',

  // --- Home & Remodeling
  'general-contractors': 'General Contractors',
  painting: 'House Painters',
  plumbing: 'Plumbers',
  electrical: 'Electricians',
  hvac: 'HVAC Services',
  roofing: 'Roofing Contractors',
  'windows-doors': 'Windows & Doors',
  tile: 'Tile Installation',
  flooring: 'Flooring Installation',
  drywall: 'Drywall Contractors',
  cleaning: 'House Cleaning Services',
  landscaping: 'Landscaping Services',
  'furniture-interior': 'Furniture & Interior Design',

  // --- Business Services
  attorneys: 'Attorneys',
  accounting: 'Accountants',
  'tax-services': 'Tax Preparation Services',
  insurance: 'Insurance Agents',
  'financial-services': 'Financial Services',
  consulting: 'Business Consulting',
  'marketing-advertising': 'Marketing & Advertising Agencies',
  'it-services': 'IT Services',

  // --- Shopping & Retail
  'clothing-stores': 'Clothing Stores',
  shoes: 'Shoe Stores',
  electronics: 'Electronics Stores',
  furniture: 'Furniture Stores',
  jewelry: 'Jewelry Stores',
  gifts: 'Gift Shops',
  'home-goods': 'Home Goods Stores',
  grocery: 'Grocery Shops',
  'specialty-stores': 'Specialty Stores',
  'beauty-cosmetics': 'Beauty & Cosmetics Stores',
  'sporting-goods': 'Sporting Goods Stores',

  // --- Kids & Family
  daycares: 'Daycares & Childcare',
  preschools: 'Preschools',
  'kids-centers': 'Kids Activity Centers',
  tutoring: 'Tutoring Services',
  'kids-activities': 'Kids Activities',
  'childrens-stores': "Children's Stores",
  'family-services': 'Family Services',
  'kids-family-entertainment-centers': 'Kids Entertainment Centers',
  'kids-swimming-pools': 'Kids Swimming Pools',

  // --- Entertainment & Leisure
  cinemas: 'Movie Theaters',
  bowling: 'Bowling Alleys',
  'escape-rooms': 'Escape Rooms',
  nightclubs: 'Nightclubs',
  karaoke: 'Karaoke Bars',
  'concert-venues': 'Concert Venues',
  golf: 'Golf Courses',
  'entertainment-centers': 'Entertainment Centers',

  // --- Travel & Tourism
  hotels: 'Hotels',
  'tours-excursions': 'Tours & Excursions',
  'vacation-rentals': 'Vacation Rentals',
  'travel-agencies': 'Travel Agencies',
  'car-rentals': 'Car Rental Companies',

  // --- Jobs & Education
  'jobs-careers': 'Jobs & Careers',
  'staffing-agencies': 'Staffing Agencies',
  'language-schools': 'Language Schools',
  'educational-centers': 'Educational Centers',
  'vocational-training': 'Vocational Training',
  'driving-schools': 'Driving Schools',

  // --- Pets & Animals
  'veterinary-clinics': 'Veterinarians',
  'pet-grooming': 'Pet Grooming',
  'pet-stores': 'Pet Stores',
  'pet-boarding': 'Pet Boarding',
  'pet-training': 'Pet Training',

  // --- Local Services
  'moving-services': 'Movers',
  'dry-cleaning': 'Dry Cleaners',
  'appliance-repair': 'Appliance Repair',
  photography: 'Photographers',
  printing: 'Printing Services',
  'delivery-courier-services': 'Courier & Delivery Services',

  // --- Shopping
  'books-media': 'Bookstores',
  clothing: 'Clothing Boutiques',
  'food-drink': 'Food & Drink Shops',
  'home-garden': 'Home & Garden Stores',

  // --- Leisure
  'coffee-shop': 'Places for Coffee',
  pub: 'Pubs',
  restaurant: 'Where to Eat',
  comedy: 'Comedy Clubs',
  cinema: 'Cinemas',
  'live-music': 'Live Music Venues',
  museum: 'Museums',
  nightlife: 'Nightlife',
  theater: 'Live Theater',
}

/** Google shows about 155–160 characters of a description. */
export const META_DESCRIPTION_MAX = 160

/** The first sentence of a text (up to . ! or ? followed by a space or the end). */
export const firstSentence = (text: string): string => {
  const t = text.trim().replace(/\s+/g, ' ')
  const m = t.match(/^.+?[.!?](?=\s|$)/)
  return m ? m[0] : t
}

/** A category's own text as the meta description: all of it when it fits, else its first sentence. */
export const metaDescriptionOf = (text: string): string =>
  text.trim().length > META_DESCRIPTION_MAX ? firstSentence(text) : text.trim()

/** The search phrase of a category, or undefined when it has none (the page then keeps its name). */
export const categoryPhrase = (slug: string | null | undefined): string | undefined =>
  slug ? CATEGORY_PHRASE[slug] : undefined

/** The visible h1 of a category page: "<phrase> in Seattle", or the plain name when unmapped. */
export const categoryHeading = (slug: string | null | undefined, name: string): string => {
  const phrase = categoryPhrase(slug)
  return phrase ? `${phrase} in Seattle` : name
}
