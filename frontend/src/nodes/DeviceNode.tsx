import { Handle, Position, type NodeProps } from 'reactflow'
import { NodeShell } from './NodeShell'
import type { DeviceInfo, Status } from '../lib/api'

export type DeviceNodeData = {
  devices: DeviceInfo[]
  status: Status | null
  selectedBoardId: number
  serialPort: string
  macAddress: string
  ipAddress: string
  ports: string[]
  bleDevices: { name: string; address: string; rssi: number | null }[]
  webBleSupported: boolean
  webBleDevices: { id: string; name: string; connected: boolean }[]
  webBleSelectedId: string | null
  webBleBusy: boolean
  webBleError: string | null
  onWebBleRefresh: () => void
  onWebBleFind: () => void
  onWebBlePick: (id: string) => void
  onWebBleConnect: () => void
  onWebBleDisconnect: () => void
  onConnectAuto: () => void
  ganglionBridgeSupported: boolean
  ganglionBridgeConnected: boolean
  ganglionBridgeForwarding: boolean
  ganglionBridgeError: string | null
  ganglionBridgeSentSamples: number
  ganglionBridgeReceivedSamples: number
  onGanglionBridgeConnect: () => void
  onGanglionBridgeDisconnect: () => void
  onGanglionBridgeStart: () => void
  onGanglionBridgeStop: () => void
  onRefreshPorts: () => void
  onBleScan: () => void
  onPickPort: (v: string) => void
  onPickBle: (addr: string) => void
  onRefresh: () => void
  onConnect: () => void
  onDisconnect: () => void
  onChangeSelected: (boardId: number) => void
  onChangeSerial: (v: string) => void
  onChangeMac: (v: string) => void
  onChangeIp: (v: string) => void
}

export function DeviceNode({ data }: NodeProps<DeviceNodeData>) {
  const isGanglionBle = data.selectedBoardId === 1
  const isWebBridge = data.selectedBoardId === -99
  return (
    <>
      <Handle type="source" position={Position.Right} />
      <NodeShell title="1) Device">
        <div style={{ display: 'grid', gap: 8 }}>
          <button onClick={data.onRefresh}>Refresh devices</button>
          <label style={{ display: 'grid', gap: 4 }}>
            <span style={{ opacity: 0.8, fontSize: 12 }}>Pick board</span>
            <select
              value={data.selectedBoardId}
              onChange={(e) => data.onChangeSelected(Number(e.target.value))}
            >
              {data.devices.map((d) => (
                <option key={d.board_id} value={d.board_id}>
                  {d.name} (id {d.board_id})
                </option>
              ))}
            </select>
          </label>

          {isGanglionBle ? (
            <div style={{ fontSize: 12, opacity: 0.9 }}>
              <b>Ganglion BLE</b>: on macOS BrainFlow usually needs a <b>dongle serial port</b>. Use the port picker
              below (or provide MAC if your setup supports it).
            </div>
          ) : null}

          {isWebBridge ? (
            <div style={{ fontSize: 12, opacity: 0.9 }}>
              <b>Web Bluetooth bridge</b>: connect to Ganglion in the browser, then forward samples to the backend for
              features + model prediction.
            </div>
          ) : null}

          <details>
            <summary style={{ cursor: 'pointer', opacity: 0.9 }}>Connection params (optional)</summary>
            <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button onClick={data.onRefreshPorts}>Refresh ports</button>
                <button onClick={data.onBleScan}>BLE scan</button>
                {isGanglionBle ? <button onClick={data.onConnectAuto}>Auto-connect (BLE scan)</button> : null}
              </div>

              {isWebBridge ? (
                <div style={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, padding: 10 }}>
                  <div style={{ fontSize: 12, opacity: 0.9, marginBottom: 8 }}>
                    <b>Ganglion → Backend bridge</b>
                    <div style={{ opacity: 0.8 }}>
                      Uses `public/ganglion.esm.js` to decode packets, then POSTs batches to `/api/ingest/emg`.
                    </div>
                  </div>

                  {data.ganglionBridgeSupported ? (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button onClick={data.onGanglionBridgeConnect} disabled={data.ganglionBridgeConnected}>
                          Connect Ganglion (Web BLE)
                        </button>
                        <button onClick={data.onGanglionBridgeDisconnect} disabled={!data.ganglionBridgeConnected}>
                          Disconnect Ganglion
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          onClick={data.onGanglionBridgeStart}
                          disabled={!data.ganglionBridgeConnected || data.ganglionBridgeForwarding}
                        >
                          Start forwarding to backend
                        </button>
                        <button
                          onClick={data.onGanglionBridgeStop}
                          disabled={!data.ganglionBridgeForwarding}
                        >
                          Stop forwarding
                        </button>
                      </div>

                      <div style={{ fontSize: 12, opacity: 0.85 }}>
                        <div>
                          Web BLE connected: <b>{data.ganglionBridgeConnected ? 'yes' : 'no'}</b>
                        </div>
                        <div>
                          Forwarding: <b>{data.ganglionBridgeForwarding ? 'yes' : 'no'}</b>
                        </div>
                        <div>
                          Received samples: <b>{data.ganglionBridgeReceivedSamples}</b>
                        </div>
                        <div>
                          Sent samples: <b>{data.ganglionBridgeSentSamples}</b>
                        </div>
                      </div>

                      {data.ganglionBridgeError ? (
                        <div style={{ fontSize: 12, opacity: 0.9, color: '#ffb3b3' }}>
                          <b>Bridge error:</b> {data.ganglionBridgeError}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, opacity: 0.75 }}>
                      Web Bluetooth not supported in this browser. Use Chrome/Edge over HTTPS (or localhost).
                    </div>
                  )}
                </div>
              ) : null}

              <div style={{ border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, padding: 10 }}>
                <div style={{ fontSize: 12, opacity: 0.9, marginBottom: 8 }}>
                  <b>Web Bluetooth (browser BLE)</b>
                  <div style={{ opacity: 0.8 }}>
                    Uses the browser device chooser; does <b>not</b> expose MAC addresses.
                  </div>
                </div>

                {data.webBleSupported ? (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button onClick={data.onWebBleRefresh} disabled={data.webBleBusy}>
                        Load known devices
                      </button>
                      <button onClick={data.onWebBleFind} disabled={data.webBleBusy}>
                        Find / add device…
                      </button>
                    </div>

                    {data.webBleDevices.length > 0 ? (
                      <label style={{ display: 'grid', gap: 4 }}>
                        <span style={{ opacity: 0.8, fontSize: 12 }}>Pick BLE device</span>
                        <select
                          value={data.webBleSelectedId ?? ''}
                          onChange={(e) => data.onWebBlePick(e.target.value)}
                        >
                          <option value="">(select)</option>
                          {data.webBleDevices.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name + (d.connected ? ' — connected' : '')}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <div style={{ fontSize: 12, opacity: 0.75 }}>
                        No known BLE devices yet. Click <b>Find / add device…</b>.
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button onClick={data.onWebBleConnect} disabled={data.webBleBusy || !data.webBleSelectedId}>
                        Connect (Web BLE)
                      </button>
                      <button onClick={data.onWebBleDisconnect} disabled={data.webBleBusy || !data.webBleSelectedId}>
                        Disconnect (Web BLE)
                      </button>
                    </div>

                    {data.webBleError ? (
                      <div style={{ fontSize: 12, opacity: 0.9, color: '#ffb3b3' }}>
                        <b>Web BLE error:</b> {data.webBleError}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div style={{ fontSize: 12, opacity: 0.75 }}>
                    Web Bluetooth not supported in this browser. Use Chrome/Edge (desktop/Android) over HTTPS (or
                    localhost).
                  </div>
                )}
              </div>

              {data.ports.length > 0 ? (
                <label style={{ display: 'grid', gap: 4 }}>
                  <span style={{ opacity: 0.8, fontSize: 12 }}>Dongle serial port (recommended)</span>
                  <select value={data.serialPort} onChange={(e) => data.onPickPort(e.target.value)}>
                    <option value="">(select)</option>
                    {data.ports.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label style={{ display: 'grid', gap: 4 }}>
                <span style={{ opacity: 0.8, fontSize: 12 }}>Serial port</span>
                <input value={data.serialPort} onChange={(e) => data.onChangeSerial(e.target.value)} />
              </label>

              {data.bleDevices.length > 0 ? (
                <label style={{ display: 'grid', gap: 4 }}>
                  <span style={{ opacity: 0.8, fontSize: 12 }}>BLE device (pick to fill MAC)</span>
                  <select value={data.macAddress} onChange={(e) => data.onPickBle(e.target.value)}>
                    <option value="">(select)</option>
                    {data.bleDevices.slice(0, 25).map((d) => (
                      <option key={d.address} value={d.address}>
                        {(d.name || '(no name)') + ' — ' + d.address + (d.rssi != null ? ` (rssi ${d.rssi})` : '')}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <label style={{ display: 'grid', gap: 4 }}>
                <span style={{ opacity: 0.8, fontSize: 12 }}>MAC address (BLE)</span>
                <input value={data.macAddress} onChange={(e) => data.onChangeMac(e.target.value)} />
              </label>
              <label style={{ display: 'grid', gap: 4 }}>
                <span style={{ opacity: 0.8, fontSize: 12 }}>IP address (WiFi shield)</span>
                <input value={data.ipAddress} onChange={(e) => data.onChangeIp(e.target.value)} />
              </label>
            </div>
          </details>

          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={data.onConnect}>Connect</button>
            <button onClick={data.onDisconnect}>Disconnect</button>
          </div>

          <div style={{ fontSize: 12, opacity: 0.85 }}>
            <div>
              Connected: <b>{data.status?.connected ? 'yes' : 'no'}</b>
            </div>
            <div>
              Streaming: <b>{data.status?.streaming ? 'yes' : 'no'}</b>
            </div>
            <div>
              Sample rate: <b>{data.status?.sample_rate ?? '-'}</b>
            </div>
          </div>
        </div>
      </NodeShell>
    </>
  )
}

