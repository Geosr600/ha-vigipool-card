# Changelog

## 0.19.0
- Présentation « Réduit » : **tous les panneaux de réglages ont la même présentation**. Même en-tête (icône, nom, état, puis l'interrupteur ou la valeur principale), même barre pour choisir un mode, une ligne par réglage, et la couleur de la fonction partout.
- Électrolyse et pH : les réglages courants (puissance, choc, consigne pH, bidon remplacé) sont visibles tout de suite, les autres sont sous **« Plus de réglages »** (remplace le bouton ⚙).
- La présentation Classique ne change pas.

## 0.18.0
- Présentation « Réduit » : un **bouton rond par module de dosage** (« pH », « Chlore »), à côté de l'électrolyse. Coloré pendant l'injection, contour au repos, rouge en défaut ou dose max atteinte. Le toucher ouvre ses réglages (consigne, dose max, bidon). Pas de marche/arrêt : ces modules régulent seuls.
- La ligne du **bidon** reste en bas ; la toucher ouvre les mêmes réglages, désormais sous les boutons.

## 0.17.0
- Présentation « Réduit » : l'**icône de la filtration tourne** quand la pompe est en marche (immobile si le système demande de réduire les animations).
- Fonctions personnalisées : option **`toggle: false`** (« état seul ») pour un appareil qui ne se commande pas en marche/arrêt (piloté par son mode, pompe doseuse…). Le bouton garde la couleur de l'état, mais l'appui long ne fait rien et le panneau ne montre que les réglages.

## 0.16.0
- Présentation « Réduit » : les **informations libres** (`infos`) s'affichent en **barre de niveau** quand leur plage est connue : `min` / `max` donnés sur la ligne, sinon ceux de l'entité (`number`, `input_number`), sinon 0 à 100 pour un pourcentage. Un capteur sans plage reste une ligne simple. Options par ligne : `color` (couleur de la barre) et `bar: false` (pas de barre).

## 0.15.0
- Nouvelle **présentation « Réduit »** (option « Présentation » de l'éditeur, ou `layout: reduced`). La présentation **Classique** reste celle par défaut : les cartes existantes ne changent pas.
  - **Bandeau** : température de l'eau en grand, état général, tendance (« +0,6 °C depuis ce matin », calculée depuis l'historique) et ancienneté de la mesure.
  - **pH et redox** en jauges : le point est la mesure, le **petit triangle à l'extérieur** la consigne (absent s'il n'y a pas de consigne). Dessous : « dernière mesure il y a… ».
  - **Un bouton rond par fonction** : filtration, chauffage, électrolyse, éclairage, auxiliaires. **Toucher** un bouton ouvre ses réglages (un seul panneau à la fois, avec tout ce que propose la présentation classique) ; un **appui long** le met en marche ou à l'arrêt.
  - La **couleur du bouton** suit son état : gris à l'arrêt, coloré en marche, contour coloré en attente (chauffage à la consigne, électrolyseur entre deux cycles), horloge quand la filtration est programmée, rouge en défaut, pointillés si l'entité est indisponible.
  - En bas : le **bidon** de chaque module de dosage (toucher la ligne ouvre ses réglages).
- **Ajouts à la main** (présentation réduite) : **fonctions personnalisées** (`functions` : un bouton rond pour un robot, un volet… avec ses réglages), **informations libres** (`infos` : lignes en bas de carte pour n'importe quel capteur) et **réglages en plus** d'une fonction existante (`settings_filtration`, `settings_heating`, `settings_electrolysis`, `settings_light`).
- Deux **nouvelles alertes**, dans les deux présentations : **« Bidon pH− bas »** sous 7 jours restants (réglable, `tank_alert_days`, 0 = désactivée) et **« Centrale injoignable »** quand les entités Vigipool passent indisponibles.
- « Dernière mesure il y a… » donne l'heure du dernier **changement de valeur** connu de Home Assistant (sauf le redox d'un Antea OX, qui publie l'heure de sa mesure, et les mesures figées faute de débit, datées de l'arrêt du débit). Une valeur stable depuis une heure s'affiche donc « il y a 1 h » même si la sonde mesure toujours.

## 0.14.0
- Éditeur : quand on choisit une **centrale** ou un **module**, les entités trouvées (pH, redox, consignes, température, pompe, éclairage, minuterie) sont **écrites dans les champs** au lieu de rester vides. Chacun peut ensuite les modifier ou compléter ceux restés vides.
- Nouveau bouton **« Détecter les entités »** : remplit les champs encore vides, sans toucher à ceux déjà renseignés.
- En changeant de centrale ou de module, les champs remplis par la détection suivent le nouveau choix ; ceux modifiés à la main sont conservés. Un module qui n'appartient pas à la nouvelle centrale est retiré.
- Un champ laissé vide reste détecté automatiquement, comme avant : les cartes existantes ne changent pas.
- Sans débit, une mesure Vigipool Local écrite dans les options est grisée comme les autres ; seule une sonde d'une autre marque ne l'est pas.

## 0.13.0
- Nouvelle option **« Module affiché »** (`module`) : la carte ne montre que ce qui vient d'un seul module (Tild VP, Phileo VP, Oxeo VP…), pour poser une carte par module. Vide, elle regroupe tout comme avant.
- Une carte par module garde le bouton ⚙ et ses réglages, prend le nom du module si aucun titre n'est donné, et lit toujours le débit des autres modules pour griser ses mesures.

## 0.12.2
Pour Vigipool Local 0.16.0, où le restant du bidon est lu sur le module.
- Réglage ⚙ renommé « Volume du bidon (neuf) », par demi-litres. Le restant s'affiche même si le volume n'est pas encore renseigné.

## 0.12.1
- Le débit du Tild VP (Vigipool Local 0.13.0) est reconnu : pastille « Débit OK / Pas de débit », et mesures grisées sans débit, quand aucun autre module ne le fournit.

## 0.12.0
- Minuterie d'éclairage : boutons − / + par quarts d'heure sous les raccourcis Off / 1 h / 2 h / 4 h, pour choisir 1 h 15, 1 h 30… La durée restante s'affiche entre les deux.

## 0.11.0
Pour Vigipool Local 0.12.0.
- Pompe du Tild VP : la tuile affiche l'état réel de la pompe (« En marche » / « Arrêtée », y compris sur programme) et l'interrupteur pilote la **marche continue**.
- Minuterie d'éclairage du Tild VP : les boutons Off / 1 h / 2 h / 4 h et « s'éteint dans … » apparaissent, comme pour le VigiBrio.

## 0.10.0
- Éclairage Tild VP : compatible avec Vigipool Local 0.10.0, où l'éclairage devient une lumière Home Assistant complète (effets et luminosité). La carte garde les 4 boutons d'intensité plutôt qu'un curseur, et la liste des couleurs pilote la lumière directement.

## 0.9.1
- Pastille « Couverture » : compatible avec Vigipool Local 0.9.0, où le capteur affiche Ouverte / Fermée (`on` = ouverte). Les versions plus anciennes restent bien lues.

## 0.9.0
- Éclairage : les couleurs et séquences passent dans une liste déroulante (avec une pastille de la couleur en cours), la carte est bien plus compacte.
- Nouvelle option **Couleurs favorites** (`light_favorites`) : les couleurs choisies dans l'éditeur s'affichent en boutons sur la carte, dans l'ordre choisi. Sans favori, seule la liste apparaît.

## 0.8.0
- Tild VP : bouton ⚙ sur « Filtration & chauffage » et sur « Auxiliaires » pour modifier les programmes hebdomadaires : actif ou non, jours, créneaux (3 au maximum, par quarts d'heure), et pour la filtration vitesse et thermorégulation. Chaque changement est envoyé aussitôt au coffret.
- Demande Vigipool Local 0.8.0 (action `vigipool_local.set_schedule`) ; avec une version plus ancienne, le bouton n'apparaît pas. Le programme d'éclairage, d'un autre format, n'est pas modifiable.

## 0.7.2
- Plusieurs centrales Vigipool : nouvelle option « Centrale (pont) Vigipool » pour choisir celle dont la carte affiche les modules. Sans choix, la carte reprend toutes les centrales comme avant.
- Tild VP : le mode hivernage est reconnu (Vigipool Local 0.7.2).

## 0.7.1
- La pastille « Couverture ouverte / fermée » s'affiche aussi avec un Tild VP relié au contact du volet (Vigipool Local 0.6.1).

## 0.7.0
- Jauges du haut adaptées à chaque installation : une jauge n'apparaît que si la sonde existe (pas de sonde redox, pas de jauge redox), et les autres se partagent la largeur.
- Nouvelles options **Jauge pH**, **Jauge redox**, **Jauge température** (section Affichage) : Automatique, Toujours ou Jamais (`gauge_ph`, `gauge_orp`, `gauge_temperature` : `auto`, `show`, `hide`). Une jauge forcée sans sonde affiche « Aucune sonde ».

## 0.6.0
Pour Vigipool Local 0.6.0.
- Éclairage Tild VP et Antea M : pastilles des couleurs et des séquences, intensité (4 niveaux) et, pendant une séquence, sa vitesse.
- Antea M : l'éclairage apparaît (modes OFF / ON / PROG / AUTO et état réel), la filtration affiche son état réel au lieu de toujours « en marche ».
- Nouvelle section **Auxiliaires** (Tild VP, Antea M) : nom avec le type configuré (« Auxiliaire 1 (Traitement) »), état, marche/arrêt ou modes. Masquable avec `show_auxiliaries: false`.
- Wi-Fi de l'Antea M en pied de carte.

## 0.5.0
- Sans débit, les mesures sont grisées et marquées « Dernière mesure » : elles ne déclenchent plus d'alerte, et l'en-tête indique « Pas de débit ».
- Température de l'eau : jauge en thermomètre, du bleu (froid) au rouge (chaud), sans zone verte / orange / rouge. Une seule alerte, « Eau sous 15 °C » (seuil réglable, `temp_alert`), même sans débit, mais jamais pendant l'hivernage : l'en-tête affiche alors « Hivernage ».
- Le détail d'un défaut s'affiche dans l'en-tête (« Défaut Zelia VP : E3 »). La dose max atteinte n'est plus comptée deux fois.
- Avec Vigipool Local 0.5.0 : âge des sondes pH et redox dans les réglages ⚙, liaison au cloud Vigipool en pied de carte.
- Affichage plus fluide : la carte ne se reconstruit plus à chaque mise à jour (le focus, le curseur de luminosité et les animations sont conservés) et ne reparcourt plus toutes les entités de Home Assistant à chaque changement d'état.

## 0.4.1
- Électrolyseur : ligne de résumé retirée ; la puissance, la tension et le courant de la cellule s'affichent sous le titre (« Zelia VP · Arrêt · 100 % · 23 V · 3,2 A »).

## 0.4.0
- Électrolyseur : les réglages − / + quittent l'affichage principal (ils sont dans ⚙) ; une ligne résume les réglages utiles au mode choisi (ex. « Pilotée par le redox · consigne 640 mV · puissance 100 % »).

## 0.3.0
- Bouton ⚙ sur l'électrolyseur : puissance, durée de production, consigne redox, durée du choc, température d'arrêt, dureté de l'eau.
- Bouton ⚙ sur la régulation pH (et le chlore liquide) : consigne, dose max par jour, contenance du bidon (réglable même s'il n'a jamais été configuré).

## 0.2.0
- Électrolyseur : les réglages s'adaptent au mode choisi.
  - Programmé et Auto : durée de production et puissance.
  - Régulé : consigne redox et puissance (la consigne apparaît aussi sous la mesure Redox).
  - Arrêt : aucun réglage.
  - Choc en cours : durée du choc et bouton « Arrêter le choc ».
- Réglages en − / + directement sur la carte, dans les limites de l'appareil.

## 0.1.0
- Première version : mesures avec zones, électrolyseur, dosage et bidon, filtration, PAC, éclairage, éditeur visuel.
