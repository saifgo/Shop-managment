export const SITE = {
  name: 'Tittawin',
  tagline: 'Céramique faite main à Nabeul',
  phone: '+216 99 269 645',
  phoneRaw: '21699269645',
  // TODO(owner): replace with the page's real address.
  facebook: 'https://www.facebook.com/search/top?q=Tittawin%20handmade',
  whatsapp: 'https://wa.me/21699269645',
  address: 'Elkwania, Nabeul, Tunisie',
  founder: 'Rahma Bouaoun',
};

export const NAV = [
  { href: '/boutique', label: 'Boutique' },
  { href: '/collections/piment', label: 'Piment' },
  { href: '/collections/grenade', label: 'Grenade' },
  { href: '/atelier', label: 'L’atelier' },
];

/** The 24 governorates, for the delivery address. */
export const GOVERNORATES = [
  'Ariana', 'Béja', 'Ben Arous', 'Bizerte', 'Gabès', 'Gafsa', 'Jendouba', 'Kairouan', 'Kasserine', 'Kébili',
  'Le Kef', 'Mahdia', 'La Manouba', 'Médenine', 'Monastir', 'Nabeul', 'Sfax', 'Sidi Bouzid', 'Siliana',
  'Sousse', 'Tataouine', 'Tozeur', 'Tunis', 'Zaghouan',
];

/** Editorial words for each collection; the pieces themselves come from the ERP. */
export const COLLECTION_STORY: Record<string, { title: string; lead: string; body: string[]; image: string; imageAlt: string; tone: 'piment' | 'grenade' }> = {
  piment: {
    title: 'Le piment de Nabeul',
    lead: 'Le piment rouge du Cap Bon, modelé à la main et posé sur la terre encore fraîche, sur émail blanc crème ou vert profond.',
    body: [
      'À la fin de l’été, Nabeul sèche ses piments au soleil avant d’en faire la harissa. Rahma en a fait la signature de l’atelier : chaque piment est roulé entre les doigts, pincé, puis collé sur la pièce avant la cuisson.',
      'Aucun piment n’est tout à fait le même que son voisin. C’est la trace de la main, et c’est voulu.',
    ],
    image: '/img/assiettes-vertes.webp',
    imageAlt: 'Assiette et bol verts ornés de piments rouges, sous une pile de piments frais',
    tone: 'piment',
  },
  grenade: {
    title: 'La grenade des jardins',
    lead: 'La grenade des jardins de Nabeul, en rouge profond et en relief : sa couronne, ses grains, ses feuilles.',
    body: [
      'La grenade est le fruit des fêtes et des tables partagées. Dans cette collection, elle devient tajine, bougeoir ajouré, sous-tasse ou simple grenade à poser.',
      'La grenade décorative existe en quatre émaux : rouge, vert, blanc et orange.',
    ],
    image: '/img/grenade-deco.webp',
    imageAlt: 'Deux grenades décoratives rouges, couronne modelée à la main',
    tone: 'grenade',
  },
};

/** Open-licence photographs of Nabeul used on the site; credited in the footer. */
export const CREDITS = [
  { title: 'Potteries in Nabeul', creator: 'SouthAngel', licence: 'CC BY-SA 2.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/2.0/', page: 'https://commons.wikimedia.org/w/index.php?curid=98094625' },
  { title: 'Souk de Nabeul', creator: 'Mathieu Brossais', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0', page: 'https://commons.wikimedia.org/wiki/File:Souk_de_Nabeul.jpg' },
  { title: 'Harissa in a jar', creator: 'Jules (stonesoup)', licence: 'CC BY 3.0', licenceUrl: 'https://creativecommons.org/licenses/by/3.0', page: 'https://commons.wikimedia.org/wiki/File:Harissa_in_a_jar_(vertical)_(cropped).jpg' },
  { title: 'Piments rouges séchés', creator: 'Pritam Sonone', licence: 'CC0', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', page: 'https://wordpress.org/photos/photo/72168ebc0a/' },
];
