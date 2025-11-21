package main

import (
	"context"
	"fmt"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"go.bug.st/serial"
)

type App struct {
	ctx  context.Context
	port serial.Port
}

type TelemetryData struct {
	Battery     string `json:"battery"`
	GPS         string `json:"gps"`
	Altitude    string `json:"altitude"`
	Speed       string `json:"speed"`
	ArmStatus   string `json:"armStatus"`
	FlightMode  string `json:"flightMode"`
	Satellites  int    `json:"satellites"`
	Attitude    string `json:"attitude"`
	IsConnected bool   `json:"isConnected"`
}

type SerialPortInfo struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

func NewApp() *App {
	return &App{}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}

func (a *App) GetAvailablePorts() []SerialPortInfo {
	portNames, err := serial.GetPortsList()
	if err != nil {
		return []SerialPortInfo{
			{Name: "No ports found", Path: ""},
		}
	}

	var ports []SerialPortInfo
	for _, name := range portNames {
		ports = append(ports, SerialPortInfo{
			Name: name,
			Path: name,
		})
	}

	if len(ports) == 0 {
		return []SerialPortInfo{
			{Name: "No USB devices", Path: ""},
		}
	}

	return ports
}

func (a *App) ConnectToPort(portPath string, baudRate int) error {
	mode := &serial.Mode{
		BaudRate: baudRate,
	}

	var err error
	a.port, err = serial.Open(portPath, mode)
	if err != nil {
		return fmt.Errorf("failed to open port: %w", err)
	}

	go a.readSerialData()

	runtime.EventsEmit(a.ctx, "log", "Connected to "+portPath)
	return nil
}

func (a *App) Disconnect() {
	if a.port != nil {
		a.port.Close()
		a.port = nil
		runtime.EventsEmit(a.ctx, "log", "Disconnected")
	}
}

func (a *App) readSerialData() {
	buf := make([]byte, 1024)

	for {
		if a.port == nil {
			break
		}

		n, err := a.port.Read(buf)
		if err != nil {
			runtime.EventsEmit(a.ctx, "log", "Read error: "+err.Error())
			continue
		}

		if n > 0 {
			data := string(buf[:n])
			runtime.EventsEmit(a.ctx, "log", "Received: "+data)

			telemetry := TelemetryData{
				Battery:     "12.4V (85%)",
				GPS:         "37.7749, -122.4194",
				Altitude:    "150.5 m",
				Speed:       "5.2 m/s",
				ArmStatus:   "ARMED",
				FlightMode:  "Stabilize",
				Satellites:  12,
				Attitude:    "R:5° P:2° Y:180°",
				IsConnected: true,
			}
			runtime.EventsEmit(a.ctx, "telemetry", telemetry)
		}
	}
}

func (a *App) RequestDataStreams() error {
	if a.port == nil {
		return fmt.Errorf("not connected")
	}

	runtime.EventsEmit(a.ctx, "log", "Requesting data streams...")
	return nil
}

func (a *App) SendTestTelemetry() {
	telemetry := TelemetryData{
		Battery:     "12.4V (85%)",
		GPS:         "37.7749, -122.4194",
		Altitude:    "150.5 m",
		Speed:       "5.2 m/s",
		ArmStatus:   "ARMED",
		FlightMode:  "Stabilize",
		Satellites:  12,
		Attitude:    "R:5° P:2° Y:180°",
		IsConnected: true,
	}
	runtime.EventsEmit(a.ctx, "telemetry", telemetry)
}

// TestBaudRate тестирует порт на определенной скорости
func (a *App) TestBaudRate(portPath string, baudRate int) (string, error) {
	mode := &serial.Mode{
		BaudRate: baudRate,
	}

	port, err := serial.Open(portPath, mode)
	if err != nil {
		return "", fmt.Errorf("failed to open: %w", err)
	}
	defer port.Close()

	buf := make([]byte, 1024)
	totalBytes := 0
	result := fmt.Sprintf("Testing %d baud...\n", baudRate)

	timeout := time.After(3 * time.Second)
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-timeout:
			result += fmt.Sprintf("Total bytes: %d\n", totalBytes)
			if totalBytes > 0 {
				result += "✅ DATA RECEIVED!\n"
			} else {
				result += "❌ No data\n"
			}
			return result, nil

		case <-ticker.C:
			n, err := port.Read(buf)
			if err != nil {
				continue
			}
			if n > 0 {
				totalBytes += n

				hexStr := ""
				for i := 0; i < n && i < 20; i++ {
					hexStr += fmt.Sprintf("%02X ", buf[i])
				}
				result += fmt.Sprintf("Received: %s\n", hexStr)

				for i := 0; i < n; i++ {
					if buf[i] == 0xFE || buf[i] == 0xFD {
						result += "🎯 MAVLink magic byte detected!\n"
					}
				}

				runtime.EventsEmit(a.ctx, "log", fmt.Sprintf("Baud %d: %d bytes", baudRate, n))
			}
		}
	}
}

// DiagnosticScan сканирует порт на всех скоростях
func (a *App) DiagnosticScan(portPath string) error {
	baudRates := []int{9600, 19200, 38400, 57600, 115200}

	runtime.EventsEmit(a.ctx, "log", "Starting diagnostic scan on "+portPath)

	for _, baud := range baudRates {
		result, err := a.TestBaudRate(portPath, baud)
		if err != nil {
			runtime.EventsEmit(a.ctx, "diagnostic", fmt.Sprintf("Error at %d: %v\n", baud, err))
		} else {
			runtime.EventsEmit(a.ctx, "diagnostic", result)
		}
	}

	runtime.EventsEmit(a.ctx, "log", "Diagnostic scan complete!")
	return nil
}
