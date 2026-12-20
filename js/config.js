/* ============================================================
   HANNIBAL CHRISTMAS MARKET – DIGITAL GUIDE
   CONFIGURATION : c'est le SEUL fichier à modifier pour les liens.
   ============================================================ */
(function () {
  var BASE = "https://docs.google.com/spreadsheets/d/e/2PACX-1vT4Wepokk9XBjLbZt4pTGxzPZfwHTUP9qHX12y9LpbSsRbd8NN_Ca7iprPxsC26RNJoecgnt5GCuUVN/pub";
  var csv = function (gid) { return BASE + "?gid=" + gid + "&single=true&output=csv"; };

  window.CONFIG = {
    // Les 6 onglets Google Sheets publiés en CSV
    SHEETS: {
      exhibitors:  csv("690791582"),
      planning:    csv("188535961"),
      information: csv("1839397092"),
      categories:  csv("963763644"),
      experiences: csv("1203692547"),
      updates:     csv("1515699425"),
      wheel:       csv("2074528807")
    },

    // Lien du Google Form d'avis (Option A : formulaire intégré + lien externe)
    FEEDBACK_FORM_URL: "https://docs.google.com/forms/d/e/1FAIpQLSeW3cg6dJUXK24ZSt0IOHIFiUQTx4DwNUMiy5OE0NeBrA0fnQ/viewform",

    // Correspondance des champs du Google Form (Option B : formulaire natif rapide)
    FEEDBACK_FIELDS: {
      rating: "entry.67404831",
      highlight: "entry.2032190555",
      comment: "entry.743668159",
      highlights: [
        "Stands & Artisans",
        "Espace Photo Noël",
        "Animations",
        "Food & Drinks",
        "Décoration & Ambiance"
      ]
    },

    // Fuseau horaire de l'événement (pour « What's happening now »)
    TIMEZONE: "Africa/Tunis",

    // Actualisation automatique des données (en minutes, entre 2 et 5 recommandé)
    REFRESH_MINUTES: 3,

    // Les 4 journées de l'événement (AAAA-MM-JJ)
    EVENT_DATES: ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"],

    // Catégories affichées dans la section Food & Drinks (noms exacts de category_fr)
    FOOD_CATEGORIES: ["Food & Gourmandises", "Chocolat & Pâtisserie", "Food & Drinks", "Café & Restaurant", "Boissons"],

    // Durée supposée (minutes) d'une activité sans heure de fin, pour l'affichage « NOW »
    DEFAULT_DURATION_MIN: 60,

    // Contacts de secours si l'onglet Information est indisponible
    FALLBACK_CONTACTS: ["+216 26 748 151", "+216 52 426 440", "+216 26 562 000"],

    // Emplacements dédiés à l'espace photo Noël / coin instagrammable
    PHOTO_SPOTS: ["SL-05", "SL-06"],

    // Préfixes ou types indiquant un commerce permanent du parc (hors plan de la tente)
    PARK_PREFIXES: ["PARK", "HP-", "PARC"],

    // Empreinte salée du code animateur de la Roue de la Chance (jamais en clair)
    WHEEL_PIN_HASH: "fe2c4b4a-d2d893a0"
  };
})();
