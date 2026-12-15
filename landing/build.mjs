// Generates index.html from the catalogue data below.
// Edit prices or pieces here, then run:  node landing/build.mjs
import { writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const PHONE = '+216 99 269 645';
const PHONE_RAW = '21699269645';
const FACEBOOK = 'https://www.facebook.com/search/top?q=Tittawin%20handmade'; // TODO: replace with the page URL

const collections = [
  {
    id: 'piment',
    name: 'Piment',
    lead: 'Le piment rouge du Cap Bon, modelé à la main sur émail blanc ou vert.',
    band: { img: 'assiettes-vertes', w: 869, h: 1000, alt: 'Assiette et bol verts ornés de piments rouges, sous une pile de piments frais' },
    families: [
      { id: 'tajines-blancs', name: 'Tajines blancs', text: 'Couvercle conique, un piment pour prise.', img: 'tajine-blanc', items: [['Tajine', '30 cm', 85], ['Tajine', '25 cm', 65], ['Tajine', '20 cm', 35], ['Tajine', '12 cm', 20], ['Tajine', '8 cm', 15]] },
      { id: 'tajines-verts', name: 'Tajines verts', text: 'Le même tajine, en émail vert.', img: 'tajine-vert', items: [['Tajine', '30 cm', 110], ['Tajine', '25 cm', 85], ['Tajine', '20 cm', 45], ['Tajine', '12 cm', 25], ['Tajine', '8 cm', 20]] },
      { id: 'assiettes-blanches', name: 'Assiettes blanches', text: 'Émail blanc crème, piment rouge en relief.', img: 'assiettes-blanches', items: [['Grande assiette', '27 cm', 30], ['Assiette moyenne', '20 cm', 25], ['Assiette creuse', '20 cm', 30], ['Petite assiette', '14 cm', 15], ['Bol avec piment', '13 cm', 20]] },
      { id: 'assiettes-vertes', name: 'Assiettes vertes', text: 'Émail vert profond, piment rouge en relief.', img: 'assiettes-vertes', items: [['Grande assiette', '27 cm', 40], ['Assiette moyenne', '20 cm', 30], ['Assiette creuse', '20 cm', 40], ['Petite assiette', '14 cm', 20], ['Bol simple', '13 cm', 10]] },
      { id: 'tebsi-blanc', name: 'Tebsi blanc', text: 'Le plat de service tunisien, de la salade au plat pour six.', img: 'tebsi-blanc', items: [['Tebsi 6 personnes', '35 cm', 55], ['Tebsi 4 personnes', '30 cm', 45], ['Tebsi 1 personne', '23 cm', 25], ['Tebsi salade', '15 cm', 20]] },
      { id: 'tebsi-vert', name: 'Tebsi vert', text: 'Le tebsi en émail vert, piment au bord.', img: 'tebsi-vert', items: [['Tebsi 6 personnes', '35 cm', 65], ['Tebsi 4 personnes', '30 cm', 55], ['Tebsi 1 personne', '23 cm', 35], ['Tebsi salade', '15 cm', 25]] },
      { id: 'plat-ovale', name: 'Plat ovale', text: 'Plat de service, en vert ou en blanc.', img: 'plat-ovale', items: [['Plat ovale vert', '35 cm', 50], ['Plat ovale blanc', '35 cm', 40]] },
      { id: 'saladiers', name: 'Saladiers', text: 'Grand bol à bord ondulé, un piment posé dedans.', img: 'saladier-vert', items: [['Saladier blanc', '22 cm', 45], ['Saladier vert', '22 cm', 55]] },
      { id: 'huiliers', name: 'Huiliers', text: 'Petites cruches à huile et vinaigre, bouchon en bois.', img: 'huiliers', items: [['Huilier', '500 ml', 45], ['Huilier', '150 ml', 20]] },
      { id: 'vide-poche', name: 'Vide-poche hendi', text: 'La raquette de figuier de barbarie et sa fleur jaune.', img: 'vide-poche', items: [['Modèle moyen', '', 55], ['Petit modèle', '', 35]] },
      { id: 'tasse-piment', name: 'Tasse et sous-tasse piment', text: 'L’anse est un piment.', img: 'tasse-piment', items: [['Café turc, tasse et sous-tasse', '', 20]] },
      { id: 'tasse-simple', name: 'Tasse simple et sous-tasse', text: 'Tasse lisse, le piment sur la sous-tasse.', img: 'tasse-simple', items: [['Café au lait', '', 25], ['Café turc', '', 20]] },
      { id: 'tasse-faconnee', name: 'Tasse façonnée', text: 'Modelée à la main, en vert ou en blanc.', img: 'tasse-faconnee', items: [['Tasse et sous-tasse, vert', '', 40], ['Tasse et sous-tasse, blanc', '', 30], ['Tasse seule, vert', '', 25], ['Tasse seule, blanc', '', 20]] },
      { id: 'porte-couverts', name: 'Porte-couverts piment', text: 'Un piment qui tient les couverts ou la serviette.', img: 'porte-couverts', items: [['Porte-couverts', '', 10]] },
    ],
  },
  {
    id: 'grenade',
    name: 'Grenade',
    lead: 'La grenade des jardins de Nabeul, en rouge profond et en relief.',
    band: { img: 'grenade-deco', w: 709, h: 1000, alt: 'Deux grenades décoratives rouges, couronne modelée à la main' },
    families: [
      { id: 'bol-grenades', name: 'Bol blanc aux grenades', text: 'Bol blanc, grenades et feuilles en relief.', img: 'bol-grenades', items: [['Grand modèle', '20 cm', 55], ['Petit modèle', '13 cm', 30]] },
      { id: 'tajine-grenade', name: 'Tajine grenade', text: 'Le fruit entier : sa couronne sert de prise.', img: 'tajine-grenade', items: [['Grand modèle', '', 95], ['Modèle moyen', '', 65], ['Petit modèle', '', 50]] },
      { id: 'grenade-deco', name: 'Grenade décorative', text: 'À poser sur une table ou une étagère, en quatre émaux.', img: 'grenade-deco', glazes: ['Rouge', 'Vert', 'Blanc', 'Orange'], items: [['Modèle moyen', '', 30], ['Petit modèle', '', 7]] },
      { id: 'bougeoir', name: 'Bougeoir grenade', text: 'Ajouré à la main, la flamme passe entre les grains.', img: 'bougeoir', items: [['Bougeoir', '', 40]] },
      { id: 'assiette-bol-grenade', name: 'Assiette et bol grenade', text: 'Bol blanc dans une assiette creuse rouge.', img: 'assiette-bol-grenade', items: [['Plat à fruits, grand modèle', '35 cm', 60], ['Grande assiette', '27 cm', 35], ['Assiette creuse rouge', '20 cm', 30], ['Bol', '13 cm', 10]] },
      { id: 'assiette-verte-bol-rouge', name: 'Assiette verte et bol rouge', text: 'Grenades en relief sur le bord.', img: 'assiette-verte-bol-rouge', items: [['Assiette moyenne, vert', '20 cm', 35], ['Assiette moyenne, blanc', '20 cm', 30], ['Bol simple rouge', '13 cm', 15]] },
      { id: 'plateau-grenade', name: 'Plateau rond grenade', text: 'Grand plateau rouge, grains de grenade en relief.', img: 'plateau-grenade', items: [['Grand modèle', '27 cm', 35]] },
      { id: 'tasse-grenade', name: 'Tasse et sous-tasse grenade', text: 'Une petite grenade posée sur la sous-tasse.', img: 'tasse-grenade', items: [['Café turc', '', 20]] },
      { id: 'service-cafe', name: 'Service à café grenade', text: 'Tasses rouges et blanches, sous-tasses en forme de grenade.', img: 'service-cafe', items: [['Café au lait, rouge', '', 35], ['Café au lait, blanc', '', 25], ['Café turc', '', 30]] },
      { id: 'ronds-serviette', name: 'Ronds de serviette', text: 'Anneaux rouges, une grenade sur chacun.', img: 'ronds-serviette', items: [['Rond de serviette', '', 7]] },
    ],
  },
];

const gallery = [
  ['plateau-grenade', 'Plateau rond grenade, grains en relief'],
  ['bougeoir', 'Bougeoir grenade, ajouré à la main'],
  ['vide-poche', 'Vide-poche hendi, la raquette et sa fleur'],
  ['tasse-faconnee', 'Tasses façonnées, blanc et vert'],
  ['huiliers', 'Huiliers, bouchon en bois'],
  ['tajine-grenade', 'Tajines grenade, trois tailles'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const count = (c) => c.families.reduce((n, f) => n + f.items.length, 0);

const familyHtml = (f, c) => {
  const glazes = f.glazes
    ? `<fieldset class="glazes"><legend>Émail</legend>${f.glazes
        .map((g, i) => `<label class="glaze glaze--${g.toLowerCase()}"><input type="radio" name="glaze-${f.id}" value="${g}"${i === 0 ? ' checked' : ''}><span>${g}</span></label>`)
        .join('')}</fieldset>`
    : '';
  const rows = f.items
    .map(([label, size, price], i) => {
      const full = `${f.name} · ${label}${size ? ' ' + size : ''}`;
      return `<li class="row">
            <span class="row__name">${esc(label)}${size ? ` <span class="row__size">${esc(size)}</span>` : ''}</span>
            <span class="row__price">${price} DT</span>
            <button class="add" type="button" data-id="${f.id}-${i}" data-name="${esc(full)}" data-price="${price}" data-family="${f.id}" aria-label="Ajouter ${esc(full)}, ${price} dinars"><span aria-hidden="true">+</span></button>
          </li>`;
    })
    .join('\n          ');
  return `<article class="family" id="${f.id}" data-reveal>
        <div class="family__pic arch"><img src="img/${f.img}.webp" alt="${esc(f.name)}" width="400" height="500" loading="lazy" decoding="async"></div>
        <div class="family__body">
          <h4>${esc(f.name)}</h4>
          <p class="family__text">${esc(f.text)}</p>
          ${glazes}
          <ul class="rows">
          ${rows}
          </ul>
        </div>
      </article>`;
};

const collectionHtml = (c) => `
    <section class="collection collection--${c.id}" id="${c.id}" aria-labelledby="${c.id}-title">
      <div class="band">
        <div class="band__text" data-reveal>
          <h3 id="${c.id}-title">${c.name}</h3>
          <p>${esc(c.lead)}</p>
          <p class="band__count">${c.families.length} modèles, ${count(c)} pièces</p>
        </div>
        <div class="band__pic arch" data-reveal><img src="img/${c.band.img}.webp" alt="${esc(c.band.alt)}" width="${c.band.w}" height="${c.band.h}" loading="lazy" decoding="async"></div>
      </div>
      <div class="families">
      ${c.families.map((f) => familyHtml(f, c)).join('\n      ')}
      </div>
    </section>`;

const galleryHtml = gallery
  .map(([img, cap], i) => `<figure class="frame__slide${i === 0 ? ' is-on' : ''}" data-caption="${esc(cap)}"><img src="img/${img}.webp" alt="${esc(cap)}" width="800" height="1000"${i ? ' loading="lazy"' : ''} decoding="async"></figure>`)
  .join('\n            ');

const tpl = readFileSync(join(here, 'template.html'), 'utf8');
const html = tpl
  .replaceAll('{{PHONE}}', PHONE)
  .replaceAll('{{PHONE_RAW}}', PHONE_RAW)
  .replaceAll('{{FACEBOOK}}', FACEBOOK)
  .replace('{{COLLECTIONS}}', collections.map(collectionHtml).join('\n'))
  .replace('{{GALLERY}}', galleryHtml)
  .replace('{{FIRST_CAPTION}}', esc(gallery[0][1]))
  .replace('{{TOTAL_PIECES}}', String(collections.reduce((n, c) => n + count(c), 0)));

writeFileSync(join(here, 'index.html'), html);
console.log('index.html written');
