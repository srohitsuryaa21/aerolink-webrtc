export function measure(report, prior) {
  if (!prior || report.id !== prior.id || report.timestamp <= prior.timestamp) return;
  const ms = report.timestamp - prior.timestamp;
  const bytes = report.bytesReceived - prior.bytesReceived;
  const frames = report.framesDecoded - prior.framesDecoded;
  const received = report.packetsReceived - prior.packetsReceived;
  const lost = Math.max(0, report.packetsLost - prior.packetsLost);
  if (bytes < 0 || frames < 0 || received < 0) return;
  return [
    bytes * 8 / ms, frames * 1000 / ms,
    Number.isFinite(report.jitter) ? report.jitter * 1000 : null,
    received + lost > 0 ? 100 * lost / (received + lost) : null
  ];
}

export const columns = [
  ['Receive bitrate','kbps',0],['Frame rate','fps',1],
  ['Jitter','ms',2],['Packet loss','%',2]
];

export function csv(rows) {
  return ['utc,bitrate_kbps,decoded_fps,jitter_ms,packet_loss_percent',
    ...rows.map(row=>row.join(','))].join('\r\n');
}
