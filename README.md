# Sowel recipe: Heater Schedule (Programmation radiateurs)

Recipe id `heater-schedule`.

A weekly programme for electric heaters on a pilot wire (fil pilote), for [Sowel](https://docs.sowel.org).

- **Two profiles**: weekdays (Monday to Friday) and weekend (Saturday, Sunday). The weekend can follow the weekdays.
- **Up to four slots per profile**, each with a start, an end and a mode. A slot whose end comes before its start runs past midnight (22:00 to 06:00).
- **A default mode** the rest of the time.
- **Six modes**: Comfort, Comfort -1 °C, Comfort -2 °C, Eco, Frost protection, Off.
- **A mode changed by hand holds** until the programme changes mode. The recipe only sends an order when the programmed mode changes, and when it starts.

## Before you start

- **Sowel 1.90.0 or later**, and for Zigbee pilot-wire modules the Zigbee2MQTT plugin 2.10.0 or later. Create the heater equipment after both updates, so it binds the pilot-wire mode.
- **Pilot-wire module** (NodOn SIN-4-FP-21 and similar): the heater gets the mode itself. A mode the module does not offer is not sent; the heater keeps its mode and the recipe log says so once.
- **Relay on the pilot wire**: the heater only knows Comfort and Eco. The three comfort modes become Comfort; Eco, Frost protection and Off become Eco.
- Some radiators follow the pilot wire only in their "external programming" setting, and older ones ignore Comfort -1 and -2.

## Parameters

| Parameter                        | Meaning                                                      |
| -------------------------------- | ------------------------------------------------------------ |
| Zone                             | The zone of the heaters                                      |
| Heaters                          | The heaters following the programme, in the zone or below it |
| Default mode                     | Mode outside every slot (Eco by default)                     |
| Weekday slots                    | 0 to 4 (2 by default: 06:30 to 08:30 and 18:00 to 22:00)     |
| Weekday slot N: start, end, mode | One slot                                                     |
| Weekend slots                    | Same as weekdays (default), or 0 to 4                        |
| Weekend slot N: start, end, mode | One slot                                                     |

Two slots of one profile may not overlap. When a Friday night slot runs into Saturday, Saturday's own slots win from their start.

## Away and holidays

Use a Sowel mode rather than the recipe. In the Away mode's impacts on the zone, disable this recipe's instance and send `Frost protection` to the heaters. When you come back and the recipe is enabled again, it applies the current programme at once.

## En français

**Programmation radiateurs** donne un programme hebdomadaire aux radiateurs fil pilote.

- Deux profils, semaine (lundi au vendredi) et week-end. Le week-end peut reprendre la semaine.
- Jusqu'à quatre plages par profil, chacune avec un début, une fin et un mode. Une plage dont la fin précède le début passe minuit (22:00 à 06:00).
- Un mode par défaut le reste du temps.
- Six modes : Confort, Confort -1 °C, Confort -2 °C, Éco, Hors-gel, Arrêt.
- Un mode changé à la main tient jusqu'au prochain changement de mode du programme.

Sur un module fil pilote (NodOn SIN-4-FP-21 et équivalents), le radiateur reçoit le mode lui-même ; un mode que le module ne propose pas n'est pas envoyé. Sur un relais, les trois conforts deviennent Confort, le reste Éco. Il faut Sowel 1.90.0 ou plus, et le plugin Zigbee2MQTT 2.10.0 ou plus pour les modules Zigbee.

Pour les absences, passez par un mode Sowel : dans les impacts du mode Absent sur la zone, désactivez l'instance de la recette et envoyez Hors-gel aux radiateurs. À sa réactivation, la recette applique tout de suite le programme en cours.

## Development

```bash
npm install
npm run validate
```

Install on a Sowel instance through a personal source (core spec 136) until the recipe is in the registry.

## License

AGPL-3.0, like Sowel.
