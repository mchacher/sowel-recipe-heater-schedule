# Changelog

All notable changes to this recipe. Versions follow semver; the registry in `mchacher/sowel` carries the SHA256 of each released tarball.

## v1.0.0

First version (spec 001).

- **A weekly programme for heaters**: a weekday and a weekend profile, up to four slots each, every slot with its own mode; a default mode the rest of the time. The weekend can follow the weekdays.
- **The six pilot-wire modes** on pilot-wire modules (NodOn SIN-4-FP-21 and similar, Sowel 1.90.0 or later). A mode the module does not offer is not sent.
- **Relay heaters too**: the comfort modes become comfort, the others eco.
- **A mode changed by hand holds** until the programme changes mode. Restarting or re-enabling the recipe applies the programme at once.
