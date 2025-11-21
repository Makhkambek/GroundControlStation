import { useState, useEffect } from 'react'
import { GetAvailablePorts, ConnectToPort, Disconnect, RequestDataStreams, DiagnosticScan } from '../wailsjs/go/main/App'
import { EventsOn } from '../wailsjs/runtime/runtime'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './App.css'

// Fix leaflet default marker icon issue
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

// Component to update map center when position changes
function MapUpdater({ position }) {
  const map = useMap();
  useEffect(() => {
    map.setView(position, map.getZoom());
  }, [position, map]);
  return null;
}

function App() {
  const [ports, setPorts] = useState([])
  const [selectedPort, setSelectedPort] = useState('')
  const [isConnected, setIsConnected] = useState(false)
  const [logs, setLogs] = useState([])
  const [videoConnected, setVideoConnected] = useState(false)
  const [selectedCamera, setSelectedCamera] = useState('Camera 0')
  const [loraMode, setLoraMode] = useState('XOR')

  // Status data
  const [teamId] = useState('569287')
  const [satelliteStatus, setSatelliteStatus] = useState('Disconnected')
  const [errorCodes] = useState([0, 0, 0, 0])
  const [packetCount] = useState('1382126')

  // Геолокация
  const [position, setPosition] = useState([37.7749, -122.4194])

  const [telemetry, setTelemetry] = useState({
    battery: '0.0V (0%)',
    gps: 'No GPS',
    altitude: '0.0 m',
    speed: '0.0 m/s',
    distance: '0.0 km',
    armStatus: 'DISARMED',
    flightMode: 'Unknown',
    satellites: 0,
    attitude: 'R:0° P:0° Y:0°',
    temperature: '25°C',
    pressure: '1013 hPa'
  })

  useEffect(() => {
    loadPorts()

    EventsOn('telemetry', (data) => {
      setTelemetry(data)

      // Парсим GPS и обновляем позицию
      if (data.gps && data.gps !== 'No GPS') {
        const coords = data.gps.split(',').map(s => parseFloat(s.trim()))
        if (coords.length === 2 && !isNaN(coords[0]) && !isNaN(coords[1])) {
          setPosition(coords)
        }
      }
    })

    EventsOn('log', (message) => {
      addLog(message)
    })

    EventsOn('diagnostic', (message) => {
      addLog(message)
    })

    // Получаем геолокацию ноутбука
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords
          setPosition([latitude, longitude])
          addLog(`Your location: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}`)
        },
        (error) => {
          addLog('Geolocation error: ' + error.message)
        }
      )
    }
  }, [])

  const loadPorts = async () => {
    const portList = await GetAvailablePorts()
    setPorts(portList)
    if (portList.length > 0) {
      setSelectedPort(portList[0].path)
    }
  }

  const handleConnect = async () => {
    if (isConnected) {
      await Disconnect()
      setIsConnected(false)
      setSatelliteStatus('Disconnected')
    } else {
      try {
        await ConnectToPort(selectedPort, 57600)
        setIsConnected(true)
        setSatelliteStatus('Connected')

        setTimeout(() => {
          RequestDataStreams()
        }, 2000)
      } catch (error) {
        addLog('Connection failed: ' + error)
      }
    }
  }

  const handleVideoConnect = () => {
    setVideoConnected(!videoConnected)
    addLog(videoConnected ? 'Video disconnected' : 'Video connected to ' + selectedCamera)
  }

  const handleTest = () => {
    addLog('Running system test...')
    DiagnosticScan(selectedPort)
  }

  const handleExportDecrypted = () => {
    addLog('Exporting decrypted data...')
  }

  const handleReadSDCard = () => {
    addLog('Reading SD card...')
  }

  const handleOpenLogViewer = () => {
    addLog('Opening log viewer...')
  }

  const handleDownloadLogs = () => {
    addLog('Downloading logs...')
  }

  const addLog = (message) => {
    const time = new Date().toLocaleTimeString()
    setLogs(prev => [...prev, `[${time}] ${message}`].slice(-100))
  }

  return (
    <div className="app">
      {/* TOP SECTION */}
      <div className="top-section">
        <div className="left-panel">
          <h3>TELEMETRY</h3>
          <select
            value={selectedPort}
            onChange={(e) => setSelectedPort(e.target.value)}
            disabled={isConnected}
            className="port-select"
          >
            {ports.map(port => (
              <option key={port.path} value={port.path}>
                {port.name}
              </option>
            ))}
          </select>
        </div>

        <div className="right-panel">
          <button onClick={handleConnect} className={isConnected ? 'btn-disconnect' : 'btn-connect'}>
            {isConnected ? 'DISCONNECT' : 'CONNECT'}
          </button>
          <div className="spacer"></div>
          <button onClick={handleOpenLogViewer} className="btn-secondary">
            OPEN LOG VIEWER
          </button>
          <button onClick={handleDownloadLogs} className="btn-secondary">
            DOWNLOAD LOGS
          </button>
        </div>
      </div>

      {/* VIDEO SECTION */}
      <div className="video-section">
        <div className="video-left">
          <label>VIDEO</label>
          <select
            value={selectedCamera}
            onChange={(e) => setSelectedCamera(e.target.value)}
            className="camera-select"
          >
            <option>Camera 0</option>
            <option>Camera 1</option>
            <option>Camera 2</option>
          </select>
        </div>

        <div className="video-right">
          <button onClick={handleVideoConnect} className={videoConnected ? 'btn-disconnect' : 'btn-connect'}>
            {videoConnected ? 'DISCONNECT' : 'CONNECT'}
          </button>

          <div className="spacer"></div>

          <div className="control-group">
            <label>LORA MODE</label>
            <select
              value={loraMode}
              onChange={(e) => setLoraMode(e.target.value)}
              className="mode-select"
            >
              <option>XOR</option>
              <option>AES</option>
              <option>None</option>
            </select>
          </div>

          <button onClick={handleTest} className="btn-warning">TEST</button>
          <button onClick={handleExportDecrypted} className="btn-secondary">EXPORT DECRYPTED</button>
          <button onClick={handleReadSDCard} className="btn-secondary">READ SD CARD</button>
        </div>
      </div>

      {/* OPERATIONS TABS */}
      <div className="operations-tabs">
        <button className="tab active">Main Operations</button>
        <button className="tab">SD Card Logs</button>
      </div>

      {/* STATUS BAR */}
      <div className="status-bar">
        <div className="status-item">
          <span className="status-label">Team ID:</span>
          <span className="status-value">{teamId}</span>
        </div>
        <div className="status-item">
          <span className="status-label">Satellite Status:</span>
          <span className={`status-value ${isConnected ? 'connected' : 'disconnected'}`}>
            {satelliteStatus}
          </span>
        </div>
        <div className="status-item error-code-item">
          <span className="status-label">Error Code:</span>
          <div className="error-codes">
            {errorCodes.map((code, index) => (
              <span
                key={index}
                className={`error-box ${code !== 0 ? 'error' : ''}`}
              >
                {code}
              </span>
            ))}
          </div>
        </div>
        <div className="status-item">
          <span className="status-label">Packet Count:</span>
          <span className="status-value">{packetCount}</span>
        </div>
      </div>


      {/* MAIN OPERATIONS CONTENT */}
      <div className="main-operations-content">
        {/* LEFT: TELEMETRY GRID */}
        <div className="telemetry-grid-left">
          <div className="telemetry-card">
            <div className="card-label">BATTERY VOLTAGE</div>
            <div className="card-value">{telemetry.battery}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">STATUS</div>
            <div className={`card-value ${telemetry.armStatus === 'ARMED' ? 'status-armed' : 'status-disarmed'}`}>
              {telemetry.armStatus}
            </div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">GPS POSITION</div>
            <div className="card-value small">{telemetry.gps}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">DISTANCE</div>
            <div className="card-value">{telemetry.distance}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">ALTITUDE</div>
            <div className="card-value">{telemetry.altitude}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">SPEED</div>
            <div className="card-value">{telemetry.speed}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">SATELLITES</div>
            <div className="card-value">{telemetry.satellites}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">TEMPERATURE</div>
            <div className="card-value">{telemetry.temperature}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">PRESSURE</div>
            <div className="card-value">{telemetry.pressure}</div>
          </div>

          <div className="telemetry-card">
            <div className="card-label">FLIGHT MODE</div>
            <div className="card-value">{telemetry.flightMode}</div>
          </div>
        </div>

        {/* RIGHT: SATELLITE ATTITUDE */}
        <div className="satellite-attitude">
          <h3>SATELLITE ORIENTATION</h3>
          <div className="satellite-visual">
            <div className="satellite-icon">🛰️</div>
            <div className="satellite-label">Satellite</div>
          </div>
          <div className="attitude-data">
            <div className="attitude-item">
              <div className="attitude-label">PITCH</div>
              <div className="attitude-value">{telemetry.attitude.split(' ')[0]}</div>
              <div className="attitude-bar">
                <div className="attitude-bar-fill" style={{ width: '50%' }}></div>
              </div>
            </div>
            <div className="attitude-item">
              <div className="attitude-label">ROLL</div>
              <div className="attitude-value">{telemetry.attitude.split(' ')[1]}</div>
              <div className="attitude-bar">
                <div className="attitude-bar-fill" style={{ width: '30%' }}></div>
              </div>
            </div>
            <div className="attitude-item">
              <div className="attitude-label">YAW</div>
              <div className="attitude-value">{telemetry.attitude.split(' ')[2]}</div>
              <div className="attitude-bar">
                <div className="attitude-bar-fill" style={{ width: '70%' }}></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM GRID */}
      <div className="bottom-grid">
        {/* SERIAL MONITOR */}
        <div className="serial-monitor">
          <h3>SERIAL MONITOR</h3>
          <div className="log-area">
            {logs.map((log, i) => (
              <div key={i} className="log-line">{log}</div>
            ))}
          </div>
        </div>

        {/* VIDEO PLAYER */}
        <div className="video-player">
          <h3>VIDEO</h3>
          <div className="video-placeholder">
            {videoConnected ? (
              <div className="video-active">
                <div className="video-indicator">📹 {selectedCamera} ACTIVE</div>
                <div className="video-frame">Video stream placeholder</div>
              </div>
            ) : (
              <div className="video-inactive">No video stream</div>
            )}
          </div>
        </div>

        {/* GPS MAP */}
        <div className="gps-map">
          <h3>GPS MAP</h3>
          <div className="map-container">
            <MapContainer
              center={position}
              zoom={13}
              style={{ width: '100%', height: '100%', borderRadius: '6px' }}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              <MapUpdater position={position} />
              <Marker position={position}>
                <Popup>
                  <div style={{ textAlign: 'center' }}>
                    <strong>📍 Your Location</strong><br />
                    Lat: {position[0].toFixed(6)}<br />
                    Lon: {position[1].toFixed(6)}<br />
                    <br />
                    🛰️ Satellites: {telemetry.satellites}<br />
                    Altitude: {telemetry.altitude}<br />
                    Speed: {telemetry.speed}
                  </div>
                </Popup>
              </Marker>
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App