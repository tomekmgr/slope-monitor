# Slope Monitor

A web page that shows when the wind will suit F3F flying at your slopes. It rates each hour of the next 7 days by wind speed, wind direction, rain and daylight, and lists the windows with at least 2 good hours in a row.

The forecast comes from [Open-Meteo](https://open-meteo.com), which needs no key. It is free for non-commercial use, up to 10,000 calls a day.

## Set your slopes

They are in [`frontend/src/slopes.ts`](frontend/src/slopes.ts). After a change, deploy again:

```ts
{ name: 'My slope', latitude: 49.75, longitude: 19.05, facing: 270, limits: { minSpeed: 7 } },
```

`facing` is the compass direction that the slope faces, in degrees: 0 is north, 90 east, 180 south and 270 west. While it is only an estimate, add `facingEstimated: true`, and the page says so.

You can also set the direction on the map at the bottom of the page: drag the handle of a slope to where good wind comes from. That is saved in your browser only, and there it replaces `facing`. To use it on every device, copy the degrees to `slopes.ts`.

## Suggested slopes

Under **Show suggested slopes**, the map has edges that may suit F3F, from Zbiornik to Mierzeja Wiślana. Choose one and add it to your slopes. Like a direction set on the map, that is saved in your browser only. To use it on every device, copy it to `slopes.ts`.

They are only places to check. Nobody has looked at trees, access, landing room or whether you may fly there. The scan covers land within about 3 km of the sea or the Vistula Lagoon, and around Zbiornik. It can miss slopes.

They are in [`frontend/src/suggestions.json`](frontend/src/suggestions.json), as latitude, longitude, direction and drop in meters. They were found once, in the 1 m [terrain model of GUGiK](https://www.geoportal.gov.pl/pl/dane/numeryczny-model-terenu-nmt/), read at 4 m: places where the ground drops at least 7 m within 40 m, with open ground in front and an edge at least 120 m long. Edges mostly in woods or towns, by [ESA WorldCover](https://esa-worldcover.org/) 2021, are left out. So are two that the 30 m [Copernicus model](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) doesn't show at all. Of edges within 800 m that face about the same way, only the highest is in the list.

An hour is **good** if all of this is true. A slope can have its own `limits` for the first two.

| | Default |
| --- | --- |
| Wind speed | 6 to 18 m/s (`minSpeed`, `maxSpeed`) |
| Wind direction | within 30° of `facing` (`maxAngle`) |
| Rain or snow | none |
| Daylight | yes |

An hour is **close** if it is dry and light, and misses a limit by at most 2 m/s or 15°.

The coordinates are part of the page and of this repository, so anyone who can open either can see them.

## Run it on Dokploy

1. In [Dokploy](https://dokploy.com), create a **Compose** service from this repository, and set the compose path to `./compose.dokploy.yaml`.
2. Under **Domains**, add your domain for the service `slope-monitor` and container port `8080`.
3. Deploy. After you change the domain, deploy again.

There is no backend yet: the container only serves files, and each browser gets the forecast from Open-Meteo and the map from [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) itself.

## Run it on your computer

With Docker, open <http://localhost:8080> after:

```sh
docker compose up --build --detach
```

If port 8080 is taken, set another one with `SLOPE_MONITOR_PORT`.

To work on the page, use Node 26:

```sh
cd frontend
npm ci
npm run dev
npm test
```
