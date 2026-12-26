# Deliveries

Owners, admins and branch managers can open **Deliveries** from the sidebar, **Order production tracker** or **Buyer orders**. Managers see only their assigned branch.

## One-minute presentation

1. Select **Try demo**. The Savar to Mirpur trip opens with a sample road route, driver, vehicle and cargo.
2. Select **Use 23 min estimate** and **Dispatch**. Point out the estimated arrival and the change in the queue.
3. Select **Simulate check-in**. The blue marker shows a sample vehicle position.
4. Select **Mark arrived** and **Confirm delivery**. The timeline and delivered count update.
5. Select **Exit demo** to discard the sample session. The demo never changes farm orders, sales or stock.

## Real deliveries

Mark an order ready after assigning its stock. In Deliveries, select A for pickup or B for drop-off. Zoom to a district and tap the map, drag a pin, or paste a latitude and longitude pair. Districts help locate an area. Verify each stop before dispatch.

**Preview road route** requests a driving estimate. The dashed line shows straight-line distance only. Choose a trip duration that allows for traffic and unloading. The estimated arrival uses the dispatch time plus that duration. Times follow Dhaka time.

An authorized user in the parked vehicle can choose **Check in with GPS** over HTTPS and grant browser permission. This saves one location and timestamp per check-in, replacing the previous position. The queue refreshes every 30 seconds while open. No background tracking runs.

Dispatch keeps inventory reserved. Confirm delivery only after the buyer receives the order. This uses the existing fulfillment transaction and posts sales. If the goods come back, choose **Return to branch** to clear the check-in and reopen the plan. Orders without dispatch still support direct fulfillment from Buyer Orders.

## Maps and deployment

Deploy both the frontend and backend. Run the existing frontend dependency installation to include Leaflet. No new API key or data migration is required.

- Map imagery needs internet access and requests the visible area from [OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/). The first sample route is bundled so its line and pins remain available if map imagery fails.
- Road previews send only stop coordinates as route parameters to the [OSRM routing service](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server). Use a dedicated OSRM server for sustained traffic by setting `VITE_ROUTING_URL` to its base URL without a trailing slash before building. Opening Google Maps shares both stops with Google.
- The sample route was generated with OSRM using [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). District centers come from [Fahim Reza and contributors](https://github.com/ifahimreza/bangladesh-geojson/blob/master/src/data/bd-districts.json) under the [MIT license](../frontend/public/district-centers-LICENSE.txt).

Run the focused checks from the repository root with `node --test backend/test/access-orders.test.js backend/test/delivery.test.js frontend/test/delivery.test.js`.
