<img src="wwwroot/mark.svg" width="76" height="76" alt="">

# AeroLink · WebRTC wind farm monitor

**[Try the live demo](https://srohitsuryaa21.github.io/aerolink-webrtc/)**

[![Build and test](https://github.com/srohitsuryaa21/aerolink-webrtc/actions/workflows/ci.yml/badge.svg)](https://github.com/srohitsuryaa21/aerolink-webrtc/actions/workflows/ci.yml)

AeroLink streams a simulated wind farm to browser receivers and shows how each video stream responds to a change in available bitrate. A C# service coordinates the connections. The browser sends the video directly to each receiver over WebRTC.

![AeroLink dashboard with two connected receivers, turbine video, bitrate controls and four live telemetry charts](docs/screenshots/monitor.jpg)

*The dashboard plays a decoded WebRTC track. Its own receiver counts toward the two shown above.*

## Run locally

Use the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) and a desktop browser with WebRTC support. The simulator runs without a camera, npm packages or external signaling services.

```sh
git clone https://github.com/srohitsuryaa21/aerolink-webrtc.git
cd aerolink-webrtc
dotnet run
```

Open [127.0.0.1:5189](http://127.0.0.1:5189/) on the same computer. The simulation starts automatically. Wait for **Connected** and the first two telemetry samples. Press **Ctrl+C** in the terminal to shut down the server.

## Try a bandwidth experiment

1. Select **Open receiver**. Keep both tabs visible side by side to reduce background throttling.
2. Let the stream settle at the default **2.5 Mbps** limit. Watch the receive bitrate and the edges of the moving blades.
3. Lower **Bitrate limit** to **250 kbps**. Compare the picture and the decoded frame rate in the second tab.
4. Select **Export CSV** in each tab to compare measurements by UTC timestamp. Export before restarting the publisher, which clears its sample history.
5. Select **Stop stream** and then **Start stream**. The second tab waits for the publisher and rejoins automatically.

<img align="right" width="295" src="docs/screenshots/receiver.jpg" alt="Receiver view after lowering the bitrate, showing 223 kbps and 24.0 decoded frames per second">

### What changed in the local test?

The receiver's bitrate dropped sharply after the limit changed. In the sample shown here, it decoded **24.0 fps at 223 kbps**. Fine detail in the hills and rotor blades softened while the frame rate stayed close to the simulator's target.

The sender applies the same limit to each peer connection. A one-second measurement can temporarily exceed that limit. Each receiver adapts independently, so two tabs may report different values.

The charts display up to 60 samples and scale independently. Compare the numeric readings or exported CSV when comparing different streams.

<br clear="right">

## Architecture

```mermaid
flowchart LR
    Source["Canvas simulator or webcam"] --> Publisher["Browser publisher"]
    Publisher <-->|WebSocket signaling| Server["ASP.NET Core"]
    Server <-->|WebSocket signaling| A["Dashboard receiver"]
    Server <-->|WebSocket signaling| B["Second browser tab"]
    Publisher ==>|WebRTC video| A
    Publisher ==>|WebRTC video| B
    A --> StatsA["Local charts and CSV"]
    B --> StatsB["Local charts and CSV"]
```

| Component | Responsibility |
| --- | --- |
| [Video source](wwwroot/farm.js) | Renders a 1280 × 720 canvas and captures up to 24 frames per second. The browser can also request a video-only webcam track. |
| [Signaling service](Program.cs) | Groups WebSocket clients by session and routes SDP offers and answers containing local ICE candidates. Video bypasses the server. |
| [Peer connections](wwwroot/stream.js) | Creates a separate `RTCPeerConnection` for each receiver, applies the bitrate limit and handles reconnects. Each additional viewer consumes sender resources. |
| [Telemetry](wwwroot/stats.mjs) | Converts inbound RTP statistics from `getStats()` into interval measurements and serializes the samples to CSV. |

## Reading the measurements

Each receiver polls its own WebRTC statistics approximately once per second. The CSV retains up to 3,600 samples in memory. Missing values appear as dashes in the dashboard and empty fields in the CSV.

| CSV field | Meaning |
| --- | --- |
| `utc` | Time the receiver collected the sample |
| `bitrate_kbps` | Change in received bytes × 8, divided by elapsed milliseconds |
| `decoded_fps` | Change in decoded frame count divided by elapsed seconds |
| `jitter_ms` | RTP interarrival jitter converted from seconds to milliseconds |
| `packet_loss_percent` | Lost packets as a percentage of received plus lost packets over the interval. Late arrivals can reduce the cumulative loss count, so negative differences are clamped to zero. |

## Verification

Use Node.js 22 or later for the [telemetry tests](tests/stats.test.mjs). The application itself only needs .NET and a browser.

```sh
dotnet build --configuration Release
node tests/stats.test.mjs
```

The automated tests cover interval calculations, missing samples, counter resets, late arrivals and CSV output. The browser experiment above was performed manually with the simulator. Both local receivers decoded VP8 video and the second receiver reconnected after a stop and restart.

## Scope and privacy

- **Local prototype.** Signaling is limited to loopback hosts. There is no account system, external STUN/TURN service or public streaming endpoint.
- **Optional webcam.** Selecting **Local webcam** requests camera access and starts a new session. Open a new receiver for that source. **Stop stream** releases the video track. The app requests no microphone access.
- **Test boundaries.** The screenshots show a simulated landscape. Physical cameras, field networks and end-to-end latency were outside the local test. The browser negotiates the codec and can adapt the output resolution.
