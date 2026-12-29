# Car-FS

**Car-FS** is an online flight simulator that runs directly in your web browser, with no downloads or installations required. Inspired by the popular **Geo-FS**, it was built with a fully open-source spirit at its core.

The concept is simple and straightforward: the project imports a JavaScript package featuring a 3D model of the entire Earth and renders the environment smoothly at a consistent **60 FPS**. Hosted on Vercel, it lets you take off right away from any modern web browser without any hassle.

## Project structure

The root `index.html` starts the simulator. Aircraft models and generated flight sounds live in `assets/`, the interface is styled in `css/style.css`, and simulation modules live in `js/`. Aircraft profiles, terrain sampling, camera behavior, and audio are kept in focused modules.

## Technologies Used
* HTML5
* CSS3
* JavaScript
* Vercel

## Controls

Press **M** to show or hide the live flight map beside the 3D simulator; on narrow screens, the simulator and map are stacked. The aircraft marker follows the current position and heading.

Press **Y** or use the on-screen controls to engage the autopilot in flight. It captures the current heading, altitude, and indicated airspeed; adjust the selected heading in 10° steps and altitude in 500 ft steps. Manual flight-control or throttle input disengages it automatically.

Choose an aircraft to load its visual model and flight profile. The time slider changes the simulated UTC time and solar lighting. Select **Ativar áudio** to enable the locally generated engine, wind, and stall-warning sounds; browsers require this user action before playing audio. If terrain cannot be loaded, the simulator switches to an ellipsoid surface and reports the fallback.
