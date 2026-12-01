/* Klimadisplay Lovelace card — version 1.1.0 */
class KlimaDisplayCard extends HTMLElement {
  constructor() {
    super();
    this._timer = null;
    this._lost = false;
    this._due = false;
    this._recovering = false;
    this._snapshot = null;
    this._delay = 60;
    this._reload = false;
    this._entryId = null;
    this._onConnection = (event) => {
      const status = typeof event.detail === "string" ? event.detail : event.detail?.status;
      if (status === "disconnected" || status === "auth-invalid") this._connection(false);
      if (status === "connected") this._connection(true);
    };
  }

  connectedCallback() {
    window.addEventListener("connection-status", this._onConnection);
    if (this._hass) this._connection(this._isConnected());
  }

  disconnectedCallback() {
    window.removeEventListener("connection-status", this._onConnection);
    this._clearTimer();
  }

  setConfig(config) {
    this._config = config || {};
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._snapshot = null;
    this._connection(this._isConnected());
    this._render();
  }

  getCardSize() { return 10; }

  _isConnected() {
    if (typeof this._hass?.connected === "boolean") return this._hass.connected;
    if (typeof this._hass?.connection?.connected === "boolean") return this._hass.connection.connected;
    return true;
  }

  _clearTimer() {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
  }

  _connection(connected) {
    if (!connected && !this._lost) {
      this._lost = true;
      this._due = false;
      this._clearTimer();
      this._timer = setTimeout(() => {
        this._timer = null;
        this._due = true;
        this._render();
      }, Math.max(15, Number(this._delay) || 60) * 1000);
      this._render();
      return;
    }
    if (connected && this._lost) {
      this._lost = false;
      const recover = this._due;
      this._due = false;
      this._clearTimer();
      this._render();
      if (recover) void this._recover();
    }
  }

  async _recover() {
    if (this._recovering || !this._hass) return;
    this._recovering = true;
    try {
      if (this._reload && this._entryId) {
        try {
          await this._hass.callService("homeassistant", "reload_config_entry", { entry_id: this._entryId });
          return;
        } catch (error) {
          console.warn("Klimadisplay: Reload fehlgeschlagen, aktualisiere nur die Daten.", error);
        }
      }
      const result = await this._hass.callWS({ type: "get_states" });
      if (Array.isArray(result)) {
        this._snapshot = Object.fromEntries(result.filter((item) => item?.entity_id).map((item) => [item.entity_id, item]));
      }
    } catch (error) {
      console.warn("Klimadisplay: Daten konnten nach Wiederverbindung nicht neu geladen werden.", error);
      this._snapshot = null;
    } finally {
      this._recovering = false;
      this._render();
    }
  }

  _states() { return this._snapshot || this._hass?.states || {}; }

  _render() {
    if (!this.shadowRoot || !this._hass) return;
    const states = this._states();
    const configEntity = this._config?.entity
      ? states[this._config.entity]
      : Object.values(states).find((entity) => entity.attributes?.klimadisplay_config === true);
    const attrs = configEntity?.attributes;
    const entities = attrs?.entities;
    if (!entities) {
      this.shadowRoot.innerHTML = `<style>:host{display:block}.missing{height:100vh;display:grid;place-items:center;background:#101820;color:white;font:18px sans-serif;text-align:center;padding:24px;box-sizing:border-box}</style><div class="missing">Klimadisplay-Konfiguration nicht gefunden.<br>Bitte zuerst die Integration „Klimadisplay“ einrichten.</div>`;
      return;
    }

    this._delay = Math.max(15, Number(attrs.reconnect_delay) || 60);
    this._reload = attrs.reload_integration === true;
    this._entryId = attrs.config_entry_id || null;
    const entity = (key) => entities[key] ? states[entities[key]] : undefined;
    const number = (key) => {
      const raw = entity(key)?.state;
      if (raw == null || raw === "" || ["unknown", "unavailable", "none"].includes(String(raw).toLowerCase())) return NaN;
      const value = Number(raw);
      return Number.isFinite(value) ? value : NaN;
    };
    const temperature = (value) => Number.isFinite(value)
      ? value.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : "—";

    const indoor = number("indoor_temperature");
    const outdoor = number("outdoor_temperature");
    const co2 = number("co2");
    const rain = number("rain");
    const clouds = number("cloud_coverage");
    const raining = Number.isFinite(rain) && rain > 0;
    const windUnit = String(entity("wind")?.attributes?.unit_of_measurement || "km/h").toLowerCase().replace(/\s/g, "");
    let wind = number("wind");
    if (["km/h", "kmh", "kph"].includes(windUnit)) wind /= 3.6;
    else if (windUnit === "mph") wind *= 0.44704;
    else if (["kn", "knot", "knots"].includes(windUnit)) wind *= 0.514444;
    else if (["cm/s", "cms"].includes(windUnit)) wind /= 100;
    const windFactor = Number.isFinite(wind) ? 0.65 + Math.min(Math.max(wind, 0), 15) / 15 * 1.15 : 1;
    const conditionRaw = String(entity("weather")?.attributes?.condition || entity("weather")?.state || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const conditionMap = [
      [/thunder|gewitter|donner/, "storm"], [/snow|schnee|sleet/, "snow"], [/hail|graupel|hagel/, "snow"],
      [/rain|shower|drizzle|regen|niesel|schauer/, "rain"], [/fog|mist|haze|nebel|dunst/, "fog"],
      [/wind|breez|windig|boeig/, "wind"], [/clear-night|night|nacht/, "night"],
      [/sunny|sunshine|sonnig|wolkenlos|klar/, "sunny"], [/overcast|bedeckt|stark bewolkt|cloudy/, "cloudy"],
      [/cloud|bewolk|wolken|heiter/, "partly"]
    ];
    let weather = "partly";
    for (const [pattern, value] of conditionMap) if (pattern.test(conditionRaw)) { weather = value; break; }
    if (raining) weather = weather === "storm" ? "storm" : "rain";
    else if (weather === "rain") weather = "cloudy";
    const night = entity("sun")?.state === "below_horizon" || weather === "night";
    const phase = String(entity("moon_phase")?.state || "");
    const moon = ({ new_moon:"🌑", waxing_crescent:"🌒", first_quarter:"🌓", waxing_gibbous:"🌔", full_moon:"🌕", waning_gibbous:"🌖", last_quarter:"🌗", waning_crescent:"🌘" })[phase] || "";
    const cloudCount = Number.isFinite(clouds) ? Math.min(10, Math.max(0, Math.ceil(clouds / 10))) : ({sunny:0, partly:4, cloudy:8, rain:8, storm:9, snow:7, fog:9, wind:4})[weather] ?? 4;
    const specs = Array.from({length: cloudCount}, (_, i) => ({top: 8 + (i * 13) % 80, size: 100 + (i * 29) % 130, duration: (105 + i * 7) / windFactor, reverse: i % 2}));
    const cloudHTML = specs.map((s, i) => `<span class="cloud" style="top:${s.top}%;width:${s.size}px;animation-duration:${s.duration.toFixed(1)}s;animation-name:${s.reverse ? "drift-reverse" : "drift"};animation-delay:-${i * 11}s"></span>`).join("");
    const drops = raining ? Array.from({length: 34}, (_, i) => `<i class="drop" style="left:${(i * 41 + 7) % 100}%;height:${13 + (i % 5) * 3}px;animation-duration:${(1.15 + (i % 6) * .13).toFixed(2)}s;animation-delay:-${(i * .37) % 2}s"></i>`).join("") : "";
    const indoorColor = co2 >= 1500 ? "#ff3030" : co2 >= 1000 ? "#ff9800" : "#00c853";
    const outdoorColor = outdoor < 0 || outdoor > 30 ? "#ff3030" : outdoor < 10 ? "#42a5f5" : "#00c853";
    const animationPhase = (Date.now() / 1000) % 40;
    const background = night ? "night" : weather;
    const sunOpacity = !night && (weather === "sunny" || weather === "partly") ? (Number.isFinite(clouds) ? Math.max(.12, Math.min(.95, 1 - clouds / 115)) : .7) : 0;

    this.shadowRoot.innerHTML = `
      <style>
        :host{display:block;width:100%;height:100%}
        ha-card{position:relative;height:100vh;height:100dvh;padding:0;margin:0;border:0;border-radius:0;box-shadow:none;overflow:hidden;background:#000}
        .screen{position:relative;width:100%;height:100%;overflow:hidden;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 20%,#263b5a,#102039 50%,#07101f);transition:background 3s}
        .screen.sunny{background:linear-gradient(160deg,#102b42,#162d3b 60%,#101b25)}
        .screen.partly{background:linear-gradient(160deg,#0b2035,#172a3a 60%,#0b1420)}
        .screen.cloudy,.screen.fog{background:linear-gradient(160deg,#172633,#202e39 60%,#111b25)}
        .screen.rain{background:linear-gradient(160deg,#081827,#142a3b 60%,#07111e)}
        .screen.snow{background:linear-gradient(160deg,#182b3b,#263746 60%,#101d2b)}
        .screen.wind{background:linear-gradient(160deg,#0b2032,#172c3b 60%,#0a1723)}
        .screen.storm{background:linear-gradient(160deg,#080d19,#172132 60%,#070b13)}
        .sun{position:absolute;top:10%;right:13%;width:clamp(76px,12vw,154px);height:clamp(76px,12vw,154px);border-radius:50%;opacity:${sunOpacity};background:radial-gradient(circle at 34% 30%,#fff7d7,#ffe39a 48%,#f5bd55);box-shadow:0 0 42px #ffd77d88;transition:opacity 3s}
        .clouds{position:absolute;inset:0;overflow:hidden;opacity:${night ? ".18" : weather === "sunny" ? ".35" : ".82"};pointer-events:none}
        .cloud{position:absolute;left:-32vw;height:34px;border-radius:50px;background:linear-gradient(#fff,#d5e6ef);box-shadow:0 5px 16px #142b4030;will-change:transform;animation-timing-function:linear;animation-iteration-count:infinite}
        .cloud:before,.cloud:after{content:"";position:absolute;bottom:10px;border-radius:50%;background:inherit}
        .cloud:before{left:18%;width:42%;height:170%}.cloud:after{right:12%;width:35%;height:140%}
        @keyframes drift{from{transform:translateX(-35vw)}to{transform:translateX(165vw)}}
        @keyframes drift-reverse{from{transform:translateX(165vw)}to{transform:translateX(-35vw)}}
        .particles{position:absolute;inset:0;pointer-events:none;overflow:hidden}
        .drop{position:absolute;top:-18vh;width:2px;border-radius:9px;background:linear-gradient(#bce7fa,#7dcaee);box-shadow:0 0 5px #9adaf766;animation:fall linear infinite}
        @keyframes fall{to{transform:translate(7vw,115vh) rotate(13deg);opacity:0}}
        .stars{position:absolute;inset:0;opacity:${night ? 1 : 0};background-image:radial-gradient(2px 2px at 12% 15%,#fff 98%,transparent),radial-gradient(2px 2px at 28% 42%,#dceaff 98%,transparent),radial-gradient(2px 2px at 54% 17%,#fff 98%,transparent),radial-gradient(2px 2px at 75% 34%,#fff 98%,transparent),radial-gradient(2px 2px at 88% 12%,#dceaff 98%,transparent)}
        .moon{position:absolute;top:10%;right:12%;font-size:clamp(42px,6vw,82px);opacity:${night ? ".86" : "0"};filter:drop-shadow(0 0 15px #dce8ff40)}
        .slide{position:absolute;inset:0;z-index:2;display:flex;align-items:center;justify-content:center;animation-duration:40s;animation-timing-function:ease-in-out;animation-iteration-count:infinite;animation-fill-mode:both}
        .indoor{animation-name:inside;animation-delay:-${animationPhase}s}.outdoor{animation-name:outside;animation-delay:-${animationPhase}s}
        @keyframes inside{0%,45%,100%{opacity:1;transform:translateY(0)}50%,95%{opacity:0;transform:translateY(-28px)}}
        @keyframes outside{0%,45%,100%{opacity:0;transform:translateY(28px)}50%,95%{opacity:1;transform:translateY(0)}}
        .value{font-size:min(22.5vw,45vh,375px);font-weight:300;line-height:1;letter-spacing:-.065em;white-space:nowrap;font-variant-numeric:tabular-nums}
        .unit{font-size:.3em;vertical-align:.38em;margin-left:8px;letter-spacing:-.02em}
        .indoor-content{display:flex;flex-direction:column;align-items:center;justify-content:center}
        .co2{font-size:clamp(24px,3vw,42px);font-weight:400;margin-top:25px;letter-spacing:.05em}
        .warning{position:absolute;z-index:5;top:0;left:0;right:0;padding:12px 18px;background:#822319f0;color:white;font:500 14px/1.4 sans-serif;text-align:center}
        @media(orientation:landscape) and (max-height:700px){.value{font-size:min(21.25vw,42.5vh,312px)}}
        @media(prefers-reduced-motion:reduce){.cloud,.drop,.slide{animation:none!important}}
      </style>
      <ha-card>
        ${this._lost ? `<div class="warning">${this._due ? "Die Verbindung war länger unterbrochen. Die Anzeige wird nach Wiederverbindung aktualisiert." : `Verbindung zu Home Assistant unterbrochen – Wartezeit: ${this._delay} Sekunden.`}</div>` : ""}
        <div class="screen ${background}">
          <div class="sun"></div><div class="clouds">${cloudHTML}</div>
          <div class="particles">${drops}</div><div class="stars"></div><div class="moon">${moon}</div>
          <div class="slide indoor"><div class="indoor-content">
            <div class="value" style="color:${indoorColor}">${temperature(indoor)}<span class="unit">°C</span></div>
            <div class="co2" style="color:${indoorColor}">CO₂ ${Number.isFinite(co2) ? Math.round(co2).toLocaleString("de-DE") : "—"} ppm</div>
          </div></div>
          <div class="slide outdoor"><div class="value" style="color:${outdoorColor}">${temperature(outdoor)}<span class="unit">°C</span></div></div>
        </div>
      </ha-card>`;
  }
}

if (!customElements.get("klimadisplay-card")) customElements.define("klimadisplay-card", KlimaDisplayCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "klimadisplay-card",
  name: "Klimadisplay",
  description: "Animierte Innen-/Außentemperatur- und Wetteranzeige mit konfigurierbaren Entitäten.",
  preview: true
});
