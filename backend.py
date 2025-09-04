from flask import Flask, request, jsonify
from flask_cors import CORS
import requests, random, time
from datetime import datetime

app = Flask(__name__)
CORS(app)

# Simulated fleet & demand state
vehicles = []
demand_points = []
assignments = []
last_weather = {}
last_traffic = {}

# Settings for your local demo
NUM_VEHICLES = 20
DISTRICTS = [
    {"name": "T Nagar", "lat": 13.0418, "lng": 80.2337},
    {"name": "Velachery", "lat": 12.9766, "lng": 80.2214},
    {"name": "Anna Nagar", "lat": 13.0878, "lng": 80.2170},
    {"name": "Adyar", "lat": 13.0067, "lng": 80.2570},
    {"name": "Guindy", "lat": 13.0076, "lng": 80.2209},
    {"name": "Kodambakkam", "lat": 13.0493, "lng": 80.2215},
    {"name": "Chennai Central", "lat": 13.0827, "lng": 80.2707}
]


@app.route("/api/vehicles", methods=["GET", "POST"])
def api_vehicles():
    global vehicles
    if request.method == "POST":
        data = request.json
        for update in data.get("vehicles", []):
            for v in vehicles:
                if v["id"] == update["id"]:
                    v.update(update)
        return jsonify(success=True)
    # Return current vehicle list
    return jsonify({"vehicles": vehicles})

@app.route("/api/demand", methods=["GET", "POST"])
def api_demand():
    global demand_points
    if request.method == "POST":
        dp = request.json
        demand_points.append(dp)
        return jsonify(success=True)
    return jsonify({"demand_points": demand_points})

@app.route("/api/weather")
def api_weather():
    # Real OpenWeatherMap API call with your provided key
    url = (
        "https://api.openweathermap.org/data/2.5/weather"
        "??lat=13.0827&lon=80.2707"   # Chennai
        "&appid=5f5ef7d8b925af9a55e74206c1ba53e4"
        "&units=metric"
    )
    try:
        response = requests.get(url, timeout=10)
        ow = response.json()

        # Basic condition logic
        # Map OWM 'weather' to your dashboard's expected category
        condition_id = ow["weather"][0]["id"]
        if condition_id < 700:
            if 200 <= condition_id < 600:          # Rain/snow storms
                main_cond = (
                    "heavy_rain" if 500 <= condition_id < 600 or 200 <= condition_id < 300 else
                    "rain"
                )
            else:
                main_cond = "clear"
        elif 700 <= condition_id < 800:
            main_cond = "fog"
        elif condition_id == 800:
            main_cond = "clear"
        else:
            main_cond = "clear"

        weather = {
            "condition": main_cond,
            "temp_c": ow.get("main", {}).get("temp", None),
            "desc": ow["weather"][0]["description"]
        }
    except Exception as e:
        # Fallback on error
        weather = {"condition": "clear", "temp_c": 20, "desc": "fallback"}
    return jsonify(weather)


import requests
import numpy as np

MAPBOX_TOKEN = "pk.eyJ1IjoiYWxvbmVrIiwiYSI6ImNtZjUwZTl6ajAwancycnEwZ3MxcWtjcTMifQ.lN8Kqo4SYdnHKOXUjVlOyw"

@app.route("/api/traffic")
def api_traffic():
    # Chennai (zoom=14, middle of the city grid)
    # For a richer solution, scan more tiles or average by demand clusters
    lat, lon, zoom = 13.0827, 80.2707, 14

    # Get map tile indices
    def deg2num(lat_deg, lon_deg, zoom):
        lat_rad = np.radians(lat_deg)
        n = 2.0 ** zoom
        xtile = int((lon_deg + 180.0) / 360.0 * n)
        ytile = int((1.0 - np.log(np.tan(lat_rad) + (1 / np.cos(lat_rad))) / np.pi) / 2.0 * n)
        return (xtile, ytile)

    xtile, ytile = deg2num(lat, lon, zoom)
    
    # Mapbox vector tile endpoint for traffic - returns pbf
    tile_url = (
        f"https://api.mapbox.com/v4/mapbox.mapbox-traffic-v1/"
        f"{zoom}/{xtile}/{ytile}.mvt?access_token={MAPBOX_TOKEN}"
    )

    try:
        tile_resp = requests.get(tile_url, timeout=10)
        if tile_resp.status_code == 200:
            # Naive estimate: use traffic tile is present => congestion
            congestion_level = 0.8   # For more accuracy, parse PBF and compute avg congestion
            traffic_status = "congested"
        else:
            congestion_level = 0.95
            traffic_status = "normal"
    except Exception as e:
        congestion_level = 0.9
        traffic_status = "unknown"

    return jsonify({
        "level": congestion_level,
        "status": traffic_status,
        "tile": f"{zoom}/{xtile}/{ytile}"
    })


@app.route("/api/assignments", methods=["GET", "POST"])
def api_assignments():
    global assignments
    if request.method == "POST":
        a = request.json
        assignments.append(a)
        return jsonify(success=True)
    return jsonify({"assignments": assignments})

@app.route("/api/stats")
def api_stats():
    return jsonify({
        "total_vehicles": len(vehicles),
        "total_demand_points": len(demand_points),
        "active_assignments": len(assignments)
    })

def init_demo_state():
    global vehicles, demand_points
    vehicles.clear()
    demand_points.clear()
    for i in range(NUM_VEHICLES):
        d = random.choice(DISTRICTS)
        vehicles.append({
            "id": f"V{i+1}",
            "lat": d["lat"] + random.uniform(-0.01, 0.01),
            "lng": d["lng"] + random.uniform(-0.01, 0.01),
            "status": random.choice(["Idle", "In Transit", "Servicing"]),
            "type": random.choice(["sedan", "suv", "van"]),
            "efficiency": round(random.uniform(0.8, 1.0), 2)
        })
    # Simulate some demand points
    for d in DISTRICTS:
        demand_points.append({
            "name": d["name"],
            "lat": d["lat"],
            "lng": d["lng"],
            "demand": random.randint(8, 35)
        })

if __name__ == "__main__":
    print("Initializing demo data...")
    init_demo_state()
    app.run(debug=True, port=5000)
