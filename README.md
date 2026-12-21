# Vigipool Card

[![Release](https://img.shields.io/github/v/release/Geosr600/ha-vigipool-card)](https://github.com/Geosr600/ha-vigipool-card/releases)
[![Téléchargements](https://img.shields.io/github/downloads/Geosr600/ha-vigipool-card/total?label=t%C3%A9l%C3%A9chargements)](https://github.com/Geosr600/ha-vigipool-card/releases)
[![HACS](https://img.shields.io/badge/HACS-d%C3%A9p%C3%B4t%20personnalis%C3%A9-41BDF5)](https://hacs.xyz)

Carte Home Assistant pour piloter sa piscine **Vigipool** : pH, redox, électrolyseur, dosage, filtration, pompe à chaleur et éclairage. Compagnon de l'intégration [Vigipool Local](https://github.com/Geosr600/ha-vigipool).

![Aperçu clair et sombre](docs/apercu.png)

Deux présentations au choix : **Classique** (ci-dessus, tout est déplié) et **Réduit** (ci-dessous, plus courte : les réglages s'ouvrent en touchant un bouton). Détails dans [Présentation réduite](#présentation-réduite).

![Présentation réduite : repliée, réglages du chauffage ouverts, alerte en cours](docs/reduit.png)

## Ce qu'elle affiche

- **pH / Redox** : valeur, barre **rouge · orange · vert · orange · rouge** avec un repère, consigne. Plages réglables.
- **Eau** : thermomètre du **bleu** (froid) au **rouge** (chaud), étendue réglable.
- **État général** : « Eau équilibrée », « À surveiller », « Hivernage », « Pas de débit » ou l'alerte en cours (centrale injoignable, défaut d'un module avec son code, dose max atteinte, bidon bas, pH ou redox hors plage, eau froide).
- **Sans débit**, les mesures sont grisées et marquées « Dernière mesure ».
- **Électrolyseur** (Zelia VP) : production, durée du jour, mode, choc, puissance.
- **Dosage** (Phileo VP, Daisy, Oxeo…) : injection, dose du jour / maximum, **niveau du bidon** et jours restants, bouton **Bidon remplacé**.
- **Filtration & chauffage** : pompe (marche/arrêt + vitesses) et **pompe à chaleur** (marche/arrêt + consigne), quelle que soit leur marque.
- **Éclairage** : marche/arrêt (ou modes), luminosité ou intensité, couleurs et séquences (Tild VP, Antea M), vitesse des séquences, minuterie.
- **Auxiliaires** (Tild VP, Antea M) : type configuré, état, marche/arrêt ou modes.
- **Programmes hebdomadaires** (Tild VP, dans ⚙) : filtration et auxiliaire — jours, créneaux, vitesse, thermorégulation.
- Débit, hivernage, signal Wi-Fi, couverture, liaison au cloud Vigipool, âge des sondes (dans ⚙).

Chaque section n'apparaît que si l'équipement existe. Clic sur une valeur = fiche détaillée de l'entité. Thème clair/sombre automatique.

## Présentation réduite

Dans l'éditeur, **Présentation → Réduit** (ou `layout: reduced`). Elle reprend les mêmes entités et les mêmes alertes que la présentation classique.

- **Bandeau** : température de l'eau, état général, tendance depuis le matin et ancienneté de la mesure.
- **pH / Redox** : jauge en arc. Le point est la mesure, le triangle à l'extérieur la consigne.
- **Un bouton rond par fonction** (filtration, chauffage, électrolyse, éclairage, auxiliaires) :
  - **toucher** ouvre ses réglages (ceux de la présentation classique), un seul panneau à la fois ;
  - **appui long** : marche / arrêt, sans ouvrir les réglages ;
  - la **couleur** suit l'état : gris (arrêt), coloré (en marche), contour coloré (en attente), horloge (programmée), rouge (défaut), pointillés (indisponible).
- **Dosage** : un bouton rond par module (« pH », « Chlore »), qui donne l'état de l'injection et ouvre les réglages. Son **bidon** est en bas de carte.

### Réglages

Toucher un bouton rond déplie les réglages de sa fonction. Tous les panneaux ont la même présentation ; les réglages moins courants sont sous « Plus de réglages ». Ici l'électrolyse, l'éclairage et le pH :

![Réglages de l'électrolyseur, de l'éclairage et de la régulation pH](docs/reduit-reglages.png)

### Couleur des boutons et ajouts à la main

| État | Bouton |
| --- | --- |
| Arrêt | gris |
| En marche | couleur de la fonction |
| En attente (chauffage à la consigne, électrolyseur entre deux cycles) | contour coloré |
| Programmée (filtration à l'arrêt avec un programme actif) | gris, avec une horloge |
| Défaut | rouge, avec le signe d'alerte |
| Indisponible | pointillés |

À gauche, filtration programmée, chauffage en attente, électrolyseur en défaut, éclairage indisponible et bidon bas. À droite, une fonction personnalisée « Robot » avec ses réglages, et deux informations libres en bas de carte (l'icône du robot est un exemple) :

![États des boutons, fonction personnalisée et informations libres](docs/reduit-etats.png)

### Ajouter des éléments à la main

Tout se règle dans l'éditeur, section **Présentation réduite : ajouts à la main**, ou en YAML :

```yaml
type: custom:vigipool-card
layout: reduced
functions:                       # un bouton rond de plus
  - name: Robot
    icon: mdi:robot-vacuum
    entity: switch.robot_piscine # état et marche/arrêt (appui long)
    toggle: false                # facultatif : état seul, sans marche/arrêt
    color: "#7C5CD6"             # facultatif
    settings:                    # affichés quand on touche le bouton
      - select.robot_mode
      - number.robot_duree
infos:                           # lignes en bas de carte
  - sensor.pression_filtre
  - entity: sensor.pompe_puissance
    name: Conso pompe
    max: 1100                    # barre de niveau de 0 à 1100 (min: facultatif)
    color: "#7C5CD6"             # couleur de la barre, facultatif
settings_filtration:             # réglages en plus dans un panneau existant
  - number.pompe_vitesse_eco     # idem settings_heating, settings_electrolysis, settings_light
trend_hour: 6                    # « depuis ce matin » = depuis 6 h
show_footer: true                # débit, hivernage, Wi-Fi… (masqués par défaut en réduit)
```

Les réglages acceptent des `select`, `number`, `switch`, `button`, `script` et n'importe quel capteur (affiché tel quel).

« Dernière mesure il y a… » indique le dernier changement de valeur connu de Home Assistant : une valeur stable depuis une heure s'affiche « il y a 1 h » même si la sonde mesure toujours.

## Compatibilité

Les modules de **Vigipool Local** (v0.4.0 ou plus ; v0.6.0 pour les couleurs et les auxiliaires, v0.8.0 pour les programmes) sont **détectés automatiquement** : Phileo VP, Zelia VP, Antea OX, Oxeo VP, Ofix VP, Daisy pH/OX, Antea M/VS, Tild VP, Lynx VP, VigiBrio. La pompe, la PAC et l'éclairage peuvent être n'importe quelle entité Home Assistant.

## Installation (HACS)

**En un clic** (ouvre votre Home Assistant) :

[![Ouvrir dans HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Geosr600&repository=ha-vigipool-card&category=plugin)

Pensez aussi à installer l'intégration [Vigipool Local](https://github.com/Geosr600/ha-vigipool) :

[![Ouvrir Vigipool Local dans HACS](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Geosr600&repository=ha-vigipool&category=integration)

**Ou à la main :**

1. HACS → ⋮ → *Dépôts personnalisés* → `https://github.com/Geosr600/ha-vigipool-card`, catégorie **Tableau de bord**.
2. Installer **Vigipool Card**, puis recharger la page (Ctrl+F5).
3. Tableau de bord → *Modifier* → *Ajouter une carte* → **Vigipool**.

## Configuration

Tout se règle dans l'éditeur visuel. En YAML :

```yaml
type: custom:vigipool-card
title: Piscine
hub: 0123456789abcdef0123456789abcdef  # centrale à afficher (facultatif)
module: 0123456789abcdef0123456789abcdef  # un seul module (identifiant d'appareil), pour une carte par module (facultatif)
pump: switch.pompe_filtration          # switch / fan / input_boolean
pump_mode: select.pompe_vitesse        # select / input_select / fan (préréglages)
heat_pump: climate.pac                 # climate, ou un interrupteur…
# heat_setpoint: input_number.consigne_pac   # …avec sa consigne
light: light.projecteur_piscine
light_timer: number.minuterie_eclairage      # minutes (facultatif)
light_favorites:    # couleurs affichées en boutons, les autres sont dans la liste
  - Blanc chaud
  - Lagon
  - Séquence Arc-en-ciel
ph_min: 7.0
ph_max: 7.4
ph_margin: 0.2      # largeur de la zone orange
orp_min: 650
orp_max: 750
orp_margin: 50
temp_min: 24
temp_max: 30
temp_margin: 3
temp_alert: 15      # alerte « eau froide » sous ce seuil (sauf en hivernage)
tank_alert_days: 7  # alerte « bidon bas » sous ce nombre de jours restants (0 = jamais)
```

Avec **plusieurs centrales** Vigipool (plusieurs ponts dans l'intégration), choisissez dans l'éditeur la centrale dont la carte affiche les modules (`hub` : identifiant de l'entrée de configuration). Sans choix, la carte reprend les modules de toutes les centrales ; mettez une carte par centrale pour les séparer.

Dans l'éditeur, choisir une centrale ou un module **remplit les champs** avec les entités trouvées (`ph`, `ph_setpoint`, `orp`, `orp_setpoint`, `temperature`, `pump`, `pump_mode`, `light`, `light_timer`) ; le bouton **Détecter les entités** complète les champs encore vides. Chaque champ reste modifiable, par exemple pour une sonde d'une autre marque, et un champ vide reste détecté automatiquement. `show_electrolyser`, `show_dosing`, `show_auxiliaries`, `show_footer` : `false` pour masquer une partie.

Les jauges du haut s'affichent automatiquement selon les sondes présentes (sans sonde redox, pas de jauge redox). `gauge_ph`, `gauge_orp`, `gauge_temperature` : `show` pour forcer l'affichage, `hide` pour masquer, `auto` (par défaut) pour la détection automatique.

## Développement

Aucune dépendance ni étape de compilation : `src/vigipool-card.js` est la carte. `npm test` lance les tests (jsdom), `npm run build` copie la carte dans `dist/`.

**Publier une version** : ajouter une section `## X.Y.Z` en tête de `CHANGELOG.md`, passer `version` à `X.Y.Z` dans `package.json` (et `VERSION` dans la source), pousser sur `main`. L'action **Auto release** teste, publie la release `vX.Y.Z` et y joint `vigipool-card.js`.

Projet communautaire, non affilié à CCEI / Vigipool.
