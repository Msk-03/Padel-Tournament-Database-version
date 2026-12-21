# Live streaming setup

Two cameras, two Cloudflare "live inputs", one "Watch live" screen in the app.

    Court iPhone  --mobile data-->  Cloudflare input 1  --+
                                                          +--> Watch live page (viewers pick a view)
    X3 on head ~Wi-Fi~ phone 2 --mobile data--> input 2 --+

## 1. Cloudflare (once)
1. In the Cloudflare dashboard open **Stream** and buy storage minutes (live streams are recorded, and the recordings use them).
2. Under **Live inputs** create two: "Court" and "Player". Turn **recording** on (automatic) for both; without it the video cannot be played.
3. For each, note the **RTMPS URL**, the **stream key** (secret) and the **playback link** (`https://customer-….cloudflarestream.com/…`).

## 2. The app (once)
1. Deploy this version, open `/api/health` to check it, then open **Watch live**.
2. On a device that has the organiser key, open **Live stream · Settings** (beside Online database; the sliders icon on phones), paste the two **playback links**, tick **Show the stream to everyone** and Save.
3. Untick it when the event ends.

Never paste a stream key into the app.

## 3. Court camera (iPhone, no Mac)
App: **Larix Broadcaster**. Add a connection: URL `rtmps://live.cloudflare.com:443/live/<court stream key>`.
Video: H.264, 1080p, 30 fps, about 5 Mbps, keyframe every 4 seconds. Sound: AAC.
Without Larix Premium ($9.99/month) it streams 30 minutes clean, 30 more with an overlay, then stops.
Mount in landscape, on a charger, with Do Not Disturb on.

### First test with Continuity Camera (optional)
iPhone to Mac (USB or wireless, same Apple Account) > OBS > Settings > Stream > Custom:
server `rtmps://live.cloudflare.com:443/live/`, key = court stream key, CBR 5000 kbps, keyframe 4 s.

## 4. Player camera (X3 on head)
1. Connect the X3 to a second phone in the **Insta360 app**.
2. Choose live streaming, **Reframe Live** (single-lens mode cannot live stream), RTMP.
3. Address: `rtmps://live.cloudflare.com:443/live/<player stream key>`.

To be tested before relying on it: how far the player can be from that phone, whether the app keeps
streaming in a pocket, battery and heat, and whether the club allows a head camera.

## 5. Before every event
- Test upload speed at the court; aim for at least 10 Mbps per camera.
- Mobile data: about 2.3 GB per camera per hour at 5 Mbps.
- Start both streams, then check the Watch live page from another phone.

## Costs
Cloudflare charges for minutes watched ($1 per 1,000) and minutes stored ($5 per 1,000 a month).
The page is public, so anyone with the site can watch and add to the watched minutes.
Delete old recordings in the dashboard.
