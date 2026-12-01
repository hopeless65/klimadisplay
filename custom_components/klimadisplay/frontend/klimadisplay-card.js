/* Klimadisplay Lovelace card — no external dependencies. */
const KLIMADISPLAY_VERSION = "1.1.1";
const KLIMADISPLAY_KEYS = [
  "indoor_temperature", "outdoor_temperature", "co2", "weather", "rain",
  "wind", "cloud_coverage", "moon_phase", "sun"
];

class KlimaDisplayCard extends HTMLElement {
  constructor() {
    super();
    this._reconnectTimer = null;
    this._connectionLost = false;
    this._recoveryPending = false;
    this._recovering = false;
    this._stateSnapshot = null;
    this._reconnectDelay = 60;
    this._reloadIntegration = false;
    this._configEntryId = null;
  }

  connectedCallback() {
    window.addEventListener("connection-status", this._handleConnectionStatus);
    if (this._hass) this._updateConnectionState(this._isConnected(this._hass));
  }

  disconnectedCallback() {
    window.removeEventListener("connection-status", this._handleConnectionStatus);
    this._clearReconnectTimer();
  }

  setConfig(config) {
    this._config = config || {};
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    // Home Assistant supplies a new hass object as state updates arrive.
    // Drop a one-shot REST/WebSocket snapshot so live states remain authoritative.
    this._stateSnapshot = null;
    this._updateConnectionState(this._isConnected(hass));
    this._render();
  }

  getCardSize() { return 10; }

  _isConnected(hass) {
    if (typeof hass?.connected === "boolean") return hass.connected;
    if (typeof hass?.connection?.connected === "boolean") return hass.connection.connected;
    return true;
  }

  _handleConnectionStatus = (event) => {
    const status = typeof event?.detail === "string"
      ? event.detail
      : (event?.detail?.status || event?.detail?.event);
    if (status === "disconnected" || status === "auth-invalid") {
      this._updateConnectionState(false);
    } else if (status === "connected") {
      this._updateConnectionState(true);
    }
  };

  _clearReconnectTimer() {
    if (this._reconnectTimer !== null) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  _updateConnectionState(connected) {
    if (!connected) {
      if (!this._connectionLost) {
        this._connectionLost = true;
        this._recoveryPending = false;
        this._reconnectDelay = Math.max(15, Number(this._reconnectDelay) || 60);
        this._clearReconnectTimer();
        this._reconnectTimer = setTimeout(() => {
          this._reconnectTimer = null;
          this._recoveryPending = true;
          this._render();
        }, this._reconnectDelay * 1000);
        this._render();
      }
      return;
    }

    if (this._connectionLost) {
      this._connectionLost = false;
      const recoveryWasDue = this._recoveryPending;
      this._recoveryPending = false;
      this._clearReconnectTimer();
      this._render();
      if (recoveryWasDue) void this._recoverAfterReconnect();
    }
  }

  async _recoverAfterReconnect() {
    if (this._recovering || !this._hass) return;
    this._recovering = true;
    try {
      if (
        this._reloadIntegration &&
        this._configEntryId &&
        typeof this._hass.callService === "function"
      ) {
        try {
          await this._hass.callService("homeassistant", "reload_config_entry", {
            entry_id: this._configEntryId
          });
          return;
        } catch (error) {
          // Reload requires an administrator. Fall back to a plain state refresh.
          console.warn("Klimadisplay: Integration reload failed; refreshing data instead.", error);
        }
      }

      if (typeof this._hass.callWS === "function") {
        const freshStates = await this._hass.callWS({ type: "get_states" });
        if (Array.isArray(freshStates)) {
          const snapshot = Object.create(null);
          for (const entity of freshStates) {
            if (entity?.entity_id) snapshot[entity.entity_id] = entity;
          }
          this._stateSnapshot = snapshot;
        }
      }
    } catch (error) {
      console.warn("Klimadisplay: Could not refresh states after reconnect.", error);
      this._stateSnapshot = null;
    } finally {
      this._recovering = false;
      this._render();
    }
  }

  _getStates() {
    return this._stateSnapshot || this._hass?.states || {};
  }

  _findConfiguration() {
    if (!this._hass) return null;
    const states = this._getStates();
    if (this._config?.entity) return states[this._config.entity] || null;
    return Object.values(states).find(
      (entity) => entity.attributes?.klimadisplay_config === true
    ) || null;
  }

  _render() {
    if (!this.shadowRoot || !this._hass) return;
    const configEntity = this._findConfiguration();
    const entities = configEntity?.attributes?.entities;
    if (!entities) {
      this.shadowRoot.innerHTML = `
        <style>:host{display:block;height:100%;} .missing{height:100vh;display:grid;place-items:center;background:#101820;color:white;font:18px sans-serif;text-align:center;padding:24px;box-sizing:border-box}</style>
        <div class="missing">Klimadisplay-Konfiguration nicht gefunden.<br>Bitte zuerst die Integration „Klimadisplay“ installieren und einrichten.</div>`;
      return;
    }

    this._reconnectDelay = Number(configEntity.attributes?.reconnect_delay) || 60;
    this._reloadIntegration = configEntity.attributes?.reload_integration === true;
    this._configEntryId = configEntity.attributes?.config_entry_id || null;

    const stateSource = this._getStates();
    const getState = (key) => {
      const entityId = entities[key];
      return entityId ? stateSource[entityId] : undefined;
    };
    const getValue = (key) => {
      const raw = getState(key)?.state;
      if (raw == null || raw === "" || ["unknown", "unavailable", "none"].includes(String(raw).toLowerCase())) return NaN;
      const value = Number(raw);
      return Number.isFinite(value) ? value : NaN;
    };
    const formatTemp = (value) => Number.isFinite(value)
      ? value.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : "—";

    const indoor = getValue("indoor_temperature");
    const outdoor = getValue("outdoor_temperature");
    const co2 = getValue("co2");
    const cloudCoverage = getValue("cloud_coverage");
    const rainRate = getValue("rain");
    const isRaining = Number.isFinite(rainRate) && rainRate > 0;

    // Convert the selected wind sensor value to m/s before adjusting cloud speed.
    const windState = getState("wind");
    const windSpeed = getValue("wind");
    const windUnit = String(windState?.attributes?.unit_of_measurement || "km/h").trim().toLowerCase().replace(/\s/g, "");
    let windSpeedMs = windSpeed;
    if (["km/h", "kmh", "kph"].includes(windUnit)) windSpeedMs = windSpeed / 3.6;
    else if (windUnit === "mph") windSpeedMs = windSpeed * 0.44704;
    else if (["kn", "knot", "knots"].includes(windUnit)) windSpeedMs = windSpeed * 0.514444;
    else if (["cm/s", "cms"].includes(windUnit)) windSpeedMs = windSpeed / 100;
    const windFactor = Number.isFinite(windSpeedMs)
      ? 0.65 + (Math.min(Math.max(windSpeedMs, 0), 15) / 15) * 1.15
      : 1.0;

    const cloudAnimationStyle = (baseDuration, offset) => {
      const duration = baseDuration / windFactor;
      const phase = ((Date.now() / 1000 + offset) % duration);
      return `animation-duration:${duration.toFixed(2)}s;animation-delay:-${phase.toFixed(3)}s;`;
    };
    const cloudAnimationDelay = (duration, offset) => {
      const phase = ((Date.now() / 1000 + offset) % duration);
      return `-${phase.toFixed(3)}s`;
    };
    const animationPhase = (Date.now() / 1000) % 40;

    const rainDrops = isRaining
      ? Array.from({ length: 34 }, (_, index) => {
          const duration = 1.15 + (index % 6) * 0.13;
          const offset = index * 0.37;
          const left = (index * 41 + 7) % 100;
          const width = index % 4 === 0 ? 3 : 2;
          const height = 13 + (index % 5) * 3;
          return `<span class="rain-drop" style="left:${left}%;width:${width}px;height:${height}px;animation-duration:${duration.toFixed(2)}s;animation-delay:${cloudAnimationDelay(duration, offset)};"></span>`;
        }).join("")
      : "";

    let indoorColor = "#00c853";
    if (co2 >= 1500) indoorColor = "#ff3030";
    else if (co2 >= 1000) indoorColor = "#ff9800";

    let outdoorColor = "#00c853";
    if (outdoor < 0) outdoorColor = "#ff3030";
    else if (outdoor < 10) outdoorColor = "#42a5f5";
    else if (outdoor > 30) outdoorColor = "#ff3030";

    // Supports both descriptive text sensors and Home Assistant weather entities.
    const weatherState = getState("weather");
    const rawCondition = String(
      weatherState?.attributes?.condition || weatherState?.state || ""
    ).trim().toLowerCase();
    const textCondition = rawCondition.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const knownConditions = ["sunny", "clear-night", "partlycloudy", "cloudy", "rainy", "pouring", "lightning", "lightning-rainy", "snowy", "snowy-rainy", "fog", "windy", "windy-variant", "hail", "exceptional"];
    let condition = knownConditions.includes(textCondition) ? textCondition : "partlycloudy";
    if (!knownConditions.includes(textCondition)) {
      if (/(thunder|thunderstorm|gewitter|donner)/.test(textCondition)) condition = "lightning-rainy";
      else if (/(snow|schnee|sleet|schneeregen)/.test(textCondition)) condition = "snowy";
      else if (/(hail|graupel|hagel)/.test(textCondition)) condition = "hail";
      else if (/(rain|shower|drizzle|regen|niesel|schauer)/.test(textCondition)) {
        condition = /(heavy|pouring|stark|starker|starkregen|heftig)/.test(textCondition) ? "pouring" : "rainy";
      } else if (/(fog|mist|haze|nebel|dunst)/.test(textCondition)) condition = "fog";
      else if (/(wind|breez|windig|boeig)/.test(textCondition)) condition = "windy";
      else if (/(clear|sunny|sunshine|sonnig|wolkenlos|klarer himmel)/.test(textCondition)) condition = "sunny";
      else if (/(overcast|broken clouds|bedeckt|stark bewolkt|geschlossene wolkendecke)/.test(textCondition)) condition = "cloudy";
      else if (/(cloud|bewolk|wolken|heiter|few clouds|scattered)/.test(textCondition)) condition = "partlycloudy";
    }

    const rainConditions = ["rainy", "pouring", "lightning", "lightning-rainy"];
    const providerSaysRain = rainConditions.includes(condition);
    let visualCondition = condition;
    if (!isRaining && providerSaysRain) visualCondition = "cloudy";
    else if (isRaining && !providerSaysRain) visualCondition = "rainy";

    const moonPhase = String(getState("moon_phase")?.state || "unknown").toLowerCase();
    const moonSymbols = {
      new_moon: "🌑", waxing_crescent: "🌒", first_quarter: "🌓",
      waxing_gibbous: "🌔", full_moon: "🌕", waning_gibbous: "🌖",
      last_quarter: "🌗", waning_crescent: "🌘"
    };
    const moonSymbol = moonSymbols[moonPhase] || "";
    const sunState = getState("sun")?.state || "above_horizon";
    const isNight = sunState === "below_horizon" || condition === "clear-night";
    const backgroundType = isNight ? "night" : ({
      sunny: "sunny", partlycloudy: "partlycloudy", cloudy: "cloudy",
      rainy: "rainy", pouring: "pouring", lightning: "storm",
      "lightning-rainy": "storm", snowy: "snowy", "snowy-rainy": "snowy",
      fog: "fog", windy: "windy", "windy-variant": "windy", hail: "snowy",
      exceptional: "partlycloudy"
    })[visualCondition] || "partlycloudy";

    const backgroundGradient = isNight
      ? "radial-gradient(ellipse at 50% 20%, #263b5a 0%, #102039 48%, #07101f 100%)"
      : ({
          sunny: "linear-gradient(160deg, #6fa5bf, #568aa7 60%, #3d6e89)",
          partlycloudy: "linear-gradient(160deg, #5f93ad, #4a7d98 60%, #345f79)",
          cloudy: "linear-gradient(160deg, #718795, #5b7281 60%, #405969)",
          rainy: "linear-gradient(160deg, #496c82, #3b5d72 60%, #29475b)",
          pouring: "linear-gradient(160deg, #405f75, #345267 60%, #243d51)",
          lightning: "linear-gradient(160deg, #46536a, #35475e 60%, #243448)",
          "lightning-rainy": "linear-gradient(160deg, #46536a, #35475e 60%, #243448)",
          snowy: "linear-gradient(160deg, #8aa9bc, #6f91a7 60%, #506f85)",
          "snowy-rainy": "linear-gradient(160deg, #718da1, #5a778c 60%, #405c71)",
          fog: "linear-gradient(160deg, #8799a3, #71858f 60%, #586d78)",
          windy: "linear-gradient(160deg, #6593ac, #4d7992 60%, #355c75)",
          "windy-variant": "linear-gradient(160deg, #6593ac, #4d7992 60%, #355c75)",
          hail: "linear-gradient(160deg, #718da1, #5a778c 60%, #405c71)",
          exceptional: "linear-gradient(160deg, #5f93ad, #4a7d98 60%, #345f79)"
        })[visualCondition] || "linear-gradient(160deg, #5f93ad, #4a7d98 60%, #345f79)";

    const fallbackCloudCounts = {
      sunny: 0, partlycloudy: 4, cloudy: 8, rainy: 8, pouring: 9,
      lightning: 9, "lightning-rainy": 9, snowy: 7, "snowy-rainy": 8,
      fog: 9, windy: 4, "windy-variant": 4, hail: 8, exceptional: 4
    };
    const boundedCoverage = Number.isFinite(cloudCoverage)
      ? Math.max(0, Math.min(100, cloudCoverage)) : NaN;
    const cloudCount = Number.isFinite(boundedCoverage)
      ? (boundedCoverage <= 0 ? 0 : Math.min(10, Math.max(4, Math.ceil(boundedCoverage / 10))))
      : (fallbackCloudCounts[visualCondition] ?? 4);

    const cloudSpecs = [
      { id: "a", duration: 112, offset: 13 }, { id: "e", duration: 121, offset: 95 },
      { id: "c", duration: 128, offset: 59 }, { id: "h", duration: 101, offset: 68 },
      { id: "f", duration: 109, offset: 63 }, { id: "d", duration: 104, offset: 77 },
      { id: "g", duration: 117, offset: 39 }, { id: "b", duration: 96, offset: 31 },
      { id: "j", duration: 119, offset: 84 }, { id: "i", duration: 133, offset: 47 }
    ];
    const cloudMarkup = cloudSpecs.slice(0, cloudCount).map((cloud) =>
      `<span class="cloud-shape cloud-${cloud.id}" style="${cloudAnimationStyle(cloud.duration, cloud.offset)}"><i></i><b></b><em></em></span>`
    ).join("");
    const sunCanShow = !isNight && ["sunny", "partlycloudy"].includes(visualCondition);
    const sunOpacity = sunCanShow
      ? (Number.isFinite(cloudCoverage)
          ? Math.max(0.12, Math.min(0.95, 1 - cloudCoverage / 115))
          : (visualCondition === "sunny" ? 0.88 : 0.52))
      : 0;

    this.shadowRoot.innerHTML = `
      <style>
        :host { display:block; width:100%; height:100%; }
        ha-card { position:relative; height:100vh; height:100dvh; padding:0; margin:0; border-radius:0; box-shadow:none; overflow:hidden; background:#000; }
        ${KLIMADISPLAY_CSS}
      </style>
      <ha-card>
        ${this._connectionLost ? `<div class="connection-warning" role="status">${this._recoveryPending
          ? (this._reloadIntegration
              ? "Home Assistant war länger nicht erreichbar. Die Klimadisplay-Integration wird nach Wiederverbindung neu geladen."
              : "Home Assistant war länger nicht erreichbar. Die Daten werden nach Wiederverbindung aktualisiert.")
          : `Verbindung zu Home Assistant unterbrochen. Warte ${this._reconnectDelay} Sekunden; danach erfolgt die Aktualisierung bei Wiederverbindung.`}</div>` : ""}
        <div class="temp-screen ${backgroundType}${isRaining ? " rain-active" : ""}" style="background:${backgroundGradient};">
          <div class="weather-sky"></div>
          <div class="weather-sun" style="opacity:${sunOpacity.toFixed(2)}" aria-hidden="true"></div>
          <div class="weather-clouds" aria-hidden="true">${cloudMarkup}</div>
          <div class="weather-particles">${rainDrops}</div>
          <div class="weather-moon">${moonSymbol}</div>
          <div class="temperature-slide indoor climate-indoor" style="animation-delay:-${animationPhase}s;">
            <div class="indoor-content">
              <div class="value" style="color:${indoorColor}">${formatTemp(indoor)}<span class="unit">°C</span></div>
              <div class="co2-value" style="color:${indoorColor}">CO₂ ${Number.isFinite(co2) ? Math.round(co2).toLocaleString("de-DE") : "—"} ppm</div>
            </div>
          </div>
          <div class="temperature-slide outdoor climate-outdoor" style="animation-delay:-${animationPhase}s;">
            <div class="outdoor-content">
              <div class="value" style="color:${outdoorColor}">${formatTemp(outdoor)}<span class="unit">°C</span></div>
            </div>
          </div>
        </div>
      </ha-card>`;
  }
}

const KLIMADISPLAY_CSS = `.connection-warning{position:absolute;z-index:20;top:0;left:0;right:0;padding:12px 18px;box-sizing:border-box;background:rgba(130,35,25,0.94);color:#fff;font:500 14px/1.4 sans-serif;text-align:center;pointer-events:none}.temp-screen{position:relative;width:100%;height:100vh;height:100dvh;min-height:100vh;overflow:hidden;display:flex;justify-content:center;align-items:center;background:#000000}.temp-screen{background:linear-gradient(160deg,#294d68,#203e56 60%,#142b40);transition:background 3s ease}.weather-sky,.weather-clouds,.weather-particles,.weather-moon{z-index:0;pointer-events:none}.weather-sky{position:absolute;inset:0;z-index:0}.weather-sun{position:absolute;top:10%;right:13%;width:clamp(76px,12vw,154px);height:clamp(76px,12vw,154px);border-radius:50%;z-index:1;pointer-events:none;opacity:0;transition:opacity 3s ease;filter:drop-shadow(0 0 22px rgba(255,218,130,0.35))}.weather-sun::before{content:"";position:absolute;inset:19%;border-radius:50%;background:radial-gradient(circle at 34% 30%,#fff7d7 0%,#ffe39a 48%,#f5bd55 100%);box-shadow:0 0 22px rgba(255,215,125,0.48),0 0 54px rgba(255,201,105,0.23)}.weather-sun::after{content:"";position:absolute;inset:-25%;border-radius:50%;background:repeating-conic-gradient( from 0deg,rgba(255,224,156,0.25) 0deg 3deg,transparent 3deg 18deg );-webkit-mask:radial-gradient(circle,transparent 42%,#000 47%,#000 54%,transparent 61%);mask:radial-gradient(circle,transparent 42%,#000 47%,#000 54%,transparent 61%);animation:sunRaysRotate 100s linear infinite}@keyframes sunRaysRotate{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}.weather-clouds{position:absolute;inset:0;overflow:hidden;opacity:0.78;z-index:1;pointer-events:none}.cloud-shape{position:absolute;left:-32vw;display:block;width:clamp(105px,16vw,230px);height:clamp(25px,4.2vw,48px);border-radius:48% 52% 24% 28% / 62% 66% 28% 30%;background:linear-gradient( 180deg,rgba(252,254,255,0.96) 0%,rgba(232,242,248,0.92) 48%,rgba(205,224,236,0.86) 100% );box-shadow:inset 0 2px 5px rgba(255,255,255,0.42),0 5px 12px rgba(19,43,60,0.12);filter:drop-shadow(0 2px 4px rgba(12,34,50,0.10));will-change:transform;animation-timing-function:linear;animation-iteration-count:infinite}.cloud-shape::before,.cloud-shape::after,.cloud-shape i,.cloud-shape b,.cloud-shape em{content:"";position:absolute;display:block;border-radius:50%;background:linear-gradient( 180deg,rgba(255,255,255,0.99) 0%,rgba(236,245,250,0.94) 68%,rgba(207,226,238,0.88) 100% );box-shadow:inset 0 2px 4px rgba(255,255,255,0.30)}.cloud-shape::before{width:34%;height:150%;left:10%;bottom:18%}.cloud-shape i{width:38%;height:190%;left:29%;bottom:20%}.cloud-shape b{width:30%;height:142%;left:54%;bottom:17%}.cloud-shape::after{width:27%;height:126%;right:5%;bottom:14%}.cloud-shape em{width:24%;height:112%;left:43%;bottom:15%}.cloud-a{top:8%;width:clamp(150px,20vw,270px);height:clamp(29px,4.8vw,54px);animation-name:cloudMoveA;opacity:0.94}.cloud-b{top:21%;width:clamp(90px,12vw,165px);height:clamp(23px,3.4vw,39px);animation-name:cloudMoveB;opacity:0.78}.cloud-c{top:36%;width:clamp(135px,18vw,245px);height:clamp(31px,5.0vw,58px);animation-name:cloudMoveA;opacity:0.88}.cloud-d{top:51%;width:clamp(105px,13vw,180px);height:clamp(22px,3.5vw,40px);animation-name:cloudMoveB;opacity:0.73}.cloud-e{top:66%;width:clamp(145px,19vw,255px);height:clamp(27px,4.4vw,50px);animation-name:cloudMoveB;opacity:0.84}.cloud-f{top:82%;width:clamp(85px,11vw,150px);height:clamp(21px,3.2vw,36px);animation-name:cloudMoveB;opacity:0.68}.cloud-g{top:28%;width:clamp(115px,15vw,205px);height:clamp(25px,4vw,46px);animation-name:cloudMoveA;opacity:0.76}.cloud-h{top:58%;width:clamp(155px,20vw,270px);height:clamp(28px,4.6vw,52px);animation-name:cloudMoveB;opacity:0.82}.cloud-i{top:13%;width:clamp(78px,10vw,140px);height:clamp(20px,3vw,34px);animation-name:cloudMoveA;opacity:0.68}.cloud-j{top:75%;width:clamp(110px,14vw,190px);height:clamp(24px,3.8vw,43px);animation-name:cloudMoveB;opacity:0.74}.cloud-a::before{width:39%;height:164%;left:8%}.cloud-a::after{width:32%;height:138%;right:7%}.cloud-a i{width:42%;height:205%;left:25%}.cloud-a b{width:27%;height:126%;left:61%}.cloud-b::before{width:30%;height:138%;left:15%}.cloud-b::after{width:37%;height:170%;right:12%}.cloud-b i{width:34%;height:160%;left:36%}.cloud-b em{display:none}.cloud-c::before{width:32%;height:178%;left:12%}.cloud-c::after{width:38%;height:156%;right:8%}.cloud-c i{width:35%;height:215%;left:34%}.cloud-c b{width:23%;height:122%;left:67%}.cloud-d::before{width:40%;height:142%;left:9%}.cloud-d::after{width:30%;height:148%;right:10%}.cloud-d i{width:32%;height:166%;left:38%}.cloud-d b,.cloud-d em{display:none}.cloud-e::before{width:36%;height:150%;left:8%}.cloud-e::after{width:35%;height:164%;right:9%}.cloud-e i{width:31%;height:188%;left:31%}.cloud-e b{width:25%;height:132%;left:57%}.cloud-f::before{width:42%;height:132%;left:8%}.cloud-f::after{width:34%;height:140%;right:8%}.cloud-f i{width:32%;height:158%;left:34%}.cloud-f b,.cloud-f em{display:none}.cloud-g::before{width:29%;height:136%;left:16%}.cloud-g::after{width:43%;height:182%;right:8%}.cloud-g i{width:32%;height:158%;left:40%}.cloud-g em{display:none}.cloud-h::before{width:39%;height:154%;left:7%}.cloud-h::after{width:30%;height:132%;right:12%}.cloud-h i{width:38%;height:198%;left:28%}.cloud-h b{width:27%;height:120%;left:61%}.cloud-i::before{width:36%;height:136%;left:10%}.cloud-i::after{width:34%;height:145%;right:9%}.cloud-i i{width:38%;height:164%;left:31%}.cloud-i b,.cloud-i em{display:none}.cloud-j::before{width:31%;height:144%;left:12%}.cloud-j::after{width:40%;height:156%;right:7%}.cloud-j i{width:29%;height:172%;left:37%}.cloud-j b{width:22%;height:120%;left:64%}@keyframes cloudMoveA{0%{transform:translate3d(-35vw,0,0)}25%{transform:translate3d(8vw,-0.55vh,0)}50%{transform:translate3d(52vw,0.35vh,0)}75%{transform:translate3d(105vw,-0.35vh,0)}100%{transform:translate3d(165vw,0,0)}}@keyframes cloudMoveB{0%{transform:translate3d(165vw,0.2vh,0)}25%{transform:translate3d(119vw,-0.3vh,0)}50%{transform:translate3d(67vw,0.55vh,0)}75%{transform:translate3d(13vw,-0.25vh,0)}100%{transform:translate3d(-35vw,0,0)}}.temp-screen.sunny{background:linear-gradient(160deg,#102b42,#162d3b 60%,#101b25)}.temp-screen.sunny .weather-clouds{opacity:0.38}.temp-screen.partlycloudy .weather-clouds{opacity:0.78}.temp-screen.sunny .weather-sky::before{content:"";position:absolute;width:48vw;height:48vw;max-width:520px;max-height:520px;top:-24vw;right:-10vw;border-radius:50%;background:radial-gradient(circle,rgba(255,208,112,0.12),transparent 70%)}.temp-screen.partlycloudy{background:linear-gradient(160deg,#0b2035,#172a3a 60%,#0b1420)}.temp-screen.cloudy{background:linear-gradient(160deg,#172633,#202e39 60%,#111b25)}.temp-screen.cloudy .weather-clouds{opacity:1}.temp-screen.rainy,.temp-screen.pouring{background:linear-gradient(160deg,#081827,#142a3b 60%,#07111e)}.temp-screen.rainy .weather-clouds,.temp-screen.pouring .weather-clouds{opacity:0.95}.temp-screen.snowy{background:linear-gradient(160deg,#182b3b,#263746 60%,#101d2b)}.temp-screen.fog{background:linear-gradient(160deg,#26313a,#303b43 60%,#19242c)}.temp-screen.fog .weather-clouds{opacity:0.95}.temp-screen.windy{background:linear-gradient(160deg,#0b2032,#172c3b 60%,#0a1723)}.temp-screen.storm{background:linear-gradient(160deg,#080d19,#172132 60%,#070b13)}.weather-particles{position:absolute;inset:0;overflow:hidden;opacity:0;z-index:0;pointer-events:none}.temp-screen.rain-active .weather-particles{opacity:1;z-index:2;background:none}.rain-drop{position:absolute;top:-18vh;display:block;border-radius:999px;background:linear-gradient( 180deg,rgba(220,245,255,0.18) 0%,rgba(190,231,250,0.82) 45%,rgba(125,202,238,0.95) 100% );box-shadow:0 0 5px rgba(154,218,247,0.42);transform:rotate(13deg);animation-name:rainDropFall;animation-timing-function:linear;animation-iteration-count:infinite;will-change:transform,opacity}.temp-screen.rain-active.pouring .rain-drop{filter:brightness(1.18);box-shadow:0 0 7px rgba(154,218,247,0.62)}@keyframes rainDropFall{0%{transform:translate3d(0,-12vh,0) rotate(13deg);opacity:0}8%{opacity:0.82}88%{opacity:0.72}100%{transform:translate3d(7vw,115vh,0) rotate(13deg);opacity:0}}.temp-screen.snowy .weather-particles{opacity:0.48;background-image:radial-gradient(2px 2px at 20px 30px,rgba(255,255,255,.85) 98%,transparent),radial-gradient(3px 3px at 90px 110px,rgba(220,240,255,.8) 98%,transparent),radial-gradient(2px 2px at 160px 60px,rgba(255,255,255,.75) 98%,transparent),radial-gradient(2px 2px at 65px 170px,rgba(230,245,255,.8) 98%,transparent);background-size:210px 210px;animation:snowFall 18s linear infinite}@keyframes snowFall{from{transform:translateY(-210px) translateX(0)}to{transform:translateY(210px) translateX(35px)}}.temp-screen.night{background:radial-gradient( ellipse at 50% 20%,#17263c 0%,#0a1425 48%,#030711 100% )}.temp-screen.night .weather-clouds{opacity:0.18}.temp-screen.night .weather-particles{opacity:1}.temp-screen.night .weather-particles::before,.temp-screen.night .weather-particles::after{content:"";position:absolute;left:12%;top:15%;width:2px;height:2px;border-radius:50%;background:rgba(255,255,230,0.9);box-shadow:90px 55px 0 rgba(255,255,255,.7),190px -20px 0 rgba(210,230,255,.8),310px 90px 0 rgba(255,255,255,.65),430px 25px 0 rgba(230,240,255,.8),550px 125px 0 rgba(255,255,255,.65),680px 35px 0 rgba(220,235,255,.8),810px 100px 0 rgba(255,255,255,.7),950px 15px 0 rgba(230,240,255,.8),1100px 85px 0 rgba(255,255,255,.65);animation:starTwinkle 4s ease-in-out infinite alternate}.temp-screen.night .weather-particles::after{left:20%;top:35%;transform:scale(0.7);animation-delay:2s}@keyframes starTwinkle{from{opacity:0.35}to{opacity:1}}.weather-moon{position:absolute;top:10%;right:12%;font-size:clamp(42px,6vw,82px);line-height:1;opacity:0;filter:drop-shadow(0 0 15px rgba(220,232,255,0.24));transition:opacity 2s ease}.temp-screen.night .weather-moon{opacity:0.86;animation:moonGlow 7s ease-in-out infinite alternate}@keyframes moonGlow{from{filter:drop-shadow(0 0 10px rgba(205,220,240,.12))}to{filter:drop-shadow(0 0 24px rgba(205,220,240,.30))}}.temp-screen.storm .weather-sky{animation:stormGlow 9s infinite}@keyframes stormGlow{0%,94%,100%{background:transparent}95%{background:rgba(190,210,255,0.08)}96%{background:transparent}97%{background:rgba(190,210,255,0.04)}}.temperature-slide{position:absolute;inset:0;z-index:2;display:flex;justify-content:center;align-items:center;will-change:opacity,transform}.temperature-slide.climate-indoor{animation:climateTemperatureIndoor 40s ease-in-out infinite both}.temperature-slide.climate-outdoor{animation:climateTemperatureOutdoor 40s ease-in-out infinite both}.value{font-weight:300;line-height:1;letter-spacing:-0.065em;white-space:nowrap;font-variant-numeric:tabular-nums}.indoor .value{font-size:min(22.5vw,45vh,375px)}.unit{font-size:0.30em;vertical-align:0.38em;margin-left:8px;letter-spacing:-0.02em}.outdoor-content{display:flex;align-items:center;justify-content:center;gap:clamp(30px,4vw,65px);width:100%;padding:0 2vw}.outdoor .value{font-size:min(22.5vw,45vh,375px)}.weather-icon{font-size:min(10vw,19vh,135px);line-height:1;display:flex;align-items:center;justify-content:center}.weather-icon.sunny{animation:sunPulse 4s ease-in-out infinite}@keyframes sunPulse{0%,100%{transform:scale(0.94) rotate(-8deg)}50%{transform:scale(1.08) rotate(8deg)}}.weather-icon.partlycloudy,.weather-icon.cloudy,.weather-icon.exceptional{animation:cloudMove 4s ease-in-out infinite}@keyframes cloudMove{0%,100%{transform:translateY(5px)}50%{transform:translateY(-10px)}}.weather-icon.rainy,.weather-icon.pouring,.weather-icon.lightning{animation:rainMove 1.5s ease-in-out infinite}@keyframes rainMove{0%,100%{transform:translateY(-5px)}50%{transform:translateY(8px)}}.weather-icon.snowy{animation:snowMove 4s ease-in-out infinite}@keyframes snowMove{0%,100%{transform:translateY(-6px) rotate(-8deg)}50%{transform:translateY(8px) rotate(8deg)}}.weather-icon.windy,.weather-icon.fog{animation:windMove 2.5s ease-in-out infinite}@keyframes windMove{0%,100%{transform:translateX(-8px)}50%{transform:translateX(8px)}}.weather-icon.night{animation:nightIconMove 5s ease-in-out infinite}@keyframes nightIconMove{0%,100%{transform:scale(0.95)}50%{transform:scale(1.08)}}@keyframes climateTemperatureIndoor{0%,45%{opacity:1;transform:translateY(0)}50%,95%{opacity:0;transform:translateY(-28px)}100%{opacity:1;transform:translateY(0)}}@keyframes climateTemperatureOutdoor{0%,45%{opacity:0;transform:translateY(28px)}50%,95%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(28px)}}@media (orientation:landscape) and (max-height:700px){.indoor .value,.outdoor .value{font-size:min(21.25vw,42.5vh,312px)}.weather-icon{font-size:min(9vw,17vh,115px)}}.indoor-content{display:flex;flex-direction:column;align-items:center;justify-content:center}.co2-value{font-size:clamp(24px,3vw,42px);font-weight:400;margin-top:25px;letter-spacing:0.05em}@media (prefers-reduced-motion:reduce){.weather-sky,.weather-clouds,.weather-clouds::before,.weather-clouds::after,.cloud-shape,.cloud-shape::before,.cloud-shape::after,.weather-particles,.weather-particles::before,.weather-particles::after,.weather-moon,.weather-sun,.weather-sun::after,.temperature-slide,.weather-icon{animation:none !important}}`;

if (!customElements.get("klimadisplay-card")) {
  customElements.define("klimadisplay-card", KlimaDisplayCard);
}
window.customCards = window.customCards || [];
window.customCards.push({
  type: "klimadisplay-card",
  name: "Klimadisplay",
  description: "Animierte Innen-/Außentemperatur- und Wetteranzeige mit frei wählbaren Entitäten.",
  preview: true
});