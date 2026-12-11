# Asset Licenses & Attributions — InfraGuard

This document records all third-party libraries, icons, fonts, map tiles, and visual assets used in **InfraGuard**.

> **Disclaimer:** InfraGuard is an academic civic technology demonstration project. It is not affiliated with any official municipal or government agency.

## Frontend Libraries & Frameworks (Loaded via CDN / Local Static)

| Asset / Library | Version | Source | License | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Bootstrap 5 | 5.3.3 | https://getbootstrap.com/ | MIT License | Responsive grid, accessible form controls, modals, utilities |
| Three.js | 0.149.0 | https://threejs.org/ | MIT License | Interactive 3D "Living City" miniature city, underground drainage cutaway, and repair lifecycle scenes |
| GSAP & ScrollTrigger | 3.12.5 | https://gsap.com/ | Standard No-Charge GSAP License | Scroll choreography and subtle UI motion |
| Leaflet | 1.9.4 | https://leafletjs.com/ | BSD 2-Clause License | Interactive civic issue mapping and location pinning |
| OpenStreetMap Tiles | Current | https://www.openstreetmap.org/copyright | Open Database License (ODbL) | Base map tiles (attribution displayed on every map) |
| Lucide Icons | 0.460.0 | https://lucide.dev/ | ISC License | Crisp civic UI iconography |
| Chart.js | 4.4.7 | https://www.chartjs.org/ | MIT License | Analytics charts for administration dashboards |
| Plus Jakarta Sans & Inter | Current | Google Fonts | SIL Open Font License 1.1 | Civic typography pairing |

## Procedural 3D & Custom Visuals

- **Living City 3D Hero Scene** (`app/static/js/living-city-hero.js`): Custom procedural Three.js city grid, illuminated road network, drainage nodes, and live telemetry beacons created specifically for InfraGuard. No proprietary 3D models copied.

## Design Pattern Inspiration

Visual layout and micro-interaction patterns were studied from public design references (21st.dev, Aceternity UI, Magic UI, Radix UI accessibility patterns) and re-implemented natively in semantic HTML5, CSS3, and vanilla JavaScript for Flask/Jinja2 templates.
