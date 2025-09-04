class FleetOptimizer {
    constructor() {
        this.map = null;
        this.vehicles = [];
        this.demandPoints = [];
        this.isRunning = false;
        this.isPaused = false;
        this.simulationSpeed = 1.0;
        this.currentHour = 9;
        this.weatherCondition = 'clear';
        this.trafficLevel = 0.9;
        this.pollInterval = null;

        this.config = {
            updateFrequency: 10000 // milliseconds
        };

        this.metrics = {
            fleetUtilization: 0,
            responseTime: 0,
            costPerMile: 0,
            onTimeRate: 0,
            fuelEfficiency: 0,
            vehicleDowntime: 0,
            customerSatisfaction: 0,
            totalDistance: 0,
            co2Emissions: 0,
            maintenanceAlerts: 0
        };
    }

    init() {
        this.setupMap();
        this.attachUI();
        this.fetchAllData();
        this.updateKPIs();
        this.log("Connected to backend. Dashboard initialized.", true);

        // Regular polling for backend updates
        this.pollInterval = setInterval(() => this.fetchAllData(), this.config.updateFrequency);

        document.getElementById("statusText").innerText = "Live (backend)";
    }

    setupMap() {
        this.map = L.map('fleetMap').setView([13.0827, 80.2707], 12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: 'Map data: OpenStreetMap contributors'
        }).addTo(this.map);
    }

    attachUI() {
        document.getElementById('playPauseBtn').addEventListener('click', () => {
            if (this.isRunning) {
                this.pauseSimulation();
            } else {
                this.startSimulation();
            }
        });
        document.getElementById('restartBtn').addEventListener('click', () => this.restartSimulation());
        document.getElementById('stopBtn').addEventListener('click', () => this.stopSimulation());
        // Other UI controls are now handled backend-side or are display only
    }

    // --- Backend integration ---
    fetchAllData() {
        this.fetchVehicles();
        this.fetchDemand();
        this.fetchWeather();
        this.fetchTraffic();
        this.updateKPIs();
    }

    fetchVehicles() {
        fetch("http://localhost:5000/api/vehicles")
            .then(resp => resp.json())
            .then(data => {
                this.vehicles = data.vehicles;
                this.updateVisualization();
            }).catch(() => {
                this.log("Error fetching vehicles from backend.", true);
            });
    }

    fetchDemand() {
        fetch("http://localhost:5000/api/demand")
            .then(resp => resp.json())
            .then(data => {
                this.demandPoints = data.demand_points;
                this.updateVisualization();
            }).catch(() => {
                this.log("Error fetching demand points from backend.", true);
            });
    }

    fetchWeather() {
        fetch("http://localhost:5000/api/weather")
            .then(resp => resp.json())
            .then(data => {
                this.weatherCondition = data.condition;
                // Optionally update UI for weather
            }).catch(() => {
                this.log("Error fetching weather from backend.", true);
            });
    }

    fetchTraffic() {
        fetch("http://localhost:5000/api/traffic")
            .then(resp => resp.json())
            .then(data => {
                this.trafficLevel = data.level;
            }).catch(() => {
                this.log("Error fetching traffic from backend.", true);
            });
    }

    // --- Simulation controls (stub, no longer drives data) ---
    startSimulation() {
        this.isRunning = true;
        document.getElementById("statusDot").style.background = "var(--color-success)";
        document.getElementById("statusText").innerText = "Live (backend)";
        document.getElementById("playPauseBtn").innerText = "⏸️ Pause";
        this.log("Live refresh from backend started.", true);
    }

    pauseSimulation() {
        if (this.pollInterval) clearInterval(this.pollInterval);
        this.isPaused = true;
        this.isRunning = false;
        document.getElementById("statusText").innerText = "Paused";
        document.getElementById("playPauseBtn").innerText = "▶️ Play";
        this.log("Live refresh paused.", true);
    }

    stopSimulation() {
        if (this.pollInterval) clearInterval(this.pollInterval);
        this.isRunning = false;
        this.isPaused = false;
        document.getElementById("statusText").innerText = "Stopped";
        document.getElementById("playPauseBtn").innerText = "▶️ Play";
        this.log("Live refresh stopped.", true);
    }

    restartSimulation() {
        if (this.pollInterval) clearInterval(this.pollInterval);
        this.fetchAllData();
        this.log("Data re-fetched from backend.", true);
        // Optionally restart polling
        this.pollInterval = setInterval(() => this.fetchAllData(), this.config.updateFrequency);
    }

    // --- Visualization and KPIs ---
    updateVisualization() {
        if (!this.map) return;
        if (this.vehicleLayer) this.map.removeLayer(this.vehicleLayer);
        if (this.demandLayer) this.map.removeLayer(this.demandLayer);
        if (this.weatherOverlay) this.map.removeLayer(this.weatherOverlay);

        // Demand heatpoints
        this.demandLayer = L.layerGroup();
        for (let d of this.demandPoints) {
            let color = d.demand > 25 ? "#f26464" : d.demand > 18 ? "#ffd166" : "#00bf8f";
            let circle = L.circle([d.lat, d.lng], {
                color: color,
                fillColor: color,
                fillOpacity: 0.35,
                radius: 620
            }).bindTooltip(`Demand: ${d.demand} @ ${d.name}`, {direction: 'top', offset: [0, -10]});
            this.demandLayer.addLayer(circle);
        }
        this.demandLayer.addTo(this.map);

        // Vehicle markers
        this.vehicleLayer = L.layerGroup();
        for (const v of this.vehicles) {
            let color = v.status === 'In Transit' ? "#3ba1e3" :
                        v.status === 'Servicing' ? "#ffd166" : "#00bf8f";
            let icon = L.divIcon({
                html: `<div style="font-size:1.4em;">🚗</div>`,
                className: "",
                iconSize: [22, 22]
            });
            let marker = L.marker([v.lat, v.lng], {icon})
                .bindTooltip(
                    `ID: ${v.id}<br>Type: ${v.type}<br>Status: ${v.status}<br>Efficiency: ${(v.efficiency*100).toFixed(1)}%`
                );
            marker.on('click', () => {
                this.log(`Vehicle ${v.id} status: ${v.status}. Fleet Efficiency: ${(v.efficiency*100).toFixed(1)}%`);
            });
            this.vehicleLayer.addLayer(marker);
        }
        this.vehicleLayer.addTo(this.map);

        // Weather overlay
        if (this.weatherCondition && this.weatherCondition !== "clear") {
            const icons = { rain: "🌧️", heavy_rain: "⛈️", snow: "❄️", fog: "🌫️" };
            let iconText = icons[this.weatherCondition] || "❓";
            this.weatherOverlay = L.marker([40.725, -73.975], {
                icon: L.divIcon({
                    html: `<div style="font-size:2.6em;">${iconText}</div>`,
                    className: "",
                    iconSize: [45, 45]
                })
            }).bindTooltip(`${this.weatherCondition}`, {direction: 'right'});
            this.weatherOverlay.addTo(this.map);
        }

        // Map legend
        document.getElementById("mapLegend").innerHTML = `
          <div><span style="color:#3ba1e3;">⬤</span> In Transit &nbsp;
               <span style="color:#ffd166;">⬤</span> Servicing &nbsp;
               <span style="color:#00bf8f;">⬤</span> Idle
          </div>
          <div>
              <span style="color:#f26464;">●</span> High Demand &nbsp; 
              <span style="color:#ffd166;">●</span> Medium &nbsp;
              <span style="color:#00bf8f;">●</span> Low Demand
          </div>
          <div style="margin-top:2px; font-size:1.1em;">
              Weather: ${this.weatherCondition}
          </div>
        `;
    }

    updateKPIs() {
        // As a demo, estimate some KPIs from the current vehicle/demand state
        let transit = this.vehicles.filter(v => v.status === "In Transit").length;
        let servicing = this.vehicles.filter(v => v.status === "Servicing").length;
        let idle = this.vehicles.length - transit - servicing;

        this.metrics.fleetUtilization = 100 * (transit + servicing) / (this.vehicles.length || 1);
        this.metrics.responseTime = 10 + Math.random() * 6 * (1-this.trafficLevel);
        this.metrics.costPerMile = 2 + Math.random() * 0.8;
        this.metrics.onTimeRate = 80 + Math.random() * 18;
        this.metrics.fuelEfficiency = 18 + Math.random() * 6;
        this.metrics.vehicleDowntime = idle * 0.15;
        this.metrics.customerSatisfaction = 3.7 + Math.random() * 1.2;
        this.metrics.totalDistance += this.simulationSpeed * 2.15; // Simulate increase
        this.metrics.co2Emissions += this.simulationSpeed * 0.19;
        this.metrics.maintenanceAlerts = Math.floor(Math.random()*2);

        document.getElementById('fleetUtilizationKPI').innerText = `${this.metrics.fleetUtilization.toFixed(1)}%`;
        document.getElementById('responseTimeKPI').innerText = `${this.metrics.responseTime.toFixed(1)} min`;
        document.getElementById('costPerMileKPI').innerText = `$${this.metrics.costPerMile.toFixed(2)}`;
        document.getElementById('onTimeRateKPI').innerText = `${this.metrics.onTimeRate.toFixed(1)}%`;
        document.getElementById('fuelEfficiencyKPI').innerText = `${this.metrics.fuelEfficiency.toFixed(1)} MPG`;
        document.getElementById('vehicleDowntimeKPI').innerText = `${this.metrics.vehicleDowntime.toFixed(1)} h`;
        document.getElementById('customerSatisfactionKPI').innerText = `${this.metrics.customerSatisfaction.toFixed(2)}/5`;
        document.getElementById('totalDistanceKPI').innerText = `${this.metrics.totalDistance.toFixed(2)} mi`;
        document.getElementById('co2EmissionsKPI').innerText = `${this.metrics.co2Emissions.toFixed(2)} kg`;
        document.getElementById('maintenanceAlertsKPI').innerText = `${this.metrics.maintenanceAlerts}`;
    }

    log(msg, important=false) {
        const logBox = document.getElementById('logBox');
        let entry = document.createElement('div');
        entry.innerHTML = important ? `<b>${msg}</b>` : msg;
        logBox.prepend(entry);
        while (logBox.childNodes.length > 13) logBox.removeChild(logBox.lastChild);
    }
}

window.addEventListener('DOMContentLoaded', () => {
    const sim = new FleetOptimizer();
    sim.init();
});
