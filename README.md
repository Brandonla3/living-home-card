# Living Home

A 3D home dashboard card for Home Assistant: lights, thermostat, doorbell camera and recordings, calendars, weather and a house you can turn, slide and look at from outside.

Without settings it shows a made-up sample house.

## What is public here

Everything in this repository can be seen and copied by anyone:

- The dashboard's code and design
- The kinds of devices it supports
- A made-up sample house
- This page, the release notes and the history of changes
- The GitHub account that publishes it, and when

## What is not here

This repository is not meant to hold anything about a real home. These belong in the settings of your own Home Assistant:

- Floor plan, rooms and furniture
- Device names, entity IDs and where devices sit
- Scenes, automations and their settings
- Calendars and events
- Camera video, recordings and doorbell history
- Location and weather station
- Passwords, tokens and network addresses

Any house, room or device that appears in this code is a made-up sample. If you open an issue, please leave out your own private details, because issues are public too.

## Install

1. In Home Assistant, open **Settings > Marketplace** and choose **Add from link**.
2. Enter this repository's address and install it.
3. Add a card of type `custom:living-home-card` to a dashboard.

## Settings

Everything about your home goes in the card's own settings, which stay in your Home Assistant:

| Setting | What it holds |
|---|---|
| `house` | Rooms, walls, furniture and yard. `src/sample.js` shows the format. |
| `slots` | Which of your devices fills each spot, such as `light.kitchen_1` |
| `names`, `calendars` | What the screen calls things |
| `movie`, `all_on_except`, `buttons` | How the scenes and one-tap buttons behave |
| `allow_unlock_and_open` | Set to `true` to allow unlocking doors and opening the garage. Off by default. |

Recordings need a Reolink doorbell or camera.

## Good to know

- The card acts with the login of whoever is looking at it.
- Moving or renaming devices on the dashboard needs a Home Assistant administrator.
- The page loads its 3D, video and font files from jsdelivr.net and Google Fonts, so it needs internet access.

## Building

`npm run build` writes `dist/living-home-card.js`, and `npm test` runs the checks.
